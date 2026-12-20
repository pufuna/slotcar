import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {apron} from './hall-plan.js';
import {roomUniforms} from './light.js';

// Pre-batch contact fringes at the same poses as the supports. This also
// works on the low preset and in custom rooms with no precomputed lighting.
export function footShadows(canvasMap){
 const footprints=[];
 function add(x,z,w,d,a=0){
  footprints.push(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).rotateY(a).translate(x,-.758,z));
 }
 function trestle(x,z,rot,half){
  add(x,z,2*half+.52,2*half+.52);
  for(const s of [-1,1]){
   const a=rot+s*.78;
   for(const tip of [-1,0,1]){
    const d=half*.63*tip;
    add(x+d*Math.cos(a),z-d*Math.sin(a),half*1.35,.17,a);
   }
  }
 }
 function metal(x,z){
  add(x,z,.49,.49);add(x,z,.21,.21);
 }
 function stool(x,z){
  add(x,z,.8,.8);add(x,z,.59,.59);
 }
 function attach(scene){
  if(!footprints.length)return;
  const map=canvasMap(96,96,c=>{
   const g=c.createRadialGradient(48,48,1,48,48,47);
   for(const [t,col] of [[0,'#120d09ad'],[.28,'#110e0a76'],[.63,'#18131029'],[1,'#15100e00']])g.addColorStop(t,col);
   c.fillStyle=g;c.fillRect(0,0,96,96);
  });
  const mat=new T.MeshBasicMaterial({map,transparent:true,opacity:.73,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-1});
  const shadows=new T.Mesh(mergeGeometries(footprints),mat);
  shadows.name='trestle-shade';scene.add(shadows);
 }
 return {metal,trestle,stool,attach};
}

// A continuous light field over the acoustic tiles. Use pixel coverage for
// the T profiles, eliminating the old intersecting strips at shallow angles.
export function ceilingLights(box){
 const panel=new T.MeshBasicMaterial({side:T.DoubleSide});
 panel.name='acoustic-tile';
 panel.onBeforeCompile=shader=>{
  roomUniforms(shader);
  shader.vertexShader='varying vec2 tilePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   tilePoint=position.xz;
  `);
  shader.fragmentShader='varying vec2 tilePoint;uniform vec2 hallScale;uniform float detailLevel;uniform sampler2D grainMap;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 point=tilePoint/hallScale;
   vec2 repeatSize=vec2(2.4,1.8);
   vec2 ray=mod(point-.3+repeatSize*.5,repeatSize)-repeatSize*.5;
   vec2 wall=vec2(7.725,4.68+${apron/2})-abs(point-vec2(0.,${apron/2}));
   float distanceToWall=min(wall.x,wall.y);
   float pool=exp(-dot(ray,ray)*1.8);
   float cove=smoothstep(.04,.81,distanceToWall);
   vec3 tint=mix(vec3(.92,.86,.81),vec3(.99,1.,1.02),cove);
   vec3 tile=tint*(.246+.123*cove+.149*pool);
   vec2 pitch=point/.6;
   vec2 pixel=max(fwidth(pitch),vec2(.0001));
   vec2 edge=.5-abs(fract(pitch)-.5);
   vec2 bar=(1.-smoothstep(vec2(.0),.014+pixel,edge))*min(vec2(1.),.018/pixel);
   vec2 rim=(1.-smoothstep(vec2(.0),.024+pixel,edge))*min(vec2(1.),.034/pixel);
   if(detailLevel>1.5){
    float fiber=texture2D(grainMap,tilePoint*.29).g;
    float value=textureLod(grainMap,(floor(pitch)+.5)/512.,0.).b;
    float blend=smoothstep(0.,1.,min(edge.x/pixel.x,edge.y/pixel.y));
    tile*=1.+.17*(fiber-.5)+.063*(value-.5)*blend;
   }
   tile*=1.-.49*max(rim.x,rim.y);
   outgoingLight=tile+vec3(.177,.185,.19)*max(bar.x,bar.y);
   #include <opaque_fragment>
  `);
 };
 const frame=new T.MeshBasicMaterial({color:0xb8b8b4});
 const lamp=new T.MeshBasicMaterial({color:new T.Color(2.57,2.53,2.38)});
 lamp.name='ceiling-emitter';
 const vane=new T.MeshBasicMaterial({color:0xd9d8d1});
 box(0,2.81,apron/2,17,.06,12+apron,panel);
 for(let j=-3;j<=3;j++)for(let k=-2;k<=4;k++){
  const x=j*2.4+.3,z=k*1.8+.3;
  box(x,2.766,z,.609,.036,.609,frame);
  box(x,2.749,z,.576,.01,.576,vane);
  box(x,2.743,z,.552,.009,.552,lamp);
  for(let i=-2;i<=2;i++)box(x+i*.092,2.734,z,.008,.015,.554,frame);
  for(const i of [-1,1])box(x,2.735,z+i*.092,.552,.014,.006,frame);
 }
 return new Set([panel,frame,lamp,vane]);
}

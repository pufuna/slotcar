import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {gaze} from './pilot-scene.js';
import {prizeWinner,upper} from './marshal-model.js';
import {pilotOutfit} from './driver-outfit.js';
import {podiumFace} from './driver-style.js';

const colors=[0xffc15a,0xd1dae5,0xe68c54];
function solid(g,geometry,x,y,z,color,metalness=.1,roughness=.5){
 const a=new T.Mesh(geometry,color.isMaterial?color:new T.MeshStandardMaterial({color,roughness,metalness}));
 a.position.set(x,y,z);g.add(a);return a;
}
function panel(g,x,y,z,w,h,d,r,color){
 return solid(g,new RoundedBoxGeometry(w,h,d,2,r),x,y,z,color);
}
function artwork(w,h,draw){
 const card=document.createElement('canvas');
 card.width=w;card.height=h;
 const ctx=card.getContext('2d');draw(ctx);
 const t=new T.CanvasTexture(card);
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 return new T.MeshBasicMaterial({map:t});
}
function backdrop(world){
 const cloth=artwork(2460,912,c=>{
  c.fillStyle='#192533';c.fillRect(0,0,2460,912);
  for(let col=0;col<7;col++){
   c.fillStyle=col%2?'#1e2c3c':'#243243';
   c.save();c.translate(col*410,0);c.transform(1,0,-.32,1,0,0);c.fillRect(0,0,404,916);c.restore();
  }
  for(let i=0;i<5;i++){
   for(let j=0;j<7;j++){
    c.save();c.translate(j*363+(i%2?25:-144),123+127*i);
    c.fillStyle='#728395';c.font='italic 900 46px Barlow';c.fillText('SLOT',59,36);
    c.fillStyle='#ad4b41';c.fillText('CAR',161,36);
    c.transform(1,0,-.4,1,0,0);
    for(let n=0;n<3;n++)c.fillRect(12+15*n,1,9,35);
    c.restore();
   }
  }
  c.fillStyle='#ba372b';c.fillRect(0,713,2460,44);
  for(let i=0;i<20;i++)for(let j=0;j<2;j++){
   c.fillStyle='#232b35';c.fillRect(2*i*22+(j%2)*22+33,713+j*22,22,22);
  }
  for(let x=0;x<2460;x+=384){c.fillStyle='#050e1d44';c.fillRect(x,0,3,912)}
 });
 solid(world,new T.PlaneGeometry(2460,912),0,360,-430,cloth);
}
// Feathered contact shadows on the actual desk and upper faces of each plinth.
function shadow(world,x,y,z,w,d,opacity,focus=.24){
 const mat=artwork(192,192,c=>{
  const shade=c.createRadialGradient(96,96,0,96,96,96);
  shade.addColorStop(0,'#06080f');shade.addColorStop(focus,'#06080fd8');
  shade.addColorStop(1,'#06080f00');c.fillStyle=shade;c.fillRect(0,0,192,192);
 });
 mat.opacity=opacity;mat.transparent=true;mat.depthWrite=false;
 solid(world,new T.PlaneGeometry(w,d),x,y+.18,z,mat).rotation.x=-Math.PI/2;
}
function trophy(parent,x,y,z,place){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);
 g.scale.setScalar([1,.87,.79][place]);
 const metal=colors[place];
 shadow(parent,x+8,y,z,260,184,.58);
 shadow(parent,x,y+.09,z,128*g.scale.x,116*g.scale.x,.82,.68);
 panel(g,0,17,0,88,34,72,3,0x1e222b);
 panel(g,0,19,36,64,21,1.3,1,metal);
 const plate=artwork(384,126,c=>{
  c.fillStyle='#372311';c.font='italic 900 78px Barlow';c.textAlign='center';c.fillText('SLOTCAR',192,91);
 });
 plate.transparent=true;
 solid(g,new T.PlaneGeometry(64,21),0,19,37,plate);
 const shape=[[33,34],[34,38],[32,43],[24,45],[20,51],[9,65],[8,70],[14,73],[14,78],[10,82],
 [19,84],[20,89],[17,94],[16,97],[21,101],[19,106],[20,109],[31,114],[43,127],[52,149],
 [57,169],[63,181],[64,184],[63,188],[60,189],[59,183],[52,170],[45,146],[36,130],[22,119],[0,114]];
 solid(g,new T.LatheGeometry(shape.map(([x,y])=>new T.Vector2(x,y)),64),0,0,0,metal,.91,.17);
 for(let i=0;i<2;i++){
  const path=new T.CatmullRomCurve3([[48,157],[69,179],[88,182],[94,165],[83,142],[48,120],[31,114]]
  .map(([x,y])=>new T.Vector3((i?1:-1)*x,y,0)));
  solid(g,new T.TubeGeometry(path,27,3,8),0,0,0,metal,.88,.18);
 }
 const badge=artwork(256,256,c=>{
  c.fillStyle='#202e42';c.fillRect(0,0,256,256);
  c.fillStyle='#'+metal.toString(16);
  c.font='italic 900 215px Barlow';c.textAlign='center';c.fillText(place+1,125,201);
 });
 // At the front of the trophy both axes of the small medallion
 // have almost the same scale. Ordinary mipmaps keep the fine edges
 // of the numeral stable across independent WebGL contexts.
 badge.map.anisotropy=1;
 const front=solid(g,new T.CircleGeometry(22,32),0,148,57,badge);
 front.rotation.x=.31;
 const rim=solid(g,new T.TorusGeometry(22,2.4,8,36),0,148,57,metal,.8,.24);rim.rotation.x=.31;
}

function portrait(world,x,id,rank,code){
 // A player can have a different local rig ID on each peer.
 const outfit=pilotOutfit(code),pose=outfit?code:id;
 const {mesh,joints:j}=prizeWinner(id,outfit);
 mesh.material.envMap=world.environment;mesh.material.envMapIntensity=.075;
 mesh.position.set(x,rank?(-23+18*Math.sin(pose)):0,-110);mesh.scale.setScalar(1000);
 mesh.rotation.y=-x*.00018;
 j.head.position.set(0,.569,.015);
 j.head.rotation.set(-.093,-mesh.rotation.y*.56,.045*Math.cos(pose),'YXZ');
 gaze(j,1,0);
 for(const side of [-1,1]){
  const arm=j['arm'+side],fore=j['fore'+side];
  arm.position.set(.173*side,.462,0);
  arm.rotation.z=side*.144;arm.rotation.x=.14;
  fore.position.set(0,-upper,0).applyQuaternion(arm.quaternion).add(arm.position);
  fore.rotation.x=-.12;
 }
 world.add(mesh);
}

// Coordinates are in mm. The models are shared with the close-up viewer.
// Only the cars turn. The pilots, cups, shadows and backdrop stay put.
export function celebration(entries,cars,env){
 const world=new T.Scene();
 world.environment=env;world.environmentIntensity=.58;
 const camera=new T.OrthographicCamera(-1170,1170,390,-390,1,6000);
 camera.position.set(0,801,2650);camera.lookAt(0,460,0);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 world.add(new T.HemisphereLight(0xfff8f6,0xe0d4c6,1.03));
 for(const [x,y,z,k] of [[-.7,1,1,1.98],[1,.55,-1,1.93],[.7,0,1,.32]]){
  const l=new T.DirectionalLight(0xfff9ee,k);l.position.set(x,y,z);world.add(l);
 }
 backdrop(world);
 panel(world,0,108,340,2490,112,610,4,0x232e43);
 const places=[];
 for(const [i,e] of entries.entries()){
  const x=entries.length===2?(i?-516:516):[0,-762,762][i];
  portrait(world,x,podiumFace(e),i,e.outfit);
  const h=[143,107,93][i];
  shadow(world,x,164,300,1090,586,.72,.68);
  panel(world,x,164+h/2,284,717,h,368,7,0x132132);
  panel(world,x,164+h-11,284,718,7,368,2,colors[i]);
  panel(world,x,164+h-2,284,719,10,370,3,0x242f3a);
  const {size}=cars[i];
  shadow(world,x+78,167+h,310,Math.min(350,size.x*1.72),242,.5);
  places.push({x:x+78,y:167+h,z:310,yaw:i===2?-2.42:-.65});
  trophy(world,x-182,167+h,272,i);
  const n=artwork(128,128,c=>{
   c.font='italic 900 104px Barlow';c.fillStyle='#'+colors[i].toString(16);c.textAlign='center';c.fillText(i+1,64,100);
  });
  n.transparent=true;n.depthWrite=false;
  const a=Math.min(82,h-16);
  solid(world,new T.PlaneGeometry(a,a),x,161+h/2,469,n);
 }
 return {world,camera,align(angle){
  for(const [i,{pivot}] of cars.entries()){
   const p=places[i];
   if(pivot.parent!==world)world.add(pivot);
   pivot.visible=true;
   pivot.position.set(p.x,p.y,p.z);
   pivot.rotation.y=p.yaw+angle;
  }
 }};
}

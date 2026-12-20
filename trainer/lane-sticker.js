import {colors} from './lanes.js';
import * as T from 'three';

// §4.2.15. Put the spot under the existing lacquer lighting. Project it
// directly onto the mould, so even folds, damage and LOD changes cannot
// separate it from the shell or cause two coplanar surfaces to flicker.
export function fitLaneSticker(car,id,lane,onTrack=false){
 const surface=car.getObjectByName(id+'-lexan').material;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=256;
 const texture=new T.CanvasTexture(canvas);
 texture.colorSpace=T.SRGBColorSpace;
 surface.addEventListener('dispose',()=>texture.dispose());
 const formula=id==='f132',key=surface.customProgramCacheKey(),coat=surface.onBeforeCompile;
 const centre=formula?31:id.startsWith('prod')?51:44;
 const projection=new T.Vector3(centre,car.scale.x*1000,car.scale.z*1000);
 surface.customProgramCacheKey=()=>key+(formula?'-lane-wrap':'-lane');
 surface.onBeforeCompile=shader=>{
  coat(shader);
  shader.uniforms.laneProjection={value:projection};
  shader.uniforms.laneInk={value:texture};
  // Develop a strip around the Formula's narrow oval nose. Keep its
  // underside bare. Other moulds have a broad, nearly flat bonnet.
  shader.fragmentShader='uniform sampler2D laneInk;uniform vec3 laneProjection;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float across=panelPos.z*laneProjection.z;
   ${formula?`float base=8.-.036*(panelPos.x-22.);
   across=8.5*atan(.71*across,panelPos.y-base);`:''}
   vec2 labelUV=vec2(across,(panelPos.x-laneProjection.x)*laneProjection.y)/21.+.5;
   vec4 lanePrint=texture2D(laneInk,labelUV);
   diffuseColor=mix(diffuseColor,vec4(lanePrint.rgb,1.),lanePrint.a*step(length(labelUV-.5),.5));`);
 };
 car.setLane=(number,color)=>{
  if(car.userData.lane===number&&car.userData.laneColor===color)return;
  car.userData.lane=number;car.userData.laneColor=color;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,256,256);
  const ink=[1,2,3,5].includes(colors.indexOf(color))?'#121419':'#ffffff';
  ctx.beginPath();ctx.arc(128,128,122,0,2*Math.PI);
  ctx.fillStyle=ink;ctx.fill();
  ctx.beginPath();ctx.arc(128,128,117,0,2*Math.PI);
  ctx.fillStyle=color;ctx.fill();
  ctx.fillStyle=ink;
  ctx.font='900 198px Arial, sans-serif';ctx.textAlign='center';
  // Face the race number towards the front of the car. Only rotate
  // this digit, keeping the livery, entry number and desk views intact.
  ctx.save();
  if(onTrack)ctx.setTransform(-1,0,0,-1,256,256);
  ctx.fillText(String(number),128,198,168);
  ctx.restore();
  texture.needsUpdate=true;
 };
 car.setLane(lane.number,lane.color);
}

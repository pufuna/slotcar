// Run from the trainer directory with Electron and render-check.cjs.
// Fixed camera positions measure submitted geometry, independent of FPS.
import * as T from 'three';
import {hall} from './room.js';
import {hallScale,roomYaw} from './hall-plan.js';
import {circuit,lane,laneNumber,laneColor} from './track.js';
import {pilotStation} from './lanes.js';
import {makeOptics} from './optics.js';
import {configureScene,profiles,pixelScale} from './graphics.js';
import {detailLevel} from './light.js';
import {drawDeck} from './deck-view.js';
import {raceDetail} from './race-detail.js';
import {buildModel,liveries} from './model.js';
import {guided} from './motion.js';
import {tunedProfile} from './setup.js';

const samples={
 orsk:['es24',[.78,.79,3.54],[-1.9,.19,-3.66],54],
 ufa:['prod24',[-5.83,1.84,4.67],[1.7,.16,-1.7],67],
 kuznetsk:['g7',[5.72,1.76,4.88],[-1.5,.18,-1.12],65],
 umelets:['es32',[-5.94,1.98,4.84],[1.6,.19,-.98],65],
 anaconda:['f132',[-4.48,2.16,4.98],[2.5,.25,-.9],69]
};
const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),optics=makeOptics(renderer);
scene.background=new T.Color(0xdbe4ef);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.info.autoReset=false;

window.checkViews=async (id,fullHD=false)=>{
 const [model,from,to,fov]=samples[id],course=circuit(id),p=tunedProfile(model);
 const cars=Array.from({length:8},(_,i)=>{
  const mark={number:laneNumber(i,course),color:laneColor(i,id)};
  const car=buildModel(model,liveries[i].id,false,p.tyres,i!==3,p.setup,mark);
  const road=lane(i,course),body=guided(road.pose(0),0,p,0,road,0);
  car.position.set(body.x,body.y+.0001,body.z);
  car.rotation.set(0,-body.yaw,body.pitch,'YXZ');
  car.aimPickup(body.heading,body.grade);
  scene.add(car);return car;
 });
 await new Promise((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve;
  T.DefaultLoadingManager.onError=url=>reject(new Error(url));
  hall(scene,()=>{},course,new T.DataTexture(new Uint8Array(8),8,1,T.RedFormat));
 });
 // Use the real decoded channel, including premultiplication round-off
 // from the browser, and make the render exercise per-car uniforms.
 let beam=0;
 cars.forEach((car,index)=>{
  const path=lane(index,course),col=new T.Color();
  for(let n=0;n<1200;n++){
   const direct=course.laneLight(index,path.roadUV(n*path.length/1200),col);
   if(!(direct>=0&&direct<=1&&col.r>0&&col.g>0&&col.b>0))throw Error(id+' lane lighting '+index);
   beam=Math.max(beam,direct);
  }
  car.setLaneLight(course.laneLight,index,path.roadUV(0));
 });
 if((beam>.1)!==(id!=='umelets'))throw Error(id+' glazing mismatch');
 const {sx,sz}=hallScale(course),station=pilotStation(course,3);
 const v=([x,h,z])=>new T.Vector3(x*sx,h,z*sz).applyAxisAngle(new T.Vector3(0,1,0),roomYaw(course));
 const centre=cars[3].position.clone();centre.y+=.012;
 const rows=[];
 function view(key,eye,aim,angle,level=2){
  const c=new T.PerspectiveCamera(angle,16/9,.025,50);
  c.layers.enable(1);c.layers.enable(3);c.position.copy(eye);
  c.lookAt(aim);c.updateProjectionMatrix();c.updateMatrixWorld();
  const profile=profiles[level];
  const scale=pixelScale(profile,1920,1080,1,renderer.capabilities.maxTextureSize);
  const width=fullHD?Math.floor(1920*scale):level===2?1280:832,height=width*9/16;
  renderer.shadowMap.enabled=profile.shadow>0;
  configureScene(scene,profile,renderer);detailLevel.value=level;
  renderer.setDrawingBufferSize(width,height,1);
  const active=cars.map(car=>raceDetail(car,c,height,level)).filter(Boolean);
  try{
   renderer.shadowMap.needsUpdate=true;
   drawDeck(scene,c,renderer.shadowMap,()=>optics.draw(scene,c,level,0));
   // Compare the same cars and materials after warming the shadow map.
   // Keep the uncut count so a reduced deck cannot mask missing hardware.
   renderer.info.reset();
   optics.draw(scene,c,level,0);
   const whole=renderer.info.render.triangles,gl=renderer.getContext();
   const capture=()=>{
    const pixels=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return new Uint32Array(pixels.buffer);
   };
   const reference=capture();
   renderer.info.reset();
   let omitted=0;
   drawDeck(scene,c,renderer.shadowMap,()=>{
    scene.traverse(m=>{
     if(!m.isMesh||!Array.isArray(m.material)||!m.geometry.index)return;
     const {index,groups}=m.geometry;
     const used=groups.reduce((n,g)=>n+g.count,0);
     if(used<index.count)omitted+=(index.count-used)/3;
    });
    optics.draw(scene,c,level,0);
   });
   // Finish this view before disposing the target or navigating away.
   // Software WebGL can otherwise queue multiple whole venues at once.
   const actual=capture();
   let changed=0;
   for(let i=0;i<actual.length;i++)if(actual[i]!==reference[i])changed++;
   if(changed)throw Error(id+' '+key+' changed pixels '+changed);
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error(id+' '+key+' WebGL failure');
   const {calls,triangles}=renderer.info.render;
   if(whole-triangles!==omitted)throw Error(id+' '+key+' unexpected geometry change '+[whole,triangles,omitted]);
   rows.push([id,model,key,level,width,height,calls,triangles,whole]);
  }finally{for(const entry of active)entry.restore()}
 }
 // Start at the highest resolution so the first decision is independent
 // of the hysteresis band applied when switching up from a smaller buffer.
 for(const level of fullHD?[3,0]:[0,1,3,2])view('pilot',new T.Vector3(station.x,.79,station.eyeZ),centre,29,level);
 if(fullHD)return rows;
 view('close',centre.clone().add(new T.Vector3(.37,.153,.305)),centre,26);
 view('wide',v(from),v(to),fov);
 return rows;
};

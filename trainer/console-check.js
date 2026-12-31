import * as T from 'three';
import {hall} from './room.js';
import {circuit,laneNumber,laneColor} from './track.js';
import {makeOptics} from './optics.js';
import {configureScene,profiles} from './graphics.js';
import {detailLevel} from './light.js';
import {buildModel,liveries} from './model.js';
import {unseated,guided} from './motion.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';
import {BotHeat,driver} from "./racing.js";
import {pilotTeam,stationCamera} from "./pilot-scene.js";
import {triggerGas} from './trigger.js';
window.capture=async(id,level,wide,movie=false,stroke=false,distance=false,stance=false)=>{
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),optics=makeOptics(renderer);
 renderer.shadowMap.enabled=level>0;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.info.autoReset=false;
 scene.background=new T.Color(0xdbe4ef);
 const course=circuit(id),profile=tunedProfile('prod24');
 const racers=[3,0,1,2,4,5,6,7].map((index,i)=>{
  const rival=new Session(index,profile,course);
  const body=buildModel(profile.id,liveries[i%liveries.length].id,false,profile.tyres,true,profile.setup,
   {number:laneNumber(index,course),color:laneColor(index,course)});
  scene.add(body);
  return {rival,body};
 });
 const [{rival:s,body:car},...opponents]=racers;
 const heat=new BotHeat(s,opponents.map(o=>o.rival),5,1,()=>.5);
 const gas=driver(s,1,()=>.5);
 heat.tick=0;
 await new Promise((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve;
  T.DefaultLoadingManager.onError=url=>reject(new Error(url));
  hall(scene,()=>{},course,new T.DataTexture(new Uint8Array(8),8,1,T.RedFormat));
 });
 const team=pilotTeam(scene);
 const quality=profiles[level];
 const w=movie?960:stroke?1024:wide?1376:768,h=w*9/16;
 configureScene(scene,quality,renderer);detailLevel.value=level;
 renderer.setDrawingBufferSize(w,h,1);
 renderer.shadowMap.needsUpdate=true;
 const rows=[],aim=new T.Vector3(),c=new T.PerspectiveCamera(36,16/9,.025,60);
 c.layers.enable(1);c.layers.enable(3);
 function view(key,index=3,row=false,macro=false,controls){
  const watch=racers.find(o=>o.rival.index===index).rival;
  stationCamera(c,aim,course,watch,stance?3:macro?2:row?1:0,s===watch);
  c.lookAt(aim);c.updateProjectionMatrix();c.updateMatrixWorld();
  for(const {body,rival:r} of racers){
   const b=r.loose?unseated(r.loose,profile):guided(r.track.pose(r.s),r.slide,profile,r.drift,r.track,r.s);
   body.position.set(b.x,b.y+.0001,b.z);body.rotation.set(b.roll??0,-b.yaw,b.pitch,'YXZ');
   body.aimPickup(0);body.setLaneLight(course.laneLight,r.index,r.track.roadUV(r.s),r.loose);
  }
  team.draw(course,s,car,opponents,heat,c,controls,h,stance?watch:null);
  if(distance&&key.startsWith('full-')){
   for(const {mesh,nearCount} of team.rigs.values())mesh.geometry.setDrawRange(0,nearCount);
  }
  const n=team.group.children.filter(o=>o.isSkinnedMesh&&o.visible).length;
  if(rows.length)renderer.shadowMap.needsUpdate=false;
  renderer.info.reset();optics.draw(scene,c,level,0);
  const {calls,triangles}=renderer.info.render;
  const gl=renderer.getContext();
  // In the fixed Orsk views a leaking finger material ID produces white
  // HDR squares around the grip. Check the original pixels before JPEG.
  if(id==='orsk'&&level===3&&w===1376&&(key==='post'||key==='pull')){
   const hands=key==='post'?[[253,493,227,170],[618,485,232,163],[941,472,185,158]]:
    [[431,375,365,221],[1027,294,135,106],[1292,286,84,66]];
   for(const [x,y,width,height] of hands){
    const rgba=new Uint8Array(4*width*height);
    gl.readPixels(x,h-y-height,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    let blown=0;
    for(let i=0;i<rgba.length;i+=4)if(Math.min(rgba[i],rgba[i+1],rgba[i+2])>230)blown++;
    if(blown>12)throw Error(key+' overexposed grip at '+x+','+y+' ('+blown+' pixels)');
   }
  }
  const jpeg=renderer.domElement.toDataURL('image/jpeg',.965);
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error(key+' WebGL error');
  rows.push({key,n,calls,triangles,pull:s.triggerInput,jpeg});
 }
 if(stance){
  for(const index of [3,0,7])view('stance-'+index,index);
 }else if(distance){
  // Warm up lights and programs once so the first frame's shadow pass
  // is never counted against either of the two comparison frames.
  view('warmup',3,true);
  for(const name of ['row','post','rest']){
   for(const prefix of ['full-',''])view(prefix+name,3,name==='row',name==='rest');
  }
  rows.shift();
 }else if(stroke){
  // Compare identical poses and framing at known calibrated positions.
  // These are bench measurements, not a time series from a human lap.
  s.clock=1;
  for(let i=0;i<=8;i++){
   const raw=i/8,command=triggerGas(raw,'square',.5);
   s.triggerInput=command;
   view('stroke-'+i,3,false,true,{stroke:{raw,command,owner:s},brake:.55,speed:.5,step:0});
  }
  s.triggerInput=.5;
  view('step-3',3,false,true,{brake:.2,speed:.8,trim:.45,step:3});
  view('step-6',3,false,true,{brake:.9,speed:.25,trim:.85,step:6});
 }else if(movie){
  for(let tick=0;tick<1200;tick++){
   if(tick%10===0)view(String(tick/10).padStart(3,'0'),3,tick<350,tick>=790);
   heat.step(gas(heat.tick),.55,0);
  }
 }else{
  view('row',3,true);
  view('post');
  if(wide)view('rest',3,false,true);
  for(let i=0;i<240&&s.triggerInput<.8;i++)heat.step(gas(heat.tick),.55,0);
  if(wide)view('pull',3,false,true);
  view('left',0);view('right',7);
  if(!wide)view('handle',7,false,true);
 }
 team.release();
 return rows;
};

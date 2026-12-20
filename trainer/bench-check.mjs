// Real workbench layout without UI widgets. Run via render-check.cjs --bench.
// The row and parked views use the same camera. Keeping the viewpoint fixed
// makes it possible to measure the cost of the spare cars in a race.
import * as T from 'three';
import {pitScene} from './pit-scene.js';
import {presets} from './pit-parts.js';
import {circuit,laneNumber,laneColor} from './track.js';
import {hall} from './room.js';
import {tunedProfile} from './setup.js';
import {slots} from './drawer.js';
import {configureScene,profiles,pixelScale} from './graphics.js';
import {detailLevel} from './light.js';

window.checkDeskViews=async level=>{
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
 renderer.shadowMap.enabled=profiles[level].shadow>0;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 const scale=pixelScale(profiles[level],1920,1080,1,renderer.capabilities.maxTextureSize);
 const width=1920*scale,height=1080*scale;
 renderer.setDrawingBufferSize(width,height,1);
 const canvas=document.createElement('canvas');
 canvas.style='width:1440px;height:810px';document.body.appendChild(canvas);
 const course=circuit('orsk');
 const entries=slots.map((id,i)=>({
  lane:i,number:laneNumber(i,course),name:'Пилот '+(i+1),data:presets[i%4],
  profile:tunedProfile(id),color:laneColor(i,'orsk')
 }));
 await new Promise((resolve,reject)=>{
  T.DefaultLoadingManager.onLoad=resolve;
  T.DefaultLoadingManager.onError=url=>reject(new Error(url));
  hall(scene,()=>{},course,new T.DataTexture(new Uint8Array(8),8,1,T.RedFormat));
 });
 configureScene(scene,profiles[level],renderer);detailLevel.value=level;
 const results=[];
 let pending,last;
 function measure(id,camera){
  renderer.shadowMap.needsUpdate=true;
  const gl=renderer.getContext(),pixel=new Uint8Array(4);
  // Drain the first (shadow-building) pass before submitting the second.
  // This keeps supersampled software WebGL tests inside the GPU watchdog.
  for(let i=0;i<2;i++){
   renderer.render(scene,camera);
   gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL '+id);
  }
  const {calls,triangles}=renderer.info.render;
  results.push([id,level,width,height,calls,triangles]);
 }
 const pits=pitScene(canvas,{
  scene,renderer,profile:id=>tunedProfile(id),hint:x=>x,tool(){},
  render(camera){
   last=camera;
   if(pending){
    const {id,resolve,reject}=pending;pending=null;
    try{measure(id,camera);resolve()}catch(e){reject(e)}
   }
  }
 });
 for(const id of ['desk','drawer','drive','motor','row']){
  const entry={...entries[0],desk:true};
  if(id==='drawer')entry.tray=true;
  if(id==='drive'){entry.bare=true;entry.task='gear'}
  if(id==='motor'){entry.bare=true;entry.task='rotorSplit';entry.profile=tunedProfile('es24')}
  await new Promise((resolve,reject)=>{
   pending={id,resolve,reject};
   const row=id==='row';
   pits.set(row?entries:[entry],row?null:0,!!entry.task,false,true,course);
  });
 }
 pits.park(entries,course);
 measure('parked',last);
 return results;
};

// node tech-sweep.mjs
// Check ink against the surfaces rendered at both race detail levels.
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {drives} from './drive.js';
import {frameList,frameDrive} from './equipment.js';
import {tunedProfile} from './setup.js';
import {buildModel} from './model.js';
import {finishId,liveryFor,shellNames} from './paint.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

let probes=0,cars=0;
function check(car,under,label){
 const [x,z,y,w,h]=under?car.userData.marks.place:car.userData.marks.hood;
 const group=under?car.getObjectByName('chassis'):car;
 const parts=[];
 group.traverse(m=>{
  if(m.material?.customProgramCacheKey().endsWith(under?'-checked-under':'-checked-shell'))parts.push(m);
 });
 assert.equal(parts.length,1);
 const mesh=parts[0];
 const direction=new Vector3(0,under?1:-1,0).transformDirection(mesh.matrixWorld);
 for(const u of [-.47,-.3,0,.3,.47])for(const v of [-.42,-.2,0,.2,.42]){
  const start=new Vector3(x+w*u,under?-2:80,z+h*v).applyMatrix4(mesh.matrixWorld);
  const hits=new Raycaster(start,direction).intersectObject(mesh,false);
  const ok=hits.some(hit=>{
   const height=mesh.worldToLocal(hit.point.clone()).y;
   return under?hit.faceIndex*3<mesh.userData.frameCount&&Math.abs(height-y)<.003:height>=y;
  });
  assert.ok(ok,label+' '+(under?'frame':'shell')+' '+u+' '+v);probes++;
 }
}

for(const id of Object.keys(drives))for(const [frame] of frameList(id)){
 const profile=tunedProfile(id,null,{frame,drive:frameDrive(id,frame)??'dc'});
 assert.equal(profile.setup.frame,frame);
 assert.deepEqual(profile.kit.issues,[]);
 for(const shape of shellNames(id).keys())for(const rival of [false,true]){
  const paint=finishId(liveryFor(id),shape);
  const car=buildModel(id,paint,false,profile.tyres,rival,profile.setup,{entry:27,number:8,color:'#191919'});
  if(rival)car.setWear(.65);
  car.updateMatrixWorld(true);
  for(const bottom of [false,true])check(car,bottom,[id,frame,shape,rival].join('/'));
  car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
  cars++;
 }
 console.log(id,frame,'OK');
}
console.log(cars,'models,',probes,'surface samples');

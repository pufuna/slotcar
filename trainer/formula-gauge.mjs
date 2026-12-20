// node formula-gauge.mjs > front.csv
// Compare the inspection sheet with the actual Formula mesh on a
// level track. The wear check is independent of the pre-race gauge.
import assert from 'node:assert/strict';
import {Box3,Raycaster,Vector3} from 'three';
import {frameList} from './equipment.js';
import {frontAxle,frontFoot} from './formula-spec.js';
import {buildModel} from './model.js';
import {tunedProfile} from './setup.js';
import {freshClearance,cuts} from './wheel-kit.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
console.log('frame,rear_clearance_mm,front_lower_bound_mm,front_measured_mm,contact_error_mm');
for(const [frame] of frameList('f132'))for(const clearance of [...cuts].sort((a,b)=>a-b)){
 const p=tunedProfile('f132',null,{frame,clearance});
 const car=buildModel('f132','mint',false,null,false,p.setup);
 car.updateMatrixWorld(true);
 const metal=car.getObjectByName('chassis').children.filter(o=>o.userData.frameCount);
 let height=Infinity,error=0;
 for(const side of [-1,1])for(let x=frontAxle.back+.02;x<frontAxle.tip;x+=.2){
  const ray=new Raycaster(new Vector3(x*.001,0,side*frontAxle.post*.001),new Vector3(0,1,0),0,.002);
  const hit=ray.intersectObjects(metal)[0];
  assert.ok(hit);
  height=Math.min(height,1000*hit.distance);
 }
 const limit=frontFoot(freshClearance-clearance);
 assert.ok(height>=.8&&height>=limit-.0001&&height-limit<.025);
 const wheels=car.getObjectByName('front-wheels').children;
 for(const [a,b] of [[0,0],[.3,.3],[1,1],[.3,.55],[.55,.3]]){
  car.setWear({leftLoss:a*clearance,rightLoss:b*clearance});
  for(const turn of [0,.4,.8]){
   car.setWheelTravel(.1*turn,.025*turn);
   car.updateMatrixWorld(true);
   const contact=Math.min(...wheels.map(o=>new Box3().setFromObject(o,true).min.y));
   error=Math.max(error,1000*Math.abs(contact));
  }
 }
 assert.ok(error<.01);
 console.log([frame,clearance,limit.toFixed(5),height.toFixed(5),error.toFixed(5)].join(','));
}

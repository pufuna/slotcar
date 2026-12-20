// node junior-bridge-fit.mjs. Triangle crossing test in the volume
// around the two axle supports, at the smallest tooth counts for each
// cut. Zero candidates means the motor clears the entire bounding box.
// The laminate below this region is checked separately by laminate-fit.
import assert from 'node:assert/strict';
import {laminate} from './fr4.js';
import {frameList} from './equipment.js';
import {buildModel} from './model.js';
import {tunedProfile,choices} from './setup.js';
import {withBareFrame} from './inspection.js';
import {Box3,Vector3,Ray} from 'three';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
function inspect(setup){
 const car=buildModel('junior24','mint',false,null,false,setup);
 car.showChassis(true); car.updateMatrixWorld(true);
 const chassis=car.getObjectByName('chassis'),inv=chassis.matrixWorld.clone().invert();
 const floor=.8+laminate(setup.frame).gauge;
 const box=new Box3(new Vector3(-57,floor+.01,-15.65),new Vector3(-46.6,12.5,15.65));
 const mounts=[],motor=[];
 function triangles(o,list){
  if(!o.geometry)return;
  const {attributes:{position:p},index,drawRange}=o.geometry;
  const mat=inv.clone().multiply(o.matrixWorld);
  const n=Math.min(drawRange.count,index?.count??p.count);
  const at=i=>new Vector3().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(mat);
  for(let i=0;i<n;i+=3){
   const t=[at(i),at(i+1),at(i+2)],b=new Box3().setFromPoints(t);
   if(!b.intersectsBox(box))continue;
   list.push({t,b,n:o.name});
  }
 }
 car.getObjectByName('motor-assembly').traverse(o=>triangles(o,motor));
 withBareFrame(car,()=>{for(const o of chassis.children)if(o.visible)triangles(o,mounts)},'bridge');
 assert.ok(mounts.length);
 function edges(a,b){
  for(let i=0;i<3;i++){
   const q=a[i],d=a[(i+1)%3].clone().sub(q);
   const hit=new Ray(q,d.clone().normalize()).intersectTriangle(...b,false,new Vector3());
   if(hit&&hit.distanceTo(q)<d.length()-1e-6)return hit;
  }
 }
 for(const a of motor)for(const b of mounts)if(a.b.intersectsBox(b.b)){
  const hit=edges(a.t,b.t)||edges(b.t,a.t);
  if(hit)assert.fail(JSON.stringify({setup,hit,part:a.n}));
 }
 car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
 return motor.length;
}
const id='junior24';
console.log('frame,motor,module,angle,pinion,spur,candidate_triangles');
for(const [frame] of frameList(id))for(const drive of ['dc','bldc']){
 const key=drive==='dc'?'can':'unit';
 for(const motor of choices(id,{frame,drive})[key][1]){
  const s={frame,drive,[key]:motor};
  for(const module of choices(id,s).module[1]){
   for(const cut of choices(id,{...s,module}).cut?.[1]??[0]){
    const c=choices(id,{...s,module,cut});
    const pinion=Math.min(...c.pinion[1]),spur=Math.min(...c.spur[1]);
    const p=tunedProfile(id,null,{...s,module,cut,spur,pinion});
    assert.equal(p.setup[key],motor);
    assert.equal(p.setup.frame,frame);
    console.log([frame,motor,module,cut,pinion,spur,inspect(p.setup)].join(','));
   }
  }
 }
}

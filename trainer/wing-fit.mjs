// node wing-fit.mjs > contacts.csv. Triangle edges of the installed drive
// against the visible rigid chassis in chassis mm. Check both directions.
// Exclude the axle, moving wheels and wiring. This detects surface
// crossings, not coplanar contact or a minimum running clearance.
import assert from 'node:assert/strict';
import {bldc,frameList} from './equipment.js';
import {Box3,Ray,Vector3 as V} from 'three';
import {tunedProfile} from './setup.js';
import {buildModel} from './model.js';
import {gearChoices} from './gearing.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const ray=new Ray(),point=new V();
function cross(a,b){
 for(let i=0;i<3;i++){
  ray.origin.copy(a[i]);ray.direction.subVectors(a[(i+1)%3],a[i]);
  if(ray.intersectTriangle(b[0],b[1],b[2],false,point)&&point.distanceToSquared(ray.origin)<=ray.direction.lengthSq())return true;
 }
 return false;
}
function hits(car){
 car.updateMatrixWorld(true);
 const frame=car.getObjectByName('chassis');
 const inv=frame.matrixWorld.clone().invert();
 const plates=[],touch=new Set();
 function tris(mesh,rigid){
  const mat=inv.clone().multiply(mesh.matrixWorld),g=mesh.geometry,p=g.attributes.position;
  if(!g.boundingBox)g.computeBoundingBox();
  const box=g.boundingBox.clone().applyMatrix4(mat);
  const candidates=rigid?[]:plates.filter(t=>t.box.intersectsBox(box));
  if(!rigid&&!candidates.length)return;
  const n=rigid?mesh.userData.frameCount:(g.index||p).count;
  const v=i=>new V().fromBufferAttribute(p,g.index?g.index.getX(i):i).applyMatrix4(mat);
  const bounds=new Box3();
  for(let i=0;i<n;i+=3){
   const ps=[v(i),v(i+1),v(i+2)];
   bounds.setFromPoints(ps);
   if(rigid){
    if(bounds.min.x<-22)plates.push({ps,box:bounds.clone(),color:mesh.material.color.getHexString()});
   }else for(const t of candidates){
    if(!t.box.intersectsBox(bounds))continue;
    if(cross(t.ps,ps)||cross(ps,t.ps)){
     touch.add([mesh.name||mesh.parent.name,mesh.material.color.getHexString(),t.color,...point.toArray().map(x=>x.toFixed(2))].join(':'));return;
    }
   }
  }
 }
 for(const o of frame.children)if(o.userData.frameCount)tris(o,true);
 for(const group of ['motor-assembly','gear-bearing'])frame.getObjectByName(group).traverseVisible(o=>{if(o.isMesh)tris(o,false)});
 return Array.from(touch);
}
const motors=[{drive:'dc',shaft:1.5},{drive:'dc',shaft:2},
 ...bldc.g7.map(([unit])=>({drive:'bldc',unit}))];
let failed=0;
console.log('frame,drive,unit_or_shaft,module,pinion,spur,contacts');
for(const [frame] of frameList('g7'))for(const motor of motors)for(const module of [.35,.3,.4]){
 const cfg={frame,...motor,module};
 const {pinion:[,p],spur:[,s]}=gearChoices('g7',cfg);
 for(const pinion of p)for(const spur of s){
  const {setup}=tunedProfile('g7',null,{...cfg,pinion,spur});
  for(const [key,value] of Object.entries({...cfg,pinion,spur}))assert.equal(setup[key],value,key);
  const m=buildModel('g7','mint',false,'black',false,setup);
  const ws=hits(m);
  if(ws.length)failed++;
  console.log([frame,motor.drive,motor.unit??motor.shaft,module,pinion,spur,ws.join('|')].join(','));
 }
}
assert.equal(failed,0);

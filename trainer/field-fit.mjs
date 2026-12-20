// Default ES sweep uses the largest stock field (M521). --g7 checks
// both G7 can sizes. Bound the mesh in shaft coordinates by a cylinder
// trimmed to the height of the field and the length of the straps.
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {buildModel,liveryFor} from './model.js';
import {tunedProfile,choices} from './setup.js';
import {gearChoices} from './gearing.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

function clearance(car,id,axle){
 car.updateMatrixWorld(true);
 const shaft=car.getObjectByName('motor-assembly'),mm=shaft.userData.mm;
 const rear=car.getObjectByName('rear-axle').getWorldPosition(new Vector3()).multiplyScalar(1000);
 const box=new Box3(),v=new Vector3(),q=new Vector3();
 let radius=0,radial=Infinity,floor=Infinity,relief=0;
 for(const part of shaft.children){
  if(!['field-strap','field-segments','can-cheek','can-window','ferrite'].includes(part.name))continue;
  relief=Math.max(relief,part.userData.relief||0);
  const a=part.geometry.attributes.position,index=part.geometry.index;
  const point=(n,i)=>n.fromBufferAttribute(a,index?index.getX(i):i);
  for(let i=0;i<(index?.count??a.count);i++){
   // C-can cheeks are extruded from one end and translated back by
   // half their length. Bound them in shaft coordinates, not mesh space.
   point(v,i).applyMatrix4(part.matrix);box.expandByPoint(v);
   radius=Math.max(radius,Math.hypot(v.x,v.y));
   v.applyMatrix4(shaft.matrixWorld).multiplyScalar(1000);
   floor=Math.min(floor,v.y);
   point(q,i%3===2?i-2:i+1).applyMatrix4(part.matrixWorld).multiplyScalar(1000).sub(v);
   // All parts are on the same side of the rear axle, so the closest
   // point projected perpendicular to that axle is on a triangle edge.
   v.sub(rear);
   const t=Math.max(0,Math.min(1,-(q.x*v.x+q.y*v.y)/(q.x*q.x+q.y*q.y||1)));
   radial=Math.min(radial,Math.hypot(v.x+t*q.x,v.y+t*q.y)-axle/2);
  }
 }
 const shell=car.getObjectByName(id+'-lexan');
 const matrix=shaft.matrixWorld.clone().invert().multiply(shell.matrixWorld);
 const pos=shell.geometry.attributes.position,idx=shell.geometry.index;
 const points=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(matrix));
 const limit=idx?.count??pos.count;
 // Lower bound on roof clearance. Clip each triangle to the full
 // length of the motor and strips across its cylindrical envelope.
 // Compare the lowest roof point and highest motor point per strip.
 const step=.1/mm;
 let roof=Infinity;
 function clip(poly,key,dir,d){
  const out=[];
  let prev=poly.at(-1);
  for(const p of poly){
   const keep=dir*(p[key]-d)>=0;
   if(keep!==(dir*(prev[key]-d)>=0))out.push(prev.clone().lerp(p,(d-prev[key])/(p[key]-prev[key])));
   if(keep)out.push(p);
   prev=p;
  }
  return out;
 }
 for(let i=0;i<limit;i+=3){
  let poly=[i,i+1,i+2].map(j=>points[idx?idx.getX(j):j]);
  if(poly.every(p=>p.z<box.min.z)||poly.every(p=>p.z>box.max.z)||
   poly.every(p=>p.x<-radius)||poly.every(p=>p.x>radius))continue;
  poly=clip(clip(poly,'z',1,box.min.z),'z',-1,box.max.z);
  const x=poly.map(p=>p.x);
  const left=Math.max(-radius,Math.min(...x)),right=Math.min(radius,Math.max(...x));
  for(let a=left;a<=right;a+=step){
   const b=Math.min(a+step,right);
   const patch=clip(clip(poly,'x',1,a),'x',-1,b);
   const near=Math.max(a,-b,0),top=Math.min(box.max.y,Math.sqrt(Math.max(0,radius**2-near**2)));
   for(const p of patch)roof=Math.min(roof,(p.y-top)*mm);
  }
 }
 assert.ok(Number.isFinite(roof));
 return [relief,radial,floor,roof];
}

const wing=process.argv.includes('--g7');
console.log((wing?'can,':'')+'class,frame,module,pinion,spur,body,relief_mm,axle_clearance_mm,deck_mm,roof_lower_bound_mm');
const failed=[];
for(const id of wing?['g7']:['es24','es32'])for(const frame of choices(id).frame[1])
for(const rotor of wing?['g350','g485']:[undefined]){
 const p=tunedProfile(id,null,{frame,drive:'dc',rotor});
 if(p.setup.frame!==frame||p.setup.drive!=='dc')continue;
 for(const module of choices(id,p.setup).module[1]){
  const opts=gearChoices(id,{...p.setup,module});
  for(const pinion of opts.pinion[1])for(const spur of opts.spur[1]){
   const s=tunedProfile(id,null,{frame,drive:'dc',pinion,spur,module,rotor});
   if(frame==='salon')assert.equal(s.kit.can.group,12);
   else assert.equal(s.kit.field.can,wing?(rotor==='g485'?'M735':'M471I'):'M521');
   assert.deepEqual([s.setup.module,s.setup.pinion,s.setup.spur],[module,pinion,spur]);
   for(const body of [0,1,2]){
    const choice=(body?'s'+body+':':'')+liveryFor(id).id;
    assert.equal(liveryFor(id,choice).shape||0,body);
    const car=buildModel(id,choice,false,null,false,s.setup);
    const [relief,radial,floor,roof]=clearance(car,id,s.wheels.axle);
    const row=[...(wing?[s.kit.field.can]:[]),id,frame,module,pinion,spur,body,...[relief,radial,floor,roof].map(n=>n.toFixed(4))].join(',');
    console.log(row);
    if(!(radial>.15&&floor>.8&&roof>0))failed.push(row);
    car.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});
   }
  }
 }
}
delete globalThis.document;
assert.equal(failed.length,0,failed.slice(0,3).join('\n'));

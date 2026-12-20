// Measure the motor assembly in its own coordinate system, before the
// chassis transform. No substitutions for the M637 are made by this probe.
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {buildModel} from './model.js';
import {tunedProfile,choices} from './setup.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

// Minimum distance of every projected triangle edge from the centreline.
// The central opening of both plates is coaxial with the shaft.
function diameter(mesh){
 const {index,attributes:{position:p}}=mesh.geometry;
 let min=Infinity;
 const a=new Vector3(),d=new Vector3();
 const vertex=(v,i)=>v.fromBufferAttribute(p,index?index.getX(i):i);
 for(let i=0;i<(index?.count??p.count);i++){
  vertex(a,i);
  vertex(d,i%3===2?i-2:i+1).sub(a);
  const t=Math.max(0,Math.min(1,-(a.x*d.x+a.y*d.y)/(d.x**2+d.y**2||1)));
  min=Math.min(min,Math.hypot(a.x+t*d.x,a.y+t*d.y));
 }
 return 2*min;
}
console.log('frame,segments,bearing,bore_mm,od_mm,width_mm,cover_hole_mm,drive_hole_mm,to_pinion_mm,can_height_mm,field_height_mm,field_length_mm');
for(const frame of choices('g7').frame[1])for(const segments of [20,24,28]){
 const rotor=segments===28?'g485':'g350';
 for(const shaft of choices('g7',{rotor}).shaft[1])
 for(const key of choices('g7',{rotor,shaft}).coverSeat[1]){
  const p=tunedProfile('g7',null,{frame,rotor,segments,shaft,coverSeat:key,driveSeat:key});
  const car=buildModel('g7',undefined,false,null,false,p.setup);
  const motor=car.getObjectByName('motor-assembly'),mm=car.scale.y*1000;
  // Detach before taking axial dimensions. The installed angle must
  // not add the tooth radius to the thickness of the pinion.
  motor.removeFromParent();motor.position.set(0,0,0);motor.rotation.set(0,0,0);
  motor.updateMatrixWorld(true);
  const get=name=>motor.getObjectByName(name);
  const bounds=b=>new Box3().setFromObject(b,true);
  const drive=get('drive-bearing'),b=drive.userData;
  const gap=(bounds(get('drive-pinion')).min.z-bounds(drive).max.z)*mm;
  assert.equal(b.key,key);
  assert.equal(get('cover-bearing').userData.key,key);
  assert.equal(p.setup.frame,frame);
  assert.equal(p.kit.field.count,segments);
  const c=diameter(get('brush-plate'))*mm,d=diameter(get('drive-plate'))*mm;
  assert.ok(Math.min(c,d)>b.od&&gap>0);
  const can=bounds(get('field-strap')).getSize(new Vector3()).multiplyScalar(mm);
  const field=bounds(get('field-segments')).getSize(new Vector3()).multiplyScalar(mm);
  assert.ok(Math.abs(field.z-p.kit.field.length)<.001);
  console.log([frame,segments,key,b.bore,b.od,b.width,...[c,d,gap,can.y,field.y,field.z].map(x=>x.toFixed(3))].join(','));
  for(const group of [motor,car])group.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});
 }
}
delete globalThis.document;

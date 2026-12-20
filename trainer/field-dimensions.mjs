// Compare the dimensions of the actual display mesh to the catalogue
// blanks. A blank is not the final ground shape or the measured air gap.
import assert from 'node:assert/strict';
import {buildModel} from './model.js';
import {tunedProfile,choices} from './setup.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const mm=n=>n.toFixed(4);
console.log('class,rotor,diameter_mm,parts,field,can,gap_mm,vertex_gap_mm,surface_gap_mm,nominal_length_mm,mesh_length_mm,nominal_height_mm,mesh_height_mm,strap_height_mm,strap_outer_width_mm');
for(const id of process.argv.includes('--g7')?['g7']:['es24','es32'])for(const rotor of choices(id).rotor[1]){
 const options=choices(id,{rotor});
 for(const segments of options.segments[1])for(const airGap of options.airGap[1]){
  const p=tunedProfile(id,null,{rotor,segments,airGap}),f=p.kit.field,arm=p.kit.armature;
  assert.equal(p.setup.rotor,rotor);
  assert.equal(f.count,segments);
  assert.equal(p.setup.airGap,airGap);
  const car=buildModel(id,undefined,false,null,false,p.setup);
  const unit=car.scale.y*1000;
  const motor=car.getObjectByName('motor-assembly');
  function measure(name){
   const parts=motor.children.filter(o=>o.name===name);
   assert.equal(parts.length,2);
   let r=Infinity,edge=Infinity,x=0,lo=Infinity,hi=-Infinity,z=0;
   for(const part of parts){
    const a=part.geometry.attributes.position;
    // Each magnet is entirely on one side of the axis. The distance
    // of a projected triangle from that axis is achieved on an edge.
    const index=part.geometry.index,limit=index?.count??a.count;
    for(let j=0;j<limit;j++){
     const next=j%3===2?j-2:j+1;
     const i=index?index.getX(j):j,k=index?index.getX(next):next;
     const ax=a.getX(i),ay=a.getY(i),dx=a.getX(k)-ax,dy=a.getY(k)-ay;
     const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
     edge=Math.min(edge,Math.hypot(ax+t*dx,ay+t*dy)*unit);
    }
    for(let i=0;i<a.count;i++){
     const px=a.getX(i)*unit,py=a.getY(i)*unit;
     r=Math.min(r,Math.hypot(px,py));
     x=Math.max(x,Math.abs(px));z=Math.max(z,Math.abs(a.getZ(i))*unit);
     lo=Math.min(lo,py);hi=Math.max(hi,py);
    }
   }
   return {r,edge,width:2*x,height:hi-lo,length:2*z};
  }
  const pole=measure('field-segments'),strap=measure('field-strap');
  const gap=pole.r-arm.diameter/2;
  const surface=pole.edge-arm.diameter/2;
  assert.ok(surface>0&&surface<=gap+1e-8);
  assert.ok(Math.abs(gap-airGap)<.001&&Math.abs(surface-airGap)<.001);
  assert.ok(Math.abs(pole.length-f.length)<.001&&Math.abs(pole.height-f.height)<.001);
  assert.ok(strap.height>=pole.height-.001);
  console.log([id,arm.name,mm(arm.diameter),segments,f.code,f.can,...[airGap,gap,surface,f.length,pole.length,
   f.height,pole.height,strap.height,strap.width].map(mm)].join(','));
  car.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});
 }
}
delete globalThis.document;

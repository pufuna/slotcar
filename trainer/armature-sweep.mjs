// node armature-sweep.mjs — inspect all specified windings at both
// timing limits (catalogue advance for the three X-12 versions).
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {armatureCopper} from './armature-copper.js';
import {buildModel} from './model.js';

const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
let total=0,radial=Infinity,axial=Infinity,shaft=Infinity;
for(const id of ['es24','es32','f132','g7','prod24']){
 const x12=id==='prod24';
 let count=0;
 for(const rotor of x12?['ps','box','hand']:choices(id).rotor[1]){
  const setup=x12?{arm12:rotor}:{rotor};
  const base=tunedProfile(id,null,setup);
  const model=buildModel(id,'mint',false,'black',false,base.setup);
  const mm=model.getObjectByName('motor-assembly').userData.mm;
  const blank=model.getObjectByName('winding').userData.blank;
  const options=choices(id,setup);
  const timings=x12?[base.setup.timing]:[Math.min(...options.timing[1]),Math.max(...options.timing[1])];
  const bore=x12?1:Math.max(...options.shaft[1])/2;
  for(const motor of x12?['stock']:options.motor[1]){
   if(['torque','rpm'].includes(motor))continue;
   const {kit}=tunedProfile(id,null,{...setup,motor});
   const spec=kit.coil??kit.can;
   const coil={wire:spec.wire/mm,turns:spec.turns};
   for(const degrees of new Set(timings)){
    const {coils,leads,turns}=armatureCopper({...blank,coil,phase:degrees*Math.PI/180});
    const label=[id,rotor,motor,degrees].join(' ');
    assert.equal(turns,spec.turns,label);
    // All three poles have the same envelope. Test all six leads
    // because advancing the commutator changes the length of each run.
    for(const g of [coils[0],...leads]){
     const p=g.attributes.position;
     for(let i=0;i<p.count;i++){
      const r=Math.hypot(p.getX(i),p.getY(i))*mm;
      radial=Math.min(radial,blank.radius*mm-r);
      shaft=Math.min(shaft,r-bore);
      if(g===coils[0])axial=Math.min(axial,(p.getZ(i)-blank.z-1.108)*mm);
     }
    }
    assert.ok(radial>0&&shaft>0&&axial>0,label);
    count++;total++;
   }
  }
 }
 console.log(id,count);
}
console.log({total,radial,axial,shaft});

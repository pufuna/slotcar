// Differential test of the simulated heat source. One isolated step from
// 22 C for each condition. No track forces, warm-up, or tire wear.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {choices,tunedProfile} from './setup.js';
import {circuit} from './track.js';
import {bench} from './bench.js';
const course=circuit('orsk');
function rate(p,rpm,load){
 const s=new Session(0,p,course);
 // rollout = mm travelled per revolution of the motor at nominal radius.
 s.v=s.wheelSpeed=rpm*p.rollout/60000;
 const start=s.motorTemp;
 s.thermal(load);
 return (s.motorTemp-start)/dt;
}
const isolate=process.argv.includes('--iron');
console.log('class,rotor,parts,ohms20,stationary_half,stationary_full,rotation_no_current,rotation_half,half_minus_rotation,braking_half,bench_temp_c,hot_3m_ms,hot_braking_m');
for(const id of ['es24','es32','g7','f132']){
 for(const rotor of choices(id).rotor[1]){
  const list=choices(id,{rotor}).segments?.[1]??[2];
  const base=tunedProfile(id,null,{rotor});
  let reference;
  for(const segments of list){
   const p=tunedProfile(id,null,{rotor,segments});
   assert.equal(p.setup.rotor,rotor);
   assert.equal(p.kit.segments,segments);
   assert.equal(p.rollout,base.rollout);
   assert.deepEqual(p.kit.coil,base.kit.coil);
   // Experimental control only. Keep the game and its catalogue intact.
   const f=p.kit.field;
   if(isolate&&f)p.kit.field={...f,ironLoss:(f.ironLoss??1)*f.loss,loss:1};
   const zero=rate(p,0,0),half=rate(p,0,.5),full=rate(p,0,1);
   const free=rate(p,60000,0),load=rate(p,60000,.5),brake=rate(p,60000,-.5);
   assert.equal(zero,0);
   assert.ok(half>0&&free>0&&Math.abs(full-4*half)<1e-10);
   assert.ok(Math.abs(load-brake)<1e-10&&Math.abs(load-free-half)<1e-10);
   reference??=half;
   if(isolate)assert.ok(Math.abs(half-reference)<1e-10);
   const hot=bench(p,course,true);
   const cells=[p.kit.coil.ohms20,half,full,free,load,load-free,brake,hot.temperature,hot.sprint*1000,hot.braking];
   assert.ok(cells.every(Number.isFinite));
   console.log([id,p.kit.armature.name,segments,...cells.map(n=>n.toFixed(7))].join(','));
  }
 }
}

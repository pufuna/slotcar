import {choices,tunedProfile} from './setup.js';
import {bench,straightForecast} from './bench.js';
import {circuit,venues,laneIndex} from './track.js';
import assert from 'node:assert/strict';
// Run from trainer with node motor-comparison.mjs > comparison.csv.
// Do not compare unlike rollouts. Include the frame and assembled mass
// when crossing between brushed and brushless installations.
console.log(['class','frame','rotor','segments','advance_deg','unit','Kv','poles','pinion','spur',
 'rollout_mm','mass_g','idle_rpm','3m_ms','hot_3m_ms','braking_m','heated_C',...venues.map(v=>v.id+'_kmh')].join(','));
const courses=venues.map(v=>circuit(v.id));
for(const id of process.argv.includes('--g7')?['g7']:['es24','es32']){
 const base=tunedProfile(id);
 function check(config){
  const p=tunedProfile(id,null,config),s=p.setup;
  for(const [key,value] of Object.entries(config))assert.equal(s[key],value);
  assert.equal(p.rollout,base.rollout);
  for(const key of ['pinion','spur','rim','clearance'])assert.equal(s[key],base.setup[key]);
  const a=bench(p,courses[0]),b=bench(p,courses[0],true);
  const x=courses.map(c=>straightForecast(p,c,laneIndex(4,c)).speed);
  const row=[id,s.frame,p.kit.armature?.name,s.segments,s.timing,s.unit,p.kit.bell?.kv,p.kit.bell?.poles,
   s.pinion,s.spur,p.rollout,p.weight,p.kit.noLoad,1000*a.sprint,1000*b.sprint,a.braking,b.temperature,...x];
  assert.ok(x.every(v=>v>0)&&a.sprint>0&&b.sprint>0&&a.braking>0);
  assert.ok(row.every(n=>typeof n!=='number'||Number.isFinite(n)));
  console.log(row.map(n=>typeof n==='number'?+n.toFixed(4):n).join(','));
 }
 for(const rotor of choices(id).rotor[1]){
  const o=choices(id,{rotor});
  for(const segments of o.segments[1])for(const timing of o.timing[1])check({drive:'dc',rotor,segments,timing});
 }
 const frame=id==='g7'?'wide':'dubick';
 for(const unit of choices(id,{drive:'bldc',frame}).unit[1]){
  check({drive:'bldc',frame,unit});
 }
}

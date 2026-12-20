// node field-sweep.mjs > field.csv
// node field-sweep.mjs --formula > formula.csv
// Use the stock gearing, winding, tyres and brakes throughout.
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {bench} from './bench.js';
import {circuit} from './track.js';
import {packCar,readCar} from './grid.js';

const course=circuit('ufa');
console.log('class,blank,diameter_mm,kit,segments,length_mm,timing_deg,gap_mm,idle_rpm,cold_3m_s,cold_ms,cold_stop_m,warm_C,warm_3m_s,warm_ms,warm_stop_m');
for(const id of process.argv.includes('--formula')?['f132']:['es24','es32']){
 for(const rotor of choices(id).rotor[1]){
  const opts=choices(id,{rotor});
  const sorted=key=>[...opts[key][1]].sort((a,b)=>a-b);
  for(const segments of opts.segments?sorted('segments'):[2])for(const timing of sorted('timing'))for(const airGap of sorted('airGap')){
   const p=tunedProfile(id,null,{rotor,segments,timing,airGap});
   const {field,armature,noLoad}=p.kit;
   const peer=readCar({model:id,format:'club',limit:'dc'},packCar(p,'mint')).profile;
   assert.deepEqual(peer.setup,p.setup);
   assert.deepEqual(peer.kit.field,field);
   const cold=bench(p,course),hot=bench(peer,course,true);
   for(const run of [cold,hot]){
    assert.ok(run.curve.every(v=>Number.isFinite(v)&&v>=0));
    assert.ok(run.sprint>0&&run.braking>0&&run.peak>0);
   }
   assert.ok(hot.temperature>cold.temperature);
   const row=[id,armature.name,armature.diameter,field?(field.code??'club'):'solid',segments,field?.length??'',timing,airGap,noLoad,
    cold.sprint,cold.peak,cold.braking,hot.temperature,hot.sprint,hot.peak,hot.braking];
   console.log(row.map(v=>typeof v==='number'?+v.toFixed(5):v).join(','));
  }
 }
}

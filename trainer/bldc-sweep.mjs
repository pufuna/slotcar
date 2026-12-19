// node bldc-sweep.mjs > brushless.csv
// Same gearing, throttle and brake per class, with a round trip through a club room.
import assert from 'node:assert/strict';
import {bldc} from './equipment.js';
import {tunedProfile} from './setup.js';
import {bench} from './bench.js';
import {circuit} from './track.js';
import {packCar,readCar} from './grid.js';
import {liveryFor} from './paint.js';

const course=circuit('ufa');
console.log('class,motor,kv,poles,weight_g,idle_rpm,cold_3m_s,cold_ms,cold_stop_m,warm_C,warm_3m_s,warm_ms,warm_stop_m');
for(const [id,motors] of Object.entries(bldc))for(const [unit] of motors){
 const car=measuredKv=>tunedProfile(id,null,{drive:'bldc',unit,measuredKv});
 const sample=car().kit.bell;
 for(const kv of sample.spec.custom?[8000,16000,17750,26000]:[sample.kv]){
  const p=car(kv);
  const peer=readCar({model:id,format:'club',limit:'bldc'},packCar(p,liveryFor(id).id)).profile;
  assert.equal(p.setup.unit,unit);assert.equal(p.kit.bell.kv,kv);
  assert.deepEqual(peer.setup,p.setup);assert.deepEqual(peer.kit.bell,p.kit.bell);
  const cold=bench(p,course),hot=bench(peer,course,true);
  for(const test of [cold,hot]){
   assert.ok(test.curve.every(v=>Number.isFinite(v)&&v>=0));
   assert.ok(test.sprint>0&&test.braking>0&&test.peak>0);
  }
  assert.ok(hot.temperature>cold.temperature);
  const row=[id,unit,kv,p.kit.poles,p.weight,p.kit.noLoad,cold.sprint,cold.peak,cold.braking,
   hot.temperature,hot.sprint,hot.peak,hot.braking];
  console.log(row.map(v=>typeof v==='number'?+v.toFixed(5):v).join(','));
 }
}

// Run from trainer with node salon-sweep.mjs > salon.csv
// One driver, fresh tyres and a clean track per build. Use the same
// 7/38 gearing in every session to isolate the arm and can changes.
import assert from 'node:assert/strict';
import {bench} from './bench.js';
import {packCar,readCar} from './grid.js';
import {driver} from './racing.js';
import {choices,tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';

const model='es32',frame='salon',opts={model,format:'ru',limit:'dc'};
const data=[];
const catalogue=choices(model,{frame});
for(const can of catalogue.can[1])for(const arm12 of catalogue.arm12[1]){
 const options={frame,can,arm12};
 for(const timing of choices(model,options).timing[1]){
  const p=tunedProfile(model,null,{...options,timing});
  const peer=readCar(opts,packCar(p,'mint')).profile;
  assert.deepEqual(peer,p);
  assert.deepEqual([p.setup.pinion,p.setup.spur],[7,38]);
  const cold=bench(p,circuit('orsk')),hot=bench(peer,circuit('orsk'),true);
  data.push({p,cold,hot});
 }
}
assert.equal(data.length,33);
console.log('track,lane,can,arm,timing,mass_g,idle_rpm,cold_3m_ms,cold_stop_m,hot_c,hot_3m_ms,hot_stop_m,lap2_s,peak_mps,offs');
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id);
 for(let i=0;i<course.lanes;i++)for(const {p,cold,hot} of data){
  const s=new Session(i,p,course),trigger=driver(s,2,()=>.999);
  let peak=0;
  for(let n=0;n<14400&&s.laps.length<2;n++){
   s.tick(trigger(n),.55);
   peak=Math.max(peak,s.v);
  }
  assert.equal(s.laps.length,2,id+'/'+i+'/'+p.setupKey);
  const values=[p.weight,p.kit.noLoad,cold.sprint*1000,cold.braking,hot.temperature,
   hot.sprint*1000,hot.braking,s.laps[1].time,peak];
  assert.ok(values.every(x=>Number.isFinite(x)&&x>0));
  const {can,arm12,timing}=p.setup;
  console.log([id,laneNumber(i,id),can,arm12,timing,...values.map(x=>+x.toFixed(5)),s.offs].join(','));
 }
}

// Run from trainer with: node zhb-sweep.mjs OUTPUT_DIRECTORY
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {bench} from './bench.js';
import {packCar,readCar} from './grid.js';
import {driver} from './racing.js';
import {choices,tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {circuit,laneIndex} from './track.js';
import {zhbArms} from './zhb.js';

const out=process.argv[2];
assert.ok(out,'Specify the output directory');
const id='es32',reference=circuit('orsk');
const dyno=['rotor,arm,turns,nominal_awg,wire_estimated,timing_deg,radial_gap_mm,ohms_section_20C,no_load_rpm,cold_3m_s,cold_peak_m_s,cold_stop_m,warm_C,warm_3m_s,warm_peak_m_s,warm_stop_m'];
const races=['course,lane,rotor,timing_deg,first_s,second_s,peak_m_s,deslots,temperature_C,clearance_mm'];
const round=x=>Number(x.toFixed(5));
for(const rotor of ['h240','h300',...zhbArms.map(a=>a.key)]){
 const stock=tunedProfile(id,null,{rotor});
 const options=choices(id,{rotor});
 const range=k=>stock.kit.armature.zhb?[...options[k][1]].sort((a,b)=>a-b):[stock.setup[k]];
 for(const timing of range('timing'))for(const airGap of range('airGap')){
  const car=tunedProfile(id,null,{rotor,timing,airGap});
  const peer=readCar({model:id,format:'ru',limit:'dc'},packCar(car,'mint')).profile;
  assert.deepEqual(peer,car);
  const a=bench(car,reference),b=bench(peer,reference,true);
  const {armature,coil,noLoad}=car.kit;
  assert.ok(b.temperature>a.temperature&&b.sprint>a.sprint);
  const readings=[coil.ohms20,noLoad,a.sprint,a.peak,a.braking,b.temperature,b.sprint,b.peak,b.braking];
  assert.ok(readings.every(x=>Number.isFinite(x)&&x>0));
  dyno.push([rotor,armature.name,coil.turns,coil.gauge,!!coil.estimatedGauge,timing,airGap,...readings.map(round)].join(','));
 }
 // Replay the deterministic expert with unmodified factory gearing.
 // The controller sees the chosen configuration, including its braking.
 for(const track of ['orsk','ufa','kuznetsk','umelets','anaconda']){
  const course=circuit(track);
  for(let lane=1;lane<=course.lanes;lane++){
   const q=new Session(laneIndex(lane,course),stock,course);
   const gas=driver(q,2,()=>.999);
   let peak=0;
   for(let i=0;q.laps.length<2&&i<14400;i++){
    q.tick(gas(i),.55);
    peak=Math.max(peak,q.v);
   }
   assert.equal(q.laps.length,2,track+' '+lane+' '+rotor);
   const result=[...q.laps.map(l=>l.time),peak,q.offs,q.motorTemp,q.tyres.clearance];
   assert.ok(result.every(Number.isFinite));
   races.push([track,lane,rotor,stock.setup.timing,...result.map(round)].join(','));
  }
 }
}
mkdirSync(out,{recursive:true});
for(const [file,rows] of [['dyno',dyno],['laps',races]]){
 writeFileSync(join(out,file+'.csv'),rows.join('\n')+'\n');
 console.log(file,rows.length-1);
}

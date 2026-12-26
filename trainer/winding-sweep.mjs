// node winding-sweep.mjs > results.csv
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {circuit} from './track.js';
import {readCar,packCar} from './grid.js';
import {bench} from './bench.js';

const course=circuit('ufa');
console.log('class,blank,turns,awg,shaft_mm,timing,ohm_pole_20c,weight_g,idle_rpm,cold_3m_s,cold_ms,cold_stop_m,warm_C,warm_3m_s,warm_ms,warm_stop_m');
const classes=['es24','es32','f132'];
if(process.argv.includes('--g7'))classes.push('g7');
for(const id of classes){
 for(const rotor of choices(id).rotor[1]){
  const opts=choices(id,{rotor});
  // The legacy SC54 profiles have no physical coil. Their indices must
  // stay fixed even when a new winding is appended or a rotor is locked.
  for(const motor of opts.motor[1]){
   if(motor==='torque'||motor==='rpm')continue;
   for(const shaft of opts.shaft[1])for(const timing of opts.timing[1]){
    const p=tunedProfile(id,null,{rotor,motor,shaft,timing});
    const {armature,coil,noLoad}=p.kit;
    assert.ok(coil&&p.setup.motor===motor&&p.setup.rotor===rotor,[id,rotor,motor].join(' '));
    const peer=readCar({model:id,format:'club',limit:'dc'},packCar(p,'mint')).profile;
    assert.deepEqual(peer.setup,p.setup);
    assert.deepEqual(peer.kit.coil,coil);
    const cold=bench(p,course),hot=bench(peer,course,true);
    for(const run of [cold,hot]){
     assert.ok(run.curve.every(v=>Number.isFinite(v)&&v>=0));
     assert.ok(run.sprint>0&&run.braking>0&&run.peak>0);
    }
    assert.ok(hot.temperature>cold.temperature);
    const row=[id,armature.name,coil.turns,coil.gauge,shaft,timing,coil.ohms20,p.weight,noLoad,cold.sprint,
     cold.peak,cold.braking,hot.temperature,hot.sprint,hot.peak,hot.braking];
    console.log(row.map(v=>typeof v==='number'?+v.toFixed(5):v).join(','));
   }
  }
 }
}

// node production-kit-sweep.mjs > production-kit.csv
// node production-kit-sweep.mjs --laps > production-laps.csv
import assert from 'node:assert/strict';
import {tunedProfile} from './setup.js';
import {impact,intact} from './damage.js';
import {frameList,frameDrive} from './equipment.js';
import {aeolosConversion} from './frame-family.js';
import {braceSizes,nineGauges,nineKv} from './production-kit.js';
import {bench} from './bench.js';
import {Session} from './simulation.js';
import {packCar,readCar} from './grid.js';
import {driver} from './racing.js';
import {circuit,venues,laneNumber} from './track.js';
const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(v=>typeof v==='number'?+v.toFixed(5):v).join(','));
console.log('model,frame,drive,brace_mm,awg,strands,kv,mass_g,guide_pct,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots':'copper_mm2,resistance_ratio,temp_60s_C,cold_3m_s,warm_3m_s,rear_damage_pct'));
for(const id of ['prod24','prod32'])for(const [frame] of frameList(id))
for(const drive of aeolosConversion(id,frame)?['dc','bldc']:[frameDrive(id,frame)??'dc']){
 const dc=drive==='dc',opts={model:id,format:'ru',limit:drive};
 for(const brace of braceSizes)for(const wire9 of dc?[undefined]:nineGauges)
 for(const measuredKv of dc||laps?[undefined]:nineKv){
  const p=tunedProfile(id,null,{frame,drive,brace,wire9,measuredKv});
  assert.equal(p.setup.frame,frame);
  assert.equal(p.setup.drive,drive);
  const peer=readCar(opts,packCar(p,'mint')).profile;
  assert.deepEqual(p,peer);
  const coil=p.kit.bell?.spec.nine;
  const row=[id,frame,drive,brace,wire9,coil?.strands,p.kit.kv,p.weight,p.guideShare*100];
  if(laps){
   for(const venue of venues){
    const c=circuit(venue.id);
    for(let i=0;i<c.lanes;i++){
     const session=new Session(i,p,c),go=driver(session,2,()=>.999);
     let peak=0;
     for(let step=0;step<14400&&session.laps.length<2;step++){
      session.tick(go(step),.55);peak=Math.max(peak,session.v);
     }
     assert.equal(session.laps.length,2);
     assert.ok(peak>0&&Number.isFinite(peak));
     line([...row,venue.id,laneNumber(i,c.id),session.laps[1].time,peak,session.offs]);
    }
   }
  }else{
   const c=circuit('ufa'),cold=bench(p,c),hot=bench(peer,c,true);
   const target={car:p,damage:intact()};
   impact(target,6,-1);
   assert.ok(hot.temperature>cold.temperature&&cold.sprint>0&&hot.sprint>0);
   line([...row,coil?.area,coil?.loss,hot.temperature,cold.sprint,hot.sprint,100*target.damage.axle]);
  }
 }
}

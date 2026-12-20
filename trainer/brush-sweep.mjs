// node brush-sweep.mjs [--laps]
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {bench} from './bench.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {frameList,frameDrive,usesFalcon} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('class,frame,can,spring,turns,carbon,preload_pct,lead,pressure,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots,carbon_wear,collector_wear':
 'wear,after_100ms_mps,first3m_s,peak_mps,brake_from_8mps_m,temp_after_60_cycles_c'));
function driveLaps(p,row){
 for(const venue of venues){
  const c=circuit(venue.id);
  for(let i=0;i<c.lanes;i++){
   const s=new Session(i,p,c),go=driver(s,2,()=>.999);
   let peak=0;
   for(let j=0;j<14400&&s.laps.length<2;j++){
    s.tick(go(j),.55);
    peak=Math.max(peak,s.v);
    assert.ok(s.leftLoad>=0&&s.rightLoad>=0&&s.guideLoad>=0);
   }
   assert.equal(s.laps.length,2);
   assert.ok(peak>0&&Number.isFinite(peak));
   line([...row,venue.id,laneNumber(i,c.id),s.laps[1].time,peak,s.offs,s.mechanics.carbon,s.mechanics.collector]);
  }
 }
}
for(const id of ['prod24','prod32','es24','es32','f132']){
 const room={model:id,format:'ru',limit:'dc'};
 for(const [frame] of frameList(id)){
  if(frameDrive(id,frame)==='bldc'||usesFalcon(id,frame))continue;
  for(const can of choices(id,{frame}).can?.[1]??[undefined]){
   const base={frame,can,drive:'dc'};
   const cat=choices(id,base);
   for(const spring of cat.spring[1])for(const carbon of cat.carbon[1]){
    for(const preload of cat.preload[1])for(const shunts of cat.shunts[1]){
     const p=tunedProfile(id,null,{...base,spring,carbon,preload,shunts});
     const b=p.kit.brushes;
     const row=[id,frame,can,spring,b.turns,carbon,preload,shunts,b.pressure];
     assert.deepEqual(readCar(room,packCar(p,'mint')).profile,p);
     if(laps){
      // Three complete setups per spring. Run both preload extremes,
      // use the stock grade for the nominal test and compare all leads.
      const k=cat.preload[1].indexOf(preload);
      if(cat.shunts[1][k]===shunts&&cat.carbon[1][k%cat.carbon[1].length]===carbon)driveLaps(p,row);
     }else for(const wear of [0,.7]){
      const r=bench(p,circuit(),true,wear);
      const data=[r.launch,r.sprint,r.peak,r.braking,r.temperature];
      assert.ok(data.every(n=>n>0&&Number.isFinite(n)));
      line([...row,wear,...data]);
     }
    }
   }
  }
 }
}

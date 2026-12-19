// node rotor-sweep.mjs [--laps]
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {bench} from './bench.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {frameList,frameDrive} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('frame,can,arm,timing,profile,rpm,coil_ohms_at20,mass_g,guide_g,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots,left_loss_mm,right_loss_mm':
 'after_100ms_mps,first3m_s,peak_mps,brake_from_8mps_m,temp_after_60_cycles_c'));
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
   line([...row,venue.id,laneNumber(i,c.id),s.laps[1].time,peak,s.offs,s.tyres.leftLoss,s.tyres.rightLoss]);
  }
 }
}
const id='prod24',room={model:id,format:'ru',limit:'dc'};
for(const [frame] of frameList(id)){
 if(frameDrive(id,frame)!=='dc')continue;
 for(const can of choices(id).can[1]){
  const base={frame,can};
  for(const arm12 of choices(id,base).arm12?.[1]??[undefined]){
   const cat=choices(id,{...base,arm12});
   for(const timing of cat.timing?.[1]??[undefined])for(const motor of cat.motor?.[1]??[undefined]){
    const p=tunedProfile(id,null,{...base,arm12,timing,motor});
    assert.deepEqual(readCar(room,packCar(p,'mint')).profile,p);
    const m=p.kit.can;
    const row=[frame,can,arm12??'S16D',m.timing,motor??'fixed',p.kit.noLoad,m.ohms20,p.weight,p.balance.guide];
    if(laps)driveLaps(p,row);
    else{
     const r=bench(p,circuit(),true);
     const data=[r.launch,r.sprint,r.peak,r.braking,r.temperature];
     assert.ok(data.every(n=>n>0&&Number.isFinite(n)));
     line([...row,...data]);
    }
   }
  }
 }
}

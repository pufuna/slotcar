// node ballast-sweep.mjs [--laps]
import assert from 'node:assert/strict';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {frameList} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(5):n).join(','));
console.log('model,frame,drive,position,grams,total_g,guide_g,axle_g,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots':'base_mm,from_axle_mm,pitch_height_mm,guide_drive_pct,guide_brake_pct,slide,spin_mps'));
const course=circuit('ufa');
function corner(p,accelerate){
 const s=new Session(3,p,course);
 // Virtual R400, same 3 m/s entry, neither grade nor lane deposits.
 s.track={...s.track,pose:()=>({k:2.5,slope:0})};
 s.contact.sample=()=>1;s.contact.deposit=()=>{};
 s.started=true;s.s=0;s.v=s.wheelSpeed=3;
 for(let i=0;i<Math.round(.05/dt);i++)s.tick(accelerate?.65:0,.55);
 assert.equal(s.offs,0);
 return s;
}
for(const id of ['prod24','prod32','es24','es32','f132'])for(const [frame] of frameList(id)){
 for(const drive of id==='prod32'?['dc','bldc']:[undefined]){
  const opts={model:id,format:'club',limit:'any'};
  for(const ballast of laps?[6]:[0,1,2,3,4,5,6])for(const position of ballast?['front','middle','rear']:['middle']){
   const p=tunedProfile(id,null,{frame,drive,position,ballast});
   assert.deepEqual(p,readCar(opts,packCar(p,'mint')).profile);
   const b=p.kit.lead;
   const row=[id,frame,p.setup.drive,ballast?position:'none',ballast,p.weight,p.weight*p.guideShare,p.weight*(1-p.guideShare)];
   if(laps){
    for(const venue of venues){
     const c=circuit(venue.id);
     for(let i=0;i<c.lanes;i++){
      const s=new Session(i,p,c),go=driver(s,2,()=>.999);
      let peak=0;
      for(let j=0;j<14400&&s.laps.length<2;j++){s.tick(go(j),.55);peak=Math.max(peak,s.v)}
      assert.equal(s.laps.length,2);
      assert.ok(peak>0&&Number.isFinite(peak));
      line([...row,venue.id,laneNumber(i,c.id),s.laps[1].time,peak,s.offs]);
     }
    }
   }else{
    const gas=corner(p,true),brake=corner(p,false);
    assert.ok(gas.guideLoad<p.guideShare&&brake.guideLoad>p.guideShare);
    line([...row,gas.wheelbase*1000,b?.fromAxle,p.pitchHeight,gas.guideLoad*100,brake.guideLoad*100,gas.slide,gas.spin]);
   }
  }
 }
}

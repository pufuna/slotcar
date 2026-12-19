// node balance-sweep.mjs [--laps]
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {frameList} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('model,frame,drive,position,total_g,lead_L_g,lead_R_g,guide_g,left_g,right_g,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots,left_loss_mm,right_loss_mm':
 'left_turn_outside_pct,right_turn_outside_pct,left_turn_grip,right_turn_grip,left_turn_slide,right_turn_slide'));
function corner(p,k){
 // Flat virtual R400, same 3 m/s entry, 50 ms throttle, no prior film.
 const s=new Session(3,p);
 s.track={...s.track,pose:()=>({k,slope:0})};
 s.contact.sample=()=>1;s.contact.deposit=()=>{};
 s.started=true;s.s=0;s.v=s.wheelSpeed=3;
 for(let i=0;i<Math.round(.05/dt);i++)s.tick(.75,.55);
 assert.equal(s.offs,0);
 assert.ok(Math.abs(s.leftLoad+s.rightLoad+s.guideLoad-1)<1e-10);
 assert.ok((s.leftLoad-s.rightLoad)*k>0);
 return s;
}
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
for(const id of ['prod24','prod32','es24','es32','f132'])for(const [frame] of frameList(id)){
 for(const drive of id==='prod32'?['dc','bldc']:[undefined]){
  const opts={model:id,format:'club',limit:'any'};
  for(const ballast of laps?[3]:[0,1,2,3,4,5,6]){
   for(const position of ballast&&!laps?['front','middle','rear']:['middle']){
    for(const bias of laps?[1.5,0,-1.5]:choices(id,{ballast}).bias[1]){
     const p=tunedProfile(id,null,{frame,drive,position,ballast,bias});
     assert.deepEqual(p,readCar(opts,packCar(p,'mint')).profile);
     const {guide,left,right}=p.balance,b=p.kit.lead;
     const row=[id,frame,p.setup.drive,ballast?position:'none',p.weight,b?.left??0,b?.right??0,guide,left,right];
     if(laps)driveLaps(p,row);
     else{
      const a=corner(p,-2.5),c=corner(p,2.5);
      line([...row,100*a.rightLoad,100*c.leftLoad,a.gripFactor,c.gripFactor,a.slide,c.slide]);
     }
    }
   }
  }
 }
}

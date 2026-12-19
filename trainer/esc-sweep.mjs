// node esc-sweep.mjs [--laps]
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {bench} from './bench.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {frameList,bldc} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('model,frame,motor,magnets,kv,board,firmware,auto_brake,mass_g,guide_g,'+(laps?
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
for(const id of ['prod24','prod32','es24','es32','f132'])for(const [frame] of frameList(id)){

 const room={model:id,format:'club',limit:'bldc'};
 for(const [unit] of bldc[id]){
  const base=tunedProfile(id,null,{frame,drive:'bldc',unit});
  if(base.setup.frame!==frame)continue;
  const cat=choices(id,base.setup);
  if(laps&&unit!==bldc[id][0][0])continue;
  for(const board of cat.board[1].slice(1)){
   const cfg={...base.setup,board};
   const options=choices(id,cfg);
   for(const program of options.program[1])for(const escAuto of options.escAuto?.[1]??[undefined]){
    const p=tunedProfile(id,null,{...cfg,program,escAuto});
    assert.deepEqual(p,readCar(room,packCar(p,'mint')).profile);
    const row=[id,frame,unit,p.kit.poles,p.kit.kv,board,program,Number(!!p.kit.board.autoBrake),p.weight,p.balance.guide];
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

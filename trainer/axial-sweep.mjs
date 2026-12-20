// node axial-sweep.mjs [--laps]
// Check the whole fit catalogue, then compare representative builds
// with fixed driver input. Distances are in metres, gaps in microns.
import assert from 'node:assert/strict';
import {choices,tunedProfile} from './setup.js';
import {frameList,frameDrive,usesFalcon} from './equipment.js';
import {packCar,readCar} from './grid.js';
import {bench,stopBench} from './bench.js';
import {hotPlay} from './axial.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {circuit,venues,laneNumber} from './track.js';

const laps=process.argv.includes('--laps');
const line=fields=>console.log(fields.map(n=>typeof n==='number'?+n.toFixed(7):n).join(','));
console.log('model,frame,motor,bore_mm,cover,drive,shim_cover_um,shim_drive_um,free_um,offset_um,'+(laps?
 'track,lane,lap2_s,peak_mps,deslots,bearing_wear':'temp_c,hot_play_um,first3m_s,peak_mps,brake_from_8mps_m,coast_m'));
let catalogued=0,tests=0;
function measure(p){
 const k=p.kit.axial;
 const row=[p.id,p.setup.frame,p.setup.rotor??p.setup.can??p.setup.arm,k.bore,k.cover.key,k.drive.key,k.left,k.right,k.play,k.shift];
 if(!laps){
  const c=circuit(),r=bench(p,c,true),q=stopBench(p,c,true,8);
  assert.equal(q.braking,r.braking);
  const x=[r.temperature,hotPlay(k,r.temperature),r.sprint,r.peak,q.braking,q.coasting];
  assert.ok(x.every(n=>n>0&&Number.isFinite(n)));
  line([...row,...x]);tests++;return;
 }
 for(const v of venues){
  const c=circuit(v.id);
  for(let i=0;i<c.lanes;i++){
   const s=new Session(i,p,c),go=driver(s,2,()=>.999);
   let top=0;
   for(let j=0;j<14400&&s.laps.length<2;j++){
    s.tick(go(j),.55);
    top=Math.max(s.v,top);
    assert.ok(s.leftLoad>=0&&s.rightLoad>=0&&s.guideLoad>=0);
   }
   assert.equal(s.laps.length,2);
   assert.ok(Number.isFinite(top)&&top>0&&s.mechanics.bearing>0);
   line([...row,c.id??v.id,laneNumber(i,c.id??v.id),s.laps[1].time,top,s.offs,s.mechanics.bearing]);
   tests++;
  }
 }
}
for(const id of ['prod24','prod32','es24','es32','f132']){
 const room={model:id,format:'ru',limit:'dc'};
 for(const [frame] of frameList(id)){
  if(frameDrive(id,frame)==='bldc'||usesFalcon(id,frame))continue;
  const cases=frame==='salon'?['o','u','ul'].map(can=>({can})):id==='prod24'?[{can:'o'},{can:'ps16'}]:id==='prod32'?[{arm:'m3'},{arm:'hk',endbell:'ps4011'}]:
   [1.25,1.5,2].map(shaft=>({shaft,...(id==='es32'&&shaft===1.25?{rotor:'h300'}:{})}));
  for(const config of cases){
   const base={frame,drive:'dc',...config},cat=choices(id,base);
   for(const coverShim of cat.coverShim[1]){
    const driveShims=choices(id,{...base,coverShim}).driveShim[1];
    if(!laps)for(const driveShim of driveShims)for(const coverSeat of cat.coverSeat[1])for(const driveSeat of cat.driveSeat[1]){
     const p=tunedProfile(id,null,{...base,coverShim,driveShim,coverSeat,driveSeat});
     const k=p.kit.axial;
     assert.equal(k.bore,config.shaft??2);
     assert.equal(k.cover.bore,k.bore);assert.equal(k.drive.bore,k.bore);
     assert.equal(k.play,k.a+k.b-coverShim-driveShim);
     assert.ok(k.play>=20&&k.gapDrive>=0&&k.gapCover>=0&&k.gapCover+k.gapDrive===k.play);
     assert.deepEqual(readCar(room,packCar(p,'mint')).profile,p);
     catalogued++;
    }
   }
   const seats=cat.driveSeat[1];
   const lo=seats[0],hi=seats.at(-1),d=cat.coverShim[1].at(-1);
   const tight=choices(id,{...base,coverShim:d}).driveShim[1].at(-1);
   for(const [a,b,l,r] of [[lo,lo,0,0],[lo,hi,0,lo===hi?100:0],[hi,hi,100,100],[hi,hi,d,tight],[hi,hi,tight,d]]){
    measure(tunedProfile(id,null,{...base,coverSeat:a,driveSeat:b,coverShim:l,driveShim:r}));
   }
  }
 }
}
console.error({catalogued,tests});

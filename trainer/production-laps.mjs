// node production-laps.mjs > laps.csv
// Compare Production-24 frames with the default transmission, fresh
// tyres and a clean lane. Also exercise the other Parma motor packages.
import assert from 'node:assert/strict';
import {frameList,frameDrive} from './equipment.js';
import {aeolosConversion} from './frame-family.js';
import {packCar,readCar} from './grid.js';
import {driver} from './racing.js';
import {choices,tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {circuit,laneNumber,venues} from './track.js';

const model='prod24',opts={model,format:'ru',limit:'any'};
const profiles=frameList(model).flatMap(([frame])=>{
 const aeolos=aeolosConversion(model,frame);
 const builds=aeolos||frame==='flexi2'?choices(model,{frame,drive:'dc'}).can[1].map(can=>({drive:'dc',can})):
  [{drive:frameDrive(model,frame)}];
 if(aeolos)builds.push({drive:'bldc'});
 return builds.map(spec=>{
  const p=tunedProfile(model,'black',{frame,...spec});
  assert.equal(p.setup.drive,spec.drive);
  assert.equal(p.setup.frame,frame);
  assert.deepEqual(p.kit.issues,[]);
  assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
  return p;
 });
});
console.log('track,lane,frame,drive,motor,mass_g,guide_g,left_g,right_g,lap1_s,lap2_s,peak_mps');
for(const {id} of venues){
 const track=circuit(id);
 for(let i=0;i<track.lanes;i++)for(const p of profiles){
  const s=new Session(i,p,track),trigger=driver(s,2,()=>.999);
  const {frame,drive,can,unit}=p.setup,{guide,left,right}=p.balance;
  let peak=0;
  for(let n=0;n<14400&&s.laps.length<2;n++){
   s.tick(trigger(n),.55);
   peak=Math.max(peak,s.v);
  }
  assert.equal(s.laps.length,2,[id,i,frame,can].join(' '));
  assert.ok(Math.abs(guide+left+right-p.weight)<1e-6);
  assert.ok([guide,left,right,peak,...s.laps.map(l=>l.time)].every(t=>Number.isFinite(t)&&t>0));
  const row=[id,laneNumber(i,id),frame,drive,can??unit,p.weight,guide,left,right,...s.laps.map(l=>l.time),peak];
  console.log(row.map(t=>typeof t==='number'?+t.toFixed(5):t).join(','));
 }
}

// node rival-parts-laps.mjs > laps.csv
// Two laps per isolated car and lane. Keep the driver, surface and
// tyre history identical, including the player's reference run.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {fieldEntries} from './opponents.js';
import {rivalParts,partsRival} from './rival-parts.js';
import {driver} from './racing.js';
import {tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {circuit,laneNumber,venues} from './track.js';

console.log('model,frame,drive,track,lane,pilot,tyres,module,pinion,spur,ballast_g,mass_g,first_s,second_s,peak_mps');
const tracks=venues.map(({id})=>circuit(id));
for(const {id} of classes){
 const car=tunedProfile(id);
 const parts=rivalParts(car,true).filter(g=>g.variants.length).map(g=>g.code);
 const field=fieldEntries(car,8,2,{mode:'parts',parts},true);
 for(const [pilot,entry] of field.entries()){
  const p=pilot?tunedProfile(id,entry.tyres,entry.setup,entry.shell):car;
  if(pilot)assert.deepEqual(p,partsRival(car,pilot-1,parts,true).profile);
  assert.deepEqual(p.kit.issues,[]);
  const {frame,drive,module,pinion,spur,ballast}=p.setup;
  for(const track of tracks)for(let i=0;i<track.lanes;i++){
   const s=new Session(i,p,track),trigger=driver(s,2,()=>.999);
   let peak=0;
   for(let n=0;n<14400&&s.laps.length<2;n++){
    s.tick(trigger(n),.55);
    peak=Math.max(peak,s.v);
   }
   assert.equal(s.laps.length,2,[id,track.id,i,pilot].join(' '));
   const times=s.laps.map(l=>l.time);
   assert.ok([p.weight,peak,...times].every(t=>Number.isFinite(t)&&t>0));
   const row=[id,frame,drive,track.id,laneNumber(i,track.id),pilot,p.tyres,module,pinion,spur,ballast,p.weight,...times,peak];
   console.log(row.map(t=>typeof t==='number'?+t.toFixed(5):t).join(','));
  }
 }
}

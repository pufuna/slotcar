// Flat reference run at 8 m/s with equal wheel loads. No corners, slip or stops.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {TyreSet,exposure} from './wear.js';
import {tunedProfile} from './setup.js';
console.log('model,tyre,compound,minutes,clearance_mm,diameter_mm,gear_gap_mm');
for(const {id} of classes)for(const colour of id==='prod32'?['black','colour']:['black'])for(const compound of ['stock','soft','hard']){
 const profile=tunedProfile(id,colour,{compound});
 const t=new TyreSet(id,profile.setup);
 const initial=t.diameter;
 for(let i=0;i<=60;i++){
  if(i) t.advance(60,exposure(60,480));
  if(i%15===0)console.log([id,colour,compound,i,t.clearance.toFixed(5),t.diameter.toFixed(5),t.gearGap?.toFixed(5)??''].join(','));
 }
 if(compound==='stock'){
  assert.equal(t.clearance,0);
  assert.ok(Math.abs(initial-t.diameter-1.6)<1e-8);
 }
}

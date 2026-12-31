// Run node dust-sweep.mjs. Replay identical throttle on two independent
// lanes with clean and pre-soiled models, including a full-power exit.
import assert from 'node:assert/strict';
import {circuit,venues} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';

let pairs=0,laps=0,offs=0;
for(const venue of venues){
 const course=circuit(venue.id);
 for(const {id} of classes){
  const profile=tunedProfile(id);
  for(let n=0;n<course.lanes;n++){
   const key=[venue.id,id,n].join('/');
   const clean=new Session(n,profile,course),used=new Session(n,profile,course);
   used.mechanics.dustL=.8;used.mechanics.dustR=.55;
   for(let i=0;i<24/dt;i++){
    const gas=i<18/dt?.17:i<22/dt?1:0;
    const {dustL,dustR}=clean.mechanics;
    clean.tick(gas);used.tick(gas);
    assert.ok(clean.mechanics.dustL>=dustL&&clean.mechanics.dustR>=dustR,key);
    if(clean.v!==used.v||clean.s!==used.s||clean.out!==used.out)assert.fail(key+' changed trajectory at tick '+i);
   }
   for(const prop of ['laps','offs','tyres','motorTemp','damage','wheelTravel','rollTravel'])
    assert.deepEqual(clean[prop],used[prop],key+' '+prop);
   assert.deepEqual(clean.contact.lane,used.contact.lane,key);
   for(const side of ['dustL','dustR']){
    assert.ok(clean.mechanics[side]>0&&used.mechanics[side]>clean.mechanics[side]&&used.mechanics[side]<=1,key);
   }
   pairs++;laps+=clean.laps.length;offs+=clean.offs;
  }
 }
 console.log(venue.id,'cumulative',{pairs,laps,offs});
}
assert.equal(pairs,320);
assert.ok(laps&&offs);

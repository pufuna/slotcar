// Run with node service-sweep.mjs. Compare two independent cars and lanes.
// One car is lifted and set down. The other also swaps out and refits the
// worn rear wheels. Once restored they must respond identically to the trigger.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {circuit,venues} from './track.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {practiceTick,afterService} from './practice.js';
import {changePair,spareFit} from './refit.js';
import {tunedProfile} from './setup.js';
import {traceFor} from './practice-trace.js';

let checks=0,steps=0;
for(const venue of venues.filter(v=>!v.plan)){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++){
  const profile=tunedProfile(id,i%2?'colour':'black',{treatment:i%2?'sticky':'normal'});
  const control=new Session(i,profile,course);
  let trial=new Session(i,profile,course);
  const label=venue.id+' / '+id+' / '+i;
  const age=600+180*i;
  for(const s of [control,trial]){
   s.tyres.advance(age,age,(i-3.5)/7);
   s.wheelTravel=8*age;
  }
  let lifted=false;
  const gas=driver(control,1.5,()=>.5);
  for(let n=0;n<75/dt&&control.laps.length<2;n++){
   if(!lifted&&control.started&&control.s>.2*control.track.length&&!control.laps.length&&control.v>1&&!control.out){
    lifted=true;
    const fresh=changePair(trial);
    assert.equal(fresh.wheelTravel,0);
    assert.equal(fresh.tyres.seconds,0);
    assert.deepEqual(spareFit(fresh).tyres,control.tyres,label);
    trial=changePair(fresh,true);
    afterService(control);afterService(trial);
    assert.equal(trial.previous.s,control.s);assert.equal(trial.previous.v,0);
    assert.deepEqual(trial.tyres,control.tyres,label);
    assert.equal(trial.wheelTravel,control.wheelTravel);
    assert.equal(trial.motorTemp,control.motorTemp);
   }
   const input=gas(n);
   for(const s of [control,trial])practiceTick(s,input,.55,0,lifted&&!s.laps.length);
   for(const key of ['s','v','wheelSpeed','spin','slide','out','motorTemp']){
    if(trial[key]!==control[key])assert.fail(label+' / '+key+' at step '+n);
   }
   steps++;
  }
  assert.ok(lifted,label);
  assert.equal(trial.laps.length,2,label);
  assert.ok(trial.laps[0].mixed&&!traceFor(trial.laps[0]));
  assert.ok(!trial.laps[1].mixed&&traceFor(trial.laps[1]));
  assert.deepEqual(trial.laps,control.laps,label);
  assert.deepEqual(trial.mechanics,control.mechanics,label);
  assert.deepEqual(trial.tyres,control.tyres,label);
  assert.equal(trial.wheelTravel,control.wheelTravel);
  assert.deepEqual(trial.contact.lane.film,control.contact.lane.film,label);
  checks++;
 }
 console.log(venue.id,checks,'pairs of runs checked');
}
console.log('PASS',checks,'pairs,',steps,'paired simulation steps');

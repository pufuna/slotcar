// node slow-input-sweep.mjs > slow.csv
// Simulate a foreground GPU delay. Input events and the timer are still
// delivered. A hard event-loop stall is intentionally not covered by this.
import assert from 'node:assert/strict';
import {HeatQueue} from './racing.js';
import {Session,dt} from './simulation.js';
import {StagedThrottle} from './stages.js';
import {circuit,venues,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';

function run(index,profile,course,period,poll){
 const s=new Session(index,profile,course);
 const q=new HeatQueue([s],0);
 const k=new StagedThrottle({});
 k.select(course.id,laneNumber(index,course));k.press('KeyZ',0);
 let count=0,zeros=0;
 function send([ticks,gas]){
  if(gas===0)zeros+=ticks;
  else assert.equal(gas,.3);
  count+=ticks;
 }
 let timer=13;
 for(let now=0;now<=9000;now+=period){
  if(poll)for(;timer<now;timer+=50)
   q.sampleKeys(index,timer/1000,timer,k,.55,0,send);
  const command=(limit,age)=>k.packet(now-age*1000,limit,dt,0);
  assert.ok(q.exchange(index,now/1000,command,.55,0,send));
 }
 assert.equal(count,2160);
 return {zeros,travel:s.driveTravel,position:s.s,offs:s.offs,laps:s.laps,temp:s.motorTemp};
}
console.log('track,class,lane,reference_m,old_m,polled_m,old_zero_ticks,polled_zero_ticks');
for(const venue of venues){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++){
  const profile=tunedProfile(id);
  const test=(period,poll)=>run(i,profile,course,period,poll);
  const ref=test(20,false),old=test(300,false),current=test(300,true);
  assert.equal(old.zeros,360);
  assert.equal(ref.zeros,0);
  assert.deepEqual(current,ref);
  for(const ms of [360,450])assert.deepEqual(test(ms,true),ref);
  console.log([course.id,id,laneNumber(i,course),...[ref,old,current].map(r=>r.travel.toFixed(5)),
   old.zeros,current.zeros].join(','));
 }
}

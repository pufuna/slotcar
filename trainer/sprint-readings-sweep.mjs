// node sprint-readings-sweep.mjs > paired.csv
// Add --stock for equal cars without an individual motor model.
// Two separate packet queues, one field of eight cars, no signalling server.
// The second client receives the same inputs in reverse lane order, with
// each frame broken into smaller ordered packets on its own channel.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {classes,raceProfile} from './classes.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';
import {HeatQueue,driver} from './racing.js';
import {sprintJournal,journalCSV} from './lap-journal.js';
import {conditionCSV,measurements} from './stint-condition.js';

const stock=process.argv.includes('--stock'),profile=stock?raceProfile:tunedProfile;
console.log('course,class,lane,laps,finish_ms,start_um,end_um,start_temp_tenths,end_temp_tenths');
for(const v of venues)for(const {id} of classes){
 const course=circuit(v.id);
 const make=()=>new HeatQueue(Array.from({length:course.lanes},(_,i)=>
  new Session(i,profile(id,id==='prod32'&&i%2?'colour':'black'),course)),5);
 const host=make(),guest=make();
 const commands=host.cars.map(s=>driver(s,1.5,()=>.5));
 const initial=host.cars.map(measurements);
 while(host.tick<120/dt&&host.cars.some(s=>s.finish==null)){
  const elapsed=(host.tick+4)*dt;
  const packets=[];
  for(const s of host.cars)if(s.finish==null){
   const lane=s.index,gas=commands[lane](host.tick);
   assert.ok(host.enqueue(lane,[4,gas,.55,0],elapsed));
   packets.push([lane,gas]);
  }
  host.drain();
  for(const [lane,gas] of packets.reverse()){
   for(const count of [1,3]){
    assert.ok(guest.enqueue(lane,[count,gas,.55,0],elapsed));
    guest.drain();
   }
  }
  assert.equal(guest.tick,host.tick);
 }
 for(const s of host.cars){
  const read=car=>sprintJournal(car,'Тест',true);
  const own=read(s),remote=read(guest.cars[s.index]);
  assert.ok(own.split.finished);
  assert.equal(own.entries[0].rows.length,5);
  assert.deepEqual(remote.split,own.split);
  assert.equal(journalCSV(remote),journalCSV(own));
  assert.equal(conditionCSV(remote),conditionCSV(own));
  const {start,end}=own.entries[0].condition;
  assert.deepEqual(start,initial[s.index]);
  assert.deepEqual(end,measurements(s));
  assert.ok(end.clearance<start.clearance);
  if(stock)assert.ok(start.temp===null&&end.temp===null);
  else assert.ok(end.temp>start.temp);
  console.log([v.id,id,laneNumber(s.index,course),s.laps.length,own.split.elapsed,
   start.clearance,end.clearance,start.temp,end.temp].join(','));
 }
}

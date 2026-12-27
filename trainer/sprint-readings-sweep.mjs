// node sprint-readings-sweep.mjs > paired.csv
// --stock enables heating with the class motor. --mixed adds an older guest.
// Two separate packet queues, one field of eight cars, no signalling server.
// The second client receives the same inputs in reverse lane order, with
// each frame broken into smaller ordered packets on its own channel.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {classes,raceProfile} from './classes.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';
import {RaceStart} from './race-start.js';
import {HeatQueue,driver} from './racing.js';
import {sprintJournal,journalCSV} from './lap-journal.js';
import {conditionCSV,measurements} from './stint-condition.js';

const mixed=process.argv.includes('--mixed');
const stock=mixed||process.argv.includes('--stock'),profile=stock?raceProfile:tunedProfile;

function ready(host,guest){
 const seats=host.cars.map(s=>s.index);
 const peers=seats.map(id=>new RaceStart(id===0,id,seats));
 const leader=peers[0],messages=[];
 leader.loaded(0);
 let now=0;
 for(const peer of peers.slice(1)){
  const request=peer.loaded(0)[0][1];
  if(mixed&&peer===peers.at(-1))delete request.stockHeat;
  messages.push(...leader.receive(peer.local,request,now+=3));
 }
 while(messages.length){
  const [id,packet]=messages.shift();
  for(const [,echo] of peers[id].receive(0,packet,now+=5))
   messages.push(...leader.receive(id,echo,now+=5));
 }
 assert.ok(peers.every(p=>p.green&&p.stockHeat===!mixed));
 host.configure(leader);guest.configure(peers[1]);
}
console.log('course,class,lane,laps,finish_ms,start_um,end_um,start_temp_tenths,end_temp_tenths');
for(const v of venues)for(const {id} of classes){
 const course=circuit(v.id);
 const make=()=>new HeatQueue(Array.from({length:course.lanes},(_,i)=>
  new Session(i,profile(id,id==='prod32'&&i%2?'colour':'black'),course)),5);
 const host=make(),guest=make();
 ready(host,guest);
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
  const laps=own.entries[0].rows;
  for(const [i,row] of laps.entries()){
   assert.ok(row.trace);
   assert.deepEqual(row.trace,remote.entries[0].rows[i].trace);
   assert.equal(Math.round(row.trace.time.at(-1)*1000),row.time);
   for(const p of row.trace.lifts){
    assert.ok(p.distance>=0&&p.distance<row.trace.length);
    assert.ok(p.speed>=3&&p.brake===55&&p.time>=0&&p.time<row.trace.time.at(-1));
   }
  }
  assert.ok(laps.every(r=>Number.isFinite(r.clearance)));
  assert.equal(laps.at(-1).clearance,end.clearance/1000);
  assert.ok(laps.every(r=>mixed?r.temperature==null:r.temperature>=22));
  if(mixed)assert.ok(start.temp===null&&end.temp===null);
  else{
   assert.ok(end.temp>start.temp);
   assert.equal(laps.at(-1).temperature,end.temp/10);
  }
  console.log([v.id,id,laneNumber(s.index,course),s.laps.length,own.split.elapsed,
   start.clearance,end.clearance,start.temp,end.temp].join(','));
 }
}

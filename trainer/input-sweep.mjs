// Run with node input-sweep.mjs. Replay two differently paced drivers
// on each lane, including overlapping keys, short taps and a slow trigger.
// --limits also checks per-tick throttle values against two local runs.
// --controllers mixes a timestamped pad and short VSC pulses into those keys.
// --dials adds paired Pico reports and keyboard brake and choke changes.
import {TriggerGate} from './joystick.js';
import {Session,dt} from './simulation.js';
import {classes} from './classes.js';
import {venues,circuit} from './track.js';
import {tunedProfile} from './setup.js';
import {HeatQueue} from './racing.js';
import {StagedThrottle} from './stages.js';
import {validInput} from './heat.js';
import assert from 'node:assert/strict';
const dials=process.argv.includes('--dials');
const physical=dials||process.argv.includes('--controllers');
const limits=physical||process.argv.includes('--limits')?[70,93]:null;
function reports(i){
 const gate=new TriggerGate(),pending=[];
 let current={raw:0,command:0,time:0};
 gate.capture(0,'usb',0,true,0);
 if(physical)for(let j=0;j<20;j++){
  const t=j*507+12;
  // Pad changes stay at least 150 ms apart. Several serial reports can
  // fit inside one frame, each with a separate arrival time.
  for(const [offset,raw] of (i?[[0,.42],[32,1],[50,0],[210,.77],[404,.33],[422,0]]:[[0,.66],[160,1],[340,0]])){
   pending.push({time:t+offset,raw,command:Math.min(raw,limits[i]/100)});
  }
 }
 return {
  events:pending.slice(),
  read(now,keys){
   const batch=[];
   while(pending.length&&pending[0].time<=now)batch.push(current=pending.shift());
   gate.capture(now,'usb',current.raw,true,current.command,current.time,i?batch:null);
   if(dials&&!i){
    const {brake,step}=settings(current.time);
    keys.dials.record(gate.timestamp,brake,step);
   }
   return gate.history;
  }
 };
}
const settings=time=>time?{brake:(time%21)*.05,step:time%7}:{brake:.55,step:0};
const periods=[1000/75,1000/144,1000/30,150,38,70,20];
let cases=0,steps=0,packets=0,laps=0,offs=0;
for(const venue of venues.filter(v=>!v.plan)){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let lane=0;lane<course.lanes;lane++){
  const lanes=[lane,(lane+1)%course.lanes];
  const make=()=>new HeatQueue(lanes.map(i=>new Session(i,tunedProfile(id),course)),0);
  const controller=i=>{
   const k=new StagedThrottle({});
   k.select(course.id,i+1);
   if(limits){
    k.selectClass(id);k.setMaximum(limits[i]);k.setRise(i?100:75,i?0:55);
   }else k.setRise(i?400:0);
   return k;
  };
  const peers=[make(),make()],inputs=peers.map((_,i)=>controller(i));
  const devices=[reports(0),reports(1)];
  const edits=dials?Array.from({length:280},(_,n)=>20+n*39):[];
  if(dials)for(const k of inputs)k.dials.record(0,.55,0);
  const commands=peers.map((_,i)=>{
   const items=[];
   for(let j=0;j<20;j++){
    const t=j*507+7+i*47;
    items.push([t,'KeyZ',true],[t+95,'Pointer',true],[t+123,'Pointer',false],[t+239,'Space',true],[t+315,'KeyZ',false],[t+332,'Space',false],[t+350,'KeyX',true],[t+471,'KeyX',false]);
   }
   return items;
  });
  for(const q of peers)q.triggerSteps=!!limits;
  const counts=[0,0],frames=[0,0],sent=[0,0];
  const check=limits&&commands.map((events,i)=>{
   const keys=controller(i);
   for(const [ts,code,down] of events)down?keys.press(code,ts):keys.release(code,ts);
   const reports=devices[i].events;
   const turns=i?edits.slice():reports.map(r=>r.time);
   let held=0,knobs=settings(0);
   return Array.from({length:11/dt},(_,j)=>{
    const at=(j+.5)*dt*1000;
    while(reports.length&&reports[0].time<=at)held=reports.shift().command;
    if(dials)while(turns.length&&turns[0]<=at)knobs=settings(turns.shift());
    return [Math.max(held,keys.sample(keys.at(at),dt)),knobs.brake,knobs.step];
   });
  });
  // Deliver every packet in order. Other tests cover draw stalls and
  // late start signals. Here the two render loops run independently.
  while(Math.min(...frames)<11000){
   const i=frames[0]<=frames[1]?0:1,k=inputs[i],other=peers[1-i];
   const now=frames[i]=Math.min(11000,frames[i]+periods[(lane+i+counts[i]++)%periods.length]);
   const t=now/1000;
   while(commands[i].length&&commands[i][0][0]<=now){
    const [ts,code,down]=commands[i].shift();
    if(down)k.press(code,ts);else k.release(code,ts);
   }
   const history=devices[i].read(now,k);
   if(i)while(edits.length&&edits[0]<=now){
    const time=edits.shift(),{brake,step}=settings(time);
    k.dials.record(time,brake,step);
   }
   const cmd=k.changes.length||k.level!==k.gas||history.changes.length||k.dials.changes.length?
    (n,age,precise)=>k.packet(now-age*1000,n,dt,physical?history:0,precise):Math.max(k.gas,history.current);
   const live=k.dials.changes.at(-1)??k.dials.current??settings(0);
   peers[i].submit(lanes[i],t,cmd,live.brake,live.step,data=>{
    assert.ok(validInput(data,!!limits));
    if(limits)for(let j=0;j<data[0];j++){
     const g=Array.isArray(data[1])?data[1][j]:data[1];
     assert.ok(g<=limits[i]/100);
     const [gas,brake,step]=check[i][sent[i]++];
     assert.equal(g,gas);assert.equal(data[2],brake);assert.equal(data[3],step);
    }
    packets++;assert.ok(other.enqueue(lanes[i],JSON.parse(JSON.stringify(data)),t));
   });
   for(const q of peers)q.drain();
  }
  for(const peer of peers)assert.equal(peer.tick,11/dt);
  if(limits)assert.deepEqual(sent,[11/dt,11/dt]);
  for(const field of ['s','v','clock','driveTravel','wheelTravel','offs','motorTemp','laps','damage','tyres'])
   assert.deepEqual(peers[0].cars.map(s=>s[field]),peers[1].cars.map(s=>s[field]));
  for(const s of peers[0].cars){steps+=peers[0].tick;laps+=s.laps.length;offs+=s.offs}
  cases++;
 }
 console.log(venue.id,{cases,steps,packets,laps,offs});
}

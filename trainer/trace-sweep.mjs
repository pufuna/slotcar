// node trace-sweep.mjs > trace.csv
// Replay identical inputs with and without logging, including a forced
// stop. Check every spatial sample against the step that swept over it.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {template,design} from './layout.js';
import {driver} from './racing.js';
import {practiceTick} from './practice.js';
import {traceFor,intervals} from './practice-trace.js';
import {tunedProfile} from './setup.js';

if(process.argv.includes('--club')){
 for(const [i,pitch] of [104,108,110,120,130].entries()){
  venues.push(design({...template([3,0,1,1,3][i],4+i,pitch),reverse:!!(i%2)}));
 }
}
let seed=741;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
console.log('track,class,lane,lap_s,stop_at_m,delay_s,peak_kmh,samples');
for(const venue of venues.filter(v=>!!v.plan===process.argv.includes('--club'))){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let index=0;index<course.lanes;index++){
  const profile=tunedProfile(id),s=new Session(index,profile,course),control=new Session(index,profile,course);
  const road=s.track.length,gas=driver(s,1.5,random);
  const stop=road*(index+.5)/course.lanes;
  const checks=[];
  let at;
  for(let n=0;n<45/dt&&!s.laps.length;n++){
   if(at===undefined&&s.s>=stop&&!s.out){at=s.s;s.deslot();control.deslot()}
   const from=s.s,v=s.v,input=gas(n);
   practiceTick(s,input,.55,0,false);
   control.tick(input,.55,0);
   assert.equal(s.s,control.s);assert.equal(s.v,control.v);
   if(!s.started)continue;
   const to=s.s+(s.laps.length?road:0);
   while(checks.length<=intervals&&checks.length*road/intervals<=to+1e-10){
    assert.ok(from<=checks.length*road/intervals+1e-10);
    checks.push({clock:s.clock,input,v,next:s.v});
   }
  }
  assert.equal(s.laps.length,1,course.id+' '+id+' '+index);
  const lap=s.laps[0],trace=traceFor(lap);
  assert.equal(lap.time,control.laps[0].time);
  assert.equal(s.motorTemp,control.motorTemp);
  assert.equal(s.tyres.clearance,control.tyres.clearance);
  assert.equal(checks.length,intervals+1);
  for(const [i,{clock,input,v,next}] of checks.entries()){
   const t=trace.time[i]+s.lapStart-lap.time;
   assert.ok(t>=clock-dt-1e-9&&t<=clock+1e-9);
   const expected=3.6*(v+(next-v)*(1-(clock-t)/dt));
   assert.ok(Math.abs(trace.speed[i]-expected)<.00001);
   assert.equal(trace.gas[i],Math.round(input*100));
  }
  const i=Math.floor(at*intervals/road)+1;
  const delay=trace.time[i]-trace.time[i-1];
  assert.ok(delay>=1.5);
  console.log([course.id,id,laneNumber(index,course),lap.time,at,delay,Math.max(...trace.speed),checks.length].join(','));
 }
}

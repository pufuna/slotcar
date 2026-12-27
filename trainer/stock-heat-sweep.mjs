// node stock-heat-sweep.mjs > response.csv
// Isolate temperature from tyres, gearing, wear, surface and accumulated damage.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {classes,raceProfile} from './classes.js';
import {venues,circuit,laneIndex} from './track.js';
import {HeatQueue,driver} from './racing.js';
import {RaceStart} from './race-start.js';

console.log('course,class,lane,laps,finish_ms,hot_c,after_60s_c,cold_launch_mps,hot_launch_mps,cold_brake_mps,hot_brake_mps');
for(const v of venues)for(const {id} of classes){
 const course=circuit(v.id),lane=laneIndex(4,course),car=raceProfile(id,'black');
 // Use the host defaults with a single stream, so there are no contacts.
 const start=new RaceStart(true,lane,[lane]);start.loaded(0);
 function grid(){
  const q=new HeatQueue([new Session(lane,car,course)],20);
  q.configure(start);return q;
 }
 const run=grid(),[s]=run.cars,gas=driver(s,1.5,()=>.5);
 while(run.tick<360/dt&&s.finish==null){
  assert.ok(run.enqueue(lane,[4,gas(run.tick),.55,0],(run.tick+4)*dt));
  run.drain();
 }
 assert.equal(s.laps.length,20);
 const peak=s.motorTemp;
 for(let i=0;i<60/dt;i++)s.tick(0,.55,0);
 assert.ok(peak>s.motorTemp&&s.motorTemp>22);
 function response(temp,speed,throttle,seconds){
  const [fresh]=grid().cars;
  fresh.motorTemp=temp;
  fresh.v=fresh.wheelSpeed=speed;
  for(let i=0;i<Math.round(seconds/dt);i++)fresh.tick(throttle,.55,0);
  assert.ok(fresh.v>0);
  return fresh.v;
 }
 const speeds=[22,peak].map(t=>response(t,0,.12,.25));
 const braking=[22,peak].map(t=>response(t,4,0,.1));
 assert.ok(speeds[0]>speeds[1]&&braking[0]<braking[1],v.id+' '+id+' '+[speeds,braking]);
 console.log([v.id,id,4,20,Math.round(s.finish*1000),peak.toFixed(2),s.motorTemp.toFixed(2),
  ...[...speeds,...braking].map(x=>x.toFixed(5))].join(','));
}

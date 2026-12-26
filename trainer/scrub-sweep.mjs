// Run from trainer with node scrub-sweep.mjs. Same driver for both sets.
// Disable deliberate mistakes. Compare the second lap on a clean lane.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {classes} from './classes.js';
import {venues,circuit} from './track.js';
import {driver} from './racing.js';
import {tunedProfile} from './setup.js';

function trial(course,lane,profile,enable){
 const s=new Session(lane,profile,course);
 s.axleScrub=enable;
 const gas=driver(s,1,()=>.999,.92);
 for(let i=0;i<30/dt&&s.laps.length<2;i++)s.tick(gas(i),.55);
 const lap=s.laps[1]?.time;
 assert.ok(lap>0&&Number.isFinite(s.tyres.diameter)&&s.tyres.clearance>0&&
  s.tyres.exposure>=Math.abs(s.tyres.split),[course.id,lane,profile.id].join('/'));
 return [lap,s.tyres.exposure,s.offs];
}
const results=[];
for(const venue of venues){
 const course=circuit(venue.id);
 const subset=[];
 for(const {id} of classes){
  const profile=tunedProfile(id);
  for(let lane=0;lane<8;lane++){
   const [base,dose,oldOffs]=trial(course,lane,profile,false);
   const [lap,wear,offs]=trial(course,lane,profile,true);
   const row={ms:(lap-base)*1000,extra:100*(wear/dose-1),oldOffs,offs};
   results.push(row);subset.push(row);
  }
 }
 const mean=key=>subset.reduce((a,b)=>a+b[key],0)/subset.length;
 const sum=key=>subset.reduce((a,b)=>a+b[key],0);
 console.log(venue.id,subset.length,'delta ms',mean('ms').toFixed(2),
  'delta exposure %',mean('extra').toFixed(3),'deslots',sum('oldOffs'),sum('offs'));
}
console.log('Pairs',results.length);

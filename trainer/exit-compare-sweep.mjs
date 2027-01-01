// node exit-compare-sweep.mjs
// First drive a clean lap, then hold full throttle until a departure.
// Check that the selected reference maps the recorded points to this
// same groove. Also measure the error from the journal's spatial grid
// against the original clean pass at the physics rate.
import assert from 'node:assert/strict';
import {Session,dt,travelTime} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';
import {classes} from './classes.js';
import {practiceTick} from './practice.js';
import {practiceJournal} from './lap-journal.js';
import {driver} from './racing.js';
import {sampleTrace} from './compare-trace.js';
import {intervals} from './practice-trace.js';
import {alignExit,exitReferences} from './exit-trace.js';

let count=0,samples=0,wraps=0;
const errors=[],wheelErrors=[],gasErrors=[],coarseSpeed=[],coarseGas=[];
const quantile=(a,q)=>a[Math.floor((a.length-1)*q)].toFixed(3);
for(const {id:venue} of venues){
 const course=circuit(venue);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++){
  const lane=laneNumber(i,course),label=venue+' '+id+' '+lane;
  const s=new Session(i,tunedProfile(id),course),L=s.track.length;
  const go=driver(s,1.35,()=>.5);
  const passage=[];
  for(let n=0;n<40/dt&&!s.laps.length;n++){
   const from=s.s,v=s.v,wheel=s.wheelSpeed,gas=go(n);
   practiceTick(s,gas,.55,0,false);
   const to=s.s+(s.laps.length?L:0);
   if(to>from)passage.push({from,to,v,next:s.v,gas,wheel,endWheel:s.wheelSpeed});
  }
  assert.equal(s.laps.length,1,label);
  assert.equal(s.offs,0,label);
  for(let n=0;n<12/dt&&!s.out;n++)practiceTick(s,1,.55,0,false);
  const entry=practiceJournal(s,'Вы').entries[0],r=entry.exit;
  assert.ok(s.out&&r,label);
  const laps=exitReferences(entry);
  assert.equal(laps[0]?.index,1,label);
  assert.equal(laps[0].lane,lane,label);
  const ref=alignExit(r,laps[0]);
  assert.equal(ref.speed.length,r.speed.length);
  if(r.lap[0]!==r.lap.at(-1))wraps++;
  let j=0;
  for(const [k,d] of r.distance.entries()){
   if(!r.lap[k]){
    assert.equal(ref.wheel[k],null);assert.equal(ref.speed[k],null);assert.equal(ref.gas[k],null);
    continue;
   }
   if(k&&d<r.distance[k-1])j=0;
   // The trigger is the command just applied at d. At an exact
   // boundary the previous command ended here, the new one starts here.
   while(passage[j].to<=d)j++;
   const {from,to,v,next,gas,wheel,endWheel}=passage[j];
   assert.ok(from<=d&&d<=to,label);
   const expected=3.6*Math.sqrt(v*v+(next*next-v*v)*(d-from)/(to-from));
   assert.ok(Number.isFinite(ref.speed[k])&&ref.speed[k]>=0);
   assert.ok(ref.gas[k]>=0&&ref.gas[k]<=100);
   errors.push(Math.abs(ref.speed[k]-expected));
   const part=travelTime(v,next,(d-from)/(to-from))/dt;
   wheelErrors.push(3.6*Math.abs(ref.wheel[k]-(wheel+(endWheel-wheel)*part)));
   gasErrors.push(Math.abs(ref.gas[k]-gas*100));
   const coarse=sampleTrace(laps[0].trace,d*intervals/L);
   coarseSpeed.push(Math.abs(coarse.speed-expected));
   coarseGas.push(Math.abs(coarse.gas-gas*100));
   samples++;
  }
  count++;
 }
 console.log(venue,count,samples,wraps);
}
for(const [unit,a] of [['384 km/h',coarseSpeed],['384 points',coarseGas],['240 Hz km/h',errors],['240 Hz tread km/h',wheelErrors],['240 Hz points',gasErrors]]){
 a.sort((a,b)=>a-b);
 console.log(unit,'median',quantile(a,.5),'P95',quantile(a,.95),'P99',quantile(a,.99),'max',quantile(a,1));
}
assert.ok(count>0&&samples>0);
assert.ok(errors.at(-1)<.001&&gasErrors.at(-1)<.001&&wheelErrors.at(-1)<.001);

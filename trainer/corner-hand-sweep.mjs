// node corner-hand-sweep.mjs
// A recorded approach is shared by the forecast, three live input paths
// and an independent 240 Hz run. Check the command at the input midpoint,
// the measured location before motion and the outcome after motion.
import assert from 'node:assert/strict';
import {Session,dt,travelTime} from './simulation.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {StagedThrottle} from './stages.js';
import {cornerSurvey} from './corner-survey.js';
import {compareGas,cornerTimeline,CornerRun} from './corner-run.js';
import {pressSnapshot} from './exit-trial.js';

const counts={sectors:0,runs:0,early:0,onTime:0,late:0,noPress:0,unavailable:0,slipping:0};
const rates=[.25,.5,1],frames=[30,60,75,120,144,240];
function check(start,keys,cell,profile,offset){
 const {brake,step,percent,hold,delay,full}=cell;
 const rate=rates[profile%rates.length],fps=frames[profile%frames.length];
 const turn=(delay+hold+offset)*.24;
 const car=start.create(),origin=car.rollTravel,goal=start.distance+1;
 const first=Math.min(turn,(delay+hold)*.24);
 const excess=[];
 let expected=null,result='timeout',seconds,capture;
 for(let tick=0;tick<5/dt;tick++){
  const from=car.rollTravel-origin,v=car.v;
  excess.push(Math.max(0,car.wheelSpeed*3.6-v*3.6));
  if(offset&&tick===first)capture=pressSnapshot(car);
  if(tick===turn)expected={tick,distance:from,deltaMs:offset};
  car.tick(tick<delay*.24?0:tick<turn?percent/100:full/100,brake,step);
  if(car.out){result='off';break}
  if(car.rollTravel-origin>=goal){
   const part=(goal-from)/(car.rollTravel-origin-from);
   seconds=tick*dt+travelTime(v,car.v,part);
   result='finished';break;
  }
 }
 if(!offset){
  assert.equal(result,cell.status);
  assert.equal(expected.distance,cell.changeAt);
  if(result==='finished')assert.ok(Math.abs(seconds-cell.seconds)<1e-8);
 }
 const ms=1000/fps,t0=275.75,at=t0+(delay+hold+offset)/rate;
 for(const device of ['keyboard','mouse','pad']){
  const run=new CornerRun(start,keys,rate,cell,'recorded',true);
  assert.equal(run.manual,true);
  const input=(t,gas)=>run.update(t,'pad',gas,gas,brake,step);
  const key=['KeyZ','KeyX','KeyV'][keys.values.indexOf(percent)];
  if(device==='keyboard')run.press(key,t0);
  else if(device==='mouse')run.pointer(percent/100,t0);
  else{input(0,0);input(t0,percent/100)}
  let changed=false;
  for(let f=1;run.active&&f<=Math.ceil(5000/(ms*rate))+1;f++){
   const now=t0+f*ms;
   if(!changed&&now>=at){
    if(device==='keyboard')run.press('Space',at);
    else if(device==='mouse')run.pointer(full/100,at);
    else input(at,full/100);
    changed=true;
   }
   if(device==='pad')input(now,(changed?full:percent)/100);
   else run.update(now,null,0,0,brake,step);
  }
  assert.equal(run.status,result);
  const trace=compareGas(run);
  const timeline=cornerTimeline(run);
  const top=Math.max(...excess);
  if(top<.1)assert.deepEqual(timeline,trace);
  else{
   const peak=excess.indexOf(top);
   const onset=excess.slice(0,peak).findLastIndex(v=>v<.1)+1;
   assert.deepEqual(timeline.spin,{values:excess,start:onset,peak});
   assert.equal(timeline.actual.length,run.ticks);
   assert.equal(timeline.plan.length,Math.min(run.ticks,cell.ticks));
   assert.equal(timeline.seconds,run.seconds);
   assert.equal(timeline.peak,trace?.peak??-1);
   const frame=run.reviewFrame(peak);
   assert.equal(frame.wheel*3.6-frame.speed*3.6,top);
   counts.slipping++;
  }
  if(offset===0)assert.equal(trace,null);
  else{
   const length=Math.min(run.ticks,cell.ticks);
   if(first>=length)assert.equal(trace,null);
   else{
    assert.equal(trace.peak,first);
    const frame=run.reviewFrame(trace.peak);
    assert.equal(frame.progress,capture.rollTravel-origin);
    assert.equal(frame.speed,capture.v);
    assert.equal(frame.wheel,capture.wheelSpeed);
    assert.deepEqual(frame.view,run.view(capture));
    assert.equal(trace.actual.length,length);
    for(let i=0;i<length;i++){
     assert.equal(trace.plan[i],i<delay*.24?0:i<(delay+hold)*.24?percent*10:full*10);
     assert.equal(trace.actual[i],i<delay*.24?0:i<turn?percent*10:full*10);
    }
   }
  }
  assert.deepEqual(run.squeeze,expected);
  assert.equal(run.distance,car.rollTravel-origin);
  assert.equal(run.car.v,car.v);
  if(seconds)assert.ok(Math.abs(run.seconds-seconds)<1e-8);
  counts[!expected?'noPress':offset<0?'early':offset>0?'late':'onTime']++;
  counts.runs++;
 }
}
for(const {id} of venues){
 const course=circuit(id);
 for(let i=0;i<course.lanes;i++)for(const {id:model} of classes){
  const n=counts.sectors++,keys=new StagedThrottle({});
  keys.select(id,laneNumber(i,course));keys.selectClass(model);
  keys.setMaximum(n%3===0?93:100);keys.setRise(75,55);
  const s=new Session(i,tunedProfile(model),course);
  const path=s.track;
  let peak=0;
  for(let m=0;m<path.length*100;m++){
   const k=Math.abs(path.pose(m/100).k);
   if(k>peak&&Math.abs(path.pose(m/100+.25).k)<k*.8){peak=k;s.s=m/100}
  }
  s.started=true;s.v=s.wheelSpeed=4.5;
  s.turn=s.slide=s.v*s.v*path.pose(s.s).k/s.car.grip;
  if(i%2){s.tyres.advance(1800);s.motorTemp=56;s.contact.lane.film.fill(.6)}
  const start={id:'press',distance:.6,create:()=>pressSnapshot(s)};
  const before=JSON.stringify([s.tyres,s.mechanics,s.contact.lane,keys]);
  const {rows}=cornerSurvey(start,keys,.55,i%5,'recorded',(n%4)*25,'early');
  for(const [j,row] of rows.entries()){
   const options=row.cells.filter(a=>a.changeAt!=null);
   if(!options.length){counts.unavailable++;continue}
   const cell=options[(n+j)%options.length];
   for(const offset of [-25,0,25])check(start,keys,cell,n+j,offset);
  }
  assert.equal(JSON.stringify([s.tyres,s.mechanics,s.contact.lane,keys]),before);
  assert.equal(s.rollTravel,0);
 }
 console.log(id,JSON.stringify(counts));
}
assert.equal(counts.sectors,320);
assert.equal(counts.runs+9*counts.unavailable,counts.sectors*27);
assert.ok(counts.early&&counts.onTime&&counts.late);
assert.ok(counts.slipping>0&&counts.slipping<counts.runs);

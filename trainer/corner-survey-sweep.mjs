// Run node corner-survey-sweep.mjs in trainer. Drive the same target
// commands directly in Session, independent of CornerRun and the keyboard.
// Add --conditions for new tyres, a cold motor and a clean lane.
import assert from 'node:assert/strict';
import {Session,dt,travelTime} from './simulation.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {StagedThrottle} from './stages.js';
import {practiceTick} from './practice.js';
import {lastExit} from './exit-trace.js';
import {cornerStarts} from './exit-trial.js';
import {cornerSurvey} from './corner-survey.js';
import {CornerRun,compareGas} from './corner-run.js';

const variants=process.argv.includes('--conditions')?['recorded','tyres','cold','clean']:['recorded'];
const count={sectors:0,cells:0,finished:0,off:0,timeout:0};
for(const {id:venue} of venues){
 const c=circuit(venue);
 for(const {id} of classes)for(let i=0;i<c.lanes;i++)for(const worn of [false,true]){
  const keys=new StagedThrottle({});
  keys.select(venue,laneNumber(i,c));keys.selectClass(id);
  const s=new Session(i,tunedProfile(id),c);
  if(worn){
   s.tyres.advance(1800);s.motorTemp=56;
   s.contact.lane.film.fill(.6);s.contact.lane.warmth.fill(.3);
   keys.setRise(75,55);
  }
  for(let n=0;n<12/dt&&!s.out;n++)practiceTick(s,keys.sample(1,dt),.55,0,false);
  const r=lastExit(s.laps),[start]=cornerStarts(r);
  const label=[venue,id,i,worn].join('/');
  assert.ok(start,label);
  const brake=(36+i*8)/100,step=i%7;
  const before=JSON.stringify([keys,r,s.laps,s.contact.lane,s.tyres,s.mechanics]);
  for(const condition of variants)check(start,keys,brake,step,condition,label);
  assert.equal(JSON.stringify([keys,r,s.laps,s.contact.lane,s.tyres,s.mechanics]),before);
  count.sectors++;
 }
 console.log(venue,JSON.stringify(count));
}
assert.equal(count.sectors,640);
assert.equal(count.cells,7680*variants.length);

function check(start,keys,brake,step,condition,label){
  const {rows,best}=cornerSurvey(start,keys,brake,step,condition);
  let min=Infinity;
  for(const row of rows)for(const a of row.cells){
   // Driving the plan exactly must not report a throttle mismatch,
   // including half-decimal samples partway through a slow ramp.
   const run=new CornerRun(start,keys,1,a);
   run.press('Space',0);
   run.update(5000,null,0,0,brake,step);
   assert.equal(run.status,a.status,label);
   assert.equal(compareGas(run),null,label);
   const ref=start.create(),goal=ref.rollTravel+start.distance+1;
   assert.equal(a.condition,condition);
   if(condition==='tyres')ref.tyres.replace();
   if(condition==='cold')ref.motorTemp=22;
   if(condition==='clean')ref.contact.lane.clear();
   let result='timeout';
   for(let j=1;j<=5/dt;j++){
    const from=ref.rollTravel,v=ref.v;
    const target=a.percent/100;
    ref.tick(a.ms?Math.min(j*dt*1000/a.ms,target):target,brake,step);
    if(ref.out){result='off';break}
    if(ref.rollTravel>=goal){
     result='finished';
     const fraction=(goal-from)/(ref.rollTravel-from);
     const time=(j-1)*dt+travelTime(v,ref.v,fraction);
     const speed=Math.sqrt(v*v+(ref.v**2-v*v)*fraction)*3.6;
     assert.ok(Math.abs(a.seconds-time)<1e-8,label);
     assert.ok(Math.abs(a.speed-speed)<1e-7,label);
     min=Math.min(min,time);
     break;
    }
   }
   assert.equal(a.status,result,label);
   if(result!=='finished'){
    assert.equal(a.seconds,undefined);
    assert.ok(Math.abs(a.remaining-(goal-ref.rollTravel))<1e-8,label);
   }
   count[result]++;count.cells++;
  }
  if(min===Infinity)assert.equal(best,null);
  else assert.ok(Math.abs(best.seconds-min)<1e-8,label);
}

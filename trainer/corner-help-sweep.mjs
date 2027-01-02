// node corner-help-sweep.mjs. Replay an independently generated failure
// and check that following the suggested commands really crosses the
// exercise finish. Vary surface, brake, choke and tread wear.
import assert from 'node:assert/strict';
import {Session,dt,travelTime} from './simulation.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {StagedThrottle} from './stages.js';
import {practiceTick} from './practice.js';
import {lastExit} from './exit-trace.js';
import {cornerStarts} from './exit-trial.js';
import {CornerRun,conditions} from './corner-run.js';
import {cornerHelp,helpTimeline} from './corner-help.js';

const counts={attempts:0,finished:0,rise:0,lift:0,cap:0,none:0,steps:0};
for(const {id:venue} of venues){
 const course=circuit(venue);
 for(let i=0;i<course.lanes;i++)for(const {id} of classes){
  const k=new StagedThrottle({});
  k.select(venue,laneNumber(i,course));k.selectClass(id);
  const s=new Session(i,tunedProfile(id),course);
  s.tyres.advance(1800);s.motorTemp=56;
  s.contact.lane.film.fill(.6);s.contact.lane.warmth.fill(.3);
  for(let n=0;n<12/dt&&!s.out;n++)practiceTick(s,1,.55,0,false);
  const [start]=cornerStarts(lastExit(s.laps));
  const tag=[venue,id,i].join('/');
  assert.ok(start,tag);
  for(const condition of conditions){
   const run=new CornerRun(start,k,1,null,condition);
   run.go(0);
   while(run.active){
    const t=run.ticks;
    run.tick(1,.34+.06*i+.01*(t%3),t%23===5?i%7:0);
   }
   counts.attempts++;
   run.release('Space',5500);
   const before=JSON.stringify([run.view(),run.departure,run.seconds,run.commands,run.brakes,run.steps]);
   const solution=await cornerHelp(run);
   assert.equal(before,JSON.stringify([run.view(),run.departure,run.seconds,run.commands,run.brakes,run.steps]));
   if(run.status==='finished'){assert.equal(solution,null);counts.finished++;continue}
   assert.equal(run.status,'off',tag);
   assert.ok(run.departure.clear||run.departure.lateral);
   if(!solution){counts.none++;continue}
   const {option,example,change}=solution,timeline=helpTimeline(run,solution);
   assert.equal(example.status,'finished',tag);
   assert.ok(change<run.ticks&&change<example.ticks);
   assert.notEqual(timeline.plan[change],timeline.actual[change]);
   assert.deepEqual(timeline.plan.slice(0,change),timeline.actual.slice(0,change));
   counts[option.kind]++;
   const car=start.create();
   if(condition==='cold')car.motorTemp=22;
   if(condition==='tyres')car.tyres.replace();
   if(condition==='clean')car.contact.lane.clear();
   const origin=car.rollTravel;
   for(let n=0;n<example.ticks;n++){
    const j=Math.min(n,run.ticks-1),from=car.rollTravel-origin,v=car.v;
    assert.ok(from<start.distance+1);
    let request=run.commands[j];
    if(n>=option.at){
     if(option.kind==='lift')request=0;
     if(option.kind==='cap')request=Math.min(request,option.percent/100);
     if(option.kind==='rise')request=Math.min(request,car.triggerInput+dt*1000/option.ms);
    }
    assert.equal(example.commands[n],request);
    assert.equal(example.brakes[n],run.brakes[j]);
    assert.equal(example.steps[n],run.steps[j]);
    if(n===change){
     assert.deepEqual(example.reviewFrame(n).view,run.reviewFrame(n).view);
     assert.deepEqual(example.reviewFrame(n).view,example.view(car));
    }
    car.tick(request,run.brakes[j],run.steps[j]);
    assert.ok(!car.out,tag);
    if(n===example.ticks-1){
     const distance=car.rollTravel-origin;
     assert.ok(distance>=start.distance+1);
     const t=n*dt+travelTime(v,car.v,(start.distance+1-from)/(distance-from));
     assert.ok(Math.abs(t-example.seconds)<1e-8,tag);
    }
    counts.steps++;
   }
  }
 }
 console.log(venue,JSON.stringify(counts));
}
assert.equal(counts.attempts,1280);
assert.ok(counts.lift&&counts.cap);
assert.equal(counts.finished+counts.rise+counts.lift+counts.cap+counts.none,counts.attempts);

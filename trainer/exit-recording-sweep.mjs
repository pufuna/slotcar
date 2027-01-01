// Run from trainer with node exit-recording-sweep.mjs. Compare the solo
// recording to an uninstrumented session, including the marshal's return.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';
import {classes} from './classes.js';
import {practiceTick} from './practice.js';
import {beforeExit,lastExit,wheelspin} from './exit-trace.js';
import {gripTimeline,tractionReadout} from './exit-grip.js';
import {unseated} from './motion.js';
import {releaseFrame,endFrame,filmPose} from './exit-film.js';
import {filmRPM,filmVoice,railFrames} from './exit-audio.js';
import {carSound} from './motor.js';
import {cornerStarts} from './exit-trial.js';
import {CornerRun} from './corner-run.js';
import {StagedThrottle} from './stages.js';

let cases=0,ticks=0,clear=0,lateral=0,short=0,frames=0,rail=0,starts=0;
for(const {id:venue} of venues){
 const course=circuit(venue);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++){
  const profile=tunedProfile(id,'black');
  for(const worn of [false,true])for(const [rise,start] of [[0,0],[75,55],[100,0]]){
   const lane=laneNumber(i,course),keys=new StagedThrottle({});
   keys.select(venue,lane);keys.setRise(rise,start);
   const p=new Session(i,profile,course),ref=new Session(i,profile,course);
   if(worn)for(const s of [p,ref])s.tyres.advance(1800);
   let steps=0;
   const rpm=[],walls=[],controls=[];
   const capture=(s,clear,lateral,request)=>controls.push([s.throttle,request]);
   while(!p.out&&steps<12/dt){
    const gas=keys.sample(1,dt);
    const ratio=ref.tyres.ratio;
    practiceTick(p,gas,.55,0,false);ref.tick(gas,.55,0,capture);
    // Force sampling precedes this tick's tyre wear.
    rpm.push(Math.round(60*carSound(ref,ref).shaftHz*ratio/ref.tyres.ratio));
    for(const field of ['v','s','slide','out','overload','guideRise','guideVelocity','motorTemp','spin'])
     assert.equal(p[field],ref[field],field);
    steps++;
   }
   const r=lastExit(p.laps);
   assert.ok(p.out&&r,venue+' '+id+' '+lane);
   assert.equal(r.distance.at(-1),ref.s);
   assert.equal(r.speed.length,Math.min(steps,121));
   assert.ok(beforeExit(r,0)<=500&&beforeExit(r,r.speed.length-1)===0);
   assert.ok(Math.abs(r.speed.at(-1)-Math.hypot(ref.loose.vx,ref.loose.vz)*3.6)<1e-8);
   assert.equal(r.gas.at(-1),keys.level*100);
   assert.equal(r.lateral,r.load.at(-1)>100);
   assert.equal(r.clear,r.lift.at(-1)===r.depth);
   assert.ok(r.clear||r.lateral);
   if(r.clear)clear++;
   if(r.lateral)lateral++;
   if(r.speed.length<121)short++;
   const sample=filmVoice(r,course,p.track);
   rpm.slice(-r.speed.length).forEach((actual,i)=>assert.equal(filmRPM(r,i),actual));
   let anchor=releaseFrame(r),hit=false,hits=0;
   while(p.out>0&&steps<15/dt){
    if(!ref.loose.rest){
     const b=unseated(ref.loose,ref.car),view=filmPose(r,p.track,anchor);
     assert.equal(endFrame(r),anchor++);
     for(const k of ['x','y','z','yaw','pitch','roll'])assert.equal(view.body[k],b[k]);
     assert.equal(view.drive,ref.driveTravel);
     assert.equal(view.roll,ref.rollTravel);
     assert.equal(view.wheel,ref.wheelSpeed);
     assert.equal(view.speed,Math.hypot(b.vx,b.vz)*3.6);
     const v=sample(anchor-1),tone=carSound(v,v),reference=carSound(ref,ref);
     for(const key of ['detached','powered','shaftHz','base','speed','slip','pan','distance'])assert.equal(tone[key],reference[key],key);
     assert.equal(filmRPM(r,anchor-1),Math.round(60*reference.shaftHz));
     if(b.hits>hits){hit=true;walls.push(anchor-1);hits=b.hits}
     frames++;
    }
    practiceTick(p,0,.55,0,false);ref.tick(0,.55,0);
    assert.equal(p.out,ref.out);steps++;
   }
   assert.deepEqual(railFrames(r),walls);
   const timeline=gripTimeline(r,wheelspin(r),endFrame(r));
   assert.doesNotMatch(timeline.bar+timeline.line+timeline.fill,/NaN|Infinity/);
   const expected=[];
   controls.slice(-r.speed.length).forEach(([power,request],i)=>{
    assert.ok(Number.isFinite(request)&&request>=0);
    assert.equal(r.power[i],power);assert.equal(r.request[i],request);
    const reading=tractionReadout(r,i);
    assert.equal(reading.over,request>1);
    if(request>1&&!(r.request[i-1]>1))expected.push(i);
   });
   assert.deepEqual(timeline.starts,expected);
   assert.equal(tractionReadout(r,releaseFrame(r)+.01),null);
   if(hit)rail++;
   assert.equal(endFrame(r),anchor-1);
   assert.equal(filmPose(r,p.track,endFrame(r)).speed,0);
   assert.equal(p.out,0);
   const seeds=cornerStarts(r);
   assert.ok(seeds.length,venue+' '+id+' '+lane);
   for(const seed of seeds){
    const repeat=new CornerRun(seed,keys);
    repeat.go(0);
    for(let j=seed.at;j<r.gas.length;j++){
     assert.ok(repeat.active);
     assert.ok(Math.abs(repeat.car.s-r.distance[j])<1e-8);
     repeat.tick(r.gas[j]/100,r.brake[j]/100,r.choke[j]);
    }
    assert.equal(repeat.status,'off');
    assert.ok(Math.abs(repeat.distance-seed.distance)<1e-8);
    assert.ok(repeat.view().loose);
    starts++;
   }
   assert.equal(lastExit(p.laps),r);
   assert.equal(p.s,ref.s);assert.equal(p.clock,ref.clock);
   assert.deepEqual(p.damage,ref.damage);assert.deepEqual(p.tyres,ref.tyres);
   assert.deepEqual(p.laps,ref.laps);
   ticks+=steps;cases++;
  }
 }
 console.log(venue,{cases,ticks,clear,lateral,short});
 console.log('Replay frames',frames,'runs with rail impact',rail,'reproduced exits',starts);
}

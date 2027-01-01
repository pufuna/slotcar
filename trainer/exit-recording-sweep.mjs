// Run from trainer with node exit-recording-sweep.mjs. Compare the solo
// recording to an uninstrumented session, including the marshal's return.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';
import {classes} from './classes.js';
import {practiceTick} from './practice.js';
import {beforeExit,lastExit} from './exit-trace.js';
import {unseated} from './motion.js';
import {releaseFrame,endFrame,filmPose} from './exit-film.js';
import {StagedThrottle} from './stages.js';

let cases=0,ticks=0,clear=0,lateral=0,short=0,frames=0,rail=0;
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
   while(!p.out&&steps<12/dt){
    const gas=keys.sample(1,dt);
    practiceTick(p,gas,.55,0,false);ref.tick(gas,.55,0);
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
   let anchor=releaseFrame(r),hit=false;
   while(p.out>0&&steps<15/dt){
    if(!ref.loose.rest){
     const b=unseated(ref.loose,ref.car),view=filmPose(r,p.track,anchor);
     assert.equal(endFrame(r),anchor++);
     for(const k of ['x','y','z','yaw','pitch','roll'])assert.equal(view.body[k],b[k]);
     assert.equal(view.drive,ref.driveTravel);
     assert.equal(view.roll,ref.rollTravel);
     assert.equal(view.speed,Math.hypot(b.vx,b.vz)*3.6);
     if(b.hits)hit=true;
     frames++;
    }
    practiceTick(p,0,.55,0,false);ref.tick(0,.55,0);
    assert.equal(p.out,ref.out);steps++;
   }
   if(hit)rail++;
   assert.equal(endFrame(r),anchor-1);
   assert.equal(filmPose(r,p.track,endFrame(r)).speed,0);
   assert.equal(p.out,0);
   assert.equal(lastExit(p.laps),r);
   assert.equal(p.s,ref.s);assert.equal(p.clock,ref.clock);
   assert.deepEqual(p.damage,ref.damage);assert.deepEqual(p.tyres,ref.tyres);
   assert.deepEqual(p.laps,ref.laps);
   ticks+=steps;cases++;
  }
 }
 console.log(venue,{cases,ticks,clear,lateral,short});
 console.log('Replay frames',frames,'runs with rail impact',rail);
}

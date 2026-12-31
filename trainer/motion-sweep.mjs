// node motion-sweep.mjs — same elapsed time, four render cadences.
// Keep the 240 Hz integrator common, as in the actual game.
import assert from 'node:assert/strict';
import {venues,circuit} from './track.js';
import {classes} from './classes.js';
import {Session,dt} from './simulation.js';
import {tunedProfile} from './setup.js';
import {playback} from './playback.js';
import {shellMotion} from './shell-motion.js';

const rates=[30,60,75,144],base=3600;
const step=base*dt;
let max=0,samples=0,pairs=0,ties=0,stopped=0;
for(const venue of venues){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let n=0;n<course.lanes;n++){
  const profile=tunedProfile(id),s=new Session(n,profile,course);
  const control=new Session(n,profile,course);
  const label=venue.id+'/'+id+'/'+n;
  const schedules=rates.map(hz=>({period:base/hz,next:0}));
  for(let i=0;i<8/dt;i++){
   const gas=i<3/dt?.17:i<6/dt?1:0;
   s.tick(gas);control.tick(gas);
   const from=i*step;
   let time=-1,previous;
   for(const schedule of schedules){
    if(schedule.next>=from+step)continue;
    const moment=schedule.next;
    const view=playback(s,(moment-from)/step);
    const y=shellMotion(s,view);
    assert.ok(Number.isFinite(y)&&y>=-.11&&y<=.16,label);
    if(view.loose||s.out){stopped++;assert.equal(y,0)}
    if(time===moment){assert.equal(y,previous,label);ties++}
    max=Math.max(max,Math.abs(y));samples++;
    time=moment;previous=y;schedule.next+=schedule.period;
   }
   assert.equal(s.s,control.s,label);assert.equal(s.v,control.v,label);
  }
  assert.deepEqual(s.laps,control.laps,label);
  assert.deepEqual(s.damage,control.damage,label);
  assert.deepEqual(s.mechanics,control.mechanics,label);
  pairs++;
 }
 console.log(venue.id,{pairs,samples,ties,stopped,max});
}
assert.equal(pairs,320);
assert.ok(stopped>0&&ties>0&&max>.01);

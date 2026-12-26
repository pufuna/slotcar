// node recovery-sweep.mjs > recovery.csv
// --baseline allows the same checks to measure the pre-0.99.2 build.
import assert from 'node:assert/strict';
import {isDeepStrictEqual as same} from 'node:util';
import {Session,dt} from './simulation.js';
import {changePracticeLane,finishPracticeDeslot} from './practice.js';
import {tunedProfile} from './setup.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {freshLanes,createSeries,TimedHeat} from './competition.js';
import {GroupPractice} from './group-practice.js';
import {countedPart} from './pit-service.js';
import {worst} from './damage.js';

const baseline=process.argv.includes('--baseline');
const steady=()=>.999;
function crash(s,delay){
 for(let i=0;i<5/dt&&!s.out;i++)s.tick(1);
 for(let i=0;i<delay;i++)s.tick(0);
 assert.ok(s.out&&s.started&&s.loose);
}
console.log('venue,class,delay_ticks,lanes,rail_damage,solo_damage_mismatch,solo_time_mismatch,group_damage_mismatch,qual_damage_mismatch');
for(const {id} of venues)for(const car of classes){
 const course=circuit(id),profile=tunedProfile(car.id);
 for(const delay of [0,5,45,343]){
  let damaged=0,solo=0,clock=0,group=0,qual=0;
  for(let i=0;i<course.lanes;i++){
   const j=(i+1)%course.lanes;
   const control=new Session(i,profile,course);
   crash(control,delay);finishPracticeDeslot(control);
   if(worst(control.damage))damaged++;
   const original=new Session(i,profile,course);
   crash(original,delay);
   const next=changePracticeLane(original,j,freshLanes());
   if(!same(control.damage,next.damage))solo++;
   if(control.clock!==next.clock)clock++;
   if(!baseline)for(const key of ['motorTemp','mechanics','driveTravel','rollTravel','tyres','offs'])
    assert.deepEqual(next[key],control[key],key);
   assert.ok(!next.started&&!next.laps.length&&!next.out&&!next.loose);
   const lanes=freshLanes(),a=new Session(i,profile,course,lanes[i]),b=new Session(j,profile,course,lanes[j]);
   const race=new GroupPractice(a,[b],0,1,lanes,steady);
   crash(a,delay);
   b.clock=a.clock;const end=a.clock;
   assert.ok(race.rotate(j));
   if(!same(control.damage,race.player.damage))group++;
   assert.ok(race.cars.every(s=>s.clock===end&&!s.out&&!s.loose&&!s.started));
   const series=createSeries({model:car.id,course:id,count:2,russian:true,setup:profile.setup,
    lane:laneNumber(i,course),level:1,duration:60},steady);
   const h=new TimedHeat(series,course,profile,[freshLanes()],steady),s=h.player;
   crash(s,delay);
   const part=countedPart(s),time=s.lapTime;
   h.tick=h.limit;s.clock=h.tick*dt;s.lapStart=s.clock-time;
   h.complete();
   const row=series.pilots[0].history[0];
   assert.ok(s.finish===60&&row.score.laps===0&&row.score.part===part&&Math.abs(row.score.seconds-time)<1e-8);
   if(!same(control.damage,row.damage))qual++;
  }
  console.log([id,car.id,delay,course.lanes,damaged,solo,clock,group,qual].join(','));
  if(!baseline)assert.equal(solo+clock+group+qual,0);
 }
}

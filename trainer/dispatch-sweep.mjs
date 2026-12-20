// node dispatch-sweep.mjs > calls.csv
// Full-speed physics and checkpoint round trips. Run one ES-24 session
// to the entire preparation limit, and end the remaining outings early.
import assert from 'node:assert/strict';
import {callPlan} from './custody.js';
import {assignedLane,createSeries,freeLanes,freshLanes,pickLane,protocol,TimedHeat} from './competition.js';
import {loadCup,saveCup} from './tour-ui.js';
import {tunedProfile} from './setup.js';
import {driver} from './racing.js';
import {circuit,laneNumber,venues} from './track.js';
import {dt} from './simulation.js';

console.log('course,model,slot,seconds,practice_laps,warmup_laps,race_laps,tyre_seconds,clearance_mm');
for(const venue of venues)for(const model of ['es24','es32','f132']){
 const course=circuit(venue.id),car=tunedProfile(model);
 const count=2,level=2;
 let seed=3425;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 let series=createSeries({course:course.id,model,setup:car.setup,russian:true,count,level,entry:2,lane:3,duration:60},rng);
 let banks=[freshLanes()];
 const store={setItem(key,data){this.data=data},getItem(){return this.data}};
 function drive(mode,seconds){
  const heat=new TimedHeat(series,course,car,banks,rng,mode);
  const own=driver(heat.player,level,rng);
  while(!heat.results&&heat.tick<seconds/dt)heat.step(heat.tick<0?0:own(heat.tick),.55,0);
  heat.complete();
  if(heat.qual)banks=series.groups.map(freshLanes);
  assert.ok(saveCup(series,banks,store));
  ({series,banks}=loadCup(store));
  return heat;
 }
 drive(false,60);
 const choices=freeLanes(series);
 const lane=choices.at(-1);
 assert.ok(pickLane(series,lane));
 assert.ok(callPlan(series).practice);
 const score=protocol(series);
 const seconds=model==='es24'&&venue.id==='orsk'?1800:30;
 const training=drive('practice',seconds);
 assert.equal(training.limit*dt,1800);
 assert.equal(series.prepared.seconds,seconds);
 assert.ok(!callPlan(series).practice&&callPlan(series).warmup);
 assert.deepEqual(freeLanes(series),[]);
 const minute=drive(true,60);
 assert.equal(callPlan(series),undefined);
 assert.equal(protocol(series),score);
 assert.equal(assignedLane(series,0),lane);
 const heat=drive(false,60);
 for(const h of [training,minute,heat])assert.equal(laneNumber(h.player.index,course),lane);
 assert.deepEqual(series.handover.map(r=>r.action),['qual','practice','warmup','start']);
 assert.equal(series.pilots[0].history.length,2);
 assert.ok(training.player.tyres.seconds>0&&Number.isFinite(heat.player.tyres.clearance));
 assert.ok(minute.player.tyres.seconds>=training.player.tyres.seconds);
 const laps=h=>h.player.laps.length;
 console.log([venue.id,model,lane,seconds,laps(training),laps(minute),laps(heat),
  training.player.tyres.seconds.toFixed(2),training.player.tyres.clearance.toFixed(4)].join(','));
}

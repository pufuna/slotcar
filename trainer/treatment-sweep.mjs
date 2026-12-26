// node treatment-sweep.mjs > treatment.csv
// Deterministic service and checkpoint fixtures, not lap-time estimates.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {createSeries,TimedHeat,freshLanes} from './competition.js';
import {saveCup,loadCup} from './tour-ui.js';
import {qualifyingRuns} from './ru-race.js';
import {venues,circuit} from './track.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';
import {changePair,refitPlan,refitPractice,spareFit} from './refit.js';
import {afterService,changePracticeLane} from './practice.js';

const random=()=>.999;
function practice(course,car){
 const bank=freshLanes();
 for(let index=0;index<course.lanes;index++){
  const first=new Session(index,car,course,bank[index]);
  first.tyres.advance(120,126,-.28);
  first.wheelTravel=940;
  const s=changePair(first);
  s.tyres.advance(600,600,.28);
  s.wheelTravel=4800;s.motorTemp=56;s.damage.axle=.12;s.mechanics.gear=.25;
  s.started=true;s.clock=720;s.lapStart=718.32;s.s=8.2;
  const preview=refitPlan(s,car,true);
  assert.equal(s.tyres.surfaceAge,600);
  const fresh=refitPractice(s,car,{renew:true});
  afterService(fresh);
  assert.deepEqual(fresh.tyres,preview.tyres);
  assert.ok(fresh.tyres.grip>s.tyres.grip&&fresh.tyres.drag>s.tyres.drag);
  for(const key of ['diameter','split','leftLoss','rightLoss','clearance','exposure','seconds','gearGap']){
   assert.equal(s.tyres[key],fresh.tyres[key]);
  }
  for(const key of ['clock','s','lapStart','mechanics','damage','motorTemp','wheelTravel']){
   assert.deepEqual(fresh[key],s[key]);
  }
  const moved=changePracticeLane(fresh,(index+1)%course.lanes,bank);
  assert.deepEqual(moved.tyres,fresh.tyres);
  assert.deepEqual(spareFit(moved).tyres,first.tyres);
  const back=changePair(moved,true);
  assert.equal(back.wheelTravel,940);
  assert.deepEqual(back.tyres,first.tyres);
  assert.deepEqual(changePair(back,true).tyres,fresh.tyres);
 }
}
function rotation(course,car,russian){
 let series=createSeries({model:car.id,course:course.id,setup:car.setup,tyres:car.tyres,
  russian,count:8,lane:1,level:1,duration:60,qual:60},random);
 let banks=[freshLanes()],last=null,transfers=0;
 const visited=new Set(),store=new Map();
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const heats=course.lanes+qualifyingRuns(series.config);
 for(let round=0;round<heats;round++){
  const heat=new TimedHeat(series,course,car,banks,random);
  if(!heat.qual)visited.add(heat.sessions[0].index);
  for(const [id,s] of heat.sessions.entries()){
   if(last){
    assert.deepEqual(s.tyres,last[id].tyres);
    assert.deepEqual(s.mechanics,last[id].mechanics);
    assert.equal(s.damage.axle,last[id].damage.axle);
    transfers++;
   }
   s.tyres.advance(60,60+(id+round)/10,Math.sin(id+round)/2);
   s.damage.axle=.05;s.mechanics.gear+=.01;
   s.laps=[{time:5+id/10}];s.clock=60;s.lapStart=58;
  }
  heat.complete();
  last=heat.sessions;
  assert.ok(saveCup(series,banks,storage));
  ({series,banks}=loadCup(storage));
 }
 assert.ok(series.done);assert.equal(visited.size,8);assert.equal(transfers,8*(heats-1));
 return transfers;
}
console.log('course,class,practiceLanes,clubTransfers,russianTransfers');
for(const venue of venues){
 const course=circuit(venue.id);
 for(const {id} of classes){
  const car=tunedProfile(id,'black',{treatment:'sticky'});
  practice(course,car);
  const club=rotation(course,car,false),ru=rotation(course,car,true);
  console.log([course.id,id,course.lanes,club,ru].join(','));
 }
}

import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {PracticeCase,changePracticeLane,practiceTick,finishPracticeDeslot} from './practice.js';
import {classes} from './classes.js';
import {circuit,venues} from './track.js';
import {freshLanes} from './competition.js';
import {driver} from './racing.js';
import {changePair,refitPractice,spareFit} from './refit.js';
import {tunedProfile} from './setup.js';
import {traceFor} from './practice-trace.js';
// Cycle all eight builds at each pilot station. A new lane has a clean
// lap cursor but belongs to exactly the same worn, cooling model.
let laps=0,returns=0;
for(const v of venues.filter(v=>!v.plan)){
 const road=circuit(v.id),lanes=freshLanes(),box=new PracticeCase(),log=new Map();
 let active;
 for(let idx=0;idx<8;idx++){
  if(active)active=changePracticeLane(active,idx,lanes);
  for(const entry of classes){
   const {id}=entry,p=tunedProfile(id);
   if(active){
    const fromCase=box.preview(active,p,lanes);
    const copy=box.preview(active,p,lanes);
    assert.deepEqual(copy.laps,fromCase.laps);
    active=refitPractice(box.exchange(active,fromCase),p);
   }else active=new Session(idx,p,road,lanes[idx]);
   assert.equal(active.index,idx);
   assert.equal(active.otherLaps||0,idx);
   assert.equal(active.contact.lane,lanes[idx]);
   if(idx>0){
    const last=log.get(id);
    assert.equal(active.otherLanes.get(idx-1)[0],last.lap);
    assert.equal(traceFor(last.lap),last.trace);
    assert.ok(active.motorTemp<=last.temp&&active.motorTemp>=22);
    assert.deepEqual(active.tyres,last.tyres);
    assert.deepEqual(active.damage,last.damage);
    assert.deepEqual(active.mechanics,last.mech);
    assert.equal(active.wheelTravel,last.dist);
    assert.equal(spareFit(active).wheelTravel,last.spare);
    returns++;
   }
   const agent=driver(active,1.3,()=>.9);
   for(let tick=0;tick<240*50&&!active.laps.length;tick++){
    practiceTick(active,agent(tick),.55,0,false);box.advance(dt);
   }
   assert.equal(active.laps.length,1,id+' '+idx);
   const lap=active.laps[0],trace=traceFor(lap);
   assert.ok(trace);
   finishPracticeDeslot(active);
   // Remove the first pair on lane index 0 and put it back on index 4.
   if(!idx||idx===4)active=changePair(active,idx===4);
   log.set(id,{lap,trace,temp:active.motorTemp,tyres:active.tyres,damage:active.damage,mech:active.mechanics,dist:active.wheelTravel,spare:spareFit(active).wheelTravel});
   laps++;
  }
 }
 console.log(v.id,{laps,returns});
}
assert.equal(laps,320);
assert.equal(returns,280);

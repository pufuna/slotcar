// node motor-trial-sweep.mjs > comparison.csv
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {motorTrials} from './motor-trials.js';
import {trialLap} from './opponents.js';
import {venues,circuit,laneIndex} from './track.js';

// Every second flying lap starts from a separate session on slot 2.
// A deslot leaves the cell empty. Never report a zero-second lap.
console.log('course,lane,class,drive,frame,comparison,ru_eligible,reference_ms,trial_ms,delta_ms');
for(const v of venues.filter(v=>!v.plan)){
 const course=circuit(v.id),lane=laneIndex(2,course);
 const measure=profile=>Math.round(trialLap(profile,course,lane,2)*1000);
 for(const {id} of classes)for(const drive of ['dc','bldc']){
  const base=tunedProfile(id,null,{drive});
  const reference=measure(base);
  const legal=new Set(motorTrials(base,true).map(t=>t.code));
  for(const {code,car} of motorTrials(base)){
   assert.equal(legal.has(code),!car.kit.issues.length);
   for(const k of ['frame','drive','board','rim','pinion','spur','compound','clearance','ballast']){
    assert.equal(car.setup[k],base.setup[k]);
   }
   const time=measure(car),delta=time-reference;
   assert.ok(time>0&&reference>0);
   console.log([v.id,2,id,drive,car.setup.frame,code,Number(legal.has(code)),...[
    reference,time,delta
   ].map(x=>Number.isFinite(x)?x:'')].join(','));
  }
  assert.equal(reference,measure(base));
 }
}

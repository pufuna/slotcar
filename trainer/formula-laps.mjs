// node formula-laps.mjs > laps.csv
// Two laps with an expert driver and no injected mistakes. Only time
// the flying lap. Each run starts with fresh tyres and a clean lane.
import assert from 'node:assert/strict';
import {venues,circuit,laneIndex} from './track.js';
import {choices,tunedProfile} from './setup.js';
import {trialLap} from './opponents.js';

console.log('track,lane,armature,magnets,lap_s');
for(const {id} of venues){
 const course=circuit(id);
 for(let n=1;n<=8;n++){
  for(const rotor of choices('f132').rotor[1]){
   const sets=choices('f132',{rotor}).segments?.[1]??[2];
   for(const segments of sets){
    const p=tunedProfile('f132',null,{rotor,segments});
    const seconds=trialLap(p,course,laneIndex(n,id),2);
    assert.ok(Number.isFinite(seconds)&&seconds>0,[id,n,rotor,segments].join('/'));
    console.log([id,n,p.kit.armature.name,segments,seconds.toFixed(5)].join(','));
   }
  }
 }
}

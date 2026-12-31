// Run node solder-sweep.mjs. Game-driver laps are regression checks,
// not physical measurements of the life or strength of a solder joint.
import assert from 'node:assert/strict';
import {Session} from './simulation.js';
import {slots} from './drawer.js';
import {driver} from './racing.js';
import {venues,circuit} from './track.js';
import {afterService,practiceTick,changePracticeLane} from './practice.js';
import {freshLanes} from './competition.js';
import {SolderJob,solderable,fitSolder} from './solder-job.js';
import {tunedProfile} from './setup.js';

let covered=0;
for(const venue of venues){
 const c=circuit(venue.id);
 for(const id of slots){
  const profile=tunedProfile(id);
  if(!solderable(profile))continue;
  const runs=[];
  for(let i=0;i<c.lanes;i++){
   const lanes=freshLanes(),s=new Session(i,profile,c,lanes[i]);
   const seat=(i%2?-1:1)*.02,temp=s.motorTemp;
   const job=new SolderJob(s,seat);
   job.advance(3);
   for(const side of [0,1]){
    job.choose(side);job.touch(true);job.advance(2);
    job.feed();job.advance(1.5);job.touch(false);job.advance(1.5);
   }
   assert.ok(fitSolder(s,job));
   afterService(s);
   assert.ok(s.motorTemp>temp);
   assert.equal(s.mechanics.motorSeat,seat);
   const pilot=driver(s,2,()=>.999);
   for(let j=0;j<8000&&!s.laps.length;j++)practiceTick(s,pilot(j),.55,0,false);
   const lap=s.laps[0];
   assert.ok(lap?.time>0&&Number.isFinite(s.motorTemp),[venue.id,id,i,lap?.time].join());
   const moved=changePracticeLane(s,(i+1)%c.lanes,lanes);
   assert.equal(moved.mechanics.motorSeat,seat);
   assert.equal(moved.motorTemp,s.motorTemp);
   runs.push(lap.time.toFixed(3));covered++;
  }
  console.log(venue.id,id,...runs);
 }
}
assert.equal(covered,240);
console.log(covered,'post-solder laps and transfers OK');

// Run node truer-sweep.mjs to recheck installation, driving and lane transfers.
// Times are diagnostics from the game driver, not real-world reference times.
import assert from 'node:assert/strict';
import {Session} from './simulation.js';
import {slots} from './drawer.js';
import {driver} from './racing.js';
import {venues,circuit} from './track.js';
import {afterService,practiceTick,changePracticeLane} from './practice.js';
import {freshLanes} from './competition.js';
import {TruingPass,fitTruedPair} from './truing.js';
import {tunedProfile} from './setup.js';
import {diameters} from './bench-measure.js';
let covered=0;
for(const venue of venues){
 const c=circuit(venue.id);
 for(const id of slots){
  const profile=tunedProfile(id,id==='prod32'?'colour':null);
  const runs=[];
  for(let i=0;i<c.lanes;i++){
   const lanes=freshLanes(),old=new Session(i,profile,c,lanes[i]);
   old.tyres.advance(690,690,i%2?-.78:.78);
   const p=new TruingPass(old.tyres);
   p.motor(true);p.request(1);p.advance(5);
   const s=fitTruedPair(old,p);
   afterService(s);
   assert.equal(diameters(s.tyres).delta,0);
   const pilot=driver(s,2,()=>.999);
   for(let j=0;j<8000&&!s.laps.length;j++)practiceTick(s,pilot(j),.55,0,false);
   const lap=s.laps[0];
   assert.ok(lap?.time>0&&lap.clearance<.6&&lap.clearance>.5,[venue.id,id,i,lap?.time,lap?.clearance].join());
   const moved=changePracticeLane(s,(i+1)%c.lanes,lanes);
   assert.deepEqual(diameters(moved.tyres),diameters(s.tyres));
   assert.equal(moved.tyres.seconds,s.tyres.seconds);
   assert.equal(moved.tyres.clearance,s.tyres.clearance);
   runs.push(lap.time.toFixed(3));covered++;
  }
  console.log(venue.id,id,...runs);
 }
}
assert.equal(covered,320);
console.log(covered,'post-cut laps, wear and transfers OK');

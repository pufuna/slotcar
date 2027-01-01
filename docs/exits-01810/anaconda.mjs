// Run from the repository root with node docs/exits-01810/anaconda.mjs.
// Use --samples to export the central pair of fresh-tyre runs as JSON.
import assert from 'node:assert/strict';
import {Session,dt} from '../../trainer/simulation.js';
import {tunedProfile} from '../../trainer/setup.js';
import {circuit,laneIndex} from '../../trainer/track.js';
import {practiceTick} from '../../trainer/practice.js';
import {StagedThrottle} from '../../trainer/stages.js';
import {lastExit} from '../../trainer/exit-trace.js';

const course=circuit('anaconda'),index=laneIndex(3,course);
const profile=tunedProfile('prod24','black');
function run(delay,age,release=8.8,reapply=10.2){
 const s=new Session(index,profile,course);
 s.tyres.advance(age*60);
 const keys=new StagedThrottle({});
 keys.select(course.id,3);
 const partial=keys.values[1]/100;
 assert.equal(partial,.55);
 const steps=Math.round(delay/1000/dt);
 const samples=[];
 let on;
 for(let i=0;i<800&&!s.out&&s.s<15;i++){
  const at=s.s;
  if(at>reapply)on??=i;
  const target=on!=null?(i-on<steps?partial:1):at>release?0:i<30?partial:1;
  const gas=keys.sample(target,dt);
  practiceTick(s,gas,.55,0,false);
  // Same sampling position as the journal. Recover velocity before
  // deslot() clears it on the final tick of an unsuccessful attempt.
  const speed=s.out?lastExit(s.laps).speed.at(-1):s.v*3.6;
  if(at>=8)samples.push([at,speed,gas*100]);
 }
 const exit=lastExit(s.laps);
 assert.ok(on!=null&&(s.s>=15||exit?.lateral));
 return {passed:s.s>=15,distance:s.s,load:exit?.load.at(-1),samples};
}

const delays=[0,150,200,225,250,275,300,325,350];
const table=delays.map(ms=>{
 const row={ms};
 for(const age of [0,30]){
  let count=0;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   if(run(ms,age,8.8+i*.05,10.2+j*.05).passed)count++;
  }
  row[age?'worn':'fresh']=count;
 }
 return row;
});
const full=run(0,0),staged=run(250,0);
assert.ok(!full.passed&&staged.passed);
assert.equal(full.distance.toFixed(2),'11.65');
assert.equal(full.samples.at(-1)[1].toFixed(1),'41.4');
assert.equal(full.load.toFixed(1),'109.2');
assert.equal(table[0].fresh+table[0].worn,0);
const quarter=table.find(r=>r.ms===250);
assert.equal(quarter.fresh+quarter.worn,50);
if(process.argv.includes('--samples'))console.log(JSON.stringify({full,staged,table}));
else console.table(table);

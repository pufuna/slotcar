// node exit-conditions-sweep.mjs [--detail]
// A sensitivity check for 1:24, not a population deslot rate. Compare
// identical launches, including opposite changes hidden by equal totals.
import assert from 'node:assert/strict';
import {venues,circuit,lane,laneNumber} from './track.js';
import {Session,dt} from './simulation.js';
import {StagedThrottle} from './stages.js';
import {tunedProfile} from './setup.js';
import {pressSnapshot} from './exit-trial.js';
import {conditions,cornerCar} from './corner-run.js';

assert.equal(dt,1/240);
assert.equal(conditions[0],'recorded');
const totals={};
let cases=0;
for(const {id:venue} of venues){
 const course=circuit(venue);
 for(let i=0;i<course.lanes;i++){
  const path=lane(i,course),number=laneNumber(i,course);
  let peak=0,bend=0;
  for(let n=0;n<path.length*100;n++){
   const k=Math.abs(path.pose(n/100).k);
   if(k>peak&&Math.abs(path.pose(n/100+.25).k)<k*.8){peak=k;bend=n/100}
  }
  assert.ok(peak>0);
  for(const id of ['es24','prod24','junior24','g7'])for(const v of [2.2,3.5,4.5,5.3]){
   const s=new Session(i,tunedProfile(id),course);
   s.started=true;s.motorTemp=56;
   s.tyres.advance(3000);s.contact.lane.film.fill(.6);s.contact.lane.warmth.fill(.3);
   s.s=bend;s.v=s.wheelSpeed=v;
   s.slide=s.turn=v*v*s.track.pose(bend).k/s.car.grip;
   const start={create:()=>pressSnapshot(s)};
   for(const setup of ['full','80','rise','punch']){
    const outcomes={};
    for(const mode of conditions){
     const a=cornerCar(start,mode),k=new StagedThrottle({});
     k.select(venue,number);k.selectClass(id);
     if(setup==='rise')k.setRise(100);
     if(setup==='punch')k.setRise(75,55);
     for(let j=0;j<30&&!a.out;j++)a.tick(k.sample(setup==='80'?.8:1,dt),.55,0);
     outcomes[mode]=!!a.out;
     const row=(totals[id]??={})[mode]??={off:0,gained:0,lost:0};
     if(a.out)row.off++;
     if(outcomes.recorded&&!a.out)row.gained++;
     if(!outcomes.recorded&&a.out)row.lost++;
    }
    if(process.argv.includes('--detail')&&new Set(Object.values(outcomes)).size>1){
     console.log({venue,number,id,v,setup,bend,outcomes});
    }
    cases++;
   }
  }
 }
}
assert.equal(cases,2560);
console.log(JSON.stringify({cases,totals},null,2));

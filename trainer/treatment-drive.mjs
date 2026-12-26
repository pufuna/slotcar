// node treatment-drive.mjs > handling.csv
// Matched runs on the same pair. A deterministic pilot for whole laps,
// a speed sweep (no assumption of a single threshold) for coasting tests.
import assert from 'node:assert/strict';
import {Session} from './simulation.js';
import {venues,circuit,lane,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {driver} from './racing.js';
import {refitPractice} from './refit.js';
import {afterService} from './practice.js';

function bendCentre(path){
 // 31 signed curvature samples across 60 cm. A chicane cancels out.
 let best=0,at=0;
 for(let s=.65;s<path.length-.65;s+=.02){
  let sum=0;
  for(let j=-15;j<=15;j++)sum+=path.pose(s+j*.02).k;
  if(Math.abs(sum)>best){at=s;best=Math.abs(sum)}
 }
 assert.ok(at>0);
 return at;
}

function lap(s){
 s.preciseGate=true;
 const gas=driver(s,2,()=>.999);
 for(let i=0;i<9600&&!s.laps.length;i++)s.tick(gas(i),.55);
 assert.ok(s.laps[0]?.time>0&&Number.isFinite(s.v));
 return [s.laps[0].time.toFixed(6),s.offs];
}

function coasting(s,at,speed){
 s.s=at-.6;
 s.started=true;
 s.v=s.wheelSpeed=speed;
 for(let i=0;i<240&&!s.offs&&s.rollTravel<1.2;i++)s.tick(0,0);
 assert.ok(s.offs||s.rollTravel>=1.2);
 return !s.offs;
}

function compare(course,index,id,at){
 const profile=tunedProfile(id,'black',{treatment:'sticky'});
 const create=renew=>{
  const base=new Session(index,profile,course);
  base.tyres.advance(600,600,.28);
  base.wheelTravel=4800;
  const s=refitPractice(base,profile,{renew});
  afterService(s);
  assert.equal(base.tyres.diameter,s.tyres.diameter);
  assert.equal(s.tyres.surfaceAge,renew?0:600);
  return s;
 };
 const before=lap(create(false)),after=lap(create(true));
 let both=0,onlyBefore=0,onlyAfter=0,neither=0,firstGain='',firstLoss='';
 for(let i=30;i<=200;i++){
  const speed=i/10;
  const a=coasting(create(false),at,speed),b=coasting(create(true),at,speed);
  if(a&&b)both++;
  else if(a){onlyBefore++;firstLoss||=speed}
  else if(b){onlyAfter++;firstGain||=speed}
  else neither++;
 }
 return [course.id,id,laneNumber(index,course),...before,...after,at.toFixed(2),
  both,onlyAfter,onlyBefore,neither,firstGain,firstLoss];
}
console.log('track,class,lane,lapBefore,offsBefore,lapAfter,offsAfter,at,keptBoth,keptAfterOnly,keptBeforeOnly,offBoth,firstGainSpeed,firstLossSpeed');
for(const venue of venues){
 const course=circuit(venue.id);
 for(let i=0;i<course.lanes;i++){
  const at=bendCentre(lane(i,course));
  for(const {id} of classes)console.log(compare(course,i,id,at).join(','));
 }
}

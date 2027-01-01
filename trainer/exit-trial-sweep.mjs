// node exit-trial-sweep.mjs. Re-run each estimate as a separate drive
// from before the press, without a snapshot or the journal's recorder.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {circuit,venues,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {practiceTick,finishPracticeDeslot} from './practice.js';
import {exitTrials} from './exit-trial.js';
import {lastExit,lastPress} from './exit-trace.js';

let cases=0,comparisons=0,samples=0,earlier=0,same=0,seated=0;
for(const {id:venue} of venues.filter(v=>!v.plan)){
 const course=circuit(venue);
 for(let i=0;i<course.lanes;i++){
  const path=new Session(i,undefined,course).track;
  let peak=0,bend=0;
  for(let n=0;n<path.length*100;n++){
   const k=Math.abs(path.pose(n/100).k);
   if(k>peak){peak=k;bend=n/100}
  }
  for(const {id} of classes)for(const worn of [false,true]){
   const label=[venue,id,laneNumber(i,course),worn].join('/'),p=tunedProfile(id);
   const v=Math.sqrt(p.grip/peak);
   function setup(factor){
    const s=new Session(i,p,course),lane=s.contact.lane;
    s.started=true;s.motorTemp=worn?57:22;
    if(worn){
     s.tyres.advance(1800,1940,.3);s.mechanics.bearing=.31;s.damage.brush=.19;
     lane.warmth.fill(.71);lane.film.fill(.6);lane.time=47;
    }
    s.s=bend-.08;s.v=s.wheelSpeed=factor*v;
    s.slide=s.turn=s.v*s.v*s.track.pose(s.s).k/p.grip;
    return s;
   }
   const brake=n=>.35+(n%7)*.04,choke=n=>n%4;
   const target=n=>n<4?.91:n<8?.65:1;
   let r,factor;
   for(factor of [.98,1.08,1.17,1.25,1.4,1.6]){
    const s=setup(factor);
    practiceTick(s,0,.62,0,false);
    for(let n=0;n<120&&!s.out;n++)practiceTick(s,target(n),brake(n),choke(n),false);
    if(!s.out)continue;
    r=lastExit(s.laps);
    // Actual damage, time, tyres and surface can all change before J.
    finishPracticeDeslot(s);s.contact.lane.clear();s.replaceTyres();s.mechanics.bearing=0;
    break;
   }
   assert.ok(r,label);assert.equal(lastPress(r),1,label);
   const variants=exitTrials(r);
   assert.deepEqual(variants.map(v=>v.ms),[100,200],label);
   for(const t of variants){
    const s=setup(factor);
    s.tick(0,.62,0);
    let gas=0,off=null;
    for(let j=1;j<r.gas.length;j++){
     if(s.out){assert.equal(t.speed[j],null);assert.equal(t.wheel[j],null);assert.equal(t.power[j],null);assert.equal(t.request[j],null);continue}
     const n=j-1;
     gas=Math.min(target(n),gas+1000*dt/t.ms);
     s.tick(gas,brake(n),choke(n),(a,clear,lateral,request)=>{
      const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,label);
      close(t.power[j],a.throttle);close(t.request[j],request);
      close(t.gas[j],gas*100);close(t.speed[j],a.v*3.6);close(t.wheel[j],a.wheelSpeed);
      close(t.gap[j],100*(a.rollTravel-r.rolling[j]));
      close(t.lift[j],clear?r.depth:a.guideRise*1000);
      close(t.load[j],100*a.overload/(p.releaseLimit??.006));
      if(clear||lateral){off=j;assert.equal(t.clear,clear);assert.equal(t.lateral,lateral)}
      samples++;
     });
    }
    assert.equal(t.off,off,label);
    if(off===null)seated++;else if(off===r.gas.length-1)same++;else earlier++;
    comparisons++;
   }
   cases++;
  }
 }
 console.log(venue,{cases,comparisons,samples,seated,same,earlier});
}
assert.ok(cases&&same&&seated);

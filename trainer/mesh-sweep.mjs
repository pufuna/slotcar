// node mesh-sweep.mjs [PATH-TO-PREVIOUS-TRAINER]
// Exercise gas, brake, coasting and forced marshal returns with each
// setting. Optionally compare the unadjusted drive to the prior build.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {venues,circuit} from './track.js';
import {classes} from './classes.js';
import {Session,dt} from './simulation.js';
import {tunedProfile} from './setup.js';
import {meshFit,meshReading} from './mesh-fit.js';
import {afterService,finishPracticeDeslot} from './practice.js';

const prior=process.argv[2]&&await import(pathToFileURL(resolve(process.argv[2],'simulation.js')));
let groups=0,ticks=0,returns=0,pulses=0;
for(const venue of venues){
 const course=circuit(venue.id);
 for(const {id} of classes)for(let n=0;n<course.lanes;n++){
  const p=tunedProfile(id),label=venue.id+'/'+id+'/'+n;
  const stock=new Session(n,p,course),tight=new Session(n,p,course),loose=new Session(n,p,course);
  const old=prior&&new prior.Session(n,p,course);
  tight.mechanics.motorSeat=-.05;loose.mechanics.motorSeat=.11;
  assert.ok(meshFit(p,tight.mechanics,tight.damage).low>0,label);
  const cars=[stock,tight,loose];
  for(let i=0;i<4/dt;i++){
   const gas=i<120?.19:i<240?0:i<480?.25:i<600?0:i<840?1:0;
   const brake=i<480?.65:i<600?0:1;
   const face=loose.meshFace;
   for(const s of cars){
    s.tick(gas,brake);
    assert.ok(s.v>=0&&s.v<60&&s.meshFree>=0&&s.meshFree<.081&&Number.isFinite(s.s),label);
    ticks++;
   }
   if(face*loose.meshFace<0)pulses++;
   if(old){
    old.tick(gas,brake);
    assert.equal(stock.v,old.v,label);
    assert.equal(stock.s,old.s,label);
    assert.equal(stock.out,old.out,label);
    assert.equal(stock.mechanics.gear,old.mechanics.gear,label);
    assert.equal(stock.motorTemp,old.motorTemp,label);
   }
  }
  if(old)assert.deepEqual(stock.laps,old.laps,label);
  for(const s of cars){
   if(!s.out)s.deslot();
   finishPracticeDeslot(s);
   assert.equal(s.meshFace,0);assert.equal(s.meshFree,0);returns++;
   const before=JSON.stringify(s.mechanics);
   const fit=meshFit(p,s.mechanics,s.damage);
   for(let i=0;i<=360;i++){
    const r=meshReading(fit,i);
    assert.ok(Number.isFinite(r.free)&&r.free>=0&&r.gap>=fit.low&&r.gap<=fit.high,label);
   }
   assert.equal(before,JSON.stringify(s.mechanics));
   afterService(s);
   s.tick(.15);
   assert.ok(s.v>=0&&Number.isFinite(s.s),label);
  }
  groups++;
 }
 console.log(venue.id,{groups,ticks,pulses,returns,prior:!!prior});
}
assert.equal(groups,320);assert.ok(pulses>=320);

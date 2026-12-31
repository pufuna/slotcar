// node bed-sweep.mjs [PATH-TO-0.124.0-TRAINER]
// Compare SC54 handshakes and fixed-step replays with one worn shoulder.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {RaceStart} from './race-start.js';
import {venues,circuit} from './track.js';
import {coastTrial} from './bench.js';
import {runningService} from './mechanics.js';
const prior=name=>import(pathToFileURL(resolve(process.argv[2],name+'.js')));
const old=process.argv[2]&&await prior('simulation');
const Previous=old&&(await prior('race-start')).RaceStart;
const oldCourse=old&&(await prior('track')).circuit;
const oldProfile=old&&(await prior('setup')).tunedProfile;
function ready(mask){
 const slots=[0,5,7];
 const all=slots.map((lane,i)=>{
  const Model=(mask&(1<<i))?Previous:RaceStart;
  return new Model(!i,lane,slots);
 });
 const [host,...others]=all;
 host.loaded(0);
 let ms=2;
 const jobs=[];
 for(const player of others)jobs.push(...host.receive(player.local,player.loaded(0)[0][1],ms+=3));
 while(jobs.length){
  const [id,packet]=jobs.shift(),p=others.find(x=>x.local===id);
  for(const [,echo] of p.receive(0,packet,ms+=5))jobs.push(...host.receive(id,echo,ms+=5));
 }
 for(const p of all){
  assert.ok(p.green&&p.axleScrub&&p.preciseGate&&p.orderedHits);
  assert.equal(!!p.splitBed,!mask);
 }
}
for(let mask=0;mask<(old?8:1);mask++)ready(mask);
let groups=0,ticks=0,stops=0,uneven=0,oldTicks=0;
for(const {id:venue} of venues){
 const course=circuit(venue),previous=old&&oldCourse(venue);
 for(const {id} of classes)for(let i=0;i<course.lanes;i++){
  const profile=tunedProfile(id),label=[venue,id,i].join(' ');
  const solo=new Session(i,profile,course),peer=new Session(i,profile,course);
  const legacy=old&&new Session(i,profile,course);
  const original=old&&new old.Session(i,oldProfile(id),previous);
  if(old)legacy.splitBed=false;
  const cars=old?[solo,peer,legacy,original]:[solo,peer];
  for(const s of cars)s.tyres.advance(850,850,i%2?.83:-.83);
  for(let n=0;n<6/dt;n++){
   const gas=n<480?.18:n<660?0:n<1050?1:.14;
   for(const s of cars)s.tick(gas);
   assert.ok(Number.isFinite(solo.s)&&solo.v>=0&&solo.v<60,label);
   assert.equal(solo.s,peer.s,label);assert.equal(solo.v,peer.v,label);
   if(old){
    for(const key of ['s','v','out','wheelSpeed','gripFactor','motorTemp','offs'])assert.equal(legacy[key],original[key],label+' '+key);
    oldTicks++;
   }
   if(solo.tyres.bedLeft!==solo.tyres.bedRight)uneven++;
   ticks++;
  }
  assert.deepEqual(solo.damage,peer.damage,label);
  assert.deepEqual(solo.mechanics,peer.mechanics,label);
  assert.deepEqual(solo.laps,peer.laps,label);
  if(old){
   assert.deepEqual(legacy.mechanics,original.mechanics,label);
   assert.deepEqual(legacy.laps,original.laps,label);
  }
  while(solo.out>0)solo.tick(0);
  Object.assign(solo.mechanics,{support:.57,dry:.8,bearing:.67});
  const before=JSON.stringify([solo.mechanics,solo.motorTemp,solo.damage,solo.tyres,solo.v,solo.s,solo.clock]);
  const a=coastTrial(solo),b=coastTrial(solo,runningService(solo,['supports','bearings']));
  assert.ok(a.distance>0&&b.distance>a.distance&&a.time<b.time,label);
  assert.equal(before,JSON.stringify([solo.mechanics,solo.motorTemp,solo.damage,solo.tyres,solo.v,solo.s,solo.clock]));
  groups++;stops+=2;
 }
 console.log(venue,{groups,ticks,oldTicks,uneven,stops});
}
assert.equal(groups,320);assert.ok(uneven>0);

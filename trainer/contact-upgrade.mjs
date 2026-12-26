// Run from trainer with a trusted checkout of v0.99.0's trainer in argv[2].
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {venues,circuit} from './track.js';
import {doubleObstacle} from './contact-bend.js';
import {HeatQueue} from './racing.js';
import {RaceStart} from './race-start.js';

const older=name=>import(pathToFileURL(resolve(process.argv[2],name)));
const {HeatQueue:OldQueue}=await older('racing.js');
const {RaceStart:OldStart}=await older('race-start.js');
const {circuit:oldCourse}=await older('track.js');
const {classes:oldCars}=await older('classes.js');
const {Session:OldSession}=await older('simulation.js');

function handshake(mask){
 const seats=[5,3,4],all=seats.map((index,n)=>{
  const Model=mask&(1<<n)?OldStart:RaceStart;
  return new Model(!n,index,seats);
 });
 const [host,...guests]=all;
 host.loaded(0);
 const jobs=[];
 let now=0;
 for(const g of guests)jobs.push(...host.receive(g.local,g.loaded(0)[0][1],now+=3));
 while(jobs.length){
  const [id,p]=jobs.shift(),g=guests.find(s=>s.local===id);
  for(const [,reply] of g.receive(5,p,now+=5))jobs.push(...host.receive(id,reply,now+=5));
 }
 for(const s of all){
  assert.ok(s.green&&s.preciseGate&&s.axleScrub&&s.archDrag&&s.splitHeat);
  assert.equal(!!s.orderedHits,mask===0);
 }
 return !!all.find(s=>s.constructor===RaceStart)?.orderedHits;
}

function simulate(id,car,order,mode,batch){
 const setup=doubleObstacle(circuit(id),3,car,car.id==='g7'?31:car.id==='prod32'?18:.92*car.power/car.emf);
 const previous=mode==='old';
 const cars=previous?setup.map(s=>{
  const c=new OldSession(s.index,oldCars.find(p=>p.id===car.id),oldCourse(id));
  c.v=s.v;
  if(s.loose){c.deslot();Object.assign(c.loose,s.loose)}
  return c;
 }):setup;
 const grid=Array.from(order,i=>cars[i]);
 const q=new (previous?OldQueue:HeatQueue)(grid,0);
 if(!previous)q.contacts.orderedHits=mode;
 const frames=[];
 for(let i=0;i<480;i+=batch){
  for(const s of grid){
   assert.ok(q.enqueue(s.index,[batch,0,.55,0],i/240));
   q.drain();
  }
  if(q.tick%60===0)frames.push(cars.map(s=>[s.s,s.v,s.offs,s.impacts,s.out,s.loose?.x,s.loose?.z,s.loose?.yaw,s.clock]));
 }
 assert.equal(q.tick,480);
 return frames;
}

const modes=Array.from({length:8},(_,mask)=>handshake(mask));
let comparisons=0;
for(const {id} of venues)for(const car of classes)for(const order of ['012','021','102','120','201','210']){
 const baseline=simulate(id,car,order,'old',60);
 assert.deepEqual(simulate(id,car,order,modes[1+comparisons%6],1),baseline,id+' '+car.id+' '+order);
 comparisons++;
}
console.log({modes,comparisons});

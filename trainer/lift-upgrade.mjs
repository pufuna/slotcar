// Run from trainer with the path to a trusted v0.178.0 trainer checkout.
// Use both implementations of the SC54 clock, heat queue and physics.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
async function build(path){
 const load=name=>import(pathToFileURL(resolve(path,name+'.js')));
 const {RaceStart}=await load('race-start'),{Session}=await load('simulation');
 const {HeatQueue}=await load('racing'),{tunedProfile}=await load('setup');
 return {RaceStart,Session,HeatQueue,tunedProfile,track:(await load('track')).circuit('ufa')};
}
assert.ok(process.argv[2],'Supply the path to the v0.178.0 trainer directory');
const versions=[await build('.'),await build(process.argv[2])];
const lanes=[0,7,3];
function room(mask){
 const peers=lanes.map((lane,i)=>{
  const version=versions[mask>>i&1];
  return {version,clock:new version.RaceStart(!i,lane,lanes)};
 });
 const [{clock:host},...guests]=peers;
 const jobs=[];
 let now=0;
 host.loaded(now);
 for(const {clock:g} of guests)jobs.push(...host.receive(g.local,g.loaded(0)[0][1],now+=3));
 while(jobs.length){
  const [lane,p]=jobs.shift(),g=peers[lanes.indexOf(lane)].clock;
  for(const [,echo] of g.receive(host.local,p,now+=5))jobs.push(...host.receive(lane,echo,now+=5));
 }
 for(const {clock} of peers){
  assert.ok(clock.green&&clock.splitBed&&clock.preciseGate&&clock.orderedHits);
  assert.equal(!!clock.dynamicLift,mask===0);
 }
 return peers;
}

function simulate({version:v,clock},id,batch){
 const cars=lanes.map((i,n)=>{
  const s=new v.Session(i,v.tunedProfile(id),v.track);
  s.s=[7.30,28.03,0][n];s.v=s.wheelSpeed=2.2;
  s.turn=s.slide=s.v**2*s.track.pose(s.s).k/s.car.grip;
  return s;
 });
 const queue=new v.HeatQueue(cars,0);
 queue.configure(clock);
 const frames=[];
 for(let tick=0;tick<480;tick+=batch){
  for(const lane of lanes){
   assert.ok(queue.enqueue(lane,[batch,tick<24?1:0,.55,0],tick/240));
   queue.drain();
  }
  if(queue.tick%24===0)frames.push(cars.map(s=>[
   s.offs,s.s,s.v,s.slide,s.clock,s.out,s.loose?.x,s.loose?.z,s.impacts,
   s.tyres.clearance,s.motorTemp,s.guideRise??0,s.guideVelocity??0
  ]));
 }
 assert.equal(queue.tick,480);
 return frames;
}
const old=room(7)[0];
for(let mask=0;mask<8;mask++){
 const peers=room(mask);
 for(const id of ['es24','prod24','es32','prod32','f132','g7','junior24','junior32']){
  const expected=simulate(mask?old:peers[0],id,4);
  if(id==='es24')assert.deepEqual(expected[0].map(row=>row[0]),mask?[1,1,0]:[0,0,0]);
  for(const [index,peer] of peers.entries()){
   assert.deepEqual(simulate(peer,id,[1,6,24][index]),expected,id+' / '+mask+' / '+index);
  }
 }
}
console.log('8 version mixes × 8 classes × 3 peers, 480 ticks each, no differences');

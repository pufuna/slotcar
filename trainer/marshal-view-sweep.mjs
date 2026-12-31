// Run from trainer using node marshal-view-sweep.mjs. Pass --baseline
// to collect reference errors on a pre-0.131.1 checkout.
import assert from 'node:assert/strict';
import {Box3,Euler,Matrix4} from 'three';
import {Session,dt} from './simulation.js';
import {circuit,venues} from './track.js';
import {tunedProfile} from './setup.js';
import {classes} from './classes.js';
import {checkMarshal,holdGrid,stopZone} from './marshal.js';
import {playback} from './playback.js';
import {unseated} from './motion.js';
import {buildModel} from './model.js';
import {deckThickness} from './room.js';

const baseline=process.argv.includes('--baseline');
const profiles=classes.map(({id})=>tunedProfile(id,'black',{wing:'high'}));
const rates=[30,60,75,120,144,165,240].map(hz=>({hz,frames:0,over2mm:0,moving:0,parked:0}));
function grid(s,other){
 return {grids:[[s,other]],contacts:[{touching:new Set()}],stops:[[]],active:0,tick:600,countdown:0};
}
function cadence(course,i,profile){
 const s=new Session(i,profile,course),other=new Session((i+1)%course.lanes,profile,course);
 const h=grid(s,other);
 other.s=1;other.v=5;other.tick(.5);
 s.s=.01;s.v=5;s.deslot();
 for(let j=0;j<40&&!h.stoppage;j++){s.tick(0);checkMarshal(h)}
 assert.equal(h.stoppage.reason,'Датчики');
 const parked=other.s,clock=s.clock;
 const start=.377; // grid cut between two display frames
 for(const a of rates)a.next=start;
 for(let tick=0;h.stoppage;tick++){
  const before=s.loose&&{x:s.loose.x,y:s.loose.y,z:s.loose.z};
  holdGrid(h);
  for(const a of rates){
   if(a.next>=tick+1)continue;
   const f=a.next-tick;
   a.next+=1/(a.hz*dt);
   const p=playback(s,f),q=playback(other,f);
   a.parked=Math.max(a.parked,Math.abs(q.s-parked));
   if(!p.loose)continue;
   const delta=k=>p.loose[k]-before[k]-(s.loose[k]-before[k])*f;
   const error=Math.hypot(delta('x'),delta('y'),delta('z'));
   a.frames++;if(error>.002)a.over2mm++;
   a.moving=Math.max(a.moving,error);
  }
 }
 assert.equal(s.clock,clock);assert.equal(s.out,0);
}
function envelope(profile){
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  return new Box3().setFromObject(buildModel(profile.id,undefined,false,profile.tyres,false,profile.setup),true);
 }finally{delete globalThis.document}
}
const rotation=new Euler(),world=new Matrix4(),box=new Box3();
function tunnel(course,i,profile,bounds){
 const s=new Session(i,profile,course);
 let dist=Infinity,at;
 // Start in the middle of the underpass, not on its transition.
 for(s.s=0;s.s<s.track.length;s.s+=.035){
  if(stopZone(s)!=='Под мостом')continue;
  const [x,y,z]=s.track.at(s.s);
  for(const p of course.road){
   if(p.y<y+.1)continue;
   const d=(p.x-x)**2+(p.z-z)**2;
   if(d<dist){dist=d;at=s.s}
  }
 }
 assert.ok(dist<.003);
 s.s=at;s.deslot();
 const h=grid(s,new Session((i+1)%course.lanes,profile,course));
 s.out=1.36;checkMarshal(h);assert.equal(h.stoppage.reason,'Под мостом');
 let gap=Infinity;
 // Bound the raised shell, including flag tilt, against the underside
 // throughout the return. The top deck is flat at the crossover centre.
 while(h.stoppage){
  holdGrid(h);
  if(!s.loose||s.out>=s.loose.rest.duration)continue;
  const b=unseated(s.loose,profile);
  world.makeRotationFromEuler(rotation.set(b.roll,-b.yaw,b.pitch,'YXZ')).setPosition(b.x,b.y+.0001,b.z);
  box.copy(bounds).applyMatrix4(world);
  for(const p of course.road)if(p.y>b.y+.08&&Math.abs(p.x-b.x)<.12&&Math.abs(p.z-b.z)<.12)
   gap=Math.min(gap,p.y-deckThickness-box.max.y);
 }
 assert.ok(Number.isFinite(gap));
 return gap;
}
const halls=venues.filter(v=>!v.plan).map(v=>circuit(v.id));
let total=0,clips=0;
for(const profile of profiles){
 let gap=Infinity,hits=0;
 const bounds=envelope(profile);
 for(const c of halls)for(let i=0;i<c.lanes;i++){
  cadence(c,i,profile);
  const g=tunnel(c,i,profile,bounds);
  if(g<0)hits++;
  gap=Math.min(gap,g);total++;
 }
 clips+=hits;
 console.log(profile.id,'min bounded gap mm',+(gap*1000).toFixed(2),'negative gaps',hits);
}
for(const a of rates)console.log(a.hz,'Hz',a.frames,'frames',a.over2mm,'over 2 mm, worst error in mm',
 +(a.moving*1000).toFixed(2),'parked',+(a.parked*1000).toFixed(2));
console.log(total,'tunnel returns,',clips,'negative gaps');
if(!baseline){
 assert.equal(clips,0);
 for(const a of rates)assert.ok(a.parked<1e-10&&a.moving<1e-10);
}

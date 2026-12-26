// node contact-pack-sweep.mjs [--legacy] > packs.csv
// Compare all permutations of the same three cars, from a clear approach
// to the marshal's return. --legacy emulates a room with a pre-0.99.1 peer.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {circuit,venues} from './track.js';
import {doubleObstacle,penetration} from './contact-bend.js';
import {Contacts} from './collisions.js';
import {dt} from './simulation.js';

const ordered=!process.argv.includes('--legacy');
const orders=['012','021','102','120','201','210'];
const angles=[Math.PI/2,-Math.PI/2,1,-1];

function trial(course,lane,car,angle,order){
 const speed=car.id==='g7'?31:car.id==='prod32'?18:.92*car.power/car.emf;
 const cars=doubleObstacle(course,lane,car,speed,angle),[a,b,c]=cars;
 const contacts=new Contacts(),grid=Array.from(order,k=>cars[k]);
 contacts.orderedHits=ordered;
 const state=[],tag=[course.id,lane,car.id,angle,order].join('/');
 let depth=0,miss=false;
 for(let i=0;i<2/dt;i++){
  a.tick(i===0?1:0);b.tick(0);c.tick(0);
  contacts.resolve(grid);
  if(!i){
   assert.ok(a.offs&&b.impacts,tag);
   // A may contact B, and B may already reach C. A cannot hit C first.
   miss=a.impacts!==1||b.impacts!==1+c.impacts;
   if(ordered)assert.ok(!miss,tag);
  }
  if(i<90||i%30===0)for(const s of cars){
   const p=s.loose;
   state.push(s.impacts,s.offs,s.s,s.v,p?.x,p?.z,p?.yaw,p?.vx,p?.vz,p?.omega);
  }
  depth=Math.max(depth,penetration(a,b),penetration(b,c),penetration(a,c));
 }
 assert.ok(cars.every(s=>!s.out&&!s.loose&&Number.isFinite(s.s)&&s.offs===1),tag);
 if(ordered){
  assert.ok(depth<.002,tag+' '+depth);
  if(Math.abs(angle)===Math.PI/2)assert.deepEqual(cars.map(s=>s.impacts),[1,2,1],tag);
 }
 return {state,depth,miss};
}

console.log('track,class,scenarios,runs,order_sensitive_scenarios,wrong_first_hit_runs,max_overlap_mm');
for(const {id} of venues)for(const car of classes){
 const course=circuit(id);
 let scenarios=0,different=0,runs=0,depth=0,wrong=0;
 for(let lane=0;lane<course.lanes;lane++)for(const angle of angles){
  scenarios++;
  let reference,changed=false;
  for(const order of orders){
   const trialRun=trial(course,lane,car,angle,order);
   runs++;
   reference??=trialRun.state;
   if(!trialRun.state.every((v,i)=>v===reference[i]))changed=true;
   depth=Math.max(depth,trialRun.depth);
   if(trialRun.miss)wrong++;
  }
  if(changed)different++;
  if(ordered)assert.ok(!changed,[id,lane,car.id,angle].join('/'));
 }
 console.log([id,car.id,scenarios,runs,different,wrong,(1000*depth).toFixed(5)].join(','));
}

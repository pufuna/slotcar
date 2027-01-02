// node corner-delay-sweep.mjs [--two-step | --choke]
// Check every cell with independent 240 Hz commands in Session. In
// particular never advance the gas ramp during the initial brake.
import assert from 'node:assert/strict';
import {venues,circuit,lane,laneNumber} from './track.js';
import {classes} from './classes.js';
import {Session,dt,travelTime} from './simulation.js';
import {StagedThrottle} from './stages.js';
import {tunedProfile} from './setup.js';
import {pressSnapshot} from './exit-trial.js';
import {cornerSurvey,openingDelays} from './corner-survey.js';

const twoStep=process.argv.includes('--two-step');
const choke=process.argv.includes('--choke');
const modes=choke?['choke']:twoStep?['early','late']:['rise'];
const totals={finished:0,off:0,timeout:0,early:0,second:0};
let tested=0;
function check(s,cell,goal,maximum,step){
 const hold=cell.delay*240/1000;
 assert.ok(Number.isInteger(hold));
 const change=twoStep?hold+cell.hold*240/1000:Infinity;
 if(twoStep)assert.ok(Number.isInteger(change)&&change>hold&&cell.full===maximum);
 let status='timeout',point=null,second=null,t,speed;
 for(let n=0;n<5/dt;n++){
  const from=s.rollTravel,v=s.v;
  if(n===hold)point=from;
  if(n===change)second=from;
  const level=n<hold?0:cell.ms?Math.min(1,(n-hold+1)*dt*1000/cell.ms):1;
  s.tick(n>=change?maximum/100:Math.min(level,cell.percent/100),.55,step);
  if(s.out){status='off';break}
  if(s.rollTravel>=goal){
   const f=(goal-from)/(s.rollTravel-from);
   t=n*dt+travelTime(v,s.v,f);
   speed=Math.sqrt(v*v+(s.v*s.v-v*v)*f)*3.6;
   status='finished';break;
  }
 }
 assert.equal(cell.status,status);
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
 if(point===null){totals.early++;assert.equal(cell.opening,null)}
 else close(cell.opening,point);
 if(twoStep){
  if(second===null)assert.equal(cell.changeAt,null);
  else{totals.second++;assert.notEqual(cell.changeAt,null);close(cell.changeAt,second)}
 }
 if(status==='finished'){close(cell.seconds,t);close(cell.speed,speed)}
 else close(cell.remaining,goal-s.rollTravel);
 totals[status]++;tested++;
}

for(const {id} of venues){
 const c=circuit(id);
 for(let i=0;i<c.lanes;i++){
  const path=lane(i,c),keys=new StagedThrottle({});
  keys.select(id,laneNumber(i,c));
  let peak=0,bend=0;
  for(let n=0;n<path.length*100;n++){
   const k=Math.abs(path.pose(n/100).k);
   if(k>peak&&Math.abs(path.pose(n/100+.25).k)<k*.8){peak=k;bend=n/100}
  }
  assert.ok(peak>0);
  for(const car of classes){
   keys.selectClass(car.id);
   if((twoStep||choke)&&i%2)keys.setMaximum(93);
   const s=new Session(i,tunedProfile(car.id),c);
   s.started=true;s.s=bend;s.v=s.wheelSpeed=4.5;
   s.slide=s.turn=s.v*s.v*path.pose(bend).k/s.car.grip;
   const start={distance:.6,create:()=>pressSnapshot(s)};
   for(const delay of openingDelays)for(const mode of modes){
    const {rows,best}=cornerSurvey(start,keys,.55,choke?i%7:0,'recorded',delay,mode);
    if(choke){
     const finishes=rows.flatMap(r=>r.cells).filter(c=>c.status==='finished');
     assert.equal(best?.seconds??Infinity,Math.min(...finishes.map(c=>c.seconds)));
    }
    for(const {cells} of rows)for(const [j,cell] of cells.entries()){
     if(choke)assert.ok(cell.fixedChoke&&cell.step===j&&cell.ms===0);
     check(start.create(),cell,1.6,keys.maximum,choke?j:0);
    }
   }
   assert.equal(s.rollTravel,0);
  }
 }
 console.log(id,tested);
}
assert.equal(tested,choke?80640:twoStep?103680:34560);
console.log('Verified',tested,totals);

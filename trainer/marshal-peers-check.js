// Run node marshal-peers-check.js. Two local instances of the network
// queue see the same inputs with different packets and judge settings.
import assert from 'node:assert/strict';
import {circuit,venues,laneNumber} from './track.js';
import {Session,dt} from './simulation.js';
import {HeatQueue} from './racing.js';
import {RaceCalls} from './race-calls.js';
import {tunedProfile} from './setup.js';
const totals={rooms:0,finish:0,frames:0};
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id);
 const model=tunedProfile('es32');
 const create=()=>new HeatQueue(Array.from({length:8},(_,i)=>new Session(i,model,course)),2);
 const a=create(),b=create();
 const local=a.cars[3],other=b.cars[5];
 const one={countdown:3,cars:a.cars,laps:2},two={countdown:3,cars:b.cars.toReversed(),laps:2};
 const judge=new RaceCalls(),otherJudge=new RaceCalls();
 const cues=[],otherCues=[];
 function listen(){
  const x=judge.next(one,local,local.finish==null,'marshal');
  const y=otherJudge.next(two,other,other.finish==null,'basic');
  if(x)cues.push(x);if(y)otherCues.push(y);
 }
 listen();one.countdown=two.countdown=0;listen();
 const snapshot=grid=>grid.cars.map(s=>[s.s,s.v,s.offs,s.out,s.impacts,s.volts,s.clock,s.motorTemp,s.tyres.seconds,s.laps.length,s.finish]);
 for(let f=0;f<60*90;f++){
  const t=(f+1)*4*dt;
  for(const copy of [a,b]){
   if(f===105)for(const i of [1,6])copy.cars[i].deslot();
   if(f===463)copy.cars[0].deslot();
  }
  for(let i=0;i<8;i++){
   const gas=.145+.001*i;
   assert.ok(a.enqueue(i,[4,gas,.55,0],t));
   const j=7-i;
   for(const n of [1,3])assert.ok(b.enqueue(j,[n,.145+.001*j,.55,0],t));
  }
  a.drain();b.drain();
  listen();assert.deepEqual(snapshot(a),snapshot(b));totals.frames++;
  if(a.cars.every(s=>s.finish!=null))break;
 }
 console.log(id,cues.join(','),otherCues.join(','));
 assert.deepEqual(cues,['ready','start','marshals','marshal'+laneNumber(0,course),'last','finish']);
 assert.deepEqual(otherCues,['ready','start','finish']);
 totals.rooms++;
 totals.finish+=a.cars.filter(s=>s.finish!=null).length;
}
console.log(totals);
assert.equal(totals.finish,40);console.log('Mixed voice peers OK');

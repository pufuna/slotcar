// node group-practice-sweep.mjs > training.csv
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {Session} from './simulation.js';
import {venues,circuit,laneIndex,laneNumber} from './track.js';
import {sequence} from './lanes.js';
import {freshLanes} from './competition.js';
import {tunedProfile} from './setup.js';
import {driver} from './racing.js';
import {GroupPractice,lapsDriven} from './group-practice.js';
import {measurements,conditionCSV} from './stint-condition.js';
import {practiceJournal,groupPracticeCSV} from './lap-journal.js';

let seed=480;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
console.log('course,class,round,player_slot,player_laps,all_laps,player_temperature_C,player_clearance_mm');
for(const v of venues.filter(v=>!v.plan)){
 const course=circuit(v.id),order=sequence(course.lanes);
 for(const {id} of classes){
  const lanes=freshLanes(),car=tunedProfile(id);
  const sessions=order.map(n=>{
   const i=laneIndex(n,course);
   return new Session(i,car,course,lanes[i]);
  });
  const group=new GroupPractice(sessions[0],sessions.slice(1),15,1,lanes,random);
  for(const [j,n] of order.entries()){
   const p=group.player,go=driver(p,1.5,random);
   assert.equal(laneNumber(p.index,course),n);
   assert.equal(new Set(group.cars.map(s=>s.index)).size,course.lanes);
   for(const [k,s] of group.cars.entries()){
    assert.equal(s.contact.lane,lanes[s.index]);assert.equal(s.tyres,sessions[k].tyres);
    assert.equal(laneNumber(s.index,course),order[(k+j)%course.lanes]);
   }
   for(let i=0;i<20000&&p.finish==null;i++)group.step(go(group.tick),.55,0);
   assert.ok(p.finish!=null&&Math.abs(p.clock-(j+1)*15)<1e-6);
   const laps=group.cars.reduce((sum,s)=>sum+s.laps.length,0);
   console.log([v.id,id,j+1,n,p.laps.length,laps,p.motorTemp.toFixed(2),p.tyres.clearance.toFixed(4)].join(','));
   for(const s of group.cars){
    const book=practiceJournal(s,'Тест',true),runs=book.visits;
    assert.equal(runs.length,j+1);
    assert.deepEqual(runs.at(-1).condition.end,measurements(s));
    assert.deepEqual(runs.at(-1).rows.map(r=>r.time),s.laps.map(l=>Math.round(l.time*1000)));
    if(j)assert.deepEqual(runs[j-1].condition.end,runs[j].condition.start);
    assert.equal(runs.reduce((n,r)=>n+r.rows.length,0),lapsDriven(s));
    assert.equal(runs.reduce((n,r)=>n+r.condition.paid,0),Math.round(s.serviced*1000));
    const csv=conditionCSV(book);
    assert.equal(csv.split('\r\n').length,j+2);
    assert.doesNotMatch(csv,/undefined|NaN|Infinity/);
   }
   if(!group.ended)assert.ok(group.rotate(group.next));
  }
  assert.ok(group.ended);
  const total=group.cars.reduce((n,s)=>n+lapsDriven(s),0);
  assert.equal(groupPracticeCSV(group,()=> 'Пилот').split('\r\n').length,total+1);
 }
}

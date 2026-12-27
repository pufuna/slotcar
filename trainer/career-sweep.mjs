// Run node career-sweep.mjs [adult|u14|u18] [--full].
// Use a private in-memory store and real physics. Reopen every checkpoint
// and validate the personal journal, placement, awards and next season.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {careerJournal,journalRows,journalCSV,tourJournal} from './lap-journal.js';
import {TimedHeat,freshLanes,sealBodies,freeLanes,pickLane} from './competition.js';
import {circuit} from './track.js';
import {driver} from './racing.js';
import * as C from './career.js';

const category=process.argv[2]??'adult';
assert.ok(['adult','u14','u18'].includes(category));
const snapshot=process.argv.find(s=>s.startsWith('--snapshot='))?.slice(11);
const storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
let seed=66513;
const rng=()=>((seed=seed*16807%2147483647)/2147483647);
let state=C.newCareer(category);
state.name='Искра';state.short=!process.argv.includes('--full');
assert.ok(C.purchase(state,'gear'));
let balance=160,xp=0;
function save(){
 C.saveCareer(state,storage);
 state=C.loadCareer(storage,category);
 assert.equal(state.balance,balance);
 assert.equal(state.xp,xp);
}
function snap(id){
 if(snapshot)writeFileSync(snapshot+'-'+id+'.json',JSON.stringify(state));
}
const teamClass=category==='u14'?'junior24':'es24';
console.log('series,event,venue,model,heats,player_laps,place,experience,reward,save_bytes');
while(C.nextEvent(state)){
 const {model,course}=C.nextEvent(state),car=C.careerCar(state,model);
 let {series,banks}=C.startCareer(state,teamClass,'f132',rng);
 series.config.paint='azure';
 assert.ok(sealBodies(series,car));
 const index=state.results.length,venue=circuit(course);
 let heats=0,bytes=0,result;
 while(!series.done){
  const heat=new TimedHeat(series,venue,car,banks,rng),go=driver(heat.player,1.67,rng);
  // A deliberately slow semi-final exercises spectator mode.
  while(!heat.results)heat.step(heat.tick<0?0:heat.phase==='semi'&&index===3?.24:go(heat.tick),.55,0);
  heats++;
  if(!series.done&&(heat.qual||heat.round===7))banks=series.groups.map(freshLanes);
  const choices=freeLanes(series);
  if(choices.length)assert.ok(pickLane(series,choices.at(-1)));
  result=C.checkpointCareer(state,series,banks);
  if(result){balance+=result.prize;xp+=result.xp}
  save();
  bytes=Math.max(bytes,Buffer.byteLength(JSON.stringify(state)));
  if(heat.sessions[0]){
   const live=tourJournal(heat,0),saved=careerJournal(state,index,heat.phase);
   assert.deepEqual(journalRows(saved,-1).map(l=>l.time),journalRows(live,-1).map(l=>l.time));
   assert.deepEqual(saved.entries.map(e=>e.distance),live.entries.map(e=>e.distance));
   assert.ok(!journalCSV(saved).includes('NaN'));
  }
  if(series.done)break;
  if(index===1&&heats===3)snap('partial');
  if(series.eliminated?.includes(0)){
   const original=JSON.stringify(state);
   assert.equal(await C.finishFinal(state,venue,(i,p)=>i===0&&p<.1,rng),undefined);
   assert.equal(JSON.stringify(state),original);
   if(index===3)snap('spectator');
   series=await C.finishFinal(state,venue,()=>true,rng);
   heats+=8;
   result=C.checkpointCareer(state,series,[]);
   assert.ok(result);
   balance+=result.prize;xp+=result.xp;
   save();break;
  }
  ({series,banks}=C.resumeCareer(state));
 }
 assert.ok(result);assert.equal(result.place,C.classification(series).indexOf(0)+1);
 assert.equal(C.checkpointCareer(state,series,[]),undefined);
 const p=series.pilots[0],book=careerJournal(state,index);
 const {qualifying,racing,laps}=C.eventTimes(result.runs);
 assert.equal(book.saved.phase,p.history.at(-1).phase);
 const best=qual=>Math.min(...p.history.filter(h=>(h.phase==='qual')===qual).flatMap(h=>h.times.map(t=>Math.round(t*1000)/1000)));
 assert.equal(qualifying,best(true));assert.equal(racing,best(false));
 assert.equal(laps,p.history.slice(1).reduce((n,h)=>n+h.times.length,0));
 assert.equal(laps,result.laps);
 console.log([category,index+1,course,model,heats,laps,result.place,result.xp,result.prize,bytes].join(','));
}
snap('done');
const csv=C.careerProtocol(state);
const tables=C.meetingsFor(state).map(e=>C.teamTable(state,e));
assert.ok(C.nextSeason(state));save();snap('new');
assert.equal(state.season,2);assert.equal(state.results.length,0);
assert.deepEqual(state.parts,['gear']);
assert.equal(C.careerProtocol(state.previous),csv);
assert.deepEqual(C.meetingsFor(state).map(e=>C.teamTable(state.previous,e)),tables);
assert.ok(careerJournal(state.previous,0));
assert.equal(C.nextSeason(state),false);

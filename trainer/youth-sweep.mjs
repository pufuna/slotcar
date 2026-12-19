// Run both calendar lengths with normal physics and reload the career
// at each round boundary. Pass --full for 3/5 minute heats, --u18 for 6–17.
import assert from 'node:assert/strict';
import {youthSeries} from './youth.js';
const category=process.argv.includes('--u18')?'u18':'u14';
const {calendar:youthCalendar}=youthSeries[category];
import {writeFileSync} from 'node:fs';
import {careerCar,careerProtocol,checkpointCareer,loadCareer,newCareer,nextEvent,
 resumeCareer,saveCareer,startCareer,teamTable} from './career.js';
import {freshLanes,freeLanes,pickLane,TimedHeat} from './competition.js';
import {circuit} from './track.js';
import {driver} from './racing.js';
const saved=new Map();
const storage={setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)};
let seed=Number(process.argv.find(arg=>arg.startsWith('--seed='))?.slice(7)??66513);
assert.ok(Number.isInteger(seed)&&seed>0&&seed<2147483647);
const rng=()=>((seed=seed*16807%2147483647)/2147483647);
const course=circuit('anaconda');
// Reproducible pace check with mistakes disabled, see docs/youth-0440.
// This is an isolated qualifying run in each class, without a player.
if(process.argv.includes('--qual')){
 console.log('model,seconds,lane,fastest,median,slowest');
 for(const [i,r] of youthCalendar.entries()){
  const entry=newCareer(category);entry.short=false;entry.results.length=i;
  const car=careerCar(entry,r.model);
  const {series,banks}=startCareer(entry,'prod24','f132',()=>.5);
  const heat=new TimedHeat(series,course,car,banks,()=>1);
  while(!heat.results)heat.step(0,.55,0);
  const times=series.pilots.slice(1).map(p=>p.history[0].score.best).sort((a,b)=>a-b);
  assert.ok(times.every(t=>Number.isFinite(t)&&t>0));
  const mid=times.length/2,median=(times[Math.floor(mid)]+times[Math.ceil(mid)-1])/2;
  console.log([r.model,series.config.qual,entry.lane,...[times[0],median,times.at(-1)].map(t=>t.toFixed(3))].join(','));
 }
}else await season();
async function season(){
 let state=newCareer(category);
 state.short=!process.argv.includes('--full');
 state.name='Пилот';
 const snapshot=process.argv.find(s=>s.startsWith('--snapshot='))?.slice(11);
 const groups=category==='u18'?4:2;
 const labels=['group_a','group_b','group_c','group_d'].slice(0,groups);
 console.log('model,drivers,qual_seconds,seconds_per_lane,'+labels.join(',')+',runs,total_laps,player_laps,max_save_bytes,best_opponent_qual,leading_opponent_laps');
 while(nextEvent(state)){
  const {model,count,minutes}=nextEvent(state),car=careerCar(state,model);
  let {series,banks}=startCareer(state,category==='u18'?'es24':'junior24','f132',rng);
  const {qual,duration}=series.config;
  assert.equal(qual,state.short?30:60);
  assert.equal(duration,state.short?15:minutes*60);
  let runs=0,bytes=0;
  while(!series.done){
   const heat=new TimedHeat(series,course,car,banks,rng);
   const own=driver(heat.player,2,rng);
   while(!heat.results)heat.step(heat.tick<0?0:own(heat.tick),.55,0);
   assert.ok(++runs<=9);
   assert.equal(series.phase,'final');
   if(heat.qual)banks=series.groups.map(freshLanes);
   const choices=freeLanes(series);
   if(choices.length)assert.ok(pickLane(series,choices.at(-1)));
   checkpointCareer(state,series,banks);
   saveCareer(state,storage);
   bytes=Math.max(bytes,Buffer.byteLength(storage.getItem('slotcar-career-'+category+'-v1')));
   state=loadCareer(storage,category);
   if(!series.done){
    const packet=resumeCareer(state);
    assert.equal(JSON.stringify(series),JSON.stringify(packet.series));
    ({series,banks}=packet);
   }
  }
  assert.equal(runs,9);
  const sizes=Array.from({length:Math.ceil(count/8)},(_,i)=>Math.min(8,count-i*8));
  assert.deepEqual(series.groups.map(g=>g.length),sizes);
  let total=0;
  for(const p of series.pilots){
   assert.equal(p.history.length,9);
   assert.equal(new Set(p.history.slice(1).map(h=>h.lane)).size,8);
   assert.ok(p.history.every((h,i)=>h.phase===(i?'final':'qual')));
   total+=p.history.flatMap(h=>h.times).length;
  }
  assert.equal(state.active,null);
  const last=state.results.at(-1);
  assert.ok(last.laps>0);
  assert.equal(new Set(last.order).size,count);
  assert.notEqual(nextEvent(state)?.model,model);
  assert.ok(!/NaN|undefined|Infinity/.test(careerProtocol(state)));
  if(snapshot)writeFileSync(snapshot+'-'+state.results.length+'.json',JSON.stringify(state));
  const bots=series.pilots.slice(1);
  const fastest=Math.min(...bots.map(p=>p.history[0].score.best??Infinity));
  const farthest=Math.max(...bots.map(p=>p.score.laps+p.score.part));
  assert.ok(Number.isFinite(fastest)&&farthest>0);
  console.log([model,count,qual,duration,...Array.from({length:groups},(_,i)=>sizes[i]??0),runs,total,last.laps,bytes,fastest.toFixed(3),farthest.toFixed(3)].join(','));
 }
 assert.equal(state.results.length,5);
 assert.ok(teamTable(state,category).every(t=>t.total>0));
}

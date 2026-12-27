// Exercise full 60-second heats with real throttle commands, impacts, wear
// and a checkpoint round trip after every lane. No historical driver data.
import assert from 'node:assert/strict';
import {createSeries,finalRows,freeLanes,pickLane,TimedHeat,freshLanes,protocol} from './competition.js';
import {saveCup,loadCup} from './tour-ui.js';
import {savedCupJournal,tourJournal,journalCSV,journalRows,lapStats} from './lap-journal.js';
import {classification} from './career.js';
import {conditionCSV,measurements} from './stint-condition.js';
import {template,design} from './layout.js';
import {circuit,venues,forgetLayout} from './track.js';
import {qualifyingRuns} from './ru-race.js';
import {driver} from './racing.js';
import {fieldEntries} from './opponents.js';
import {tunedProfile} from './setup.js';

console.log('track,slots,class,entrants,heats,laps,max_save_bytes,stops,protocol_rows');
const wings=[
 ['ufa','g7',8],['umelets','g7',10],['kuznetsk','g7',17],
 ['anaconda','g7',9,'direct'],['orsk','g7',40]
];
const mixed=process.argv.includes('--prod32');
const production=['ufa','umelets','anaconda','kuznetsk','orsk'].map((id,i)=>[id,'prod32',[2,8,17,24,40][i]]);
for(const [track,model,count,cut] of mixed?production:process.argv.includes('--g7')?wings:[
 ['ufa','prod24',29],['umelets','prod32',25],['anaconda','f132',24,'short'],
 ['kuznetsk','es32',27],['orsk','es24',40],[4,'prod32',39],[5,'f132',33],
 [6,'prod24',35],[7,'es32',37,'direct']
]){
 const custom=typeof track==='number';
 const venue=custom?design(template(0,track,110)):venues.find(v=>v.id===track);
 if(custom)venues.push(venue);
 const course=circuit(venue.id),car=tunedProfile(model),n=course.lanes;
 let seed=67836;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 const cfg={course:venue.id,model,entry:count,lane:1,name:'Тест',count,level:1,russian:true,marshal:true,cut,duration:60,
  opponents:fieldEntries(car,count,1,'field',true,course,n-1),setup:car.setup};
 if(mixed)cfg.juniors=Array.from({length:Math.ceil(count/2)},(_,i)=>2*i+1);
 let cup=createSeries(cfg,rng),roads=[freshLanes()],runs=0,bytes=0,stops=0;
 const storage={setItem(key,text){this.text=text},getItem(){return this.text}};
 while(!cup.done){
  const heat=new TimedHeat(cup,course,car,roads,rng);
  for(const s of heat.sessions)if(s){
   const id=s.pilotId;
   assert.equal(s.entry,id===0?count:id===count-1?1:id+1);
  }
  const own=driver(heat.player,2,rng);
  while(!heat.results)heat.step(heat.tick<0?0:own(heat.tick),.55,0);
  runs++;stops+=heat.stops.flat().length;
  if(!cup.done&&(heat.qual||heat.round===n-1))roads=cup.groups.map(freshLanes);
  const choices=freeLanes(cup);
  if(choices.length)assert.ok(pickLane(cup,choices.at(-1)));
  assert.ok(saveCup(cup,roads,storage));
  bytes=Math.max(bytes,Buffer.byteLength(storage.text));
  const read=loadCup(storage);
  assert.equal(JSON.stringify(read.series),JSON.stringify(cup));
  for(const s of heat.sessions)if(s){
   const live=tourJournal(heat,s.pilotId),saved=savedCupJournal(read.series,s.pilotId,heat.phase);
   assert.equal(journalCSV(live),journalCSV(saved));
   assert.equal(conditionCSV(live),conditionCSV(saved));
   assert.deepEqual(saved.entries.at(-1).condition.end,measurements(s));
   if(!live.qual){
    const d=live.entries.at(-1).distance;
    assert.ok(Math.abs(d.gained+d.from-s.laps.length-d.to)<1e-8);
    assert.ok(Math.abs(d.total-saved.saved.score.laps-saved.saved.score.part)<1e-8);
   }
  }
  cup=read.series;roads=read.banks;
  assert.ok(cup.pilots.every(p=>Number.isFinite(p.wear)&&Number.isFinite(p.score.part)));
  assert.ok(runs<=qualifyingRuns(cfg)+n*4);
 }
 let total=0;
 for(const p of cup.pilots){
  const attempts=qualifyingRuns(cfg);
  assert.equal(p.history.filter(h=>h.phase==='qual').length,attempts);
  for(let j=0;j<attempts;j++){
   assert.equal(p.history[j].round,j);
   assert.equal(p.history[j].lane,cfg.lane);
  }
  const timed=p.history.slice(0,attempts).flatMap(h=>h.times);
  assert.equal(p.history[attempts-1].score.best,timed.length?Math.min(...timed):null);
  for(let i=attempts;i<p.history.length;i+=n)assert.equal(new Set(p.history.slice(i,i+n).map(h=>h.lane)).size,n);
  // Reopen every stage after the last checkpoint. Compare the journal
  // with the timing log, including eliminated pilots and partial laps.
  for(const phase of new Set(p.history.map(h=>h.phase))){
   const saved=savedCupJournal(cup,p.id,phase);
   const history=p.history.filter(h=>h.phase===phase);
   const laps=history.flatMap(h=>h.times).map(t=>Math.round(t*1000));
   assert.equal(saved.saved.phase,phase);
   assert.equal(saved.course.lanes,n);
   assert.deepEqual(saved.entries.map(e=>e.lane),history.map(h=>h.lane));
   assert.deepEqual(saved.entries.flatMap(e=>e.rows.map(l=>l.time)),laps);
   const stats=lapStats(journalRows(saved,-1));
   assert.equal(stats.best,laps.length?Math.min(...laps):null);
   assert.equal(stats.count,history.at(-1).score.laps);
   if(!saved.qual){
    const {laps:completed,part}=saved.saved.score;
    const distance=saved.saved.distance.reduce((sum,d)=>sum+d,0);
    assert.ok(Math.abs(distance-completed-part)<1e-8);
   }
   total+=stats.count;
  }
 }
 if(model==='prod32'){
  const order=finalRows(cup);
  const children=order.filter(r=>cfg.juniors?.includes(r.id===0?count:r.id===count-1?1:r.id+1));
  const ids=new Set([...order.slice(0,8),...children.slice(0,8)].map(r=>r.id));
  const {records}=cup.inspection;
  assert.equal(cup.inspection.children,children.length);
  assert.deepEqual(records.map(r=>r.id),[...ids]);
  for(const r of records){
   assert.ok(!r.dsq&&r.clearance>=0&&r.diameter>0);
   assert.equal(r.overall,order.findIndex(d=>d.id===r.id)+1);
   assert.equal(r.child,(children.findIndex(d=>d.id===r.id)+1)||null);
  }
 }else assert.equal(cup.inspection,undefined);
 const table=protocol(cup);
 assert.ok(!/NaN|undefined|Infinity/.test(table));
 assert.equal(new Set(classification(cup)).size,count);
 const numbers=new Set();
 for(const row of table.split('\r\n').slice(1)){
  const cells=row.slice(1,-1).split('";"');
  const entry=+cells.at(-2);
  assert.equal(cells[3]===cfg.name,entry===count);
  numbers.add(entry);
 }
 assert.equal(numbers.size,count);
 assert.equal(table.split('\r\n').filter(row=>/;"[0-9]+"$/.test(row)).length,count);
 console.log([track,n,model,count,runs,total,bytes,stops,table.split('\r\n').length-1].join(','));
 if(custom)forgetLayout(venue.id);
}

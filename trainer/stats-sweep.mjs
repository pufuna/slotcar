// node stats-sweep.mjs > statistics.json
// An isolated store for reproducible UI checks. Never touches user data.
import assert from 'node:assert/strict';
import {classes,recordKey} from './classes.js';
import {venues,circuit,laneIndex,laneNumber} from './track.js';
import {Session} from './simulation.js';
import {BotHeat,driver} from './racing.js';
import {tunedProfile} from './setup.js';
import {createSeries,TimedHeat,freshLanes} from './competition.js';
import {pilotStats,statReport} from './pilot-stats.js';

let seed=81;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
const data={},store={getItem:k=>data[k],setItem:(k,v)=>data[k]=v};
const stats=pilotStats(store);
let starts=0,laps=0;
for(const venue of venues.filter(v=>!v.plan)){
 const course=circuit(venue.id);
 for(const {id} of classes){
  const car=tunedProfile(id),focus=id==='es24'&&venue.id==='orsk';
  for(let n=1;n<=course.lanes;n++){
   const index=laneIndex(n,course),s=new Session(index,car,course);
   const target=focus?2+n:1;
   const go=driver(s,1.35,random);
   for(let j=0;j<80000&&s.laps.length<target;j++)s.tick(go(j),.55);
   assert.equal(s.laps.length,target);
   stats.drive(s,'solo');starts++;laps+=target;
   if(focus)data[recordKey(id,index,venue.id,car.tyres)+(car.setupKey??'')]=String(Math.min(...s.laps.map(l=>l.time)));
   const loaded=pilotStats(store),r=statReport(loaded.book(venue.id,id),course.lanes,'solo');
   assert.equal(r.rows[n-1].laps,target);
   assert.equal(r.rows[n-1].best.ms,Math.round(1000*Math.min(...s.laps.map(l=>l.time))));
  }
 }
}
console.error({starts,laps});
const c=circuit('orsk'),car=tunedProfile('es24'),id=car.id;
for(const level of [.9,1.5,2]){
 const grid=Array.from({length:8},(_,i)=>new Session(laneIndex(i+1,c),car,c));
 const race=new BotHeat(grid[0],grid.slice(1),5,1.4,random);
 const go=driver(grid[0],level,random);
 for(let j=0;j<50000&&grid[0].finish==null;j++){
  race.step(go(race.tick),.55,0);
  stats.sprint(grid[0],grid);
 }
 assert.equal(grid[0].laps.length,5);
}
const series=createSeries({count:8,course:c.id,model:id,lane:1,qual:60,duration:60,level:1,russian:true},random);
let bank=[freshLanes()],rounds=0;
while(!series.done){
 const h=new TimedHeat(series,c,car,bank,random),s=h.player;
 const go=driver(s,1.55,random);
 for(let j=0;j<25000&&!h.results;j++)h.step(go(h.tick),.55,0);
 assert.ok(h.results);rounds++;
 stats.checkpoint(h);
 if(h.qual)bank=[freshLanes()];
 assert.equal(laneNumber(s.index,c),series.pilots[0].history.at(-1).lane);
}
const report=statReport(pilotStats(store).book(c.id,id),8);
assert.equal(report.races,4);assert.equal(rounds,9);
assert.equal(report.laps,52+15+series.pilots[0].history.reduce((a,h)=>a+h.times.length,0));
console.error({rounds,orsk:report.laps,timed:report.timed,best:report.fastest.best.ms,finishes:report.log});
console.log(JSON.stringify(data));

// node bot-service-sweep.mjs > service.csv
// Stagger wheel ages so the seven pilots reach 0.2 mm at different
// points in the first two laps. Use a five-lap sprint so even the last
// stop is due before the closing three laps. The eighth car waits at start.
import {sprintJournal} from './lap-journal.js';
import {conditionCSV,measurements} from './stint-condition.js';
import {BotHeat} from './racing.js';
import {Session} from './simulation.js';
import {classes} from './classes.js';
import {laneNumber,venues,circuit} from './track.js';
import {tunedProfile} from './setup.js';
import assert from 'node:assert/strict';
console.log('track,class,lane,at_s,where_m,cl,wear_s,pit_s,offs,t1,t2,t3,t4,t5')
for(const {id:track} of venues)for(const {id} of classes){
 const c=circuit(track);
 const cars=Array.from({length:8},(_,i)=>new Session(i,tunedProfile(id,'black',{treatment:'sticky'}),c));
 const rivals=cars.slice(1);
 for(const [i,s] of rivals.entries()){
  const t=s.tyres;
  const drop=t.initial-.2,limit=(2*t.freshRadius-drop)*drop/t.areaRate;
  t.advance(limit-.4-.7*i);
  assert(t.clearance>.2);
 }
 const before=rivals.map(measurements);
 const race=new BotHeat(cars[0],rivals,5,2,()=>.999);
 const services=new Map();
 for(let i=0;i<240*75&&rivals.some(s=>s.finish==null);i++){
  race.step(0,.55,0);
  for(const s of rivals){
   if(s.servicing&&!services.has(s))services.set(s,[s.clock,s.s,s.tyres.clearance]);
  }
 }
 for(const s of rivals){
  const where=[track,id,laneNumber(s.index,c)];
  assert.equal(s.laps.length,5,where.join(' '));
  assert.deepEqual(s.jobs,['repair'],where.join(' '));
  assert(s.tyres.clearance>.78);
  assert.equal(s.serviced,3);
  const book=sprintJournal(s,'Проверка'),log=book.entries[0].condition;
  assert.deepEqual(log.start,before[rivals.indexOf(s)]);
  assert.deepEqual(log.end,measurements(s));
  assert.equal(log.paid,3000);assert.deepEqual(log.jobs,['repair']);
  assert.match(conditionCSV(book),/"3,000";"";"Ремонт и шины"/);
  assert(s.tyres.surfaceAge<60);
  assert(s.tyres.seconds<60);
  const stop=services.get(s);
  assert.ok(stop[2]<.2);
  const values=[...stop,s.tyres.seconds,s.serviced,s.offs,...s.laps.map(l=>l.time)];
  console.log([...where,...values.map(v=>+v.toFixed(8))].join(','));
 }
}

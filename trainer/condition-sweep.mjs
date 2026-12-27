// Run node condition-sweep.mjs [ru|club] [--save=/path] [--full].
// Shorten only the test clock. Exercise all eight lanes, an interval
// repair or a split tyre change, then an independent reload after each run.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {classes} from './classes.js';
import {createSeries,freeLanes,pickLane,TimedHeat,freshLanes,service} from './competition.js';
import {saveCup,loadCup} from './tour-ui.js';
import {savedCupJournal,tourJournal} from './lap-journal.js';
import {measurements,conditionCSV} from './stint-condition.js';
import {circuit,venues} from './track.js';
import {requestPit} from './pit-service.js';
import {driver} from './racing.js';
import {dt} from './simulation.js';
import {tunedProfile} from './setup.js';

const rule=process.argv[2]??'ru',russian=rule==='ru';
assert.ok(russian||rule==='club');
const save=process.argv.find(s=>s.startsWith('--save='))?.slice(7);
const full=process.argv.includes('--full');
console.log('rules,course,model,heats,lanes,laps,repair_ms,max_save_bytes');
for(const {id:course} of venues)for(const {id:model} of classes){
 let seed=13797;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 const store={setItem(k,v){this.text=v},getItem(){return this.text}};
 const car=tunedProfile(model,model==='prod32'?'colour':'black');
 const road=circuit(course);
 let series=createSeries({course,model,entry:8,name:'Вираж',lane:5,count:8,russian,
  level:1,setup:car.setup,tyres:car.tyres,qual:60,duration:60},rng);
 let banks=[freshLanes()],runs=0,laps=0,billed=0,max=0;
 const lanes=new Set();
 while(!series.done){
  const h=new TimedHeat(series,road,car,banks,rng);
  if(!full)h.limit=Math.round(12/dt);
  const s=h.player,round=h.qual?-1:h.round;
  const go=driver(s,1.42,rng),start=measurements(s);
  for(;h.tick<0;)h.step(0,.55,0);
  assert.deepEqual(start,measurements(s));
  if(!h.qual)lanes.add(s.index);
  if(round===1){
   assert.equal(start.axle,150);assert.ok(start.clearance<800);
   if(russian)assert.equal(start.body,0);
   else assert.equal(start.body,490);
  }
  if(round===2){
   if(russian){
    assert.equal(s.servicing,'tyres');assert.ok(start.clearance<800);
    while(s.servicing)h.step(0,.55,0);
    assert.equal(s.serviced,1.875);
    assert.equal(s.damage.axle,.15);
   }else{
    assert.equal(s.pitTime,3);assert.equal(start.axle,0);
   }
   assert.equal(s.tyres.loss,0);
  }
  if(round===3&&russian)assert.ok(requestPit(h,s,'repair'));
  while(!h.results){
   if(round===1&&russian&&h.tick===h.limit-270)assert.ok(requestPit(h,s,'tyres',true));
   if(round===0&&h.tick===h.limit-1){
    // Inject a controlled differential wear dose and known impact at
    // rest. No free axle replacement is allowed on the following break.
    s.tyres.advance(420,425,.32);
    Object.assign(s.damage,{brush:.38,body:.49,axle:.15});
   }
   const hold=round===0||round===1&&russian;
   h.step(hold?0:go(h.tick),.55,0);
  }
  const p=series.pilots[0],entry=p.history.at(-1),c=entry.condition;
  assert.deepEqual(c.start,start);assert.deepEqual(c.end,measurements(s));
  if(round===1){
   if(russian){assert.equal(c.paid,1125);assert.equal(c.left,1875)}
   else service(p);
  }
  if(round===2)assert.equal(c.paid,russian?1875:3000);
  if(round===3&&russian)assert.equal(c.paid,3000);
  billed+=c.paid;runs++;laps+=s.laps.length;
  if(h.qual)banks=series.groups.map(freshLanes);
  const choices=freeLanes(series);
  if(choices.length)assert.ok(pickLane(series,choices[0]));
  const reports=series.pilots.map(p=>conditionCSV(tourJournal(h,p.id)));
  assert.ok(saveCup(series,banks,store));
  max=Math.max(max,Buffer.byteLength(store.text));
  ({series,banks}=loadCup(store));
  for(const [i,recorded] of reports.entries()){
   assert.equal(conditionCSV(savedCupJournal(series,i)),recorded);
   assert.ok(!/NaN|undefined/.test(recorded));
  }
  if(save&&course==='orsk'&&model==='prod24'&&[1,7].includes(round)){
   writeFileSync(join(save,rule+'-'+round+'.json'),store.text);
  }
 }
 assert.equal(lanes.size,8);assert.equal(billed,russian?6000:3000);
 console.log([rule,course,model,runs,lanes.size,laps,billed,max].join(','));
}

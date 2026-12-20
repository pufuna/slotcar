// Force each service job in isolation. Real 240 Hz work ticks, no driving
// between lifts. The separate cup-sweep.mjs exercises free-running races.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {circuit,venues,laneNumber} from './track.js';
import {createSeries,TimedHeat,freshLanes,protocol} from './competition.js';
import {applicable,operations} from './mechanics.js';
import {afterGate,countedPart,pitPlan,requestPit,servicing} from './pit-service.js';
import {stopZone} from './stop-zones.js';
import {playback} from './playback.js';
import {dt} from './simulation.js';

console.log('venue,class,slots,local,bench,seconds_per_lane');
for(const v of venues)for(const {id} of classes){
 const car=tunedProfile(id),course=circuit(v.id);
 const series=createSeries({model:id,course:v.id,count:course.lanes,lane:1,level:1,
  setup:car.setup,russian:true,duration:120},()=>.66);
 const next=()=>new TimedHeat(series,course,car,series.groups.map(freshLanes),()=>.99);
 while(series.phase==='qual'){
  const q=next();
  for(const s of q.sessions)s.laps=[{time:5+s.pilotId*.01}];
  q.complete();
 }
 const heat=next(),numbers=new Set();
 let bench=0,local=0;
 for(const s of heat.sessions){
  numbers.add(laneNumber(s.index,v.id));
  heat.tick=0;
  for(const job of ['adjust','tyres','repair',...Object.keys(operations)]){
   if(operations[job]&&!applicable(car,job))continue;
   const part=.23+s.pilotId*.075;
   s.started=true;s.s=s.track.length*part;s.gateOffset=0;
   s.damage={body:.34,brush:.15,axle:.38};s.tyres.advance(300);
   if(operations[job])s.mechanics[operations[job].keys[0]]=.6;
   const plan=pitPlan(heat,s,job);
   assert.ok(requestPit(heat,s,job));
   const start=heat.tick;
   while(s.servicing){
    assert.ok(servicing(heat,s,false));assert.ok(++heat.tick<heat.limit);
   }
   assert.equal(heat.tick-start,Math.round(plan.seconds/dt));
   assert.equal(playback(s,.4).s,s.s);
   if(plan.bench){
    bench++;
    assert.equal(s.s,afterGate);
    assert.notEqual(stopZone(s),'Датчики');
    assert.equal(countedPart(s),0);
   }else{
    local++;
    assert.ok(Math.abs(countedPart(s)-part)<1e-9);
   }
  }
  assert.equal(s.serviced,heat.tick*dt);
 }
 heat.complete();assert.equal(numbers.size,course.lanes);
 const csv=protocol(series);
 assert.equal(csv.match(/→ за датчиками/g)?.length,bench);
 assert.equal(csv.match(/→ на месте/g)?.length,local);
 assert.doesNotMatch(csv,/NaN|Infinity|undefined/);
 console.log([v.id,id,numbers.size,local,bench,heat.tick*dt].join(','));
}

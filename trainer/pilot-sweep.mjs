// Run from trainer. For comparison use this same script in each checkout.
// --controls captures the first two laps with misses disabled.
import assert from 'node:assert/strict';
import {createSeries,freshLanes,TimedHeat} from './competition.js';
import {tunedProfile} from './setup.js';
import {circuit,venues} from './track.js';
import {classes} from './classes.js';
import {dt} from './simulation.js';

const controls=process.argv.includes('--controls');
const ms=t=>Math.round(t*1000);
console.log(controls?'track,lane,unique_inputs,samples,p1_ms,p2_ms,p3_ms,p4_ms,p5_ms,p6_ms,p7_ms':
 'track,class,level,unique_best,fastest_ms,slowest_ms,clean_drivers,deslots');
for(const [v,venue] of venues.entries()){
 const course=circuit(venue.id);
 for(const [m,{id:model}] of classes.entries()){
  if(controls&&model!=='es32')continue;
  const car=tunedProfile(model);
  for(const level of controls?[2]:[0,1,2])for(const lane of controls?[1,3,8]:[3]){
   // Independent seeds so a change in one run cannot affect the next grid.
   let seed=4552113+v*99971+m*113+level*37;
   const rng=controls?()=>.999:()=>((seed=seed*16807%2147483647)/2147483647);
   const series=createSeries({course:venue.id,model,setup:car.setup,russian:true,count:8,level,lane,duration:60},rng);
   const heat=new TimedHeat(series,course,car,[freshLanes()],rng);
   const cars=heat.sessions.slice(1);
   if(controls){
    const traces=cars.map(()=>[]),starts=[];
    for(const [i,trace] of traces.entries()){
     const run=heat.drivers[i+1];
     heat.drivers[i+1]=tick=>{
      const gas=run(tick);
      if(gas&&starts[i]==null)starts[i]=ms(tick*dt);
      if(tick%4===0)trace.push(gas);
      return gas;
     };
    }
    while(!heat.results&&cars.some(s=>s.laps.length<2))heat.step(0,.55,0);
    assert.ok(cars.every(s=>s.laps.length>=2&&!s.offs));
    const unique=new Set(traces.map(a=>a.join(','))).size;
    console.log([venue.id,lane,unique,traces[0].length,...starts].join(','));
   }else{
    while(!heat.results)heat.step(0,.55,0);
    const best=cars.map(s=>ms(Math.min(...s.laps.map(l=>l.time))));
    assert.ok(best.every(Number.isFinite));
    console.log([venue.id,model,level,new Set(best).size,Math.min(...best),Math.max(...best),
     cars.filter(s=>!s.offs).length,cars.reduce((sum,c)=>sum+c.offs,0)].join(','));
   }
  }
 }
}

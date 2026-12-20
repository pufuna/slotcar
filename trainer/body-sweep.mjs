// Eight entrants per 60 s heat. Drive the player's throttle with the same
// algorithm as the bots. Leave all incidents to the simulator.
import assert from 'node:assert/strict';
import {createSeries,sealBodies,TimedHeat,freshLanes} from './competition.js';
import {classes} from './classes.js';
import {circuit,venues} from './track.js';
import {driver} from './racing.js';
import {fieldEntries} from './opponents.js';
import {tunedProfile} from './setup.js';
import {bodyCard,issuedPair,tear} from './body-entry.js';
import {loadCup,saveCup} from './tour-ui.js';

console.log('track,class,laps,deslots,collisions,affected_cars,swaps,reinforcements,service_s');
for(const venue of venues)for(const {id:model} of classes){
 let seed=42721;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 const course=circuit(venue.id),car=tunedProfile(model);
 const series=createSeries({model,course:venue.id,level:1,count:8,russian:true,entry:8,paint:'mint',
  lane:4,duration:60,setup:car.setup,opponents:fieldEntries(car,8,1,'field',true,course,3)},rng);
 assert.ok(sealBodies(series,car,bodyCard(car,'mint',8)));
 // Use a fixed start order so all cases begin on a clean track.
 series.phase='final';
 const roads=[freshLanes()],heat=new TimedHeat(series,course,car,roads,rng);
 for(const s of heat.sessions)assert.ok(issuedPair(heat,s));
 const own=driver(heat.player,1,rng);
 while(!heat.results)heat.step(heat.tick<0?0:own(heat.tick),.55,0);
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,roads,store));
 const saved=loadCup(store);
 const next=new TimedHeat(saved.series,course,car,saved.banks,rng);
 const sum=fn=>heat.sessions.reduce((a,s)=>a+fn(s),0);
 for(const [i,s] of next.sessions.entries()){
  assert.ok(issuedPair(next,s));
  assert.deepEqual(s.shells,heat.sessions[i].shells);
  assert.equal(tear(s.damage),tear(heat.sessions[i].damage));
  assert.equal(s.shells.active,1+heat.sessions[i].jobs.filter(x=>x==='swap').length%2);
 }
 const jobs=key=>sum(s=>s.jobs.filter(j=>j===key).length);
 console.log([venue.id,model,sum(s=>s.laps.length),sum(s=>s.offs),sum(s=>s.impacts),
  sum(s=>+(tear(s.damage)>0||tear(s.shells.other)>0||s.jobs.includes('patch'))),jobs('swap'),
  jobs('patch'),+sum(s=>s.serviced).toFixed(3)].join(','));
}

// Run from the repository with node docs/input-01160/replay.mjs.
// Use recorded animation times, no intervening timer and a held 30% key.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {HeatQueue} from '../../trainer/racing.js';
import {StagedThrottle} from '../../trainer/stages.js';
import {Session,dt} from '../../trainer/simulation.js';

const samples=new Map();
for(const line of readFileSync(new URL('./frames.csv',import.meta.url),'utf8').trim().split('\n').slice(1)){
 const [id,time]=line.split(',').map(Number);
 if(!samples.has(id))samples.set(id,[]);
 samples.get(id).push(time);
}
function play(times,history){
 const make=()=>new HeatQueue([new Session(3)],0);
 const a=make(),b=make(),keys=new StagedThrottle({});
 keys.select('ufa',4);keys.press('KeyZ',0);
 // A steady hold is already established at the first recorded frame.
 keys.sample(keys.at(0),dt);
 let zeros=0;
 for(const t of times){
  const elapsed=t/1000;
  a.exchange(3,elapsed,keys.gas,.55,0,data=>{
   assert.ok(b.enqueue(3,data,elapsed));
   if(!data[1])zeros+=data[0];
   else assert.equal(data[1],.3);
  },0,false,history?keys:null);
  b.drain();
  assert.equal(a.tick,b.tick);
  assert.equal(a.tick,Math.floor(elapsed/dt));
 }
 for(const field of ['s','clock','v','laps','motorTemp','offs'])
  assert.deepEqual(a.cars[0][field],b.cars[0][field]);
 if(history)assert.equal(a.inputDelay.neutral,zeros);
 return [a.tick,zeros];
}
console.log('sample,frames,ticks,neutral_without_history,neutral_with_history');
for(const [id,times] of samples){
 const [total,before]=play(times,false),[ticks,after]=play(times,true);
 assert.equal(ticks,total);assert.ok(after<before);
 console.log([id,times.length,total,before,after].join(','));
}

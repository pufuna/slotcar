// Run an actual eight-seat BotHeat. Feed the local player the exact same
// 60 Hz driver commands on each seat to isolate seat-dependent physics.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {BotHeat,driver} from './racing.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {doubleObstacle} from './contact-bend.js';
import {venues,circuit} from './track.js';
import {worst} from './damage.js';
import {requestPit} from './pit-service.js';

const clean=()=>.999;
function race(course,car,seat){
 const v=car.id==='g7'?31:car.id==='prod32'?18:.92*car.power/car.emf;
 const crash=doubleObstacle(course,3,car,v);
 const grid=Array.from({length:8},(_,i)=>crash.find(s=>s.index===i)??new Session(i,car,course));
 const me=grid[seat],race=new BotHeat(me,grid.filter(s=>s!==me),0,2,clean);
 const trigger=driver(me,2,clean);
 while(race.countdown)race.step(0,.55,0);
 const samples=[];
 for(let tick=0;tick<8/dt;tick++){
  // Bots order a repair automatically. Submit the same job for the
  // local seat and suspend the trigger while the car is being serviced.
  if(tick%24===0&&!me.out&&!me.servicing&&worst(me.damage)>.38)requestPit(race,me,'repair');
  race.step(me.servicing?0:trigger(tick),.55,0);
  if(!tick){
   assert.ok(crash[0].offs&&crash[1].impacts);
   assert.equal(crash[0].impacts,1);
   assert.equal(crash[1].impacts,crash[2].impacts+1);
  }
  if(tick===2/dt)assert.ok(crash.every(s=>!s.out));
  if(tick%30===0)samples.push(grid.map(s=>[s.v,s.s,s.impacts,s.offs,s.loose?.x,s.loose?.z,s.loose?.yaw,s.throttle,s.drift,s.out,s.lapStart]));
 }
 const result=grid.map(s=>[s.jobs,s.serviced,s.damage,s.laps,s.v,s.s,s.out,s.offs,s.impacts,s.tyres.loss,s.motorTemp]);
 assert.ok(grid.every(s=>s.started&&Number.isFinite(s.s)));
 return {samples,result};
}
console.log('track,class,seats,seconds,identical');
for(const {id} of venues)for(const car of classes){
 let reference;
 for(let seat=0;seat<8;seat++){
  const run=race(circuit(id),tunedProfile(car.id),seat);
  reference??=run;
  assert.deepEqual(run,reference,[id,car.id,seat].join('/'));
 }
 console.log([id,car.id,8,8,1].join(','));
}

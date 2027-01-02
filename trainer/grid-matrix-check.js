// Run node grid-matrix-check.js to sweep all local grid configurations.
// A zero video rate leaves only the scheduled countdown callbacks.
import assert from 'node:assert/strict';
import {circuit,venues} from './track.js';
import {classes} from './classes.js';
import {Session} from './simulation.js';
import {BotHeat} from './racing.js';
import {StartClock} from './start-clock.js';
import {RaceCalls} from './race-calls.js';
import {GroupPractice} from './group-practice.js';
import {RubberLane} from './rubber.js';
import {tunedProfile} from './setup.js';
const profiles=[60,75,144,3,0];
let count=0,rotations=0,tests=0;
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id);
 for(const klass of classes){
  const car=tunedProfile(klass.id);
  for(let i=0;i<8;i++){
   const player=new Session(i,car,course),bot=new Session((i+1)%8,car,course);
   const practice=new GroupPractice(player,[bot],25,[1],Array.from({length:8},()=>new RubberLane()),()=>.999);
   const starter=new StartClock(),judge=new RaceCalls();
   for(const fps of profiles){
    const keep=()=>practice.cars.map(s=>[s.s,s.tyres.seconds,s.clock,s.throttle,s.v,s.driveTravel,s.offs,s.laps.length]);
    const before=keep(),called=[],ticks=[];
    let now=0,marker=3,paused=0,first=true;
    for(let j=0;j<800;j++){
     if(!first){
       if(!paused&&now>=1020){
        starter.pause(now+15);paused=2800;now+=15+paused;
       }else now=Math.min(starter.next,fps?now+1000/fps:Infinity);
     }
     first=false;
     const green=starter.advance(practice,now);
     if(marker!==practice.countdown||!ticks.length)ticks.push([practice.countdown,Math.round(now-paused)]);
     marker=practice.countdown;
     const cue=judge.next(practice,practice.player,true,'race');
     if(cue)called.push(cue);
     if(green)break;
    }
    assert.deepEqual(ticks,[[3,0],[2,1000],[1,2000],[0,3000]]);
    assert.deepEqual(called,['practice','start']);
    assert.equal(practice.tick,0);
    assert.deepEqual(keep(),before);
    count++;
    assert.ok(practice.rotate(practice.next));
    rotations++;
   }
   for(const s of practice.cars)assert.equal(s.clock,0);
   const h=new BotHeat(player,[bot],2,1,()=>.999);
   starter.advance(h,0);assert.ok(starter.advance(h,17000));
   assert.equal(h.tick,0);assert.equal(player.v,0);assert.equal(bot.v,0);
   h.step(1,.55,0);assert.ok(player.v>0);
   tests++;
  }
 }
 console.log(id,{count,rotations,tests});
}
console.log('All starts, changes and late greens OK');

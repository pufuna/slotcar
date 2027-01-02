// Run node marshal-calls-check.js. Simulate the local car and inject
// requests only into the judge's view of the race, never into its physics.
import assert from 'node:assert/strict';
import {circuit,venues,laneNumber} from './track.js';
import {classes} from './classes.js';
import {Session,dt} from './simulation.js';
import {driver,BotHeat} from './racing.js';
import {RaceCalls} from './race-calls.js';
import {tunedProfile} from './setup.js';
import {traceFor} from './practice-trace.js';

let starts=0,orders=0,checks=0,warnings=0,clean=0;
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id);
 const grid=Array.from({length:8},(_,i)=>new Session(i,tunedProfile('es24'),course));
 for(let mask=1;mask<256;mask++){
  for(const s of grid)s.out=mask&(1<<s.index)?1.2:0;
  const out=grid.filter(s=>s.out);
  const expected=out.length>1?'marshals':'marshal'+laneNumber(out[0].index,course);
  for(const cars of [grid,grid.toReversed()]){
   const h={countdown:0,cars},calls=new RaceCalls();
   assert.equal(calls.next(h,grid[0],true,'marshal'),expected);
   assert.equal(calls.next(h,grid[0],true,'marshal'),undefined);
   orders++;
  }
 }
 for(const type of classes){
  const car=tunedProfile(type.id);
  for(let i=0;i<8;i++){
   const player=new Session(i,car,course),rival=new Session((i+1)%8,car,course);
   const live=new BotHeat(player,[],2,2,()=>.999);
   const control=driver(player,2,()=>.999);
   const observer={cars:[player,rival],countdown:0,laps:2};
   const seen=new RaceCalls(),events=[];
   let window=[];
   for(let n=0;n<90/dt&&player.finish==null;n++){
    const before=player.laps.length;
    live.step(control(live.tick),.55,0);
    const cue=seen.next(live,player,player.finish==null,'marshal');
    if(cue)events.push(cue);
    if(before!==player.laps.length){
     // A fresh independent call arriving every 1/60 s during the
     // last part of the lap must leave room for the line announcement.
     for(const [clock,call] of window){
      if(player.lapStart-clock>1)continue;
      checks++;
      if(call){
       if(!warnings)console.error('First overlap',id,type.id,i,before,player.lapStart-clock);
       warnings++;
      }
     }
     window=[];
     if(!before&&traceFor(player.laps[0])&&!player.laps[0].offs)clean++;
    }
    if(!player.started||player.finish!=null||n%4||player.out)continue;
    const calls=new RaceCalls();
    rival.out=0;
    calls.next(observer,player,true,'basic');
    rival.out=1.2;
    window.push([player.clock,calls.next(observer,player,true,'marshal')]);
   }
   assert.deepEqual(events,['ready','start','last','finish'],id+' '+type.id+' '+i);
   starts++;
  }
 }
 console.log(id,{starts,orders,checks,warnings,clean});
}
assert.equal(starts,320);
assert.equal(orders,2550);
assert.equal(warnings,0);
console.log('All grid orders and line announcements OK');

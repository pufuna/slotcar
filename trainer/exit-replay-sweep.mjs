// node exit-replay-sweep.mjs — independent tick-by-tick comparison with
// the production physics engine. No forecast, throttle ramp or AI driver.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {venues,circuit,laneNumber} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {practiceTick} from './practice.js';
import {lastExit,lastPress,exitCSV} from './exit-trace.js';
import {cornerStarts,exitConditions} from './exit-trial.js';
import {trialPose,releaseFrame} from './exit-film.js';

const counts={reports:0,press:0,held:0,trials:0,early:0,same:0,inSlot:0,ticks:0};
for(const venue of venues){
 const c=circuit(venue.id);
 for(let i=0;i<c.lanes;i++)for(const {id} of classes)for(const lift of [false,true]){
  const s=new Session(i,tunedProfile(id),c),lane=laneNumber(i,c);
  const label=[venue.id,id,lane,lift].join('/');
  s.tyres.advance(2550,2550,.21);s.motorTemp=56;
  s.contact.lane.film.fill(.58);s.contact.lane.warmth.fill(.32);
  for(let n=0;n<12/dt&&!s.out;n++){
   const gas=lift&&n<2/dt&&n%100>=82&&n%100<90?0:1;
   practiceTick(s,gas,.38+.03*(n%9),n%13===1?n%7:0,false);
  }
  const r=lastExit(s.laps);
  assert.ok(r,label);
  counts.reports++;
  counts[lastPress(r)===-1?'held':'press']++;
  const stamp=()=>JSON.stringify([s.previous,s.loose,s.clock,s.s,s.driveTravel,s.motorTemp,s.damage,
   s.tyres,s.mechanics,s.contact.lane,s.laps,exitCSV(r,lane)]);
  const before=stamp(),start=cornerStarts(r).at(-1),options=exitConditions(r);
  assert.ok(start,label);
  assert.equal(options.length,3,label);
  for(const t of options){
   assert.equal(t.press,start.at);
   counts.trials++;
   const car=start.create();
   if(t.condition==='tyres')car.tyres.replace();
   else if(t.condition==='cold')car.motorTemp=22;
   else if(t.condition==='clean')car.contact.lane.clear();
   else assert.fail(label);
   let off=null;
   for(let j=0;j<=releaseFrame(r);j++){
    const pose=trialPose(r,t,s.track,j);
    if(j<start.at||off!==null){
     assert.equal(t.speed[j],null);assert.equal(pose,null);
     continue;
    }
    let called=false;
    car.tick(r.gas[j]/100,r.brake[j]/100,r.choke[j],(b,clear,lateral,request)=>{
     assert.equal(t.distance[j],b.s);
     assert.equal(t.gap[j],100*(b.rollTravel-r.rolling[j]));
     assert.equal(t.power[j],b.throttle);
     assert.equal(t.request[j],request);
     assert.equal(pose.gas,r.gas[j]);
     assert.equal(pose.speed,3.6*b.v);
     assert.equal(pose.wheel,b.wheelSpeed);
     assert.equal(pose.loose,!!(clear||lateral));
     if(clear||lateral)off=j;
     counts.ticks++;called=true;
    });
    assert.ok(called,label);
   }
   assert.equal(t.off,off);
   counts[off===null?'inSlot':off===releaseFrame(r)?'same':'early']++;
  }
  assert.equal(stamp(),before,label);
 }
 console.log(venue.id,JSON.stringify(counts));
}
assert.ok(counts.held&&counts.press&&counts.early&&counts.same&&counts.inSlot);

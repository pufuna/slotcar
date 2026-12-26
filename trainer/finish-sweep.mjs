// node finish-sweep.mjs [laps remaining, 1..3] [target fraction, e.g. .25]
// Three independent runs with the same driver. Inject a fault only on
// the first decision tick at or after the target, following one clean lap.
import assert from 'node:assert/strict';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {servicing,requestPit} from './pit-service.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {venues,circuit,laneNumber} from './track.js';
import {impact} from './damage.js';
const n=Number(process.argv[2]??1),fraction=Number(process.argv[3]??.25);
assert.ok([1,2,3].includes(n)&&fraction>=0&&fraction<=.9);
const modes=n===1?['tyres','axle','repeat','front','oil','rub','wreck']:['tyres','repeat','front','wreck'];
const blows={axle:[-1],repeat:[-1,-1],front:[1,1],wreck:[-1,-1,1,1]};
const drive=(id,c,i,mode,strategy)=>{
 const s=new Session(i,tunedProfile(id),c);
 s.jobs=[];s.serviced=s.pitTime=0;s.servicing=false;
 const heat={lapRace:true,pitDuration:3,laps:n+1,tick:0};
 const go=driver(s,2,()=>.999);
 let t0,f0,at;
 for(;heat.tick<120/dt&&s.laps.length<n+1;heat.tick++){
  if(s.laps.length===1&&s.s>=fraction*s.track.length&&heat.tick%24===0&&t0===undefined){
   t0=s.clock;f0=s.s/s.track.length;at=s.v;
   if(mode==='tyres')s.tyres.advance(2800);
   if(mode==='rub')s.tyres.advance(3600);
   if(mode==='oil')s.mechanics.dry=.9;
   for(const end of blows[mode]??[])impact(s,8,end,0);
   if(strategy==='now')assert.ok(requestPit(heat,s,mode==='oil'?'oil':'repair'));
  }
  if(!servicing(heat,s,strategy==='auto'))s.tick(go(heat.tick),.55);
 }
 assert.equal(s.laps.length,n+1);
 assert.ok(t0>0&&Number.isFinite(s.lapStart));
 return [t0,f0,at,s.lapStart-t0,s.offs,s.serviced];
};
console.log('cause,circuit,model,lane,at,fraction,velocity,continue_s,stop_s,auto_s,offs_keep,offs_stop,offs_auto,service_s')
for(const mode of modes){
 for(const {id:track}of venues){
  const c=circuit(track);
  for(const {id} of classes)for(let i=0;i<8;i++){
   const [a,b,d]=['keep','now','auto'].map(strategy=>drive(id,c,i,mode,strategy));
   assert.deepEqual(a.slice(0,3),b.slice(0,3));assert.deepEqual(a.slice(0,3),d.slice(0,3));
   const values=[...a.slice(0,4),b[3],d[3],a[4],b[4],d[4],d[5]];
   console.log([mode,track,id,laneNumber(i,c),...values.map(v=>+v.toFixed(7))].join(','));
  }
 }
 console.error(mode);
}

// Isolate systematic planning errors. No random misses, contacts, prior
// wear or player inputs. Every sprint rival tries every physical lane.
import assert from 'node:assert/strict';
import {circuit,venues,laneIndex} from './track.js';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {styleFor} from './pilot-style.js';

console.log('track,class,lane,drivers,finished,deslots,fastest_ms,slowest_ms');
let failures=0;
for(const {id} of venues){
 const course=circuit(id);
 for(const {id:model} of classes){
  const car=tunedProfile(model);
  for(let n=1;n<=8;n++){
   const times=[];
   let offs=0;
   for(let p=1;p<=7;p++){
    const s=new Session(laneIndex(n,id),car,course);
    s.pilotStyle=styleFor(p);
    const drive=driver(s,2,()=>.999);
    for(let i=0;i<36/dt&&s.laps.length<2&&!s.offs;i++)s.tick(drive(i),.55);
    if(s.offs||s.laps.length!==2){
     console.error('Check',id,model,n,p,s.s,s.laps.length);
     offs+=s.offs;
     failures++;
    }else times.push(Math.round(s.laps[1].time*1000));
   }
   console.log([id,model,n,7,times.length,offs,Math.min(...times),Math.max(...times)].join(','));
  }
 }
}
assert.equal(failures,0);

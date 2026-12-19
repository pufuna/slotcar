// node torsion-entry.mjs > entry.csv
// Same approach speed and trigger position in all trials. No bot, no
// random errors. A 150 ms pulse starting 10 cm before the first sharp
// left/right bend (|curvature| > 1 per metre) on red at each venue.
import assert from 'node:assert/strict';
import {circuit,venues,lane,laneIndex} from './track.js';
import {Session,dt} from './simulation.js';
import {slipAngle} from './motion.js';
import {tunedProfile} from './setup.js';
const samples=[[.8,.8],[.8,1.3],[1,1.2],[1.3,.8],[1.3,1.3]];
console.log('track,lane,at_m,front_mm,rear_mm,entry_mps,gas_percent,yaw_50ms_deg,yaw_100ms_deg,max_yaw_deg,deslot_ms');
const angle=r=>Math.abs(slipAngle(r.slide,r.drift)*180/Math.PI);
for(const {id} of venues){
 const i=laneIndex(1,id),c=circuit(id),path=lane(i,c);
 let at=0;
 while(at<path.length&&Math.abs(path.pose(at).k)<1)at+=.01;
 assert.ok(at<path.length);at-=.1;
 for(const [frontBar,rearBar] of samples){
  const p=tunedProfile('prod24',null,{frame:'c26',frontBar,rearBar});
  for(const throttle of [.25,.5,.75,1])for(let n=8;n<=24;n++){
   const r=new Session(i,p,c);
   r.started=true;r.s=at;r.v=r.wheelSpeed=n/2;
   let peak=0,a,b;
   for(let j=1;j<=36;j++){
    r.tick(throttle);
    if(r.out)break;
    peak=Math.max(peak,angle(r));
    if(j===12)a=angle(r);
    if(j===24)b=angle(r);
   }
   assert.ok(Number.isFinite(peak)&&r.clock<=36*dt+1e-8);
   const row=[id,1,at,frontBar,rearBar,n/2,100*throttle,a,b,peak,r.out?r.clock*1000:undefined];
   console.log(row.map(v=>typeof v==='number'?+v.toFixed(3):v).join(','));
  }
 }
}

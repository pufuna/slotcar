// Compare a race with and without drawing poses for every fourth physics tick.
// Run with node station-sweep.mjs > stations.csv.
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {pilotTeam,stationCamera} from './pilot-scene.js';
import {circuit,venues,laneNumber} from './track.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';
import {BotHeat,driver} from './racing.js';
import {unseated,guided} from './motion.js';

const team=pilotTeam(new Group()),aim=new Vector3();
const camera=new PerspectiveCamera(35,16/9,.06,50);
const fields=['s','v','clock','out','rollTravel','driveTravel','laps','offs','motorTemp','triggerInput'];
const profile=tunedProfile('prod24');
function grid(course){
 const cars=Array.from({length:course.lanes},(_,index)=>new Session(index,profile,course));
 const race=new BotHeat(cars[0],cars.slice(1),5,1,()=>.5);
 const gas=driver(cars[0],1,()=>.5);
 return {cars,step:()=>race.step(race.tick<0?0:gas(race.tick),.55,0),race};
}
console.log('course,lane,poses,minTrigger,maxTrigger,minYawDeg,maxYawDeg,maxFingerErrorDeg,laps,matched');
for(const {id,plan} of venues){
 if(plan)continue;
 const course=circuit(id),a=grid(course),b=grid(course);
 const racers=a.cars.map(rival=>({rival,body:new Group(),min:1,max:0,lo:2,hi:-2,error:0,poses:0}));
 const [own,...others]=racers;
 stationCamera(camera,aim,course,own.rival,1,true);
 camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 for(let i=0;i<240*15;i++){
  a.step();b.step();
  if(i%4)continue;
  for(const {rival:s,body} of racers){
   const p=s.loose?unseated(s.loose,s.car):guided(s.track.pose(s.s),s.slide,s.car,s.drift,s.track,s.s);
   body.position.set(p.x,p.y,p.z);
  }
  team.draw(course,own.rival,own.body,others,a.race,camera);
  for(const r of team.rigs.values()){
   if(!r.mesh.visible)continue;
   const s=r.owner,q=racers[s.index],power=s.out||s.servicing?0:s.triggerInput;
   assert.equal(s,q.rival);
   q.poses++;
   q.min=Math.min(q.min,power);q.max=Math.max(q.max,power);
   q.lo=Math.min(q.lo,r.yaw);q.hi=Math.max(q.hi,r.yaw);
   const angle=r.joints.lever.quaternion.angleTo(r.grip.rotation);
   q.error=Math.max(q.error,Math.abs(angle-power*.45));
   assert.ok(Number.isFinite(r.pitch)&&Number.isFinite(r.yaw));
  }
 }
 const deg=n=>(180*n/Math.PI).toFixed(5);
 for(const [i,s] of a.cars.entries()){
  const {min,max,lo,hi,error,poses}=racers[i];
  for(const field of fields)assert.deepEqual(s[field],b.cars[i][field],id+' '+i+' '+field);
  assert.ok(poses===900&&min===0&&max>.1&&hi>lo&&error<1e-6);
  console.log([id,laneNumber(i,course),poses,min,max.toFixed(5),deg(lo),deg(hi),deg(error),s.laps.length,1].join(','));
 }
}
team.release();

// node marshal-arm-sweep.mjs. Measure the articulated pose throughout
// controlled pickups at all 40 posts. Include slopes and both handednesses.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {circuit,venues} from './track.js';
import {marshalPosts} from './marshal-posts.js';
import {assignment,station,animate,floor} from './marshal-pose.js';
import {steward,upper,lower} from './marshal-model.js';
import {Session,dt} from './simulation.js';
import {tunedProfile} from './setup.js';
import {unseated} from './motion.js';
import {classes} from './classes.js';

const profiles=classes.map(({id})=>tunedProfile(id,'black',{wing:'high'}));
const rigs=profiles.map((_,i)=>steward(i));
const wrist=new Vector3(),offset=new Vector3(),axis=new Vector3(0,1,0);
let attempts=0,hands=0,frames=0,cuff=0,slip=0,minElbow=Infinity;
const sides=new Set(),low=[];
let speed=0,jump=0,record;
const last=new Vector3();
for(const v of venues.filter(v=>!v.plan)){
 const course=circuit(v.id);
 let count=0;
 for(const p of marshalPosts(course).map(station)){
  const j=rigs[p.i].joints;
  let covered=0;
  for(const car of profiles)for(let i=0;i<course.lanes;i++){
   const target=course.distances[i][p.post.i];
   const s=new Session(i,car,course);
   for(const d of [-.24,0,.24]){
    const start=course.reverse?s.track.length-target:target;
    s.s=start+d;s.v=d===0?.56:d<0?4.5:2.6;
    s.slide=d?Math.sign(d)*.45:0;s.deslot();
    while(s.out>0&&!s.loose.rest)s.tick(0);
    const job=assignment(p,s);
    attempts++;
    if(!job)continue;
    hands++;covered++;count++;sides.add(job.side);
    job.end=s.clock+s.out;
    const arm=j['arm'+job.side],fore=j['fore'+job.side],hand=j['hand'+job.side];
    let seen=false;
    while(s.out){
     if(s.out<=job.rest.duration+job.approach){
      const pose=unseated(s.loose,s.car);
      animate(j,p,s.clock,job,pose);
      frames++;
      const distance=fore.position.distanceTo(last);
      if(seen&&distance>speed){
       speed=distance;record=[v.id,car.id,p.i,i,d,s.out];
      }
      if(seen&&distance>.05)jump++;
      last.copy(fore.position);seen=true;
      assert.ok(Math.abs(arm.position.distanceTo(fore.position)-upper)<1e-7);
      wrist.set(0,0,-.049).applyQuaternion(hand.quaternion).add(hand.position);
      cuff=Math.max(cuff,Math.abs(wrist.distanceTo(fore.position)-lower));
      if(s.out<=job.rest.duration){
       offset.set(pose.x-p.x,pose.y-floor,pose.z-p.z).applyAxisAngle(axis,-p.yaw).divideScalar(p.scale);
       offset.y+=job.high;
       slip=Math.max(slip,offset.distanceTo(hand.position));
       const free=fore.position.y*p.scale+floor-p.post.y-.045;
       minElbow=Math.min(minElbow,free);
       if(free<.032&&low.length<8)low.push([v.id,p.i,i,car.id,d,free]);
      }
     }
     s.tick(0);
    }
   }
  }
  assert.ok(covered>0,v.id+' '+p.i);
 }
 console.log(v.id,count);
}
console.log({attempts,hands,frames,cuff,slip,minElbow,low,speed,jump,record});
assert.equal(sides.size,2);
assert.ok(cuff<.0001&&slip<.0001);
assert.ok(minElbow>.032&&jump===0);

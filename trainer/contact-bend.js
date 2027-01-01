// Test fixture. Park the second car at the tightest part of a left or
// right turn, angled relative to the local path of the first car.
import {Session} from './simulation.js';
import {guided} from './motion.js';
import {bodyBox} from './drive.js';
const peaks=new WeakMap();

function peak(course,lane,track,sign){
 if(!peaks.has(course))peaks.set(course,new Map());
 const cache=peaks.get(course),key=sign*(lane+1);
 if(!cache.has(key)){
  let apex=0,peak=-Infinity;
  for(let at=.4;at<track.length-.5;at+=.05){
   const k=track.pose(at).k*sign;
   if(k>peak){apex=at;peak=k}
  }
  cache.set(key,apex);
 }
 return cache.get(key);
}

export function bendObstacle(course,lane,car,sign,angle,speed){
 const a=new Session(lane,car,course),b=new Session(lane===course.lanes-1?lane-1:lane+1,car,course);
 const at=peak(course,lane,a.track,sign);
 const frame=guided(a.track.pose(at),0,car,0,a.track,at);
 const section=Math.floor(a.track.roadUV(at)*course.road.length);
 a.s=at-2.44*bodyBox(car)[0];a.v=speed;
 b.s=at;b.deslot();b.tick(0);
 Object.assign(b.loose,{...frame,section,yaw:frame.yaw-angle*sign});
 return [a,b];
}

// Independent overlap check after the last solver pass, excluding the
// marshal lift. The chassis origin of a G-7 is aft of its shell centre.
// Rotate its offset with the car, including after an oblique impact.
export function penetration(a,b){
 const pos=s=>{
  const b=s.loose??guided(s.track.pose(s.s),s.slide,s.car,s.drift,s.track,s.s,s.overload,s.guideRise);
  const [,,shift]=bodyBox(s.car);
  return shift?{...b,x:b.x+shift*Math.cos(b.yaw),z:b.z+shift*Math.sin(b.yaw)}:b;
 };
 const p=pos(a),q=pos(b);
 if(Math.abs(p.y-q.y)>.03||[a,b].some(s=>s.loose?.rest&&s.out<s.loose.rest.duration))return 0;
 const r=(body,angle,car)=>{
  const [l,w]=bodyBox(car);
  return l*Math.abs(Math.cos(body.yaw-angle))+w*Math.abs(Math.sin(body.yaw-angle));
 };
 return Math.min(...[p.yaw,q.yaw,p.yaw+Math.PI/2,q.yaw+Math.PI/2].map(angle=>
  r(p,angle,a.car)+r(q,angle,b.car)-Math.abs((q.x-p.x)*Math.cos(angle)+(q.z-p.z)*Math.sin(angle))));
}

// Two stationary cars across the approach to the timing line. Leave
// 4 mm to the first body and 5 mm between the two wrecks, measured
// from shell edges. Alternate which lane the closer car came from.
export function doubleObstacle(course,lane,car,speed,angle=Math.PI/2){
 const cars=Array.from({length:3},(_,n)=>new Session((lane+n)%course.lanes,car,course));
 if(lane%2)[cars[2],cars[1]]=[cars[1],cars[2]];
 const [a,b,c]=cars,[l,w,shift=0]=bodyBox(car);
 const frame=guided(a.track.pose(a.s),0,car,0,a.track,a.s);
 const dx=Math.cos(frame.yaw),dz=Math.sin(frame.yaw);
 const radius=l*Math.abs(Math.cos(angle))+w*Math.abs(Math.sin(angle));
 a.v=speed;
 for(const [i,s] of [b,c].entries()){
  s.deslot();
  const along=l+shift+radius+.004+i*(2*radius+.005)-shift*Math.cos(angle);
  const side=-shift*Math.sin(angle);
  Object.assign(s.loose,{x:frame.x+along*dx-side*dz,z:frame.z+along*dz+side*dx,
   yaw:frame.yaw+angle,y:frame.y,section:Math.floor(a.track.roadUV(a.s)*course.road.length)});
 }
 return cars;
}

// Test fixture. Park the second car at the tightest part of a left or
// right turn, angled relative to the local path of the first car.
import {Session} from './simulation.js';
import {guided} from './motion.js';
import {footprint} from './drive.js';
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
 a.s=at-2.44*footprint[car.id][0];a.v=speed;
 b.s=at;b.deslot();b.tick(0);
 Object.assign(b.loose,{...frame,section,yaw:frame.yaw-angle*sign});
 return [a,b];
}

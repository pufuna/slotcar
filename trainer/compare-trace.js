import {laneIndex} from './track.js';
import {intervals} from './practice-trace.js';

// Every column of the deck has a cumulative distance for each groove.
// Match the same column, including direction and bridge level, rather
// than matching coordinates on the floor or percentages of lap length.
export function matchDistance(course,from,to){
 const a=course.distances[laneIndex(from,course)],b=course.distances[laneIndex(to,course)];
 const end=a.length-1,reverse=course.reverse;
 return metres=>{
  if(metres<=0)return 0;
  if(metres>=a[end])return b[end];
  if(a===b)return metres;
  const s=reverse?a[end]-metres:metres;
  let lo=0,hi=end;
  while(hi-lo>1){
   const mid=(lo+hi)>>1;
   if(a[mid]<=s)lo=mid;else hi=mid;
  }
  const f=(s-a[lo])/(a[hi]-a[lo]);
  const distance=b[lo]+(b[hi]-b[lo])*f;
  return reverse?b[end]-distance:distance;
 };
}

export function sampleTrace(trace,x){
 x=Math.min(intervals,Math.max(0,x));
 const j=Math.floor(x),k=Math.min(j+1,intervals),f=x-j;
 const lerp=values=>values[j]+f*(values[k]-values[j]);
 // Preserve real throttle steps on each side of a release.
 return {time:lerp(trace.time),speed:lerp(trace.speed),gas:trace.gas[Math.round(x)]};
}

// Reproject the reference once per selection. Keep the original lap and
// distances for precise cursor queries and export. Never rewrite a log.
export function alignLap(course,lap,other){
 if(lap.lane===other.lane)return other;
 const match=matchDistance(course,lap.lane,other.lane);
 const src=other.trace,n=intervals+1;
 const time=new Float64Array(n),speed=new Float32Array(n),gas=new Uint8Array(n),metres=new Float64Array(n);
 const at=x=>{
  const distance=match(x*lap.trace.length/intervals);
  return {...sampleTrace(src,distance*intervals/src.length),distance};
 };
 for(let i=0;i<n;i++){
  const p=at(i);
  metres[i]=p.distance;
  time[i]=p.time;speed[i]=p.speed;gas[i]=p.gas;
 }
 return {...other,trace:{...src,time,speed,gas,metres},at};
}

// A short difference strip complements the three equal sectors. Durations
// telescope back to the displayed lap delta even at millisecond ties.
export function splitGaps(trace,ref){
 const delta=i=>Math.round(trace.time[i]*1000)-Math.round(ref.time[i]*1000);
 return Array.from({length:24},(_,n)=>{
  const start=n*intervals/24,end=(n+1)*intervals/24;
  return {start,end,gap:delta(end)-delta(start)};
 });
}

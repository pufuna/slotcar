import {lane,count} from './track.js';
import {pilotStation} from './lanes.js';

// §§2.5.9 and 5.1.3. Judge the initial slot, not the resting place of
// the shell. Height alone cannot distinguish a ramp from a crossover.
// Bin the original centreline samples so drawing the boundaries doesn't
// need a full road search at every point of all eight lanes.
export const sensorRadius=.10;
const plans=new WeakMap();
function plan(course){
 if(plans.has(course))return plans.get(course);
 const r=course.halfDeck;
 const bins=new Map(),key=(x,z)=>Math.floor(x/r)*65536+Math.floor(z/r);
 for(const p of course.road){
  const n=key(p.x,p.z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const k=n+i*65536+j;
   if(!bins.has(k))bins.set(k,[]);
   bins.get(k).push(p);
  }
 }
 const left=pilotStation(course,0).x-.255,right=pilotStation(course,course.lanes-1).x+.255;
 const straight=course.pilotStraight;
 const locate=(track,s)=>{
  if(Math.abs(s)<sensorRadius||Math.abs(track.length-s)<sensorRadius)return 'Датчики';
  const [x,y,z]=track.at(s);
  for(const p of bins.get(key(x,z))??[]){
   if(Math.abs(y-p.y)<.085)continue;
   if((x-p.x)**2+(z-p.z)**2<=r*r)return y>p.y?'На мосту':'Под мостом';
  }
  // The row of consoles can be far from the lap counter. A separate
  // elevated branch over the row belongs to the bridge, not the pilots.
  if(x>=left&&x<=right&&Math.abs(z-straight.z)<=r&&Math.abs(y-straight.y)<.085)return 'У пилотов';
  return '';
 };
 const result={locate};
 plans.set(course,result);
 return result;
}
export function stopZone(s){
 return plan(s.course).locate(s.track,s.s);
}

// Find changes of access, not changes of incident reason inside a zone.
// Resolve each edge in lane metres first, then map it back to the deck.
export function stopLines(course){
 const data=plan(course);
 if(data.lines)return data.lines;
 data.lines=course.distances.map((_,i)=>{
  const track=lane(i,course),step=track.length/count,lines=[];
  let previous=data.locate(track,0);
  for(let j=1;j<=count;j++){
   const reason=data.locate(track,j*step);
   if(!!reason!==!!previous){
    let a=(j-1)*step,b=j*step;
    for(let n=0;n<14;n++){
     const mid=(a+b)/2;
     if(!!data.locate(track,mid)===!!previous)a=mid;else b=mid;
    }
    const s=(a+b)/2;
    lines.push({s,u:track.roadUV(s),entry:!!reason,zone:reason||previous});
   }
   previous=reason;
  }
  return lines;
 });
 return data.lines;
}

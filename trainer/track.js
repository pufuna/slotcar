// Coordinates traced from the Ufa SYuT passport, using the start arrow for direction.
// Drawing reference: https://slotracing.ru/wp-content/uploads/2024/05/pasport_trassi_ufa_bakalinskaia_64.jpg
// X increases to the right, Z towards the pilots. Distances after scaling in metres.
import {section,stripeColor} from './lanes.js';
export {colors} from './lanes.js';
// Keep geometry, records, station indices and tyre tracks tied to the slot.
// The main straight faces the pilots (+Z), regardless of race direction.
// Lane 1 (red) is always the closest. The index reversal is its own inverse.
// A draft can be inspected before it has an ID in the track library.
const resolveCourse=ref=>ref?.road?ref:circuit(ref);
const fromPilots=(i,id)=>{
 const c=resolveCourse(id);
 return c.pilotStraight.nz>0?c.lanes-1-i:i;
};
export const laneNumber=(index,id)=>fromPilots(index,id)+1;
export const laneIndex=(number,id)=>fromPilots(number-1,id);
export const laneColor=(index,id)=>stripeColor(laneNumber(index,id),resolveCourse(id).lanes);
export const count=2400;
const center=[];
let pen=[424,371];
function segment(c,d,b){
 const a=pen;
 for(let i=0;i<120;i++){
  const t=i/120,v=1-t;
  center.push(a.map((x,j)=>v*v*v*x+3*v*v*t*c[j]+3*v*t*t*d[j]+t*t*t*b[j]));
 }
 pen=b;
}
function line(x,z){
 const p=pen;
 segment([(2*p[0]+x)/3,(2*p[1]+z)/3],[(p[0]+2*x)/3,(p[1]+2*z)/3],[x,z]);
}
line(377,371);
segment([351,371],[331,352],[331,327]);
line(331,290);
segment([331,254],[301,227],[264,227]);
segment([212,227],[181,279],[208,324]);
line(272,424);
segment([281,438],[294,444],[311,444]);
line(673,444);
segment([685,444],[695,440],[705,432]);
line(819,338);
segment([870,295],[837,218],[773,226]);
line(478,260);
segment([418,267],[406,174],[474,174]);
line(617,174);
segment([644,174],[663,192],[663,218]);
line(663,328);
// Keep the passport's shallow reverse bend. Spread it along the descent
// so the inner rail never has to take a full drop in just a few cm.
// Equal X steps on the two exit cubics give matching first and second
// derivatives at their join and zero curvature at the timing straight.
segment([663,365],[635,390],[604,390]);
segment([585,390],[566,380.5],[547,375.75]);
segment([528,371],[509,371],[490,371]);
line(424,371);
function lengths(points){
 let d=[0];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  d.push(d[i]+Math.hypot(...a.map((v,j)=>v-b[j])));
 }
 return d;
}
function sample(points,distance,n,source){
 let j=0;
 return Array.from({length:n},(_,i)=>{
  const at=i*distance.at(-1)/n;
  while(distance[j+1]<at)j++;
  const f=(at-distance[j])/(distance[j+1]-distance[j]);
  if(source)source[i]=(j+f)/points.length;
  return points[j].map((x,k)=>x+f*(points[(j+1)%points.length][k]-x));
 });
}
import {venues,rounded} from './venues.js';
export {venues};
const built=new Map();
export function circuit(id='ufa'){
 if(built.has(id))return built.get(id);
 const venue=venues.find(v=>v.id===id);
 if(!venue)throw Error('Unknown track '+id);
 const course=buildCircuit(venue);
 built.set(id,course);
 return course;
}
// Pure geometry shared by live sessions and unregistered editor drafts.
export function buildCircuit(venue){
 const trace=venue.points?rounded(venue.points):center;
 const distance=lengths(trace),plane=sample(trace,distance,count);
 const [cx,cz]=venue.points?[0,1].map(k=>{
  const axis=plane.map(p=>p[k]);return (Math.max(...axis)+Math.min(...axis))/2;
 }):[520,310];
 const total=venue.length;
 // Only estimate the crossing when the trace has no explicit height profile.
 let bridge;
 if(venue.points&&!venue.underpass&&!venue.spans){
  let nearest=Infinity;
  for(let i=0;i<count;i+=4)for(let j=i+120;j<Math.min(count,i+count-120);j+=4){
   const d=(plane[i][0]-plane[j][0])**2+(plane[i][1]-plane[j][1])**2;
   if(d<nearest){nearest=d;bridge=i*total/count}
  }
 }
 function elevation(i){
  const s=i*total/count;
  if(venue.spans){
   for(const [start,entry,exit,end,height] of venue.spans){
    if(s<start||s>end)continue;
    const u=Math.min(1,(s-start)/(entry-start),(end-s)/(end-exit));
    // Ease in and out with a constant slope through the middle.
    const ease=.25;
    const h=u<ease?u*u/(2*ease):u>1-ease?1-ease-(1-u)**2/(2*ease):u-ease/2;
    return height*h/(1-ease);
   }
   return 0;
  }
  if(venue.underpass){
   // Metres along the trace: descent, level lower run, ascent. The upper
   // turn stays level with the pilot straight. Ease each end of the grade.
   const [start,entry,exit,end]=venue.underpass;
   const t=Math.max(0,Math.min(1,(s-start)/(entry-start),(end-s)/(end-exit)));
   const ease=.15;
   const ramp=t<ease?t*t/(2*ease):t>1-ease?1-ease-(1-t)**2/(2*ease):t-ease/2;
   return -.21*ramp/(1-ease);
  }
  // Keep the SYuT lip above the pilot-side rail until the two decks
  // separate. The timing gate at the seam remains horizontal.
  const offset=Math.abs(s-bridge);
  const ramp=venue.points?(4.35-Math.min(offset,total-offset))/3.1:Math.min((s-25.6)/3.2,(36.44-s)/2.5);
  const u=Math.max(0,Math.min(1,ramp));
  return (venue.points ? .235:.21)*u*u*(3-2*u);
 }
 let scale=total/distance.at(-1);
 for(let pass=0;pass<3;pass++){
  const length=lengths(plane.map(([x,z],i)=>[x*scale,elevation(i),z*scale])).at(-1);
  scale*=total/length;
 }
 const road=plane.map(([x,z],i)=>{
  const a=plane[(i+count-1)%count],b=plane[(i+1)%count];
  const head=Math.atan2(b[1]-a[1],b[0]-a[0]);
  return {x:(x-cx)*scale,y:elevation(i),z:(z-cz)*scale,nx:-Math.sin(head),nz:Math.cos(head)};
 });
 // Station order and bridge elevation belong to the original trace.
 // Re-index only after building both decks, so the timing line can be
 // on another straight without flipping lane colours or the overpass.
 // On SYuT the clock is on the *inner* return, opposite to the straight
 // at the pilot consoles. Find that straight without moving the clock.
 const pilotStraight=venue.points?road[0]:road.reduce((best,p)=>
  p.z>2&&p.nz>.99999&&Math.abs(p.x)<Math.abs(best.x)?p:best,road[0]);
 if(venue.timingPoint){
  const [x,z]=venue.timingPoint;
  const distanceToGate=([px,pz])=>(px-x)**2+(pz-z)**2;
  const gate=plane.reduce((best,p,i)=>distanceToGate(p)<distanceToGate(plane[best])?i:best,0);
  road.push(...road.splice(0,gate));
 }
 const deck=section(venue.plan);
 const extent=k=>Math.max(...road.map(p=>Math.abs(p[k])))+deck.halfDeck;
 const stationX=venue.points?(venue.stationX-cx)*scale:0;
 const course={...venue,...deck,stationX,pilotStraight,road,halfWidth:extent('x'),halfDepth:extent('z'),station:venue.points?pilotStraight.z+deck.halfDeck+.095:2.745};
 // Cumulative distances along each actual groove at the road vertices.
 // The mesh, distance marks and LapTimer must agree even in a hairpin.
 course.distances=Array.from({length:deck.lanes},(_,index)=>lengths(slotPath(index,course)));
 return course;
}
export const {road}=circuit();
export function edge(i,off,h=0,path=road){
 const p=path[(i+count)%count];
 return [p.x+off*p.nx,p.y+h,p.z+off*p.nz];
}
function slotPath(index,course){
 return course.road.map((_,i)=>edge(i,(index-course.mid)*course.pitch,0,course.road));
}
export function lane(index,course=circuit()){
 if(!Number.isInteger(index)||index<0||index>=course.lanes)throw RangeError('Нет такой дорожки');
 const path=slotPath(index,course);
 const d=course.distances[index],length=d.at(-1);
 const source=new Float64Array(count+1),pts=sample(path,d,count,source);
 source[count]=1;
 // Reverse travel independently of lane colours, stations and light maps.
 const direction=course.reverse?-1:1;
 const parameter=s=>(direction*s/length%1+1)%1*count;
 function roadUV(s){
  const u=parameter(s),j=Math.floor(u);
  return source[j]+(source[j+1]-source[j])*(u-j);
 }
 function at(s){
  const u=parameter(s),j=Math.floor(u)%count,f=u-Math.floor(u);
  const a=pts[j],b=pts[(j+1)%count];
  return a.map((v,i)=>v+(b[i]-v)*f);
 }
 function pose(s){
  const p=at(s),a=at(s-.04),b=at(s+.04);
  const yaw=Math.atan2(b[2]-a[2],b[0]-a[0]);
  const k=2*(Math.sin(yaw)*(p[0]-a[0])-Math.cos(yaw)*(p[2]-a[2]))/.04**2;
  return {p,yaw,k,slope:(b[1]-a[1])/.08};
 }
 // Interpolate on the very edges used by the mesh. The coarser uniform
 // samples used to estimate curvature may cut the corner of an inner slot.
 function groove(s){
  const u=parameter(s)*length/count;
  let j=Math.min(count-1,Math.floor(roadUV(s)*count));
  while(j>0&&d[j]>u)j--;
  while(j<count-1&&d[j+1]<u)j++;
  const f=(u-d[j])/(d[j+1]-d[j]),a=path[j],b=path[(j+1)%count];
  return a.map((v,i)=>v+f*(b[i]-v));
 }
 return {length,at,pose,direction,roadUV,groove,pitch:course.pitch};
}

// Custom tracks use the same lane mesh, collision boundaries and timing as
// the five club tracks. A guest circuit lives only for the life of its room.
export function forgetLayout(id){
 const i=venues.findIndex(v=>v.id===id&&v.plan);
 if(i>=0){venues.splice(i,1);built.delete(id)}
}

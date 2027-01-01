import {adjust} from './damage.js';
import {dt} from './simulation.js';
import {remember} from './playback.js';
import {coast} from './motion.js';
import {laneNumber} from './track.js';
import {stopZone} from './stop-zones.js';
export {stopZone};

function incident(grid,contacts){
 // Allow the hit and initial slide to play out before cutting the power.
 // A single nudge or a lone spin on an accessible bend stays live.
 const involved=new Set();
 for(const pair of contacts.touching){
  const a=grid[Math.floor(pair/8)],b=grid[pair%8];
  if(a.out&&b.out&&Math.min(a.out,b.out)<1.39){
   involved.add(a);involved.add(b);
  }
 }
 let reason=involved.size?'Завал':'';
 for(const s of grid){
  if(!s.out||s.out>1.38||s.loose.checked)continue;
  s.loose.checked=true;
  const zone=stopZone(s);
  if(zone){involved.add(s);reason||=zone}
 }
 if(involved.size)return {reason,involved};
}
const duration=Math.round(3/dt);
function putBack(s){
 s.out=0;s.loose=null;
 adjust(s.damage);
}
export function checkMarshal(heat){
 for(const [index,grid] of heat.grids.entries()){
  if(!grid.some(s=>s.out))continue;
  const contacts=heat.contacts[index],event=incident(grid,contacts);
  if(!event)continue;
  const {reason,involved}=event,lanes=[...involved].map(s=>laneNumber(s.index,s.course.id));
  heat.stops[index].push({time:heat.tick*dt,reason,lanes});
  for(const s of grid){
   s.volts=s.v=s.wheelSpeed=s.throttle=s.command=s.spin=s.overload=s.drift=s.slide=s.turn=s.settledDrive=0;
   s.guideRise=s.guideVelocity=0;s.guideLoad=s.guideShare;s.rollDelta=s.pitchDelta=0;s.updateLoad(0);
   s.restart=true;
   // The race clock stops here. Keep the final stopped pose at both
   // ends of the render interval, including cars not being picked up.
   remember(s);
  }
  contacts.touching.clear();
  // Standings share a race clock. Unseen groups receive the same
  // restart from rest, with no animation delay for the viewer.
  if(index===heat.active){
   heat.stoppage={reason,involved,lanes,left:duration};
   for(const s of involved)s.loose.vx=s.loose.vz=s.loose.omega=0;
  }else for(const s of involved)putBack(s);
 }
}
export function holdGrid(heat){
 const event=heat.stoppage;
 for(const s of event.involved){
  // During a cut there is no Session.tick to record the last pose.
  // The return animation still runs at the full simulation rate.
  if(!s.loose)continue;
  remember(s);
  s.out=Math.max(0,s.out-dt);
  if(s.out)coast(s,dt);
  else putBack(s);
 }
 if(!--event.left)heat.stoppage=null;
}
export function stopLabel(event){
 return 'СТОП · '+event.reason+' · Дор. '+event.lanes.join(', ')+' · Старт через '+Math.ceil(event.left*dt);
}

import {exchangeBody,issuedPair,tear} from './body-entry.js';
import {productionFrameClass} from './frame-family.js';
import {dt} from './simulation.js';
import {worst,intact,adjust,reinforce,straighten} from './damage.js';
import {applicable,operations,maintenanceDue,overhaul} from './mechanics.js';
import {remember} from './playback.js';
import {sensorRadius} from './stop-zones.js';

// §2.5.15 specifies the return point, not the tools or the durations.
// None of the represented venues has a documented separate pit lane.
export const afterGate=sensorRadius+.01;
const russian=heat=>!!heat?.series?.config.russian;
export const trackside=job=>job==='adjust'||job==='tyres'||job==='oil';
export function jobName(job,qual,model){
 if(job==='supports'&&model&&productionFrameClass(model))return 'Заменить втулки';
 if(job==='swap')return 'Замена кузова';
 if(job==='patch')return 'Усиление креплений кузова';
 if(job==='adjust')return 'Щётки токосъёмника и кузов';
 if(job==='tyres')return 'Замена задних шин';
 if(job==='repair')return qual?'Ремонт без шин':'Ремонт и шины';
 return operations[job]?.action;
}
export function pitSeconds(heat,job){
 if(job==='swap')return 4;
 if(job==='patch')return 8;
 if(job==='adjust')return 1;
 if(job==='tyres'||job==='repair')return heat.pitDuration;
 return operations[job]?.seconds;
}
function canContinue(heat){
 return russian(heat)&&!heat.qual&&!heat.trial&&heat.round+1<(heat.series.config.laneCount??8);
}
export function canPit(heat,s,job='repair',allowTransfer=false){
 if(heat.stoppage||s.finish!=null||heat.player?.finish!=null||heat.results||heat.trial||heat.tick<0||s.out||s.servicing||s.clock+1e-8<s.pitTime)return false;
 if(job==='swap'||job==='patch'){
  if(!russian(heat)||heat.sessions[s.pilotId]!==s||!s.shells)return false;
  if(job==='swap'?!issuedPair(heat,s):!tear(s.damage))return false;
 }else if(job==='repair'){
  if(!heat.lapRace&&!heat.groupPractice&&!russian(heat))return false;
 }else if(job==='adjust'){
  if(!russian(heat)||!(s.damage.brush||s.damage.body))return false;
 }else if(job==='tyres'){
  if(!russian(heat)||heat.qual||!s.tyres.seconds)return false;
 }else if(!applicable(s.car,job)||!s.mechanics[operations[job].keys[0]])return false;
 return heat.lapRace||heat.limit-heat.tick>=Math.round(pitSeconds(heat,job)/dt)||
  allowTransfer&&canContinue(heat);
}

// Track distance and counted distance differ during the lap after a bench
// return. Putting the guide beyond the sensors must not award free metres.
export function countedPart(s){
 return s.started?Math.max(0,s.s-(s.gateOffset??0))/s.track.length:0;
}
export function willTransfer(heat,s){
 return canContinue(heat)&&s.pitTime-s.clock>(heat.limit-heat.tick)*dt+1e-8;
}
export function pitPlan(heat,s,job){
 const seconds=pitSeconds(heat,job);
 const carry=Math.max(0,Math.round(seconds/dt)-(heat.limit-heat.tick))*dt;
 return {seconds,carry,bench:!trackside(job),part:countedPart(s),from:s.s};
}
function takeOff(heat,s,job,ticks,continued=false){
 s.servicing=job;s.pitTime=s.clock+ticks*dt;
 s.volts=s.v=s.wheelSpeed=s.throttle=s.command=s.spin=s.overload=s.drift=s.slide=s.turn=s.settledDrive=0;
 s.guideLoad=s.guideShare;s.rollDelta=s.pitchDelta=0;s.updateLoad(0);
 if(!russian(heat))return;
 const row={job,at:s.clock,from:s.s,part:countedPart(s),bench:!trackside(job),continued,ticks};
 if(job==='swap')row.target=3-s.shells.active;
 (s.pitLog??=[]).push(row);
}
export function requestPit(heat,s,job='repair',allowTransfer=false){
 if(!canPit(heat,s,job,allowTransfer))return false;
 takeOff(heat,s,job,Math.round(pitSeconds(heat,job)/dt));
 return true;
}

// End of a stint with the model still off the track. Stop the service
// clock during the transfer. No part is replaced until the work is done.
export function interruptPit(heat,s,pilot){
 const visit=s.pitLog?.at(-1);
 if(!visit||!s.servicing)return;
 const ticks=Math.max(0,Math.round((s.pitTime-s.clock)/dt));
 visit.left=ticks;visit.billed=(visit.ticks-ticks)*dt;
 s.serviced+=visit.billed;
 if(canContinue(heat))pilot.pendingRepair={job:visit.job,ticks,...(visit.target?{target:visit.target}:{})};
 // §2.5.15. The next lane starts with zero credited fraction. Keeping the
 // elapsed time prevents a short "best lap" after transfer.
 s.s=0;s.gateOffset=0;
}
export function resumePit(heat,s,pilot){
 const pending=pilot.pendingRepair;
 if(!pending||heat.trial||heat.qual||!russian(heat))return;
 if(pending.job==='swap'&&(!issuedPair(heat,s)||pending.target!==3-s.shells.active))return;
 takeOff(heat,s,pending.job,pending.ticks,true);
}
function putBack(heat,s){
 const job=s.servicing;
 if(job==='repair'){
  if(!heat.qual)s.replaceTyres();
  if(tear(s.damage)){adjust(s.damage);s.damage.axle=0}
  else s.damage=intact();
 }else if(job==='swap')exchangeBody(s);
 else if(job==='patch'){reinforce(s.damage);straighten(s.damage)}
 else if(job==='tyres')s.replaceTyres();
 else if(job==='adjust')adjust(s.damage);
 else overhaul(s.mechanics,s.car,job);
 s.jobs.push(job);s.servicing=false;
 const visit=s.pitLog?.at(-1);
 if(visit){
  visit.billed=visit.ticks*dt;
  if(visit.bench||visit.continued){
   if(!s.started){s.started=true;s.lapStart=0}
   s.s=s.gateOffset=afterGate;
   s.justReturned=true;
  }
  visit.to=s.s;
 }
 s.serviced+=visit?.billed??pitSeconds(heat,job);
 // Never interpolate or sweep a collision through the intervening turns.
 remember(s);
}

function botJob(heat,s){
 // Another identical pair cannot fix an oversized spur. Keep the actual
 // drag and continue to service chassis clearance and damage normally.
 const t=s.tyres;
 const tyres=!heat.qual&&(t.clearance<.2||t.rub>0&&t.clearsGearWhenNew);
 if(russian(heat)){
  if(s.damage.axle>.38)return 'repair';
  if(tyres)return 'tyres';
  if(tear(s.damage)>.45){
   if(s.shells?.other&&tear(s.shells.other)<.2&&issuedPair(heat,s))return 'swap';
   return 'patch';
  }
  if(worst(s.damage)>.38)return 'adjust';
 }else if((heat.lapRace||heat.groupPractice)&&(worst(s.damage)>.38||tyres))return 'repair';
 return maintenanceDue(s.mechanics,s.car);
}
export function servicing(heat,s,bot){
 if(bot&&heat.tick%24===0&&!heat.trial&&!s.out&&!s.servicing){
  const job=botJob(heat,s);
  const finalSector=heat.lapRace&&s.laps.length===heat.laps-1&&s.s>.55*s.track.length;
  if(job&&!finalSector)requestPit(heat,s,job);
 }
 if(!(s.clock+1e-8<s.pitTime))return false;
 s.clock+=dt;s.contact.lane.advanceTime(dt);s.thermal();
 if(s.servicing&&s.clock+1e-8>=s.pitTime)putBack(heat,s);
 return true;
}

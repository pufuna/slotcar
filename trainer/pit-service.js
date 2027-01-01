import {exchangeBody,issuedPair,tear} from './body-entry.js';
import {productionFrameClass} from './frame-family.js';
import {pickupEfficiency} from './brake.js';
import {dt,motorPull} from './simulation.js';
import {referenceSpeed} from './wear.js';
import {worst,intact,adjust,reinforce,straighten} from './damage.js';
import {applicable,operations,maintenanceDue,overhaul} from './mechanics.js';
import {remember} from './playback.js';
import {sensorRadius} from './stop-zones.js';

// §2.5.15 specifies the return point, not the tools or the durations.
// None of the represented venues has a documented separate pit lane.
export const afterGate=sensorRadius+.01;
// Project clock differences back to whole ticks before rounding. This
// gives the same residual at order time, on transfer and on resumption.
export const serviceMs=seconds=>Math.round(Math.round(seconds/dt)*1000/(1/dt));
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
 s.guideRise=s.guideVelocity=0;s.guideLoad=s.guideShare;s.rollDelta=s.pitchDelta=0;s.updateLoad(0);
 if(!russian(heat)){s.workSeconds=ticks*dt;return}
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
// Prefer a recent lap without a de-slot. Before the first such lap,
// use the same reference pace as the wear forecast.
function lapSeconds(s){
 let best=Infinity;
 for(let i=s.laps.length-1;i>=Math.max(0,s.laps.length-3);i--){
  const lap=s.laps[i];
  if(!lap.offs&&lap.time>0)best=Math.min(best,lap.time);
 }
 return Number.isFinite(best)?best:s.track.length/referenceSpeed;
}

// At full trigger the motor curve is linear in shaft speed. Solve for
// steady road speed using the same pickup loss and axle drag as a tick.
// This estimate never changes the forces on the car.
function straightSpeed(s,brush,axle){
 const {car,tyres:t}=s,r=t.ratio,gas=pickupEfficiency(brush);
 const start=motorPull(car,gas,0)*r;
 const linear=start-motorPull(car,gas,r)*r+.28*axle;
 const wind=car.wind?.drag??car.drag??.027;
 const thrust=Math.max(0,start-.6-.8*axle-t.drag);
 return 2*thrust/(linear+Math.sqrt(linear*linear+4*wind*thrust));
}

function repairGain(s,job,pace,laps){
 const {brush,axle}=s.damage;
 if(!(brush||axle)||job!=='adjust'&&job!=='repair')return 0;
 const now=straightSpeed(s,brush,axle);
 const fixed=straightSpeed(s,0,job==='adjust'?axle:0);
 if(fixed<=now)return 0;
 if(now<=0)return Infinity;
 // Only a fraction of a lap is power limited. Estimate it from the
 // average-to-top speed ratio, with less weight for slow, twisty tracks.
 const length=s.track.length,share=Math.min(1,length/(pace*fixed))**1.5;
 return length*laps*share*(1/now-1/fixed);
}

function worthStop(heat,s,job){
 if(heat.groupPractice)return true;
 const cost=pitSeconds(heat,job);
 const part=countedPart(s);
 const left=heat.lapRace?heat.laps-s.laps.length-part:0;
 if(heat.lapRace&&left>3)return true;
 const pace=lapSeconds(s);
 const bench=russian(heat)&&!trackside(job);
 const remaining=heat.lapRace?left*pace:(heat.limit-heat.tick)*dt;
 if(remaining<=cost)return false;
 const toLine=s.started?pace*(1-s.s/s.track.length):pace;
 if(heat.qual){
  // Finishing the partially serviced lap can still register a first
  // result. To improve a clean time, allow for a flying lap as well.
  const first=bench?pace:toLine;
  return remaining>=cost+first+(s.laps.length?pace:0);
 }
 // Bench work in a Russian heat returns beyond the counters and erases
 // the partial lap. Bank it first when the moving car is near the gate.
 if(bench&&s.v>1&&part*pace>toLine)return false;
 const lost=cost+(bench?part*pace:0);
 if(!heat.lapRace&&remaining>=lost+pace)return true;
 // Preserve early maintenance in a sprint. On the run to the flag,
 // routine work can wait. Recover serious losses only if the expected
 // time gained covers the stop and the launch from rest.
 const launch=s.v/s.car.power;
 return repairGain(s,job,pace,remaining/pace)>lost+launch;
}

export function servicing(heat,s,bot){
 if(bot&&heat.tick%24===0&&!heat.trial&&!s.out&&!s.servicing){
  const job=botJob(heat,s);
  if(job&&worthStop(heat,s,job))requestPit(heat,s,job);
 }
 if(!(s.clock+1e-8<s.pitTime))return false;
 s.clock+=dt;s.contact.lane.advanceTime(dt);s.thermal();
 if(s.servicing&&s.clock+1e-8>=s.pitTime)putBack(heat,s);
 return true;
}

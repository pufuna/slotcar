import {cooled,dt,travelTime} from './simulation.js';
import {guided,unseated} from './motion.js';
import {StagedThrottle,ThrottleHistory} from './stages.js';
import {TriggerGate} from './joystick.js';
import {LaneBrake} from './lane-brake.js';
import {pressSnapshot} from './exit-trial.js';
import {wheelspin} from './exit-trace.js';

const checkpointTicks=48; // at most 0.2 s of physics to seek through
function recordRelease(s,clear,lateral){
 if(clear||lateral)this.departure={clear,lateral};
}

// The selected log entry can belong to a different lane than the parked
// car. Never select that lane on the live keyboard or brake controller.
export function cornerSettings(storage,course,lane,id){
 const keys=new StagedThrottle(storage),brake=new LaneBrake(storage);
 keys.select(course,lane);keys.selectClass(id);brake.select(course,lane);
 return {keys,brake};
}

export const sectorSeconds=5;
export const conditions=['recorded','tyres','cold','clean'];

// The captured approach stays the same. Change one thing at the beginning
// of the exercise, on a private copy. Subsequent heat and wear are live.
export function cornerCar(start,condition){
 const s=start.create();
 if(condition==='tyres')s.replaceTyres();
 if(condition==='cold')s.motorTemp=cooled();
 if(condition==='clean')s.contact.lane.clear();
 return s;
}

// A stand-alone sector. Measure distance travelled on the groove, not
// wheel rotation or lap position. The finish may be past the timing line.
export class CornerRun{
 constructor(start,controls,rate=1,trial=null,condition='recorded',manual=false){
  this.condition=trial?.condition??condition;
  this.manual=manual&&!!trial?.hold&&trial.changeAt!=null;
  this.scoreKey=start.id+'/'+this.condition+(this.manual?'/manual':'');
  this.start=start;this.car=cornerCar(start,this.condition);this.origin=this.car.rollTravel;
  this.goal=start.distance+1;this.rate=rate;
  this.status='ready';this.ticks=0;this.gas=0;
  this.gate=new TriggerGate();
  this.keys=new StagedThrottle({});
  const {values,rise,maximum,start:first}=controls;
  Object.assign(this.keys,{values:[...values],rise,maximum,start:first});
  // The chosen cell only shapes this exercise. Keep the hardware
  // curve, class stop and stored keyboard settings intact.
  this.trial=trial;this.changed=false;
  // Record the pilot's whole attempt, including a free run or a slip
  // after the forecast finished. Don't allocate recordings for the
  // calculations that populate the table (those have no tick count yet).
  if(!trial||trial.ticks){
   const size=Math.round(sectorSeconds/dt);
   this.commands=new Float64Array(size);
   this.brakes=new Float64Array(size);
   this.steps=new Uint8Array(size);
   this.speeds=new Float64Array(size);
   this.wheels=new Float64Array(size);
   this.checkpoints=[];
   this.observe=recordRelease.bind(this);
  }
  // Delay only the first opening in this disposable exercise. The clock,
  // braking, wear and the trigger continue to advance at 240 Hz.
  this.waitTicks=Math.round((trial?.delay??0)/(1000*dt));
  this.opening=this.waitTicks?null:0;
  // Keep the requested level in the input queue. A held Space and a
  // held X may have the same first stage but different second stages.
  this.fullTick=trial?.hold?this.waitTicks+Math.round(trial.hold/(1000*dt)):0;
  this.changeAt=null;
  if(this.manual){
   this.pointerHistory=new ThrottleHistory();
   this.squeeze=null;
  }
  if(trial)Object.assign(this.keys,{maximum:Math.min(maximum,trial.full??trial.percent),rise:trial.ms,start:0});
 }
 get waitLeft(){return Math.max(0,this.waitTicks-this.ticks)*dt*1000}
 get distance(){return this.car.rollTravel-this.origin}
 get active(){return this.status==='running'}
 get complete(){return !this.active&&this.status!=='ready'}
 get seconds(){return this.finish??this.ticks*dt}
 go(now){
  if(this.status!=='ready')return;
  this.status='running';this.since=now;
 }
 press(code,time){
  if(this.complete)return;
  this.keys.press(code,time);
  if(this.keys.gas)this.go(time);
 }
 release(code,time){this.keys.release(code,time)}
 pointer(value,time){
  if(!this.manual||this.complete)return;
  this.pointerHistory.record(time,value);
  if(value>0)this.go(time);
 }
 interrupt(){
  this.keys.clear();this.gate.reset();
  if(this.active)this.status='interrupted';
 }
 // Match normal keyboard timing. Sample at the midpoint of each physics
 // tick, stretching wall time only. Waiting to start never ages the car.
 update(now,source,raw,command,brake,step,stamp,serial){
  if(this.complete)return;
  if(this.active&&this.gate.source&&this.gate.source!==source){
   this.interrupt();return;
  }
  // A real controller can change braking or choke between opening
  // the table and driving. A different run must not claim a match.
  this.gate.capture(now,source,raw,true,command,stamp,serial);
  this.keys.dials.record(this.gate.timestamp??now,brake,step);
  if(this.status==='ready'&&this.gate.opening!=null)this.go(this.gate.opening);
  if(!this.active){
   this.keys.dials.at(now);
   this.changed=this.different(brake,step);
   return;
  }
  // Don't apply a newly sampled trigger retroactively to the whole
  // previous frame. Sub-frame changes from keys and mouse keep their
  // own timestamps, even when the exercise is slowed to quarter speed.
  const period=dt*1000/this.rate;
  const count=Math.floor((now-this.since+1e-7)/period);
  while(this.active&&this.ticks<count){
   const at=this.since+(this.ticks+.5)*period;
   const target=this.keys.at(at),trigger=this.gate.history.at(at);
   const {brake,step}=this.keys.dials.at(at);
   if(this.manual){
    const request=Math.max(target,trigger,this.pointerHistory.at(at));
    this.tick(this.ticks<this.waitTicks?0:this.keys.sample(request,dt),brake,step);
    continue;
   }
   // Consume releases even during the delay. Never play back a short
   // tap after the driver has already released the trigger.
   // The second step only raises the ceiling. Never inject throttle
   // if the pilot has already lifted or is still holding a lower key.
   const ceiling=this.ticks<this.fullTick?this.trial.percent/100:1;
   const gas=this.ticks<this.waitTicks?0:this.trial?
    this.keys.sample(Math.min(ceiling,Math.max(target,trigger)),dt):Math.max(trigger,this.keys.sample(target,dt));
   this.tick(gas,brake,step);
  }
 }
 different(brake,step){
  const t=this.trial;
  return t?.brake!=null&&((!t.fixedChoke&&t.step!==step)||Math.abs(t.brake-brake)>.005);
 }
 tick(gas,brake=.55,step=0){
  if(!this.active)return;
  // The choke comparison pins the switch on this copy only. The trigger,
  // including the Pico trim and turbo, and the brake remain live.
  if(this.trial?.fixedChoke)step=this.trial.step;
  // Only a setting that reached the model can invalidate the forecast.
  this.changed=(this.ticks>0&&this.changed)||this.different(brake,step);
  const s=this.car,from=this.distance,v=s.v,wheel=s.wheelSpeed;
  if(this.manual){
   // The threshold matches the whole percentage on the live gas meter.
   // Measure the first actual command at the class stop, before the car
   // moves or leaves the slot, rather than the target on the strip.
   if(!this.squeeze&&Math.round(gas*100)>=this.keys.maximum){
    this.squeeze={tick:this.ticks,distance:from,deltaMs:Math.round((this.ticks-this.fullTick)*dt*1000)};
   }
  }else if(this.fullTick&&this.ticks===this.fullTick)this.changeAt=from;
  this.gas=gas;
  // Capture the seated car BEFORE the command, even when it causes
  // a deslot. Keep analog precision until we draw the chart.
  const i=this.ticks;
  if(this.commands&&i<this.commands.length){
   if(i%checkpointTicks===0)this.checkpoints.push(pressSnapshot(s));
   this.commands[i]=gas;this.brakes[i]=brake;this.steps[i]=step;
   this.speeds[i]=v*3.6;this.wheels[i]=wheel;
  }
  s.tick(gas,brake,step,this.observe);
  this.ticks++;
  if(s.out){this.status='off';return}
  if(this.distance>=this.goal){
   const part=(this.goal-from)/(this.distance-from);
   const time=travelTime(v,s.v,part);
   this.finish=(this.ticks-1)*dt+time;
   this.wheel=wheel+(s.wheelSpeed-wheel)*time/dt;
   this.speed=Math.sqrt(v*v+(s.v*s.v-v*v)*part);
   this.status='finished';
  }else if(this.seconds>=sectorSeconds)this.status='timeout';
  else if(this.ticks===this.waitTicks)this.opening=this.distance;
 }
 stateAt(tick){
  if(!this.complete||this.status==='interrupted'||!this.commands||
   !Number.isInteger(tick)||tick<0||tick>=this.ticks||tick>=this.commands.length)return null;
  const block=Math.floor(tick/checkpointTicks);
  const s=pressSnapshot(this.checkpoints[block]);
  for(let i=block*checkpointTicks;i<tick;i++)s.tick(this.commands[i],this.brakes[i],this.steps[i]);
  return s;
 }
 reviewFrame(tick){
  const s=this.stateAt(tick);
  if(!s)return null;
  return {tick,progress:s.rollTravel-this.origin,speed:s.v,wheel:s.wheelSpeed,gas:this.commands[tick],view:this.view(s)};
 }
 view(s=this.car){
  const body=s.loose?unseated(s.loose,s.car):guided(s.track.pose(s.s),s.slide,s.car,s.drift,s.track,s.s,s.overload,s.guideRise);
  return {body,exercise:true,wear:s.tyres,surface:s.contact.lane,distance:s.s,loose:!!s.loose,damage:s.damage,drive:s.driveTravel,roll:s.rollTravel};
 }
}

// Tenths of a percentage point, after the class limit, ramp and trigger
// shaping. A forecast is a schedule, not the driver's physical travel.
// Round exact half units consistently whether the ramp arrived through
// repeated 240 Hz additions or was evaluated at a particular tick.
export const gasUnits=gas=>Math.round(gas*1000+1e-8);
function gasTrace(run,spin){
 const {trial,waitTicks,fullTick}=run;
 const shared=Math.min(run.ticks,trial?.ticks??0);
 const actual=Uint16Array.from(run.commands.subarray(0,spin?run.ticks:shared),gasUnits);
 const plan=new Uint16Array(shared);
 let peak=-1,gap=0;
 for(let i=waitTicks;i<shared;i++){
  const limit=fullTick&&i>=fullTick?trial.full:trial.percent;
  const ramp=trial.ms?(i-waitTicks+1)*dt*1000/trial.ms:1;
  plan[i]=gasUnits(Math.min(ramp,limit/100));
  const diff=Math.abs(plan[i]-actual[i]);
  if(diff>gap){peak=i;gap=diff}
 }
 if(!gap&&!spin)return null;
 // The last tick can end partway through a time step at the finish line.
 const planSeconds=Math.min(run.seconds,trial?.seconds??shared*dt);
 return {actual,plan,peak,planSeconds,seconds:spin?run.seconds:planSeconds,spin};
}
export function compareGas(run){
 if(!run.trial?.ticks||!run.complete||run.status==='interrupted')return null;
 return gasTrace(run,null);
}
export function cornerTimeline(run){
 if(!run.commands||!run.complete||run.status==='interrupted')return null;
 // Match the journal: measured excess speed before applying this tick's
 // throttle, including residual wheelspin while coasting or braking.
 const spin=wheelspin({speed:run.speeds.subarray(0,run.ticks),wheel:run.wheels});
 return gasTrace(run,spin.peak>=0?spin:null);
}

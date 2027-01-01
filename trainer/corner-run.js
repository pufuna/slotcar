import {dt,travelTime} from './simulation.js';
import {guided,unseated} from './motion.js';
import {StagedThrottle} from './stages.js';
import {TriggerGate} from './joystick.js';
import {LaneBrake} from './lane-brake.js';

// The selected log entry can belong to a different lane than the parked
// car. Never select that lane on the live keyboard or brake controller.
export function cornerSettings(storage,course,lane,id){
 const keys=new StagedThrottle(storage),brake=new LaneBrake(storage);
 keys.select(course,lane);keys.selectClass(id);brake.select(course,lane);
 return {keys,brake};
}

// A stand-alone sector. Measure distance travelled on the groove, not
// wheel rotation or lap position. The finish may be past the timing line.
export class CornerRun{
 constructor(start,controls,rate=1){
  this.start=start;this.car=start.create();this.origin=this.car.rollTravel;
  this.goal=start.distance+1;this.rate=rate;
  this.status='ready';this.ticks=0;this.gas=0;
  this.gate=new TriggerGate();
  this.keys=new StagedThrottle({});
  const {values,rise,maximum,start:first}=controls;
  Object.assign(this.keys,{values:[...values],rise,maximum,start:first});
 }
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
 interrupt(){
  this.keys.clear();this.gate.reset();
  if(this.active)this.status='interrupted';
 }
 // Match normal keyboard timing. Sample at the midpoint of each physics
 // tick, stretching wall time only. Waiting to start never ages the car.
 update(now,source,raw,command,brake,step){
  if(this.complete)return;
  if(this.active&&this.gate.source&&this.gate.source!==source){
   this.interrupt();return;
  }
  const enabled=this.gate.accept(source,raw,true);
  const trigger=enabled?command:0;
  if(this.status==='ready'&&enabled&&raw>.08&&trigger>0)this.go(now);
  if(!this.active)return;
  const period=dt*1000/this.rate;
  const count=Math.floor((now-this.since+1e-7)/period);
  while(this.active&&this.ticks<count){
   const target=this.keys.at(this.since+(this.ticks+.5)*period);
   this.tick(Math.max(trigger,this.keys.sample(target,dt)),brake,step);
  }
 }
 tick(gas,brake,step){
  if(!this.active)return;
  const s=this.car,from=this.distance,v=s.v,wheel=s.wheelSpeed;
  this.gas=gas;
  s.tick(gas,brake,step);
  this.ticks++;
  if(s.out){this.status='off';return}
  if(this.distance>=this.goal){
   const part=(this.goal-from)/(this.distance-from);
   const time=travelTime(v,s.v,part);
   this.finish=(this.ticks-1)*dt+time;
   this.wheel=wheel+(s.wheelSpeed-wheel)*time/dt;
   this.speed=Math.sqrt(v*v+(s.v*s.v-v*v)*part);
   this.status='finished';
  }else if(this.seconds>=5)this.status='timeout';
 }
 view(){
  const s=this.car;
  const body=s.loose?unseated(s.loose,s.car):guided(s.track.pose(s.s),s.slide,s.car,s.drift,s.track,s.s,s.overload,s.guideRise);
  return {body,exercise:true,distance:s.s,loose:!!s.loose,damage:s.damage,drive:s.driveTravel,roll:s.rollTravel};
 }
}

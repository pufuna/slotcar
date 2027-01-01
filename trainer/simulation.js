import {supply,chokeResistance,trackVolts} from './instruments.js';
import {driveMoments,supportReaction} from './reaction.js';
import {bearingDrag} from './axial.js';
import {dynamicBrake,overrun,conductance,brushDrag,pickupEfficiency} from './brake.js';
import {takeUp} from './mesh-fit.js';
import {collectDust,newMechanics,runGear,meshEfficiency,binding} from './mechanics.js';
import {barResponse} from './torsion.js';
import {shellDrag} from './shell-fit.js';
import {intact,damageGrip} from './damage.js';
import {guideArm} from './drive.js';
import {remember} from './playback.js';
import {TyreSet,exposure,referenceSpeed,scrubWork,scrubResistance} from './wear.js';
import {RubberLane,TyreContact} from './rubber.js';
import {classes} from './classes.js';
import {bladeTravel,coast,rearSlip,releaseGuide,traction} from './motion.js';
import {circuit,lane} from './track.js';
export const dt=1/240;
// Travel is integrated as a trapezoid. For fraction f of the distance
// v(f)^2 = (1-f) v0^2 + f v1^2. The mean speed over that portion gives
// elapsed time even on the last tick of braking, when v1 is zero.
export function travelTime(from,to,fraction){
 if(fraction<=0)return 0;
 if(fraction>=1)return dt;
 const speed=Math.sqrt((1-fraction)*from*from+fraction*to*to);
 return from+speed?dt*fraction*(from+to)/(from+speed):0;
}
function gateTime(s,previous,advance){
 // Keep the established SC54 time for a mixed-version grid whenever
 // that estimate actually falls inside the tick.
 if(!s.preciseGate&&s.v>0&&s.s<=dt*s.v)return s.clock-s.s/s.v;
 return s.clock-(advance?travelTime(s.v,previous,s.s/advance):0);
}
// Common motor curve for a simulation tick and a driver's steady-speed
// estimate. The top-end blend applies after pickup voltage losses.
export function motorPull({power,emf,topEnd},throttle,shaftSpeed){
 let pull=power*throttle-emf*shaftSpeed;
 if(topEnd&&throttle>topEnd.from){
  const t=(throttle-topEnd.from)/(1-topEnd.from);
  pull+=t*t*(3-2*t)*((topEnd.power-power)*throttle-(topEnd.emf-emf)*shaftSpeed);
 }
 return pull;
}
const ambient=22;
export const cooled=(temp=ambient,seconds=0)=>ambient+(temp-ambient)*Math.exp(-seconds/70);
// Initial drive model. SI units, effective forces referred to the drive wheels.
// These coefficients are provisional until measured on a car.
export class Session{
 constructor(index=3,car=classes[0],course=circuit(),surface=new RubberLane()){
  this.volts=0;this.throttle=0;this.triggerInput=0;this.pilotBrake=.55;this.pilotStep=0;this.motorTemp=ambient;this.command=0;this.car=car;this.damage=intact();
  this.index=index;
  this.previous={};
  this.course=course;
  this.track=lane(index,course);
  this.contact=new TyreContact(this.track,car,surface);
  this.mechanics=newMechanics();
  this.tyres=new TyreSet(car.id,car.setup);
  // Integrate rotation at the instantaneous radius. Recomputing it from
  // total distance would make every earlier lap spin faster as tyres wear.
  this.driveTravel=0;
  this.meshFace=this.meshFree=0;
  this.axleScrub=true;this.preciseGate=true;this.splitBed=true;
  this.roundShoulder=true;
  this.dynamicLift=true;this.guideRise=this.guideVelocity=0;
  this.gripFactor=1;
  this.spin=this.settledDrive=0;
  this.guideShare=car.guideShare??.43;
  this.guideLoad=this.guideShare;
  this.moments=driveMoments(car);
  this.rollDelta=this.pitchDelta=0;
  this.staticDifference=car.balance?car.balance.difference/car.weight:0;
  this.wheelbase=guideArm(car.id,car.setup?.frame)+this.contact.setback;
  this.loose=null;this.impacts=0;
  this.rollTravel=this.wheelTravel=this.wheelSpeed=0;
  this.s=-.24;
  this.clock=this.v=this.overload=this.drift=this.turn=this.slide=this.out=this.lapStart=this.offs=0;
  this.updateLoad(0);
  this.laps=[];this.started=false;
  this.lapOffs=0;
 }
 // Rear normal forces in fractions of the total supported load.
 // Positive curvature turns right. The left (outside) patch gains load.
 // Soften the rigid-body transfer near lift-off. Approximate downforce
 // by the speed-dependent part of the existing lateral grip model.
 updateLoad(k){
  const rear=1-this.guideLoad,car=this.car,v2=this.v*this.v;
  const normal=1+car.aero*v2/car.grip;
  this.normalScale=normal;
  const h=(car.pitchHeight??4*car.scale)*.001;
  const dynamic=Math.tanh(k*v2*h/(9.81*this.contact.halfGauge*rear*normal));
  const bias=Math.max(-1,Math.min(1,(this.staticDifference+this.rollDelta)/(normal*rear)));
  this.skew=dynamic+(1-Math.abs(dynamic))*bias;
  this.distributeLoad();
  // Grip is calibrated on balanced cars. Use only the change in loss
  // from unequal contact pressures relative to that same corner.
  return (1-.08*this.skew**2)/(1-.08*dynamic**2);
 }
 distributeLoad(){
  const rear=1-this.guideLoad;
  this.leftLoad=rear*(1+this.skew)/2;
  this.rightLoad=rear-this.leftLoad;
 }
 // Upward guide force per unit car mass, in m/s². Approximate pitch
 // inertia about the rear axle by a uniform wheelbase-length mass
 // distribution centred at the actual balance point (parallel-axis rule).
 // Integrate in metres, including the apex if the velocity reverses
 // inside a tick. The braids seat back on the rails without a rebound.
 climbGuide(pry){
  const net=pry-9.81*this.guideLoad*this.normalScale;
  if(this.guideRise===0&&net<=0)return false;
  const a=net/(this.guideShare**2+1/12),v=this.guideVelocity;
  const peak=a<0?Math.max(0,Math.min(dt,-v/a)):dt;
  if(this.guideRise+peak*(v+.5*peak*a)>=bladeTravel(this.car))return true;
  this.guideRise=Math.max(0,this.guideRise+dt*(v+.5*dt*a));
  this.guideVelocity=this.guideRise>0?v+dt*a:0;
  return false;
 }
 deslot(pose=this.track.pose(this.s)){
   this.meshFace=this.meshFree=0;
   this.throttle=0;this.loose=releaseGuide(this,pose);this.command=0;
   this.spin=this.settledDrive=0;this.guideLoad=this.guideShare;
   this.guideRise=this.guideVelocity=0;
   this.rollDelta=this.pitchDelta=0;
   this.out=1.5;this.offs++;this.lapOffs++;this.v=this.slide=this.drift=this.turn=this.overload=0;
   this.updateLoad(0);
 }
 replaceTyres(){
  this.tyres.replace();
  this.wheelTravel=this.spin=0;
  this.wheelSpeed=this.v;
 }
 roll(distance,current=0){
  runGear(this.mechanics,this.car,this.tyres,distance,current,this.motorTemp,this.damage.axle);
  this.wheelTravel+=distance;
  this.driveTravel+=distance*this.tyres.ratio;
 }
 // One lumped winding. Current is estimated from requested axle torque
 // before saturation. Time constants, current scale and winding share of
 // circuit resistance are provisional. Equal cars use the class motor
 // for thermal losses only, once all peers have agreed on this model.
 thermal(current=0){
  const motor=this.car.kit??this.stockMotor;
  if(!motor)return;
  // Copper loss I²R plus speed-dependent iron loss. Dissipation and
  // heating coefficients are club estimates, not measured temperatures.
  const copper=1+.0039*(this.motorTemp-ambient);
  // The input is normalised to the selected motor's stall torque.
  // Refer I²R back to the class reference circuit for thermal comparison.
  const coil=motor.coil??(motor.can?.resistance?motor.can:null);
  const loss=coil?coil.resistance/coil.circuit**2:motor.bell?.loss??1;
  const loaded=Math.min(1,current*current)*loss*copper*(motor.brushless?1.15:1.55);
  const revs=this.wheelSpeed*this.tyres.ratio*this.car.emf/this.car.power;
  const friction=(brushDrag(this.car,this.wheelSpeed)+bearingDrag(this.car,this.wheelSpeed,this.motorTemp))*this.wheelSpeed;
  // A field change alters torque and iron losses, not I²R at a given
  // current. Retain the previous operation order for mixed SC54 rooms.
  const factor=motor.field?.loss??1,legacy=this.splitHeat===false;
  const iron=.24*Math.min(1.44,revs*revs)*(motor.field?.ironLoss??1)*(legacy?1:factor);
  const wattsProxy=Math.max(0,loaded+iron+.002*friction)*(legacy?factor:1)*(motor.board?.heat??1);
  const cooling=(this.motorTemp-ambient)*(1+this.v*.055)*(motor.can?.cooling??1)/70;
  this.motorTemp+=dt*(wattsProxy-cooling);
 }
 // At the handover all seated cars are removed. A car already sliding
 // can still strike a rail before it is picked up. Settle that motion and
 // axle spin without advancing the heat clock, service jobs or distance.
 finishSlide(){
  const b=this.loose;
  while(this.out>dt&&b&&!b.rest&&(b.vx||b.vz))this.offSlotStep();
 }
 offSlotStep(){
  this.out=Math.max(0,this.out-dt);
  if(this.out){
   const current=coast(this,dt)/(this.car.power*this.tyres.ratio);
   this.thermal(current);
   // Loss of power and chassis drag spin down the rear axle, even though
   // race distance is frozen until the car is put back in its slot.
   const {vx,vz,yaw}=this.loose;
   const rolling=Math.abs(vx*Math.cos(yaw)+vz*Math.sin(yaw));
   this.rollTravel+=rolling*dt;
   this.wheelSpeed=Math.min(rolling,this.wheelSpeed*Math.exp(-dt*5));
   this.roll(this.wheelSpeed*dt,current);
  }else{this.thermal();this.loose=null;this.wheelSpeed=0}
 }
 tick(throttle,brake=.55,choke=0,observe){
  remember(this);
  this.clock+=dt;
  this.contact.lane.advanceTime(dt);
  const trigger=throttle;
  this.triggerInput=trigger;this.pilotBrake=brake;this.pilotStep=choke;
  if(this.out>0){
   this.volts=trackVolts(trigger);
   this.offSlotStep();
   return;
  }
  const pose=this.track.pose(this.s),{k,slope}=pose;
  const {power}=this.car;
  // Same motor and gears. A smaller wheel raises shaft rpm for a given
  // road speed and increases tractive force per unit of motor torque.
  const {ratio,drag}=this.tyres;
  const board=this.car.kit?.board,pickup=pickupEfficiency(this.damage.brush);
  // The E-Com minimum is a start voltage. A moving car can still coast
  // or trim its speed below it. A release always clears the ESC command.
  if(board&&this.v<.01&&throttle*supply*pickup<board.minV)throttle=0;
  const ramp=this.car.kit?.ramp;
  if(ramp){
   // ESC current rise under load. A released trigger goes straight to
   // dynamic braking, even on the slowest soft-start preset.
   this.command=throttle<=this.command?throttle:this.command+(throttle-this.command)*(-Math.expm1(-dt/ramp));
   throttle=this.command;
  }
  const {axle}=this.damage;
  // A poor pickup limits motor voltage. A bent axle binds under load,
  // while a displaced shell loses more stability as speed increases.
  throttle*=pickup;
  this.throttle=throttle;
  // During wheelspin the armature follows the tyres. Use the last
  // slip estimate but never inherit stale wheel speed on a re-slot.
  const rollingSpeed=this.v+this.spin*(1-Math.exp(-this.v*3));
  const shaftSpeed=rollingSpeed*ratio;
  const pull=motorPull(this.car,throttle,shaftSpeed);
  const mech=this.mechanics;
  const winding=conductance(this.car,this.motorTemp,mech);
  const series=chokeResistance(choke);
  const driveCurrent=throttle>0?pull*ratio/(1+series):0;
  const electric=(throttle>0?driveCurrent:-brake*dynamicBrake(this.car,this.v,ratio)*pickup)*winding;
  const current=electric/(power*ratio);
  this.volts=trackVolts(trigger,series,driveCurrent/(power*ratio));
  this.thermal(current);
  const demand=electric*meshEfficiency(mech)*takeUp(this,electric,dt)-(throttle>0?brushDrag(this.car,this.v):overrun(this.car,this.v));
  // Share the contact patch between lateral force and axle torque.
  // The slot guide carries part of the lateral load. At low speed the
  // launch is limited by the sponge tyres before motor back EMF takes over.
  const loadGrip=this.updateLoad(k);
  const grip=this.splitBed?this.tyres.contactGrip(this.skew):this.tyres.grip;
  this.gripFactor=this.contact.sample(this.s,this.slide,this.drift,k,this.skew)*loadGrip*grip*damageGrip(this,this.v);
  const available=traction(this.car,this.v)*this.gripFactor;
  const corner=Math.min(.92,Math.abs(this.slide)*.84);
  const rearShare=(1-this.guideShare)/.57;
  const limit=available*rearShare*(.51+.29*Math.min(1,this.v/6))*Math.sqrt(1-corner*corner);
  // Excess wheel speed takes time to settle. While slipping sideways the
  // sponge transmits less forward force, even just after the trigger eases.
  const excessTorque=Math.max(0,demand-limit);
  const targetSpin=Math.min(1.8,excessTorque*.092);
  this.spin+=(targetSpin-this.spin)*(1-Math.exp(-dt/(targetSpin>this.spin ? .012 : .045)));
  const bite=1-.12*corner*this.spin/1.8;
  const drive=demand>0?Math.min(limit,demand)*bite:Math.max(-limit,demand);
  // Three supports: guide and two drive wheels. Approximate pitch transfer
  // using the measured height of the virtual lead stack and an
  // estimated base CG of 4 mm at 1:24.
  const transfer=drive*.001*(this.car.pitchHeight??4*this.car.scale)/(9.81*this.wheelbase);
  // The calibrated grip already includes the stock aerodynamic load.
  // Change only its distribution here, never the static mass balance.
  const air=this.car.aero*this.v*this.v;
  const shift=(this.car.wind?.balance??0)*air/(this.car.grip+air);
  const push=Math.max(0,drive);
  const surge=Math.max(0,push-this.settledDrive);
  this.settledDrive+=(push-this.settledDrive)*(1-Math.exp(-dt/.035));
  const previous=this.v,previousWheel=this.wheelSpeed;
  const scrub=this.axleScrub?scrubWork(k,this.contact.halfGauge,this.skew,this.tyres):0;
  const resistance=scrubResistance(scrub,previous);
  this.v=Math.max(0,this.v+(drive-(this.car.wind?.drag??this.car.drag??.027)*this.v*this.v-.6-drag-resistance-shellDrag(this,rollingSpeed)-binding(mech,this.v)-bearingDrag(this.car,this.v,this.motorTemp)-axle*(.8+.28*this.v)-9.81*slope)*dt);
  this.wheelSpeed=this.v+this.spin*(1-Math.exp(-this.v*3));
  // Use only the change in surface speed during this step, never a
  // stale pre-impact or pre-marshalling wheel speed. The new loads act
  // on the guide now and the tyre contact at the next force evaluation.
  const reaction=supportReaction(this,(this.wheelSpeed-rollingSpeed)/dt);
  const baseGuide=this.guideShare+shift-transfer;
  this.guideLoad=Math.max(.08,Math.min(.85,baseGuide+reaction));
  this.pitchDelta=this.guideLoad-Math.max(.08,Math.min(.85,baseGuide));
  this.updateLoad(k);
  this.roll((this.wheelSpeed+previousWheel)*.5*dt,current);
  const longitudinal=drive/available;
  // Combined lateral load below already accounts for drive force. Only
  // the static balance corrects steady support, avoiding double counting.
  const support=1+.5*(this.guideShare+shift-.43);
  const load=this.v*this.v*k/support/(traction(this.car,this.v)*this.gripFactor*Math.sqrt(1-.48*longitudinal**2));
  // Brief overload is recoverable. A lifted trigger unloads the rear quickly.
  // A stiffer Cheetah crossbar transfers the transient load faster,
  // both entering and leaving the bend. Steady traction stays unchanged.
  const rate=(Math.abs(load)>Math.abs(this.slide)?25:38)*barResponse(this.car.kit,this.guideLoad);
  this.slide+=(load-this.slide)*(1-Math.exp(-dt*rate));
  this.drift=rearSlip(this,drive,dt,this.gripFactor);
  // Separate sustained lateral overload from a transient pitch impulse.
  // A mixed SC54 room retains the old shared overload integral exactly.
  const angle=Math.min(1,this.wheelbase*Math.abs(k));
  const bladeClear=this.dynamicLift&&this.climbGuide(angle*surge*.13);
  const kick=this.dynamicLift?0:angle*surge/(9.81*this.guideLoad)*.13;
  const excess=Math.max(Math.abs(this.slide),kick)-1;
  this.overload=Math.max(0,this.overload+dt*excess*(excess>0?1:2));
  const lateral=this.overload>(this.car.releaseLimit??.006);
  // Solo diagnostics need the actual thresholds and the speed before
  // deslot() clears the driven state. Observe the force evaluation point.
  // Positive request before the tyre force is capped. A brake or
  // overrun does not count as a demand for forward traction.
  if(observe)observe(this,bladeClear,lateral,Math.max(0,demand)/limit);
  if(bladeClear||lateral){
   this.deslot(pose);return;
  }
  const advance=(previous+this.v)*.5*dt;
  if(advance>0){
   // Energy dissipated per metre. Leave the calibrated rolling wear
   // alone on a straight, in a mixed-version heat or at a standstill.
   const extra=advance*resistance/(referenceSpeed*6);
   const {leftLoss,rightLoss}=this.tyres;
   this.tyres.advance(dt,exposure(dt,advance,this.spin,this.slide)+extra,this.skew);
   collectDust(mech,advance,this.tyres.leftLoss-leftLoss,this.tyres.rightLoss-rightLoss);
  }
  this.contact.deposit(advance,this.slide,this.spin);
  this.rollTravel+=advance;this.s+=advance;
  if(!this.started&&this.s>=0){
   this.started=true;this.lapStart=gateTime(this,previous,advance);this.lapOffs=0;
  }
  if(this.s>=this.track.length){
   this.s-=this.track.length;this.gateOffset=0;
   const t=gateTime(this,previous,advance);
   this.laps.push({time:t-this.lapStart,offs:this.lapOffs});
   this.lapStart=t;this.lapOffs=0;
  }
 }
 get lapTime(){return this.started?this.clock-this.lapStart:0}
}
export function decode(line){
 const m=/^pult\/(\d{1,3})\/([01])$/.exec(line.trim());
 if(!m||Number(m[1])>178)return null;
 return {level:Number(m[1]),button:m[2]==='1'};
}

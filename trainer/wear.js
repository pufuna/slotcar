import {drives} from './drive.js';
import {gearDimensions} from './gearing.js';
import {factoryRadius,freshClearance,wheelKit} from './wheel-kit.js';
export {freshClearance};
export const tyreLife=3600;
// Match the existing 1.2% run-in over the first 0.20 mm of radius.
// Resolve the two shoulders before saturation, then weight by axle load.
export const bedFraction=loss=>Math.min(1,Math.max(0,loss/.2));
export const bedGain=.012;
export const referenceSpeed=8;

// Effective exposure in seconds at 8 m/s. Preserve the one-hour club
// benchmark while accounting for rolling distance, wheelspin and scrub.
// The coefficients are tuning estimates. Paused and off-slot time is excluded.
export function exposure(dt,travel,spin=0,slide=0){
 return .85*dt+.15*travel/referenceSpeed+dt*(.24*Math.abs(spin)+.12*Math.min(1,slide*slide));
}
// The solid rear axle forces both tyres to turn through the same angle.
// At unit road speed the two paths require 1 ± k*halfGauge and the two
// rolling radii are 1 ± delta. Remove their common rotation by minimising
// the squared slip weighted by the two normal loads (1 ± skew). This
// isolates the incompatible part without counting driven wheelspin twice.
// Result is a dimensionless mean square, zero on a matched straight or
// with either tyre airborne. Positive curvature is a right turn.
export function scrubWork(k,halfGauge,skew,tyres){
 const delta=(tyres.rightLoss-tyres.leftLoss)/tyres.diameter;
 const mismatch=k*halfGauge-delta;
 return Math.max(0,1-skew*skew)*mismatch*mismatch/(1+2*skew*delta+delta*delta);
}

// Equivalent rolling resistance in m/s². Smooth take-up near rest and
// saturation as the sponge starts sliding. Provisional club coefficients.
export function scrubResistance(work,speed){
 const v2=speed*speed;
 return 16*work/(1+20*work)*v2/(1+v2);
}

export class TyreSet{
 constructor(id,setup){
  this.initial=setup?.clearance??freshClearance;
  this.rate=setup?.compound==='soft'?1.35:setup?.compound==='hard'?.75:1;
  this.tack=setup?.treatment==='sticky'?1:setup?.treatment==='dry'?-1:0;
  this.wheels=wheelKit(id,setup);
  this.freshRadius=this.wheels.radius;
  // Lateral position of the driven gear, in rear half-gauges.
  this.gearSide=id==='f132'?0:-17.95*(id==='es32'?.77:drives[id].scale*1000)/this.wheels.offset;
  this.gearRadius=gearDimensions(id,setup)?.radius??null;
  // dR/dt proportional to -1/R (more revolutions per metre as R falls).
  // Integrate analytically so ageing a saved set does not depend on frame rate.
  this.areaRate=freshClearance*(2*factoryRadius(id)-freshClearance)*this.rate/tyreLife;
  this.replace();
 }
 replace(){
  this.seconds=this.exposure=this.split=this.surfaceAge=0;
  this.advance(0);
 }
 lossAt(dose){
  const r=this.freshRadius;
  const loss=r-Math.sqrt(Math.max(0,r*r-this.areaRate*dose));
  return loss>this.initial-1e-9?this.initial:loss;
 }
 advance(dt,dose=dt,skew=0){
  this.seconds+=dt;
  this.exposure+=dose;
  // Applying compound again affects tack without restoring the diameter.
  this.surfaceAge+=dose;
  // Split a provisional 35% of the wear dose by contact pressure.
  // Keep the calibrated mean unchanged and retain the sign on a lane swap.
  this.split+=dose*.35*skew;
  const whole=Math.round(this.seconds);
  if(Math.abs(whole-this.seconds)<1e-6)this.seconds=whole;
  const r=this.freshRadius;
  this.leftLoss=this.lossAt(this.exposure+this.split);
  this.rightLoss=this.lossAt(this.exposure-this.split);
  this.loss=(this.leftLoss+this.rightLoss)/2;
  this.clearance=this.initial-Math.max(this.leftLoss,this.rightLoss);
  this.diameter=2*(r-this.loss);
  this.ratio=2*r/this.diameter;
  // The initial difference in conditioning fades with running. Hardness
  // controls abrasion independently of the surface treatment.
  const low=Math.max(0,1-this.clearance/.4);
  const surface=this.tack*Math.exp(-this.surfaceAge/640);
  // Keep the contribution separate from abrasion and ground contact so
  // the bench can display the same values the integrator actually uses.
  this.treatmentGrip=.035*surface;
  this.treatmentDrag=.36*Math.max(0,surface);
  this.bedLeft=bedFraction(this.leftLoss);
  this.bedRight=bedFraction(this.rightLoss);
  this.groundLoss=.14*low**2;
  // Retain the former pair-averaged value for mixed SC54 sessions.
  this.grip=(1+bedGain*bedFraction(this.loss)-this.groundLoss)*(1+this.treatmentGrip);
  const tilt=this.gearSide*(this.leftLoss-this.rightLoss)/2;
  this.gearGap=this.gearRadius===null?null:this.diameter/2+tilt-this.gearRadius;
  this.rub=this.gearGap===null?0:Math.min(1,Math.max(0,-this.gearGap/.25));
  this.drag=3*this.rub+4*Math.max(0,1-this.clearance/.18)**2+this.treatmentDrag;
 }
 // Positive skew loads the left wheel. A lifted wheel contributes
 // no grip. The common chassis clearance and treatment act only once.
 bedAt(skew=0){
  return .5*((1+skew)*this.bedLeft+(1-skew)*this.bedRight);
 }
 contactGrip(skew=0){
  if(this.bedLeft===this.bedRight)return this.grip;
  return (1+bedGain*this.bedAt(skew)-this.groundLoss)*(1+this.treatmentGrip);
 }
 // At the reference pace both sponges lose the same squared radius per
 // second. With different starting diameters the short side loses height
 // faster, so the lowest part now need not be the first part to touch.
 get firstContact(){
  if(this.gearGap!==null&&this.gearGap<=0)return {seconds:0,gear:true};
  const left=this.freshRadius-this.leftLoss,right=this.freshRadius-this.rightLoss;
  const drop=this.clearance*(2*Math.min(left,right)-this.clearance);
  const chassis={seconds:drop/this.areaRate,gear:false};
  if(this.gearRadius===null||!drop)return chassis;
  const gap=loss=>{
   const l=Math.sqrt(left*left-loss),r=Math.sqrt(right*right-loss);
   return (l+r+this.gearSide*(r-l))/2-this.gearRadius;
  };
  if(gap(drop)>=-1e-10)return chassis;
  // The spur is between the tyre centres. Its height decreases
  // monotonically until one side of the chassis touches the surface.
  let lo=0,hi=drop;
  for(let i=0;i<36;i++){
   const mid=(lo+hi)/2;
   if(gap(mid)>0)lo=mid;else hi=mid;
  }
  return {seconds:hi/this.areaRate,gear:true};
 }
 // A replacement in a heat uses the same rims and the same cut diameter.
 // A spur flush with the new tread will rub from the first metre.
 get clearsGearWhenNew(){
  return this.gearRadius===null||this.freshRadius-this.gearRadius>1e-9;
 }
 get reserve(){return this.firstContact.seconds}
}

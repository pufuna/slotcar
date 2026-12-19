import {drives,prod32Module,spurRadiusMM} from './drive.js';
import {factoryRadius,freshClearance,wheelKit} from './wheel-kit.js';
export {freshClearance};
export const tyreLife=3600;
export const referenceSpeed=8;

// Effective exposure in seconds at 8 m/s. Preserve the one-hour club
// benchmark while accounting for rolling distance, wheelspin and scrub.
// The coefficients are tuning estimates. Paused and off-slot time is excluded.
export function exposure(dt,travel,spin=0,slide=0){
 return .85*dt+.15*travel/referenceSpeed+dt*(.24*Math.abs(spin)+.12*Math.min(1,slide*slide));
}
export class TyreSet{
 constructor(id,setup){
  this.initial=setup?.clearance??freshClearance;
  this.rate=setup?.compound==='soft'?1.35:setup?.compound==='hard'?.75:1;
  this.tack=setup?.treatment==='sticky'?1:setup?.treatment==='dry'?-1:0;
  this.wheels=wheelKit(id,setup);
  this.freshRadius=this.wheels.radius;
  this.gearRadius=id==='prod32'?spurRadiusMM(setup?.spur??drives[id].spur)+prod32Module:null;
  // dR/dt proportional to -1/R (more revolutions per metre as R falls).
  // Integrate analytically so ageing a saved set does not depend on frame rate.
  this.areaRate=freshClearance*(2*factoryRadius(id)-freshClearance)*this.rate/tyreLife;
  this.replace();
 }
 replace(){
  this.seconds=this.exposure=0;
  this.advance(0);
 }
 advance(dt,dose=dt){
  this.seconds+=dt;
  this.exposure+=dose;
  const whole=Math.round(this.seconds);
  if(Math.abs(whole-this.seconds)<1e-6)this.seconds=whole;
  const r=this.freshRadius;
  const loss=r-Math.sqrt(Math.max(0,r*r-this.areaRate*this.exposure));
  this.loss=loss>this.initial-1e-9?this.initial:loss;
  this.clearance=this.initial-this.loss;
  this.diameter=2*(r-this.loss);
  this.ratio=2*r/this.diameter;
  // The initial difference in conditioning fades with running. Hardness
  // controls abrasion independently of the surface treatment.
  const low=Math.max(0,1-this.clearance/.4);
  const surface=this.tack*Math.exp(-this.exposure/640);
  this.grip=(1+.012*Math.min(1,this.loss/.2)-.14*low**2)*(1+.035*surface);
  this.gearGap=this.gearRadius===null?null:this.diameter/2-this.gearRadius;
  this.rub=this.gearGap===null?0:Math.min(1,Math.max(0,-this.gearGap/.25));
  this.drag=3*this.rub+4*Math.max(0,1-this.clearance/.18)**2+.36*Math.max(0,surface);
 }
 // Approximation on a clean track, without slip. The first low point may
 // be a large spur rather than the chassis. Time remaining at reference pace.
 get reserve(){
  const gap=Math.min(this.clearance,this.gearGap??Infinity);
  return Math.max(0,gap*(this.diameter-gap)/this.areaRate);
 }
}

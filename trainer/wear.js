import {drives,prod32Module,spurRadiusMM} from './drive.js';

// Millimetres at the rear axle. One radial mm removes two mm of diameter.
// Same time scale for coloured sponge until a separate rate is measured.
export const freshClearance=.8;
export const tyreLife=3600;
export class TyreSet{
 constructor(id,setup){
  this.initial=setup?.clearance??freshClearance;
  this.rate=setup?.compound==='soft'?1.35:setup?.compound==='hard'?.75:1;
  const {radius,scale}=drives[id];
  this.freshRadius=radius*scale*1000;
  this.gearRadius=id==='prod32'?spurRadiusMM(setup?.spur??drives[id].spur)+prod32Module:null;
  this.replace();
 }
 replace(){
  this.seconds=0;
  this.advance(0);
 }
 advance(dt){
  this.seconds+=dt;
  const whole=Math.round(this.seconds);
  if(Math.abs(whole-this.seconds)<1e-6)this.seconds=whole;
  this.loss=Math.min(this.initial,freshClearance*this.rate*this.seconds/tyreLife);
  this.clearance=this.initial-this.loss;
  this.diameter=2*(this.freshRadius-this.loss);
  this.ratio=2*this.freshRadius/this.diameter;
  // Provisional tuning from slotracing.ru/tires-are-important/. Small
  // benefit as the car settles, then rear slip and rubbing near the deck.
  const low=Math.max(0,1-this.clearance/.4);
  this.grip=1+.012*Math.min(1,this.loss/.2)-.14*low**2;
  this.gearGap=this.gearRadius===null?null:this.diameter/2-this.gearRadius;
  this.rub=this.gearGap===null?0:Math.min(1,Math.max(0,-this.gearGap/.25));
  this.drag=3*this.rub+4*Math.max(0,1-this.clearance/.18)**2;
 }
}

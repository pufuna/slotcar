import {gearDimensions,standardModule} from './gearing.js';
import {drives} from './drive.js';

// Club estimates. Tangential clearance at the pitch circle (mm) grows
// by 2*tan(pressure angle)*delta centre distance for a spur pair.
// Use an equivalent clearance for the inline crown. The slide moves
// along the motor axis on the Formula and across it on anglewinders.
const flank=2*Math.tan(20*Math.PI/180);
const tau=2*Math.PI;
const wearGap=m=>.066*m.gear+.009*m.support;
export const seatOffset=mm=>Number.isFinite(mm)?Math.max(-6,Math.min(11,Math.round(mm*100)))/100||0:0;

// One fixed bend direction in the rotating assembly. The reading is
// peak-to-peak travel, not the displacement on just one side.
export function meshFit(profile,m,d,offset=m.motorSeat){
 const gear=gearDimensions(profile.id,profile.setup);
 const pitch=gear?.pitch??standardModule(profile.id);
 const pinion=gear?.pinion??5.88*drives.f132.scale*1000/profile.ratio;
 const seat=seatOffset(offset);
 const amplitude=.003+.057*d.axle+.013*m.support;
 const nominal=.128*pitch;
 const mean=nominal+wearGap(m)+flank*seat;
 const span=flank*amplitude;
 const low=mean-span,high=mean+span;
 const loose=nominal+.052;
 return {seat,amplitude,mean,low,high,span,loose,pinion,runout:2*amplitude,
  tight:low<.015,slack:high>loose};
}
export function meshReading(fit,degrees,reverse=false){
 const axle=Math.max(0,Math.min(360,degrees))*tau/360;
 const offset=fit.amplitude*Math.cos(axle);
 const gap=fit.mean-flank*offset;
 const free=Math.max(0,gap)/fit.pinion;
 return {axle,offset,vertical:-fit.amplitude*Math.sin(axle),gap,free,seat:fit.seat,
  // Rock the motor while the rear wheels are held still.
  rock:(reverse?-.5:.5)*free};
}

// Only a hand-adjusted assembly has extra loss. The reference mesh,
// its normal wear and impact losses are already in the race model.
// A tight pair binds even when coasting, a loose one takes up extra
// travel after a torque reversal. Do not feed periodic loads to the
// 240 Hz integrator at tooth frequency.
export function seating(m){
 const seat=m.motorSeat;
 if(!seat)return 0;
 // Closing the extra clearance of a worn pair does not make it bind.
 // Damage to the tooth faces themselves is still irreversible.
 return seat<0?(Math.min(0,seat+wearGap(m)/flank)/.06)**2:(seat/.11)**2;
}
export function takeUp(s,torque,dt){
 const shift=s.mechanics.motorSeat;
 if(!(shift>0)||!torque)return 1;
 const face=Math.sign(torque);
 if(face!==s.meshFace){
  // A second reversal before contact retraces only the distance
  // already crossed, even during short alternating brake pulses.
  s.meshFree=Math.max(0,flank*shift-s.meshFree);
  s.meshFace=face;
 }
 if(!(s.meshFree>0))return 1;
 // Effective flank closing speed in mm/s from applied acceleration.
 // A tick can spend only a fraction of its time crossing the gap.
 const travel=dt*(8+5*Math.sqrt(Math.abs(torque)));
 const free=Math.min(travel,s.meshFree);
 s.meshFree-=free;
 return 1-free/travel;
}

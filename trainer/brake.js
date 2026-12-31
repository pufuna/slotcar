// BSCRA, "Brakes and Auto Brake in Brushless Motors". An open hand
// controller still leaves friction. Only a closed circuit brakes the motor.
// Speeds in m/s, forces per unit mass in m/s². Coefficients are estimates.
import {brushResistance} from './contacts.js';
import {contactResistance,meshEfficiency} from './mechanics.js';

// The reference race motor already includes the drag at normal pressure.
// Apply only the change while driving, and the complete drag when coasting.
export const brushDrag=(car,v)=>v*.255*((car.kit?.brushes?.rub??1)-1);
export const overrun=(car,v)=>v*(car.kit?.brushless ? .095 : .35)+brushDrag(car,v);
// Both supply and dynamic brake current pass through the pickup braids.
export const pickupEfficiency=damage=>1-.32*damage;
export function conductance(car,temp,mechanics){
 const k=car.kit;
 return 1/(1+.0039*(k?.coil?.copperShare??k?.can?.copperShare??.65)*(temp-22)+(k?.brushes?brushResistance(k.brushes,mechanics):contactResistance(mechanics)));
}

// Speed across the road -> motor RPM -> back EMF. The running electronics
// can sustain commutation below the pull-away voltage. Ease out the torque
// over a band to avoid switching chatter when coming to rest.
export function generation(car,v,ratio=1){
 const k=car.kit;
 if(!k?.brushless)return 1;
 const volts=v*60000*ratio/(car.rollout*k.kv);
 const x=Math.min(1,Math.max(0,(volts/(k.board?.minV??1.7)-.16)/.23));
 return x*x*(3-2*x);
}
export function dynamicBrake(car,v,ratio=1){
 return v*car.braking*ratio**2*generation(car,v,ratio);
}

// In the absence of the guide, braking current circulates within an
// Auto-Brake controller. Neither the hand controller setting nor the pickup
// condition enters this path. Only longitudinal rear grip can slow the axle.
export function detachedBrake(session,longitudinal){
 const {car,mechanics,tyres,motorTemp}=session;
 if(!car.kit?.board?.autoBrake)return 0;
 const grip=car.grip*(1-car.guideShare)*(session.splitBed?tyres.contactGrip():tyres.grip);
 return Math.min(grip,dynamicBrake(car,longitudinal,tyres.ratio)*
  conductance(car,motorTemp,mechanics)*meshEfficiency(mechanics));
}

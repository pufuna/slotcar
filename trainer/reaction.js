import {drives} from './drive.js';
import {gearDimensions} from './gearing.js';
import {hawkClass,salon12} from './frame-family.js';
import {pairInertia} from './wheel-kit.js';

// Club reference masses (g), independent of class regulations.
export const mass={g7:52,es24:67,es32:54,prod24:92,junior24:100,prod32:68,junior32:66,f132:57};
export const reflected={brushed:.18,brushless:.12};

// The inline crown meshes on the positive Z side of the pinion.
// The anglewinder sits across the axle and its pinion contacts the
// front of the spur. Reflection of the assembly preserves the mesh.
export const pinionDirection=id=>id==='f132'?-1:1;
export function shaftAngle(id,setup,pair=gearDimensions(id,setup)){
 if(id==='f132')return Math.PI/2;
 if(salon12(id,setup?.frame))return .50;
 const can=(id==='prod24'||id==='junior24')&&setup?.drive!=='bldc';
 const centre=pair.center/(1000*drives[id].scale);
 const stock=can?.50:id==='es24'?Math.max(.16,.16+.105*(7.58-centre)):id==='es32'?.32:.33;
 if(!pair.slope)return stock;
 const clearance=can?Math.max(.24,.36+(8.75-centre)*.09):hawkClass(id)?.23:.19;
 return Math.max(clearance,Math.atan(pair.slope));
}

// Infer rotor inertia from the same reference equivalent mass used by
// tunedProfile. I=(m_equiv)*(r_stock/gearing_stock)^2, in g mm².
// Per rad/s² of axle acceleration, rotor and driven wheels turn in
// opposite directions about the transverse axis. Their roll moments
// differ because only the rotor has a longitudinal component.
export function driveMoments(car){
 const {id,setup,kit}=car,d=drives[id];
 const rake=shaftAngle(id,setup);
 const fraction=kit?.brushless?reflected.brushless:reflected.brushed;
 const relative=kit?.bell?.inertiaRatio??kit?.inertiaRatio??1;
 const rotor=mass[id]*fraction*relative*(d.radius*d.scale*1000/d.ratio)**2;
 const scaled=rotor*(car.ratio??d.ratio);
 return {rake,rotor,pitch:id==='f132'?0:scaled*Math.cos(rake),roll:scaled*Math.sin(rake),
  weight:car.weight??mass[id]};
}

// Only angular acceleration contributes here. Steady motor and gear
// torques are internal. Linear traction at the road is handled by Session.
// The return value is the guide correction as a fraction of car weight.
export function supportReaction(s,acceleration){
 const {pitch,roll,weight}=s.moments;
 const {diameter,wheels}=s.tyres;
 const radius=diameter*.5;
 const axleAlpha=acceleration*1000/radius;
 // g mm² × rad/s² divided by g × m/s², converted to metres.
 const factor=1e-6*axleAlpha/(9.81*weight);
 s.rollDelta=-roll*factor/s.contact.halfGauge;
 s.pitchDelta=(pitch-pairInertia(wheels.rim,radius))*factor/s.wheelbase;
 return s.pitchDelta;
}

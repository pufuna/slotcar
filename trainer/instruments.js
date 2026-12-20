import {laneNumber} from './track.js';

// Russian rules §§5.1.4–6. Meter at the power rails, upstream of the
// guide contacts and ESC. The series choke has the same normalised
// resistance here and in the axle force model.
export const supply=12;
export const chokeResistance=step=>.085*step;
export function trackVolts(trigger,series=0,current=0){
 // A coasting motor may generate current, but cannot boost the supply.
 return supply*Math.max(0,Math.min(1,trigger-series*Math.max(0,current)));
}
const parked=s=>s.finish!=null||s.servicing||s.clock+1e-8<s.pitTime;
export function meters(s,cut){
 if(cut||parked(s))return {kmh:0,volts:0};
 const speed=s.out&&s.loose?Math.hypot(s.loose.vx,s.loose.vz):s.v;
 return {kmh:Math.round(3.6*speed),volts:s.volts};
}

// Only the visible group can obstruct the driver. Return a bit per lane.
// This is a transient warning, independent of automatic race control.
export function cautionLanes(player,opponents){
 const bit=s=>s.out&&!parked(s)?1<<(laneNumber(s.index,s.course)-1):0;
 let mask=bit(player);
 for(const {rival} of opponents)mask|=bit(rival);
 return mask;
}

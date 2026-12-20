import {laneNumber} from './track.js';
import {stopZone} from './stop-zones.js';
import {nearestPost} from './marshal-posts.js';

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
const bit=s=>s.out&&!parked(s)?1<<(laneNumber(s.index,s.course)-1):0;
export function cautionLanes(player,opponents){
 let mask=bit(player);
 for(const {rival} of opponents)mask|=bit(rival);
 return mask;
}

// One location can describe one obstruction unambiguously. For a pile-up
// retain all lane chips and let the judge announce a cut independently.
export function cautionLocation(player,opponents,mask){
 if(!mask||(mask&(mask-1)))return '';
 const s=bit(player)===mask?player:opponents.find(({rival})=>bit(rival)===mask)?.rival;
 if(!s)return '';
 const zone=stopZone(s);
 if(zone)return zone;
 const post=nearestPost(s.course,s.track.roadUV(s.s));
 return post?'Пост '+post.number:'';
}

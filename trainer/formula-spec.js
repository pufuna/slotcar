// Nominal dimensions in mm for our F1-32 builds. The carrier and pan
// outlines are scaled from photographs, not factory drawings.
// Dubick F1 wheels, Koford M536 retainers. OD and nominal .063 bore
// are catalogue dimensions. Tread width, hub and stops are estimates.
export const frontAxle=Object.freeze({x:43,radius:7.25,width:4.5,edge:33,
 shaft:1.59,eye:1.6,post:14,foot:.94,bevel:.045,inner:27.1,outer:31.15,back:40.4,tip:46.42});
export const frontViews=['frontMount','frontRim','frontSplit'];
// Include the stock and the bevel under the upright, in the level jig.
export const stayFoot=frame=>frame==='dubick'?{x:47.7,z:16.82}:{x:frame==='mack'?46.9:46.12,z:15.62};
export const formulaRearX=-44;
// Dubick F12026. The back edge of the motor opening locates the
// upright. The flange is fixed even when the rotor stack is shorter.
export const formulaFace=-33.03;
export const formulaSeat=depth=>formulaFace+depth/2+2.525;
export const formulaClock=-Math.PI/4;
export function frontFoot(cut){
 const {x,back,tip,foot,bevel}=frontAxle;
 const sine=cut/(x-formulaRearX);
 const low=Math.min(foot-bevel,.92-.075);
 // Conservative gauge at the low end of the support footprint.
 return low*Math.sqrt(1-sine*sine)+sine*((sine<0?tip:back)-x);
}
export const panEdge=25.7;
export const axleStand=16.55;
const frames={
 horky:{tail:-30,tip:29,pins:[-25,17]},
 dubick:{tail:-32,tip:31,pins:[-23,22]},
 mack:{tail:-33,tip:32,pins:[-26,15]}
};
export const formulaParts=frame=>frames[frame]??frames.horky;

import {drives} from './drive.js';
import {shoulderBand,shoulderRelief} from './tyre-section.js';
import {skirtEdge} from './mould-profile.js';

// Lengths in physical mm. +Z is the driver's right. The pin tubes follow
// the shell grid, but compression and drag use the actual wheel dimensions.
export const closedArch=id=>['es24','es32','prod24','prod32','junior24','junior32'].includes(id);
export const shellUnit=id=>id==='es32'?.77:drives[id].scale*1000;
export const archRadius=(radius)=>radius+1.5;
export const cutLip=.125;
export const rearStation=-51;
const bend=1.15;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const shellShift=(id,d)=>d.body?(d.shift??1.6*d.body*shellUnit(id)):0;
export const foldAt=(d,side)=>d.body?(side<0?d.foldL:d.foldR)??0:0;

// A lateral impulse moves the pin heads within their seats. A strong hit
// near the rear also kinks the lip on the struck side, independently of
// the net translation. Loads and limiting travel are simulation estimates.
export function displaceShell(id,d,energy,normal,point,side){
 const sz=shellUnit(id),limit=.55*sz;
 const lateral=clamp(side,-1,1);
 d.shift=clamp((d.shift??0)+energy/.48*lateral*limit,-limit,limit);
 if(!closedArch(id))return;
 const speed=Math.max(0,normal*Math.abs(lateral)-3.4);
 const rear=clamp((.35-point)/.85,0,1);
 if(!speed||!rear)return;
 const key=lateral>0?'foldL':'foldR',sy=drives[id].scale*1000;
 d[key]=Math.min(2.35*sy,(d[key]??0)+.07*speed*speed*rear*sy);
}

// Frozen approximation used only when an older SC54 peer is present.
function legacyShoulder(depth,band){
 if(depth<.09)return .78*band+(.36-.78*band)*depth/.09;
 if(depth<.36)return .36-(depth-.09);
 return .09*clamp((.74-depth)/.38,0,1);
}
export function archFit(id,d,tyres,side,profile=true){
 const {wheels,leftLoss,rightLoss}=tyres;
 const sy=drives[id].scale*1000,sz=shellUnit(id);
 const fold=foldAt(d,side),inward=fold*bend;
 const edge=(skirtEdge(rearStation)-cutLip)*sz+side*shellShift(id,d)-inward;
 const overlap=wheels.edge-edge;
 const loss=side<0?leftLoss:rightLoss,radius=wheels.radius-loss;
 const wall=wheels.radius-wheels.rim.diameter/2;
 const relief=profile?shoulderRelief(overlap,shoulderBand(wall,sy),1-loss/wall):
  legacyShoulder(Math.max(0,overlap)/sz,Math.min(1,wall/sy/2.4))*sy;
 const gap=(archRadius(drives[id].radius)-cutLip)*sy-radius+relief;
 // The lip can be lower than the crown yet still sit outside the tyre.
 // Only simultaneous radial AND lateral interference resists rotation.
 const compression=Math.max(0,Math.min(overlap,fold-gap));
 return {fold,inward,overlap,compression,relief,gap:gap-fold,drop:overlap>0?Math.min(fold,gap):fold};
}
export function rubbing(id,d,tyres,profile=true){
 return (d.foldL?archFit(id,d,tyres,-1,profile).compression:0)+(d.foldR?archFit(id,d,tyres,1,profile).compression:0);
}
export function shellDrag(s,speed){
 const d=s.damage;
 if(s.archDrag===false||!d.body||!(d.foldL||d.foldR)||speed<=0)return 0;
 // Approximate rubbing force in newtons, regularised near rest. No
 // additional force after straightening or when the tyre clears the lip.
 const crush=rubbing(s.car.id,d,s.tyres,s.roundShoulder);
 return Math.min(.25,crush*.18)*1000/s.car.weight*Math.min(1,speed/.25);
}

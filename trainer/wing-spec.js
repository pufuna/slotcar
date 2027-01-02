// Koford 2026 pp. 13–14 and the G7 chassis photo catalogue. Use the
// quoted nominal lengths as guide lead. Rail spacing is a photo estimate.
// All lengths in physical mm. The origin of the axle is x = -51.
export const wingAxle=-51;
const wide={thickness:25.4*.063,lead:25.4*4.409,rail:3.85,front:32.7,rear:29.2,pins:[-28,32]};
const narrow={thickness:25.4*.080,lead:25.4*3.850,rail:2.86,front:32.4,rear:31.3,pins:[-28,28]};
// M531R, the .063 aluminium kit of the M531Q. Photos show a nearly
// parallel pair of side rails, with pin tubes out at the corners.
const omo={thickness:25.4*.063,lead:25.4*4.110,rail:3.1,front:35.58,rear:34.9,pins:[-25.9,56.15]};
export const wingFrame=key=>key==='m531r'?omo:key==='narrow'?narrow:wide;
// Height of the brushed motor tabs, including the solder line.
export const wingSeat=key=>.8+wingFrame(key).thickness+.03;
// Estimated brushless conversion. The M531R has long steel tails on
// the pillow blocks. On the other two blanks use the uninterrupted
// aluminium in front of the post slot, without soldering to bare alloy.
export const tailHeight=.73,postBevel=.04;
export function wingRail(key){
 const {thickness}=wingFrame(key),top=.8+thickness;
 if(key==='m531r')return {top:top+tailHeight+postBevel,lands:[[-42.65,14.04],[-39.27,14.04]],
  compact:true,toe:.69,inset:.505,wetX:.74,wetZ:.24};
 return {top,lands:[[-44.9,14],[-40.6,14]],toe:1.04,rivet:thickness};
}

// Trim the solder tab parallel to the inner face of the axle post,
// independently of motor angle. ±13.25 mm is in the chassis frame.
export function wingFoot(seat,angle,width,start){
 const side=Math.sign(start),x=width/2;
 const end=u=>[u,((side*13.25-seat.position.z)/seat.scale.z+u*Math.sin(angle))/Math.cos(angle)];
 return [[-x,start],[x,start],end(x),end(-x)];
}
export const wingPivot=key=>wingFrame(key).lead+wingAxle;
export const wingMounts=key=>{
 const f=wingFrame(key);
 return {xs:f.pins,edge:40.45,y:.8+f.thickness+.76};
};
export function railAt(f,x){
 return f.rear+(x-f.pins[0])*(f.front-f.rear)/(f.pins[1]-f.pins[0]);
}
export function wingPads(key){
 const f=wingFrame(key),slope=railAt(f,1)-railAt(f,0);
 return [8,0,-8].map(x=>[x,railAt(f,x),f.rail-.18,1,slope]);
}

// §4.11.2–3. The second gauge is 93.5 mm ahead of the rear axle.
// The front lip is clear, with a round planform and a separate tape edge.
export const wingHeights=[60,54,63.15];
export const lips=[10,8,12.7];
export const frontDisc=13.2;
export const wingNose=84,wingTail=-85,wingWidth=82.56;
const tailEdge=wingTail-.19;
export const wingLength=lip=>wingNose-tailEdge+lip;
export function wingOutline(height){
 return [[wingTail,29],[wingTail,height-1.6],[-80,height],[-51,height],
  [42.5,height-12.72],[63,height-18],[76,height-22],[82,height-28],[84,height-36],[84,3.8]];
}
export function wingGauge(setup,height){
 const pivot=wingPivot(setup.frame)+5;
 const sin=(setup.clearance-.8)/(pivot-wingAxle),cos=Math.sqrt(1-sin*sin);
 const at=(x,y)=>y*cos+(pivot-x)*sin;
 const spoiler=setup.spoiler??lips[0];
 return {height,rear:at(wingAxle,height),interceptor:at(42.5,height-12.72),
  outline:wingOutline(height).map(([x,y])=>[x,at(x,y)]),spoiler,
  shellLength:wingLength(spoiler),frontDisc};
}

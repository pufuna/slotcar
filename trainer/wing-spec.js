// Koford 2026 pp. 13–14 and the G7 chassis photo catalogue. Use the
// quoted nominal lengths as guide lead. Rail spacing is a photo estimate.
// All lengths in physical mm. The origin of the axle is x = -51.
export const wingAxle=-51;
const wide={thickness:25.4*.063,lead:25.4*4.409,rail:3.85,front:32.7,rear:29.2,pins:[-28,32]};
const narrow={thickness:25.4*.080,lead:25.4*3.850,rail:2.86,front:32.4,rear:31.3,pins:[-28,28]};
export const wingFrame=key=>key==='narrow'?narrow:wide;
export const wingPivot=key=>wingFrame(key).lead+wingAxle;
export const wingMounts=key=>{
 const f=wingFrame(key);
 return {xs:f.pins,edge:40.45,y:.8+f.thickness+.76};
};
export function railAt(f,x){
 return f.rear+(x+28)*(f.front-f.rear)/(f.pins[1]+28);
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

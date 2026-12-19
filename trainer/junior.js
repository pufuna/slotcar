// ES-32U shell drawing. Grid units are scaled to 0.75 mm on the car.
import {shapedHeight} from './mould-profile.js';
import {production32Scale as mm} from './drive.js';

export const hoop={x:-17,centre:32.45,radius:.75};
export const opening={back:-15,front:26};
const lerp=(a,b,t)=>a+(b-a)*t;
const step=(x,lo,hi)=>{
 const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 return t*t*(3-2*t);
};
const hump=x=>Math.exp(-x*x);
// NeAn #160 open prototype. A low central nose, a wider cockpit rim,
// rounded fenders and a long tapered fairing leading into the roll hoop.
// Coordinates estimated from the two catalogue views, in the JK mould grid.
export const junior=[
 [-85,41,34.35,34.35,34.35,34.35],[-80,41,31,31,31,31],
 [-71,41,26,26,27,26],[-62,41,24,23,25,24],[-51,41,23,21,24,23],
 [-35,41,21,17,21,19],[-20,41,20,14,18,16.5],[1,41,19,12,17,16],
 [19,41,17,11,18,17],[34,41,13,9,21,20],[45,41,10,8,21,20],
 [55,41,8,7.5,21,20],[66,41,6,6,16.4,15],[76,41,4,4,7,6],[84,41,1.65,1.65,1.65,1.65]
];
export function juniorTop([x,,c,v,f,h],a){
 const mid=lerp(17,7,step(x,4,46)),flare=lerp(31,20,step(x,5,39));
 const nose=lerp(c,v,step(a,mid-6,mid+4));
 let y=lerp(nose,lerp(f,h,step(a,33,39)),step(a,flare-5,flare+6));
 const t=(2*x-opening.front-opening.back)/(opening.front-opening.back);
 const tub=t**4+(a/8.5)**4;
 y+=.65*hump((tub-1.22)/.46)-6.4*(1-step(tub,.42,1.18));
 y+=10.4*hump(a/6.1)*step(x,-58,-19)*(1-step(x,-17,-10));
 y+=.65*hump((a-35.5)/2.4)*step(x,-40,4)*(1-step(x,60,78));
 return y;
}

// Take independent left and right readings on the printed-wheel shoulders.
// These three mould stations bound the horizontal part of the fender.
// Sample the same limited custom surface used in the rendered upper shell.
const fenders=junior.filter(([x])=>x>=34&&x<=55);
export function juniorGauge(shape,clearance,rideHeight){
 const surface=shapedHeight('junior32',shape,(row,z)=>juniorTop(row,Math.abs(z)));
 const read=(x,y)=>rideHeight('junior32',x,y*mm,clearance);
 const arches=fenders.flatMap(row=>[-33,33].map(z=>read(row[0],surface(row,z))));
 return {
  rollBar:read(hoop.x,hoop.centre+hoop.radius),
  cockpit:(opening.front-opening.back)*mm,
  shellLength:(junior.at(-1)[0]-junior[0][0])*mm,
  archLow:Math.min(...arches),archHigh:Math.max(...arches)
 };
}

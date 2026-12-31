import {MathUtils} from 'three';
import {haircut} from './driver-hair.js';

// The tilted band follows the brow, but the crown closes horizontally.
// Account for the skull width of each pilot, including the rear panels.
const sections=[
 [125,77,101,-12],[126,79.8,105,-12],[129,80.5,106,-12],
 [134,80.6,105.5,-12],[148,79,103,-13],[161,77,99,-14],
 [175,72,93,-16],[186,65,84,-17],[196,57,72,-18],
 [204,45,57,-18],[211,30,39,-17],[214,16,19,-16],[215,5,6,-16]
];

export function baseballCap(tools,i,jersey,accent,photo){
 const {loft,finish,oval}=tools;
 const dark=0x182233;
 const width=haircut('cap',i).x;
 finish(.87,0,-4);
 loft(dark,sections,42,(p,a,k)=>{
  const rise=13*(1-MathUtils.smoothstep(p.y,134,210));
  const seam=1-.009*Math.cos(6*a)*Math.sin(Math.PI*k/(sections.length-1));
  p.y+=rise*Math.cos(a);
  p.x*=width*seam;
  p.z*=seam;
  return [dark,k<3?[.42,.78,.96][k]:1];
 });
 finish();
 oval(jersey,0,215,-16,6.2,2.4,6.2);
 peak(tools,width,dark,jersey,accent,photo);
}

// A bent sheet between two arcs, tucked into the cap at the back. A
// single fan across the tips would flatten the underside over the brow.
function peak({count,vertex,finish,triangles,reduced},width,dark,jersey,accent,photo){
 const steps=24,base=count(),stride=steps+1;
 const rows=[
  [0,0,dark],[.62,0,dark],[.967,0,dark],[1,.87,accent],
  [1,2.66,accent],[.986,3.8,jersey],[.81,4,jersey],[.41,4,jersey],[0,4,jersey]
 ];
 function pair(a,b,c,d,e,f){
  triangles.push(a,b,c,d,e,f);
  if(!photo)reduced.push(a,b,c,d,e,f);
 }
 for(let r=0;r<rows.length;r++){
  const [t,dy,col]=rows[r];
  finish(.78,1+t,-4);
  for(let n=0;n<=steps;n++){
   const u=Math.sin((n/steps-.5)*Math.PI);
   const inner=78-51*u*u,outer=139-41*u*u-52*u**8;
   const x=(68+3*t)*u*width;
   const z=inner+(outer-inner)*t;
   const y=141-9*u*u-3*t-5.7*t*t-4*u*u*t**4+dy;
   const k=count();
   vertex(x,y,z,col,r<3?.65:1);
   if(r&&n){
    pair(k-stride-1,k-stride,k-1,k-1,k-stride,k);
   }
  }
  if(r>=2){
   const b=base+r*stride;
   pair(base,b-stride,b,base+steps,b+steps,b-stride+steps);
  }
 }
 finish();
}

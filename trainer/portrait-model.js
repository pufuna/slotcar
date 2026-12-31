import {baseballCap} from './driver-cap.js';
import {crown} from './driver-hair.js';
import {inflateSync} from 'fflate';
import encoded from './driver-head-data.js';
import {MathUtils as M} from 'three';
const {smoothstep,clamp}=M;
export const eyeLine=.102,eyeSlope=.035;
const bulb=x=>Math.exp(-x*x);
const mix=(s,t,k)=>{
 let out=0;
 for(let shift=0;shift<=16;shift+=8){
  const a=(s>>shift)&255,b=(t>>shift)&255;
  out|=Math.round(a+(b-a)*clamp(k,0,1))<<shift;
 }
 return out;
};
// The anatomical mesh and deformation keys are decoded just once for all
// views. Coordinates are signed in millimetres at 1/128 precision.
// Each 31-byte vertex has XYZ, cavity shade, then eight signed XYZ keys.
let template;
function readHead(){
 const bytes=inflateSync(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
 const n=new DataView(bytes.buffer,bytes.byteOffset).getUint16(2,true)*3;
 return {faces:new Uint16Array(bytes.buffer,bytes.byteOffset+4,n),
  points:new DataView(bytes.buffer,bytes.byteOffset+4+n*2)};
}

export function portrait(tools,i,style,photo=false){
 const {face,hair}=style;
 const {attach,finish,loft,oval,count,vertex,triangles,reduced}=tools;
 const {faces,points}=template??=readHead();
 const width=.996+.033*Math.sin(i*1.82);
 const variation=i?i*3.47:3;
 const weights=[
  .235+.225*Math.cos(variation),.20+.22*Math.sin(variation*3.5),
  .105+.12*Math.cos(variation*2.35),.092+.091*Math.sin(variation*7.1),
  .44+.35*Math.sin(variation),photo?.5+.18*Math.sin(i):.08+.07*Math.cos(i),0,photo?0:.14
 ];
 const start=count(),lip=mix(face,0xac3945,.51);
 const shape=new Float64Array(3);
 for(let offset=0;offset<points.byteLength;offset+=31){
  for(let j=0;j<3;j++){
   let c=points.getInt16(offset+2*j,true)/128;
   for(let k=0;k<8;k++)c+=weights[k]*points.getInt8(offset+7+k*3+j)/6;
   shape[j]=c;
  }
  let [x,y,z]=shape;
  // The actual jaw and chin stay rigid. Blend only the nape and the
  // throat onto the collar, keeping the open ring below the shirt.
  const extension=offset>=points.byteLength-76*31;
  const nape=1-smoothstep(z,-14,23);
  const taper=(1-smoothstep(y,2,38+36*nape))*(1-smoothstep(z,14,39));
  const tuck=extension?1:taper*(1-smoothstep(y,-7,34));
  if(!extension){
   const radius=Math.max(1,Math.hypot(x,z+19));
   // The nape broadens gently towards the skull. Limit the effect
   // of individual shape keys on this transition below the ears.
   const ratio=clamp((40.5+2*nape)/radius,.4,1.12);
   x*=1+taper*(ratio-1);
   z+=taper*((z+19)*ratio-19-z);
   const rear=1-smoothstep(z,-56,-29);
   const depth=63+27*smoothstep(y,3,68);
   z+=rear*(1-smoothstep(y,43,78))*(.006*x*x-depth-z);
  }
  const ax=Math.abs(x),front=smoothstep(z,55,83);
  let ao=points.getUint8(offset+6)/255;
  const eye=bulb((ax-30)/22)*bulb((y-102)/15)*front;
  const cheeks=bulb((ax-43)/22)*bulb((y-82)/19)*front;
  const nose=bulb(ax/15)*bulb((y-67)/11)*front;
  const ear=smoothstep(ax,64,76)*(1-smoothstep(z,10,35));
  let tone=mix(face,0xbe5746,.18*cheeks+.24*nose+.15*ear+.1*eye);
  ao*=1-.16*eye-.24*(1-smoothstep(y,-5,20))-.21*tuck;
  const mouth=37.6+.8*bulb((ax-6)/5)+.011*ax*ax*weights[5]*2;
  const lips=(1-smoothstep(ax,19,26))*(1-smoothstep(Math.abs(y-mouth),4,7))*front;
  tone=mix(tone,lip,.86*lips);
  // Individual jaw angle, cheek volume and nasal bridge. Do not disturb
  // the sockets or the side pieces of the spectacles.
  x*=1+((width-1)+(.009+.03*Math.sin(variation*.81))*bulb((y-28)/34)*front)*(1-eye);
  x-=Math.sign(x)*3.25*bulb((ax-54)/18)*bulb((y-75)/20)*(1-eye);
  z+=cheeks*(1.42*Math.sin(variation*.7)-1.51)*(1-eye)+nose*(2.5*Math.cos(variation)-1.75);
  // The portion underneath the styled crown must not break through
  // strands near the temples, even on a wider head.
  const crown=smoothstep(y,125,179);
  x*=1-.09*crown;
  z*=1-.078*crown;
  const lash=bulb((ax-31)/12)*bulb((y-106+.015*(ax-29)**2)/.85)*front;
  tone=mix(tone,hair,.71*lash);
  if(z>63&&y>89&&y<117)ao*=1-.14*eye;
  const blink=points.getInt8(offset+26)/6;
  finish(blink,points.getInt8(offset+27)/6,-6);
  vertex(x,y,z,tone,ao,tuck,'neck');
 }
 for(let i=0;i<faces.length;i+=6){
  const a=start+faces[i],b=start+faces[i+1],c=start+faces[i+2];
  const d=start+faces[i+3],e=start+faces[i+4],f=start+faces[i+5];
  triangles.push(a,b,c,d,e,f);
  if(!photo)reduced.push(a,b,c,d,e,f);
 }

 finish();
 groom(tools,i,style,photo);
 attach('eyes');finish(.5,0,-7);
 for(const s of [-1,1]){
  const radius=15.41;
  loft(0xdbcac0,[-.5,0,.42,.65,.82,.92,.975,.999].map(t=>{
   const r=radius*Math.sqrt(1-t*t);
   return [64+t*radius,r,r];
  }),20,p=>{
   p.set(30*s+p.x,1.64-p.z,p.y-.58*Math.max(0,p.z-6));
   return [0xe4d9d2,.73-.25*smoothstep(p.y,-2,3)];
  });
 }
 for(const s of [-1,1]){
  attach('iris'+s);finish(.32,0,-8);
  const iris=[0x3e6971,0x684733,0x5a6746,0x835e3a,0x4c7983,0x613f29][i%6];
  // A shallow cornea, limbal ring and pupil move together with the
  // glint. Truncate the poles along the upper and lower lid.
  loft(iris,[[79.05,6.19,6.1],[79.39,5.54,5.54],[79.93,3.05,3.05],
    [80.02,2.74,2.74],[80.12,2.2,2.2]],20,(p,a,k)=>{
   const x=p.x,h=clamp(.16-p.z,-4.7,4.7);
   p.set(31.3*s+x,h,p.y-eyeSlope*x*s-.041*h*h+.1*h);
   return [k===0?0x251e1d:k>=3?0x121115:iris,.88-.27*h/5+.13*Math.cos(a*11)];
  });
  finish(.25,0,.24);
  oval(0xfffaf0,s*31.3-1.86,1.76,80.29+s*1.86*eyeSlope,.68,.66,.38,8);
  oval(0xdce9fb,s*31.3+1.6,-1.03,80.13-s*1.6*eyeSlope,.32,.3,.23,6);
 }
 finish();
}

function groom(tools,i,{hair,jersey,accent,cut,glasses},photo){
 const {loft,oval,tube,finish}=tools;
 crown(tools,i,cut,hair,photo);
 if(cut==='cap'){
  baseballCap(tools,i,jersey,accent,photo);
 }else if(cut==='bun'){
  finish(.67,3,-3);
  loft(hair,[-.99,-.94,-.83,-.69,-.51,-.27,0,.26,.45,.67,.84,.937,.99].map(t=>{
   const r=Math.sqrt(1-t*t);
   return [166+36*t,r*37,r*33,-111,4*Math.sin(t*3.1)];
  }),24,(p,a,k)=>{
   const wave=Math.sin(6*a+.59*k);
   p.z+=(2.3*wave+1.6*Math.sin(9*a-.7*k))*Math.cos(a);
   p.x+=2.6*wave*Math.sin(a);
   p.y+=1.5*Math.sin(4*a+.24*k);
  });
  finish();
  oval(accent,0,149,-92,34,11,30,12);
 }else if(cut==='tied'){
  finish(.67,2,-3);
  loft(hair,[[-46,8,6,-133],[-39,13,11,-135],[-23,16,16,-136],[-3,18,17,-137],
    [21,23,20,-133],[41,27,24,-128],[64,29,26,-124],[83,26,25,-121],
    [96,22,22,-118],[107,27,29,-116],[123,32,35,-112],[137,29,34,-108],
    [148,20,27,-106],[156,9,16,-104],[159,3,6,-102]],24,(p,a,k)=>{
   const wave=3.1*Math.sin(a*6-k*.17)+2.2*Math.sin(a*9+k*.22);
   p.x+=Math.sin(a)*wave+5*Math.cos(p.y*.03);
   p.z+=Math.cos(a)*wave;
   if(k<3)p.y+=(1-k/3)*(9*Math.sin(a*5)+6*Math.cos(2*a));
  });
  finish();
  oval(accent,-6,95,-119,31,9,31,14);
 }
 if(!glasses)return;
 finish(.35,.25);
 for(const s of [-1,1]){
  const frame=[[12,113,97],[32,114.3,94],[51,113,89],[55,109,88],[54,97,88],[50,92,89],[36,90,92],[19,91,95],[12,95,98],[10,107,98],[12,113,97]];
  tube(0x252731,1.5,frame.map(([x,y,z])=>[s*x,y,z]),27);
  tube(0x252731,1.6,[[s*55,110,88],[s*71,110,57],[s*80,111,-6],[s*79,104,-26]],7);
  oval(0xa9aeb1,s*56,109,88,1.77,1.16,1.44,6);
 }
 oval(0x252731,0,109,98,13,2,2);
}

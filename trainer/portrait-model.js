import {MathUtils as M} from 'three';
const {smoothstep,clamp}=M;
const pi=Math.PI;
export const eyeLine=.102,eyeSlope=.36;
const bulb=x=>Math.exp(-x*x);
const mix=(s,t,k)=>{
 let out=0;
 for(let shift=0;shift<=16;shift+=8){
  const a=(s>>shift)&255,b=(t>>shift)&255;
  out|=Math.round(a+(b-a)*clamp(k,0,1))<<shift;
 }
 return out;
};
// Anatomical levels in mm. Eyes share the 102 mm line with the moving lids.
// Height, width radius, front, back, nasal projection, projection spread.
const skull=[
 [0,18,70,37,0,1],[3,34,79,2,0,1],[9,46,84,-24,0,1],[16,53,86,-37,0,1],
 [23,53,87,-50,0,1],[30,56,87,-56,0,1],[34,58,89,-61,0,1],
 [37,59,92,-68,0,1],[40,60,93,-75,0,1],[41.4,61,92,-79,0,1],
 [43,62,94,-82,0,1],[47,63,92,-88,0,1],[50,64,90,-91,0,1],[57,66,89,-98,0,1],
 [62,68,88,-102,3,9],[65,69,87,-105,10,11],[68,70,86,-106,17,12],
 [72,71,85,-108,22,10],[76,72,84,-109,22,9],[80,73,84,-111,18,8],
 [86,74,85,-112,13,8],[93,75,84,-113,10,8],[100,75,84,-113,8,8],
 [105,75,84,-113,6,9],[110,74,84,-113,5,10],[116,74,86,-112,3,12],
 [121,74,87,-112,2,11],[128,74,86,-111,0,1],[141,74,83,-108,0,1],
 [157,72,80,-105,0,1],[176,68,71,-94,0,1],[191,61,61,-85,0,1],[202,51,49,-73,0,1],
 [212,35,33,-55,0,1],[217,18,11,-36,0,1],[219,6,-5,-19,0,1]
];
const angles=[0,.062,.123,.192,.263,.332,.399,.48,.61,.8,1.04,1.31,1.57,1.87,2.18,2.5,2.82,pi];
const half=angles.length-1;
export function portrait(tools,i,style,photo=false){
 const {face,hair,beard:bearded}=style;
 const {attach,finish,loft,oval}=tools;
 const jaw=.945+.095*Math.sin(1.7*i+.4);
 const width=1+.048*Math.sin(i*1.82),bridge=.98+.14*Math.cos(i*1.32);
 const lip=mix(face,0x912f30,.44);
 const expression=photo?4.7+Math.sin(i):(i%3-1)*2.6;
 finish(.65);
 loft(face,skull.map(([y])=>[y,1,1]),half*2,(p,a,j)=>{
  const k=Math.round(a*half/pi);
  const ang=angles[Math.min(k,2*half-k)],c=Math.cos(ang),sn=Math.sin(ang);
  const [y,w,f,b,n,d]=skull[j];
  const widthAtY=y>=16&&y<=110?75-22*((110-y)/94)**1.65:w;
  const x=widthAtY*sn*(1+(jaw-1)*(1-smoothstep(y,20,78))+(width-1)*smoothstep(y,40,82));
  const back=y<16?b:-113+76*Math.max(0,(102-y)/86)**2;
  const front=y>=16&&y<=62?86+1.6*bulb((y-53)/13)+1.4*bulb((y-16)/7):f;
  // Give the cheeks a smooth silhouette. The nose and lips must not
  // produce horizontal bands all the way around the ears.
  const profile=84+4*bulb((y-28)/34)+2*bulb((y-124)/22);
  const shape=y<16||y>141?front:profile;
  let z=shape+(1-c)*((y<16||y>102?b:back)-shape)/2;
  if(c>0)z+=(front-shape)*bulb(x/23);
  if(c>0)z+=5.1*bulb((x-41)/19)*bulb((y-102)/17);
  // Lift the angle of the jaw toward the ear and blend the cheek plane
  // into the temples. The mouth, nose and brow are part of the skin.
  let h=y+(1-c)*(2+7*smoothstep(sn,0,.98))*(1-smoothstep(y,0,96));
  let col=face,ao=.98-.26*(1-smoothstep(y,0,24));
  if(c>0){
   const eyes=bulb((x-30)/17),ridge=bulb((x-28)/21),nose=bulb(x/d);
   const cushion=bulb((x-40)/20)*bulb((y-81)/16);
   z+=n*nose*bridge+5*cushion-2.6*bulb((y-12)/14);
   z+=5.1*ridge*bulb((y-116)/8)-3.4*eyes*bulb((y-102)/8);
   z+=4.5*eyes*bulb((y-95)/4.4)+4.8*eyes*bulb((y-109)/4.2);
   z+=5.8*bulb((x-12)/5.5)*bulb((y-69)/5)-2*bulb((x-8)/4)*bulb((y-65)/3);
   z-=2.2*bulb((x-16)/8)*bulb((y-60)/8);
   z-=2*bulb(x/3)*bulb((y-54)/6);
   h+=expression*bulb((x-22)/9)*bulb((y-40)/13);
   if(y>=34&&y<=50){
    const t=1-smoothstep(x,11,26);
    z+=t*Math.max(0,f-front);
    h+=bulb((x-22)/5)*(41-y)*.4+1.6*bulb((x-6)/4)*bulb((y-46)/3);
    const strength=(y===41.4?.98:y===40?.78:y===43?.74:y===37?.48:y===47?.5:0);
    col=mix(col,y===41.4?0x4c201f:lip,t*strength);
   }
   ao-=.19*eyes*bulb((y-104)/11)+.34*bulb(x/15)*bulb((y-64)/3);
   ao-=.11*bulb((x-17)/4)*bulb((y-64)/7);
   ao-=.12*bulb(x/20)*bulb((y-29)/5);
   col=mix(col,0xc45c47,.135*cushion+.14*bulb(x/9)*bulb((y-72)/9));
  }
  if(bearded){
   const edge=35+25*sn**2+18*sn**10;
   const beard=(1-smoothstep(y,edge-12,edge+7))*(1-smoothstep(ang,1.58,1.9));
   const tash=bulb((y-51+3*sn)/6.7)*bulb((x-10)/12)*(c>0?1:0);
   col=mix(col,hair,Math.min(.95,beard+.87*tash));
   ao*=1-.09*beard*(1+Math.cos(38*a+.8*j));
  }
  p.set(k<=half?x:-x,h,z);
  return [col,ao];
 });
 for(const s of [-1,1]){
  oval(face,s*73*width,85,-14,11,28,16,12);
  oval(mix(face,0x783c36,.52),s*80*width,86,-13,5.2,17,10.6);
  oval(face,s*83*width,79,-8,3.7,10,6,8);
  oval(0x653533,s*9,66,95,2.9,1.46,2.8,8);
  loft(hair,[[0,1,1],[1,1,1],[2,1,1],[3,1,1],[4,1,1],[5,1,1]],6,(p,a,k)=>{
   const w=[1.6,3.2,3.1,2.7,1.8,.4][k];
   p.set(s*(14+7*k),113.5+Math.sin(k*.75)*4+Math.sin(i*2.35)-s*Math.sin(a)*w,
    [91,90.5,88,84,79,71][k]+Math.cos(a)*3.2);
  });
 }
 finish(.84);
 groom(tools,i,width,style);
 // A curved disc keeps the iris and iris highlights seated against the
 // sclera when a driver glances ahead. The eyelids never slide sideways.
 attach('eyes');finish(.41);
 const disc=(s,tint,rings,n=12)=>loft(tint,rings,n,p=>{
  const {x,y,z}=p;
  p.set(30*s+x,-z,y-eyeSlope*x*s);
 });
 for(const s of [-1,1]){
  disc(s,0x56372d,[[71,15,4],[76.5,14.1,4.9],[80,11,4.4]]);
  disc(s,0xc8b7a9,[[79,13,3.7],[80.5,11,3.6],[82,7,3.5]]);
 }
 for(const s of [-1,1]){
  attach('iris'+s);finish(.39);
  disc(s,i%2?0x503822:0x365357,[[82.1,5.8,3.64],[82.4,5.4,3.61]]);
  disc(s,0x171516,[[82.5,2.8,2.78],[82.8,2.6,2.56]],10);
  oval(0xfffaf0,s*30-1.6,1.15,83.2+s*1.6*eyeSlope,.56,.63,.36,6);
 }
 finish();
}

function groom({loft,oval,tube,finish},i,width,{hair,jersey,accent,cut,glasses}){
 const cap=cut==='cap',dark=0x182233;
 const height=({cap:0,tied:7,bun:5,swept:13,crop:2,short:5})[cut];
 finish(.78,0,-3);
 const lines=cap?[0,.05,.12,.27,.54,.79,1]:[0,.045,.1,.17,.29,.45,.62,.77,.9,.98,1];
 loft(hair,lines.map(t=>[t,1,1]),32,(p,a,k)=>{
  const t=lines[k],s=Math.sin(a),c=Math.cos(a);
  const base=61+51*smoothstep(c,-.76,.04)+56*smoothstep(c,.03,.7)-16*bulb((c-.33)/.12);
  const part=5.1*Math.sin(6*a+i)+1.5*Math.cos(a*11);
  const fringe=({cap:4,tied:8,bun:0,swept:31,crop:-4,short:12})[cut];
  const edge=base+part-fringe*bulb((s-.3*Math.cos(i))/.6)*Math.max(0,c);
  const phi=Math.acos(clamp((edge-113)/115,-1,1))*(1-t);
  const thick=1-.076*(1-smoothstep(t,.0,.08));
  const ridge=1.1*Math.cos(13*a+5*t)+.85*Math.sin(9*a-3*t)+.6*Math.cos(4*a+t);
  const r=Math.max(.009,Math.sin(phi))*thick;
  p.set((88*width+ridge)*s*r+(height+2)*Math.cos(i+.14)*t**2,
   113+(116+height+ridge*(1-t*t))*Math.cos(phi),
   -13+(112+1.4*ridge)*r*c);
  return [hair,(.84+.18*ridge+.24*t)*(.52+.48*smoothstep(t,0,.2))];
 });
 finish();
 if(cap){
  finish(.86,0,-4);
  loft(dark,[[119,86,106,-15],[126,89,114,-14],[154,92,115,-13],
   [189,88,103,-16],[209,76,85,-14],[226,49,56,-12],[234,9,10,-10]],28,(p,a)=>{p.y+=12*Math.cos(a)});
  finish();
  oval(jersey,0,234,-10,8,4,8);
  loft(dark,[[134,79,58,92,0,.68],[136,84,64,92,0,1,accent],[140,84,64,92],[142,80,59,91,0,1,jersey]],24,
   (p,a)=>{p.y-=17*Math.sin(a)**2+4*Math.cos(a)});
 }else if(cut==='bun'){
  oval(hair,0,168,-106,45,46,46,16);
  oval(accent,0,149,-92,34,11,30,12);
 }else if(cut==='tied'){
  loft(hair,[[-44,9,9,-126],[-20,18,20,-133],[27,24,24,-132],[62,29,25,-124],
    [96,32,28,-118],[126,34,40,-112],[148,19,32,-106],[158,8,14,-104]],16,(p,a)=>{p.x+=6*Math.sin(a*5)*Math.cos(a)});
  oval(accent,0,95,-119,30,7,30);
 }
 if(!glasses)return;
 for(const s of [-1,1]){
  const frame=[[11,113,97],[50,114,89],[56,108,88],[51,92,89],[19,90,95],[10,96,98],[11,113,97]];
  tube(0x252731,1.5,frame.map(([x,y,z])=>[s*x,y,z]),19);
  tube(0x252731,1.6,[[s*55,110,88],[s*76,111,52],[s*80,110,-12]],5);
 }
 oval(0x252731,0,109,98,13,2,2);
}

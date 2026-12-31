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
 [0,19,68,34,0,1],[3,34,78,0,0,1],[9,46,84,-24,0,1],[16,53,86,-37,0,1],
 [23,53,87,-50,0,1],[30,56,87,-56,0,1],[34,58,89,-61,0,1],
 [36,59,92,-67,0,1],[38.6,60,94.7,-71,0,1],[40.6,60,94,-75,0,1],[41.4,61,91.8,-79,0,1],
 [42.4,62,94.6,-82,0,1],[45,63,93,-86,0,1],[47,63,91.6,-88,0,1],[50,64,90,-91,0,1],[57,66,89,-98,0,1],
 [62,68,88,-102,3,9],[65,69,87,-105,10,11],[68,70,86,-106,17,12],
 [72,71,85,-108,22,10],[76,72,84,-109,22,9],[80,73,84,-111,18,8],
 [86,74,85,-112,13,8],[91,75,84,-113,10.5,8],[96,75,84,-113,9,8],[100,75,84,-113,8,8],
 [105,75,84,-113,6,9],[109,74,84,-113,5,10],[112,74,85,-113,4.2,11],[116,74,86,-112,3,12],
 [121,74,87,-112,2,11],[128,74,86,-111,0,1],[141,74,83,-108,0,1],
 [149,73,81,-107,0,1],[157,72,79,-105,0,1],[167,70,75,-100,0,1],[176,68,71,-94,0,1],[191,61,61,-85,0,1],[202,51,49,-73,0,1],
 [212,35,33,-55,0,1],[217,18,11,-36,0,1],[219,6,-5,-19,0,1]
];
const angles=[0,.062,.123,.192,.263,.332,.399,.46,.53,.6,.68,.78,.9,1.04,1.18,1.34,1.57,1.87,2.18,2.5,2.82,pi];
const half=angles.length-1;
export function portrait(tools,i,style,photo=false){
 const {face,hair,beard:bearded}=style;
 const {attach,finish,loft,oval}=tools;
 const jaw=.945+.095*Math.sin(1.7*i+.4);
 const width=1+.048*Math.sin(i*1.82),bridge=.98+.14*Math.cos(i*1.32);
 const lip=mix(face,0xb5474e,.52);
 const expression=photo?4.7+Math.sin(i):(i%3-1)*2.6;
 finish(.64,0,-6);
 loft(face,skull.map(([y])=>[y,1,1]),half*2,(p,a,j)=>{
  const k=Math.round(a*half/pi);
  const ang=angles[Math.min(k,2*half-k)],c=Math.cos(ang),sn=Math.sin(ang);
  const [y,w,f,b,n,d]=skull[j];
  const widthAtY=y>=16&&y<=110?75-21*((110-y)/94)**1.53:w;
  const x=widthAtY*sn*(1+(jaw-1)*(1-smoothstep(y,20,78))+(width-1)*smoothstep(y,40,82));
  const back=y<16?b:-113+76*Math.max(0,(102-y)/86)**2;
  const front=y>=16&&y<=62?86+1.6*bulb((y-53)/13)+1.4*bulb((y-16)/7):f;
  // Give the cheeks a smooth silhouette. The nose and lips must not
  // produce horizontal bands all the way around the ears.
  const profile=84+4*bulb((y-28)/34)+2*bulb((y-124)/22);
  const shape=y<16||y>141?front:profile;
  let z=shape+(1-c)*((y<16||y>102?b:back)-shape)/2;
  if(c>0)z+=(front-shape)*bulb(x/23);
  if(c>0){
   // Full cheek and a softer transition from the chin to the jaw.
   z+=5.4*bulb((x-41)/19)*bulb((y-102)/17);
   z+=6.8*bulb((x-42)/22)*bulb((y-40)/40)+2.8*bulb((x-22)/16)*bulb((y-13)/20);
  }
  // Lift the angle of the jaw toward the ear and blend the cheek plane
  // into the temples. The mouth, nose and brow are part of the skin.
  let h=y+(1-c)*(2+7*smoothstep(sn,0,.98))*(1-smoothstep(y,0,96));
  let col=face,ao=.98-.26*(1-smoothstep(y,0,24));
  if(c>0){
   const eyes=bulb((x-30)/17),ridge=bulb((x-28)/21),nose=bulb(x/d);
   const cushion=bulb((x-40)/20)*bulb((y-81)/16);
   z+=n*nose*bridge+6*cushion-1.6*bulb((y-12)/14);
   z+=2.6*bulb(x/17)*bulb((y-16)/8)-1.5*bulb(x/13)*bulb((y-31)/5);
   z-=1.6*bulb((x-21+.44*(y-56))/3.5)*bulb((y-56)/12);
   z+=5.4*ridge*bulb((y-116)/8)-4.5*eyes*bulb((y-102)/9);
   z+=4.6*eyes*bulb((y-95)/4.4)+4.9*eyes*bulb((y-109)/3.2);
   z+=8.8*bulb((x-12)/5.8)*bulb((y-69)/5.4)-2*bulb((x-8)/4)*bulb((y-65)/3);
   z-=2.2*bulb((x-16)/8)*bulb((y-60)/8);
   z+=1.2*bulb((x-5)/2.8)*bulb((y-54)/6)-1.3*bulb(x/3)*bulb((y-54)/6);
   h+=expression*bulb((x-22)/9)*bulb((y-40)/13);
   if(y>=34&&y<=50){
    const t=1-smoothstep(x,13,26);
    z+=t*Math.max(0,f-front);
    h+=bulb((x-23)/8)*(41-y)*.54+1.6*bulb((x-6)/4)*bulb((y-46)/3);
    h+=(.52*bulb((x-7)/4.3)-.22*bulb(x/3.5))*bulb((y-42)/3);
    z-=1.3*bulb((x-23)/4)*bulb((y-41)/3);
    const strength=y===41.4?1:y===40.6||y===42.4?.98:y===38.6||y===45?.77:y===47?.56:.24;
    col=mix(col,y===41.4?0x401820:lip,t*strength);
   }
   ao-=.32*eyes*bulb((y-104)/13)+.11*eyes*bulb((y-110)/2)+.34*bulb(x/15)*bulb((y-64)/3);
   ao-=.11*bulb((x-17)/4)*bulb((y-64)/7);
   ao-=.12*bulb(x/20)*bulb((y-29)/5);
   col=mix(col,0xc45c47,.18*cushion+.22*bulb(x/14)*bulb((y-72)/9));
  }
  // A small change in silhouette under the beard. Strand colour and
  // growth boundaries use continuous face coordinates in the material.
  if(bearded&&ang<1.6)z+=2.3*(1-smoothstep(y,24,34))*c;
  p.set(k<=half?x:-x,h,z);
  return [col,ao];
 });
 for(const s of [-1,1]){
  finish(.62,0,-5);
  const ear=s*width*73;
  loft(face,[[57,3,7,-9,ear,.75],[60,7,10,-10,ear,.86],[66,9,12,-10,ear],
   [76,10.5,15,-12,ear],[87,12,16,-14,ear],[100,11,16,-16,ear],[108,8,11,-17,ear],[111,4,7,-18,ear]],14);
  oval(mix(face,0x793f36,.58),ear+s*8,87,-13,4.7,18,11);
  tools.tube(mix(face,0xc07461,.28),2.1,[[0,74,-14],[1,87,-20],[1,98,-16],[0,98,-11],[-1,93,-6]]
   .map(([x,y,z])=>[ear+s*(10.7+x),y,z]),12);
  oval(face,ear+9*s,81,-6,3,6,5,8);
  finish(.78);
  oval(0x592e2c,s*9.6,66.4,94.2+(bridge-1)*8,3.6,1.52,2.4,10);
 }
 finish(.84);
 groom(tools,i,width,style);
 // The orbital rim, lid fold, lashes and whites share one curved
 // cross-section. Its depth drops off towards both corners of the eye.
 attach('eyes');finish(.52,0,-7);
 for(const s of [-1,1]){
  const lid=mix(face,0x9c4a45,.32);
  const bands=[
   [70,18.3,10],[79.1,17.1,9.2],[82.55,16.3,8.1],[83.3,15.8,7.05],
   [83.65,15.2,5.38],[83.7,14.7,4.82],[83.45,12.5,4.06],[83.7,7.1,3.68]
  ];
  loft(face,bands,24,(p,a,k)=>{
   const x=p.x,t=x/15,upper=p.z<0;
   const h=-p.z*(1-.41*t*t)*(upper?1.03:.91);
   p.set(s*30+x,h+.86*t*s,p.y-4.35*t*t-eyeSlope*x*s-1.6);
   if(k===5||k===4&&upper)return [upper?0x301f1f:0x8e5147,k===4?.64:.86];
   if(k>5)return [0xe0d5c9,upper?.5:.84];
   if(k===2&&upper)return [lid,.55];
   return [k===4||k===1?lid:face,k===3?.94:.79];
  });
 }
 for(const s of [-1,1]){
  attach('iris'+s);finish(.32,0,-8);
  const iris=i%2?0x785337:0x447277;
  // A shallow cornea, limbal ring and pupil move together with the
  // glint. Truncate the poles along the upper and lower lid.
  loft(iris,[[84,5.94,5.98],[84.13,5.13,5.13],[84.21,3.05,3.05],
    [84.32,2.74,2.74],[84.44,2.2,2.2]],20,(p,a,k)=>{
   const x=p.x,h=clamp(.41-p.z,-3.82,4.35);
   p.set(30*s+x,h,p.y-eyeSlope*x*s-1.6);
   return [k===0?0x251e1d:k>=3?0x121115:iris,.88-.27*h/5+.13*Math.cos(a*11)];
  });
  finish(.25,0,.24);
  oval(0xfffaf0,s*30-1.86,1.76,83.09+s*1.86*eyeSlope,.91,.91,.38,8);
  oval(0xdce9fb,s*30+1.6,-1.03,83.04-s*1.6*eyeSlope,.36,.36,.23,6);
 }
 finish();
}

function groom({loft,oval,tube,finish},i,width,{hair,jersey,accent,cut,glasses}){
 const cap=cut==='cap',dark=0x182233;
 const height=({cap:0,tied:7,bun:5,swept:13,crop:2,short:5})[cut];
 finish(.78,0,-3);
 const lines=cap?[0,.05,.12,.27,.54,.79,1]:[0,.029,.052,.086,.13,.18,.29,.38,.48,.62,.77,.9,.98,1];
 loft(hair,lines.map(t=>[t,1,1]),cap?36:56,(p,a,k)=>{
  const t=lines[k],s=Math.sin(a),c=Math.cos(a);
  const base=61+51*smoothstep(c,-.76,.04)+56*smoothstep(c,.03,.7)-16*bulb((c-.33)/.12);
  const part=4.5*Math.sin(6*a+i)+1.7*Math.cos(a*11)+1.1*Math.sin(18*a+2*i);
  const fringe=({cap:4,tied:8,bun:0,swept:31,crop:-4,short:12})[cut];
  const edge=base+part-fringe*bulb((s-.3*Math.cos(i))/.6)*Math.max(0,c);
  const phi=Math.acos(clamp((edge-113)/115,-1,1))*(1-t);
  const thick=1-.137*(1-smoothstep(t,0,.084));
  const flow=a+(cut==='swept'?.76:.36)*t+.06*Math.sin(4*a+5*t);
  const ridge=1.25*Math.cos(13*flow)+.84*Math.sin(9*a-3*t)+.78*Math.cos(4*a+t)+.6*Math.cos(21*flow);
  // Tuck the crown inside the cap, including the widest head type.
  const taper=cap?1-.126*smoothstep(edge+(227-edge)*t,89,137):1;
  const r=Math.max(.009,Math.sin(phi))*thick*taper;
  p.set((88*width+ridge)*s*r+(height+2)*Math.cos(i+.14)*t**2,
   113+(116+height+ridge*(1-t*t))*Math.cos(phi),
   -13+(115+.93*ridge)*r*c);
  return [hair,(.9+.112*ridge+.24*t)*(.52+.48*smoothstep(t,0,.2))];
 });
 finish();
 if(cap){
  finish(.86,0,-4);
  loft(dark,[[119,86,106,-15],[123,88,111,-14],[126,89,114,-14],[154,92,115,-13],[173,91,111,-14],
   [189,88,103,-16],[201,83,95,-15],[209,76,85,-14],[219,64,71,-12],[226,49,56,-12],[231,33,38,-11],[234,9,10,-10]],42,(p,a)=>{p.y+=12*Math.cos(a)});
  finish();
  oval(jersey,0,234,-10,8,4,8);
  loft(dark,[[134,79,58,92,0,.68],[136,84,64,92,0,1,accent],[140,84,64,92],[142,80,59,91,0,1,jersey]],40,
   (p,a)=>{p.y-=17*Math.sin(a)**2+4*Math.cos(a)});
 }else if(cut==='bun'){
  finish(.78,0,-3);
  oval(hair,0,168,-106,45,46,46,16);
  finish();
  oval(accent,0,149,-92,34,11,30,12);
 }else if(cut==='tied'){
  finish(.78,0,-3);
  loft(hair,[[-44,9,9,-126],[-20,18,20,-133],[27,24,24,-132],[62,29,25,-124],
    [96,32,28,-118],[126,34,40,-112],[148,19,32,-106],[158,8,14,-104]],16,(p,a)=>{p.x+=6*Math.sin(a*5)*Math.cos(a)});
  finish();
  oval(accent,0,95,-119,30,7,30);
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

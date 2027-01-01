import {baseballCap} from './driver-cap.js';
import {beardTips} from './driver-beard.js';
import {crown} from './driver-hair.js';
import {gatheredHair} from './driver-tail.js';
import {inflateSync} from 'fflate';
import encoded from './driver-head-data.js';
import {MathUtils as M} from 'three';
const {smoothstep,clamp}=M;
import {spectacles} from './driver-glasses.js';
import {fitEar,roundEars} from './driver-ear.js';
import {eyes} from './driver-eyes.js';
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
 const {face}=style;
 const {finish,count,vertex,triangles,reduced}=tools;
 const {points}=template??=readHead();
 const width=.996+.033*Math.sin(i*1.82);
 const variation=i?i*3.47:3;
 const span=Math.sin(variation*1.41),reach=Math.cos(variation*1.86);
 const bend=Math.sin(variation*2.15),breadth=Math.cos(.61+variation*1.39);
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
  // The axis of the neck runs 18 mm behind the face rig origin.
  // Fit a continuous section from the collar to the occiput. Scaling
  // depth alone on the back of the old circular section produced two
  // high spots posterolateral to the ears.
  const back=1-smoothstep(z,-47,0);
  const throat=1-smoothstep(z,14,39);
  // Spread the turn down to the inside rim. Ease in at the collar and
  // out at the skull, keeping the jaw free to follow the head.
  const t=clamp((34-y)/61,0,1);
  const tuck=extension?1:throat*t*(.46+.54*t*(3-2*t));
  if(!extension&&y<93&&throat>0){
   const radius=Math.max(1,Math.hypot(x,z+18));
   const u=x/radius,v=(z+18)/radius;
   const lower=1-smoothstep(y,-35,7);
   const upper=smoothstep(y,4,83);
   const side=39.8+7.5*lower+23.8*upper;
   const depth=44+3.1*lower+43*smoothstep(y,9,99);
   // The sternomastoid runs obliquely from below the ear towards
   // the clavicle. Leave a shallow valley between the neck extensors.
   const muscle=3.45*bulb((v-.13+.011*y)/.25)*bulb((y-9)/49);
   const ridge=1.45*bulb((Math.abs(u)-.31)/.22)*bulb((y-16)/38);
   const blend=throat*(1-smoothstep(y,3+46*back,51+42*back));
   const radial=clamp(side/radius,.52,1.15);
   x+=blend*(x*(radial-1)+u*muscle);
   const rear=1-smoothstep(v,-.55,.14);
   const target=(z+18)*radial+v*(rear*(depth+ridge-side)+muscle)-18;
   z+=blend*(target-z);
  }
  const ax=Math.abs(x),front=smoothstep(z,55,83);
  let ao=points.getUint8(offset+6)/255;
  const eye=bulb((ax-30)/22)*bulb((y-102)/15)*front;
  const cheeks=bulb((ax-43)/22)*bulb((y-82)/19)*front;
  const nose=bulb(ax/15)*bulb((y-67)/11)*front;
  const pinna=smoothstep(ax,64,76)*(1-smoothstep(z,10,35));
  let tone=mix(face,0xbe5746,.18*cheeks+.24*nose+.15*pinna+.1*eye);
  ao*=1-.16*eye-.24*(1-smoothstep(y,-5,20))-.21*tuck;
  const mouth=37.6+.8*bulb((ax-6)/5)+.011*ax*ax*weights[5]*2;
  const lips=(1-smoothstep(ax,19,26))*(1-smoothstep(Math.abs(y-mouth),4,7))*front;
  tone=mix(tone,lip,.86*lips);
  // Individual jaw angle, cheek volume and nasal bridge. Do not disturb
  // the sockets or the side pieces of the spectacles.
  x*=1+((width-1)+(.009+.03*Math.sin(variation*.81))*bulb((y-28)/34)*front)*(1-eye);
  x-=Math.sign(x)*3.25*bulb((ax-54)/18)*bulb((y-75)/20)*(1-eye);
  z+=cheeks*(1.42*Math.sin(variation*.7)-1.51)*(1-eye)+nose*(2.5*Math.cos(variation)-1.75);
  // Vary the bridge and alae independently. Keep the nose pads and
  // eye sockets fixed. Lift the tip away from the top of the philtrum.
  if(y<94&&z>65&&ax<24){
   const zone=smoothstep(z,67,86)*(1-smoothstep(y,86,94));
   const tip=bulb(ax/9.3)*bulb((y-70)/9.1)*smoothstep(z,87,104);
   const bridge=bulb(ax/8.9)*bulb((y-84)/12);
   const wing=bulb((ax-13.3)/4.3)*bulb((y-68.5)/6.7);
   const groove=bulb((ax-10.9+.3*(y-70))/2.65)*bulb((y-72)/6);
   const under=bulb(ax/7.9)*bulb((y-60)/4.7);
   x*=1+zone*((.013+.089*span)*wing-.076*tip);
   z+=zone*((-.53+.61*reach)*tip+(.62+.96*span)*wing-1.22*groove+
     (.83*bend-.37)*bridge-1.57*under);
   y+=zone*((1.14+.76*bend)*tip+.72*under+.22*wing);
  }
  // Soften the hollow directly under the cheek. Project the chin
  // separately from the jaw angle and do not move the lips or teeth.
  if(y<91&&z>4){
   const jaw=smoothstep(z,4,35)*bulb((y-28)/34);
   const chin=smoothstep(z,48,80)*bulb(ax/28)*bulb((y-12)/17)*(1-smoothstep(y,21,32));
   const side=smoothstep(ax,26,48)*(1-smoothstep(y,77,91));
   const mass=side*jaw;
   const cheek=side*bulb((y-59)/21)*smoothstep(z,8,36);
   x*=1+mass*(.011+.049*breadth)+cheek*(.034+.016*reach)+chin*.059*breadth;
   z+=chin*(1.45+1.36*reach)+cheek*(1.39+1.08*breadth);
   y-=chin*(.6+1.6*span);
  }
  // The portion underneath the styled crown must not break through
  // strands near the temples, even on a wider head.
  const crown=smoothstep(y,125,179);
  x*=1-.09*crown;
  z*=1-.078*crown;
  if(z>63&&y>89&&y<117)ao*=1-.08*eye;
  const blink=points.getInt8(offset+26)/6;
  // The simplified upper rim overhangs the lower rim in profile.
  // Lift the lower lid slightly, closing the tear line in depth as
  // well as in front view. Leave the eyeball and brow untouched.
  const lower=front*(bulb((ax-32)/14)+.66*bulb((ax-41.6)/4.3))*bulb((y-99.4)/4.6)*(1-smoothstep(y,100.65,103));
  const upper=front*smoothstep(-blink,1.3,7.3);
  finish(blink+1.45*lower,points.getInt8(offset+27)/6+1.28*lower-1.19*upper,-6);
  vertex(x,y,z,tone,ao,tuck,'neck');
 }
 finish();
 // Behind the mouth there must be a dark cavity even when a smile
 // separates the lips. The rear surface of the throat otherwise shows.
 tools.patch(0x301716,[0,40,74],43,16);
 const ear=fitEar(tools.positions(),start,template,i);
 const faces=photo?template.faces:roundEars(tools,start,template);
 for(let i=0;i<faces.length;i+=6){
  const a=start+faces[i],b=start+faces[i+1],c=start+faces[i+2];
  const d=start+faces[i+3],e=start+faces[i+4],f=start+faces[i+5];
  triangles.push(a,b,c,d,e,f);
  if(!photo)reduced.push(a,b,c,d,e,f);
 }

 if(style.beard&&!photo)beardTips(tools,start,i,style.hair);
 groom(tools,i,style,photo,width,ear);
 eyes(tools,i);
}

function groom(tools,i,{hair,jersey,accent,cut,glasses},photo,width,ear){
 const rim=crown(tools,i,cut,hair,photo);
 if(cut==='cap'){
  baseballCap(tools,i,jersey,accent,photo);
 }else if(cut==='bun'||cut==='tied'){
  gatheredHair(tools,hair,accent,cut==='bun',photo,i,rim);
 }
 if(glasses)spectacles(tools,width,ear,photo);
}

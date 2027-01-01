import {MathUtils,DataTexture,RGFormat,LinearFilter,LinearMipmapLinearFilter} from 'three';
import encoded from './driver-groom-data.js';

function readGroom(){
 const width=1024,height=512,pixels=new Uint8Array(width*height*2);
 const source=atob(encoded),cover=new Uint8Array(256),tone=new Uint8Array(256);
 for(let k=0;k<256;k++){
  const alpha=(k>>3)*255/31;
  cover[k]=Math.round(alpha);
  tone[k]=Math.round(alpha*(k&7)/7);
 }
 let dst=0;
 for(let i=0;i<source.length;){
  const header=source.charCodeAt(i++),end=dst+16*((header&127)+1);
  if(header<128){dst=end;continue}
  while(dst<end){
   const key=source.charCodeAt(i++);
   pixels[dst++]=cover[key];pixels[dst++]=tone[key];
  }
 }
 if(dst!==pixels.length)throw Error('Invalid pilot groom size');
 const map=new DataTexture(pixels,width,height,RGFormat);
 map.name='pilot-facial-hair';
 map.generateMipmaps=true;
 map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;
 map.needsUpdate=true;
 return map;
}

let shared;
export function groomMap(){
 return shared??=readGroom();
}


// Two contour rows on the anatomical head, indexed like the expression
// atlas. The lower row follows the underside of the jaw. The other
// supplies the short ends seen from the side. The small podium portrait
// uses just the displaced face and the same groom texture.
const jawRows=[
 [482,502,500,941,940,897,2134,2135,1704,1706,1952],
 [501,753,942,895,862,863,897,2087,2058,2088,2136,1707,1705]
];
export function beardTips({count,finish,positions,triangles,reduced,vertex},start,id,hair){
 const points=positions(),density=.84+.16*Math.cos(1.97*id);
 let seed=381+id*325;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(const [row,anchors] of jawRows.entries()){
  for(let n=1;n<anchors.length;n++){
   const first=anchors[n-1],last=anchors[n];
   const offset=(start+first)*3,next=(start+last)*3;
   const mix=(k,t)=>1000*(points[offset+k]*(1-t)+points[next+k]*t);
   for(let j=0;j<10;j++){
    const t=(j+.08+.84*rand())/10;
    const x=mix(0,t),y=mix(1,t),z=mix(2,t);
    const side=Math.sin(.031*x),chin=1-MathUtils.smoothstep(Math.abs(x),10,42);
    const tint=.74+.74*rand(),width=.31+.44*rand();
    const length=density*(4.66+3.24*chin)*(.95+.27*rand()-.065*row);
    // Bury the base in the jaw. Each wedge moves with the expression
    // vertex nearest to the root, never with the lower neck.
    const k=count(),axis=side*(.53+.15*row)-.18*Math.sin(.31*x+id);
    finish(.84,t<.5?first:last,-.25);
    vertex(x-width*(1-.5*Math.abs(side)),y+.8,z+side*width,hair,tint*.74);
    vertex(x+axis*(length*.87)+2.36*(rand()-.5),
     y-length*(.98-.19*Math.abs(side)),z+length*(.19+.23*chin+.14*row)+rand()-.5,hair,tint);
    vertex(x+width*(1-.5*Math.abs(side)),y+.8,z-side*width,hair,tint*.92);
    if(j%2){
     triangles.push(k-3,k-2,k-1,k,k+1,k+2);
     reduced.push(k-3,k-2,k-1,k,k+1,k+2);
    }
   }
  }
 }
 finish();
}

export const beardCoordinates=`
 uniform highp sampler2D groom;
 uniform float beardDensity;
 vec2 faceUV(vec3 p){
  float arc=92.*atan(p.x,p.z+14.);
  float chin=p.y-.25*max(0.,55.-p.z)*(1.-smoothstep(4.,23.,p.y));
  return (vec2(arc,chin)+vec2(128.,16.))/vec2(256.,128.);
 }
`;

// Use a blurred sample of the same coverage for volume. Offset the
// existing jaw after the expression, with the original UVs on the skin.
export const beardVolume=`
 if(hasBeard>.5&&finish.z== -6.&&position.y<.094&&position.y>-.011&&position.z>.003){
  vec3 p=position*1000.;
  vec2 uv=faceUV(p);
  float thick=textureLod(groom,uv,4.).r;
  // Do not sample brow coverage stored in the space above the upper lip.
  float temples=smoothstep(62.,82.,abs(uv.x-.5)*256.);
  thick*=1.-smoothstep(54.+18.*temples,65.+29.*temples,p.y);
  float jaw=1.-smoothstep(12.,37.,p.y);
  float mouth=smoothstep(16.,32.,abs(p.x));
  float chin=(1.-smoothstep(14.,42.,abs(p.x)))*smoothstep(35.,62.,p.z);
  float reach=(.00496+.00276*chin)*jaw+mix(.00155,.0033,mouth)*(1.-jaw);
  vec3 growth=normalize(normal+vec3(0.,-.64*jaw-.12,.13+.14*chin));
  transformed+=growth*reach*thick*beardDensity*smoothstep(-10.,4.,p.y)*smoothstep(4.,29.,p.z);
 }
`;

export const whiskers=`
 float beardMask=0.,beardHeight=0.;
 vec3 whiskerAxis=vec3(0.);
 vec3 fibres(vec3 col,vec2 uv,float px,float mask){
  // Explicit LOD works even along the boundary of the facial material.
  float lod=clamp(log2(max(.01,px)*3.19),0.,4.);
  vec2 strands=textureLod(groom,uv,lod).rg;
  float opacity=strands.r*mask;
  vec3 dye=hairTint*2.03+vec3(.011,.008,.007);
  return col*(1.-opacity)+dye*(strands.g*mask);
 }
 vec3 facialHair(vec3 col,vec3 p,float px){
  float x=abs(p.x),y=p.y;
  if(y>96.&&y<132.&&p.z>35.&&x<61.){
   float u=clamp((x-10.)/42.,0.,1.);
   float character=sin(1.7*combStyle.w+1.6);
   float arch=114.+(3.9+1.21*character)*sin(u*3.18)-1.4*u*u+.4*sign(p.x);
   float across=(y-arch)/(1.+.13*character);
   vec2 brow=vec2(p.x+128.,107.+across)/vec2(256.,128.);
   col=fibres(col,brow,px,(1.-smoothstep(6.,11.,abs(across)))*(1.-.24*smoothstep(30.,49.,x)));
  }
  if(hasBeard>.5&&y<106.&&y> -14.&&p.z> -3.){
   vec2 q=faceUV(p);
   float arc=abs(q.x-.5)*256.;
   float cheeks=1.-smoothstep(58.,69.,y)*(1.-smoothstep(65.,88.,arc));
   float cutoff=smoothstep(-3.,12.,p.z)*(1.-smoothstep(112.,123.,arc));
   float roots=textureLod(groom,q,3.8).r;
   float density=mix(beardDensity,1.,.51*(1.-smoothstep(20.,51.,arc)));
   // The jaw carries a denser undercoat. The cheeks and temples show
   // skin between the tips. Keep the end of the sideburn under the hair.
   float side=smoothstep(72.,96.,arc);
   float mass=1.-smoothstep(13.,48.,y);
   float bridge=smoothstep(68.,92.,y)*side;
   float bed=roots*(.44+.27*mass+.22*bridge)*density;
   float fine=1.-smoothstep(.52,1.81,px);
   float stroke=(q.x-.5)*256.;
   float lay=stroke+sign(p.x)*(.37*side+.24*mass)*y;
   float bundle=grain(vec2(lay*.26,.087*y)+combStyle.w);
   float lod=clamp(log2(max(.01,px)*3.54),0.,4.);
   vec2 strands=textureLod(groom,q,lod).rg;
   float area=cheeks*cutoff*sqrt(density);
   float coverage=strands.r*area;
   beardMask=coverage+area*bed*(1.-coverage);
   float tone=strands.g-.37*strands.r;
   vec3 tint=hairTint*1.95+vec3(.012,.009,.008);
   col=mix(col,hairTint*(.57+.26*bundle),area*bed);
   col=col*(1.-coverage)+tint*area*strands.g*(1.+.53*bundle*fine);
   beardHeight=area*fine*(.13*strands.r+.21*tone+.32*roots*bundle);
   // Comb moustache fibres outwards, with a more vertical lay over the chin.
   float lip=smoothstep(36.,44.,y)*(1.-smoothstep(21.,31.,x))*(1.-smoothstep(52.,60.,y));
   float lean=sign(p.x)*(1.12*lip-.4*side-.17*mass+.21*bundle);
   whiskerAxis=lean*vHeadX-cross(vHeadZ,vHeadX)+(.31*lip+.28*mass)*vHeadZ;
  }
  return col;
 }
`;

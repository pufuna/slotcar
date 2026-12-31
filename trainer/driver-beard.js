import {DataTexture,RGFormat,LinearFilter,LinearMipmapLinearFilter} from 'three';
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
 if(hasBeard>.5&&finish.z== -6.&&position.y<.066&&position.y>-.011&&position.z>.003){
  vec3 p=position*1000.;
  float thick=textureLod(groom,faceUV(p),4.).r;
  float jaw=1.-smoothstep(12.,37.,p.y);
  float mouth=smoothstep(16.,32.,abs(p.x));
  float reach=.0049*jaw+.0026*mouth*(1.-jaw)+.0012*(1.-mouth)*(1.-jaw);
  vec3 growth=normalize(normal+vec3(0.,-.43*jaw,.1));
  transformed+=growth*reach*thick*beardDensity*smoothstep(-10.,4.,p.y)*smoothstep(4.,29.,p.z);
 }
`;

export const whiskers=`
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
   col=mix(col,hairTint,roots*.67*density*cheeks*cutoff);
   col=fibres(col,q,px,cheeks*cutoff*sqrt(density));
  }
  return col;
 }
`;

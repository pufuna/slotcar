import {DataTexture,RGFormat,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three';

let shared;
// One seamless tile of tapered fibres for all hair colours and styles.
// R stores signed brightness around mid-grey. G varies the length of the
// fine hairs at the roots independently of highlights on the long strands.
export function strandMap(){
 if(shared)return shared;
 const width=512,height=256;
 const field=new Float32Array(width*height*2);
 let seed=3819;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<2200;i++){
  const start=Math.floor(rand()*height),span=Math.round(55+rand()*172);
  const x=rand()*width,drift=11*(rand()-.5),bend=4*(rand()-.5);
  const value=(rand()-.5)*1.57,root=(rand()-.5)*1.55;
  for(let j=1;j<span;j++){
   const t=j/span;
   const tip=4*t*(1-t);
   const p=x+t*drift+tip*bend;
   const left=Math.floor(p),u=tip*(p-left),y=(start+j)%height;
   const a=2*(width*y+(left+width)%width),b=2*(width*y+(left+1+width)%width);
   field[a]+=(tip-u)*value;field[b]+=u*value;
   field[a+1]+=(tip-u)*root;field[b+1]+=u*root;
  }
 }
 const pixels=Uint8Array.from(field,x=>Math.min(255,Math.max(0,Math.round(128+118*x))));
 const map=new DataTexture(pixels,width,height,RGFormat);
 map.name='pilot-scalp-strands';
 map.wrapS=map.wrapT=RepeatWrapping;
 map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return shared=map;
}

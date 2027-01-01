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

// Short and side-parted cuts have a second, coarser scale. Draw a lock
// as several tapering neighbours. Each follows part of the parent arc,
// then separates. R is signed light/dark relief, G a signed displacement
// of the highlight along the shaft. Mipmaps average both towards zero.
let locks;
export function lockMap(){
 if(locks)return locks;
 const width=768,height=384;
 const data=new Uint8ClampedArray(width*height*2).fill(128);
 let seed=31541;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function cover(i,alpha,r,g){
  data[i]+=alpha*(r-data[i]);
  data[i+1]+=alpha*(g-data[i+1]);
 }
 for(let i=0;i<630;i++){
  const start=Math.floor(height*rand()),origin=width*rand();
  const length=66+Math.floor(161*rand());
  const bend=29*(rand()-.5),drift=52*(rand()-.5);
  const tilt=156*(rand()-.5),light=80*(rand()-.5);
  const count=3+Math.floor(13*rand());
  for(let k=0;k<count;k++){
   const shift=Math.floor(length*.24*rand()),span=Math.floor((length-shift)*(.48+.52*rand()));
   const x0=origin+count*(rand()-.5);
   const spread=15*(rand()-.5),curl=10*(rand()-.5);
   const shine=128+light+174*(rand()-.5);
   const angle=128+tilt+105*(rand()-.5);
   for(let j=1;j<span;j++){
    const u=j/span,t=(shift+j)/length;
    const rise=4*u*(1-u),tip=rise*(1.16-.37*u);
    const x=x0+t*drift+4*t*(1-t)*bend+u*spread+rise*curl;
    const col=Math.floor(x),f=x-col,row=(start+shift+j)%height;
    // Wrap both neighbours even for the left edge of an overhanging lock.
    const a=2*(row*width+(col+width)%width);
    const b=2*(row*width+(col+1+width)%width);
    const turn=angle+108*(.5-u);
    cover(a,tip*(1-f),shine,turn);
    cover(b,tip*f,shine,turn);
   }
  }
 }
 const map=new DataTexture(new Uint8Array(data.buffer),width,height,RGFormat);
 map.name='pilot-locks';
 map.wrapS=map.wrapT=RepeatWrapping;
 map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return locks=map;
}

// A band of short, uneven growth. Sample from the bare tips towards
// the dense roots, wrapping only around the head. One channel carries
// coverage, the other carries the signed tone of the uppermost fibres.
let taper;
export function taperMap(){
 if(taper)return taper;
 const width=512,height=256;
 const pixels=new Uint8ClampedArray(width*height*2);
 for(let i=1;i<pixels.length;i+=2)pixels[i]=128;
 let seed=87371;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function cover(x,y,w,shade){
  const k=2*(y*width+(x+width)%width);
  pixels[k]+=(255-pixels[k])*w;
  pixels[k+1]+=(shade-pixels[k+1])*w;
 }
 // Neighbours share the main bend but separate at the tips.
 for(let n=0;n<390;n++){
  const x0=rand()*width,dy=rand()**1.31*135;
  const start=31+dy+10*rand();
  const length=23+67*rand(),lean=(rand()-.5)*17;
  const bend=5*(rand()-.5),tone=58*(rand()-.5);
  const count=3+Math.floor(rand()*10);
  for(let k=0;k<count;k++){
   const x=x0+13*(rand()-.5),y=Math.floor(start+24*(rand()-.5));
   const span=Math.min(height-1-y,Math.floor(length*(.58+.57*rand())));
   const shift=lean+11*(rand()-.5),curl=bend+3*(rand()-.5);
   const shade=128+tone+193*(rand()-.5);
   const strength=.63+.37*rand();
   for(let j=1;j<span;j++){
    const u=j/span,h=4*u*(1-u),w=strength*h*(1.22-.52*u);
    const p=x+shift*u+h*curl,left=Math.floor(p),t=p-left;
    cover(left,y+j,w*(1-t),shade);
    cover(left+1,y+j,w*t,shade);
   }
  }
 }
 taper=new DataTexture(new Uint8Array(pixels.buffer),width,height,RGFormat);
 taper.name='pilot-taper';
 taper.wrapS=RepeatWrapping;
 taper.magFilter=LinearFilter;taper.minFilter=LinearMipmapLinearFilter;
 taper.generateMipmaps=true;taper.needsUpdate=true;
 return taper;
}

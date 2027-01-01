// Run node tools/bake_groom.mjs to update the shared strand map.
import {writeFileSync} from 'node:fs';
import {MathUtils} from 'three';

const {sin,cos,abs,exp}=Math;
const {smoothstep:step}=MathUtils;
const spot=t=>exp(-t*t);

// A common groom unwrapped in millimetres around the lower face. The free
// space above the moustache holds the two eyebrows. Interpolate coverage
// and premultiplied brightness so a thin hair stays thin at every mip.
const width=1024,height=512,scale=4;
function grow(){
 const pixels=new Uint8Array(width*height*2);
 let seed=18237;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const signed=()=>rand()*2-1;
 function dab(i,opacity,tone){
  const keep=1-opacity;
  pixels[i]=Math.round(pixels[i]*keep+255*opacity);
  pixels[i+1]=Math.round(pixels[i+1]*keep+opacity*tone);
 }
 // Trace along the main axis of each strand, distributing the coverage
 // over the two neighbouring texels. A curved taper ends at a fine point.
 function stroke(x,y,dx,dy,curve,strength){
  x=(128+x)*scale-.5;y=(16+y)*scale-.5;
  dx*=scale;dy*=scale;
  const vertical=abs(dy)>abs(dx);
  const a=vertical?dy:dx,b=vertical?dx:dy;
  const start=vertical?y:x,side=vertical?x:y;
  const sign=Math.sign(a),across=vertical?2:width*2;
  const tone=42+145*rand()**1.72;
  const base=(.64+.35*rand())*strength;
  for(let k=Math.round(start);;k+=sign){
   const t=(k-start)/a;
   if(t>1)break;
   if(t<0)continue;
   const s=side+t*b+curve*scale*4*t*(1-t);
   const whole=Math.floor(s),f=s-whole;
   const idx=2*(vertical?k*width+whole:whole*width+k);
   const alpha=base*(1-.86*t*t*t);
   const light=tone*(.72+.35*t+.28*sin(3.14*t));
   dab(idx,alpha*(1-f),light);dab(idx+across,alpha*f,light);
  }
 }
 for(const s of [-1,1]){
  // Sideburn, cheek and chin. Leave the skin beside the lower lip
  // exposed. Hairs get longer and point down as they approach the chin.
  for(let i=0;i<42300;i++){
   const u=rand()*118,y=rand()*112-7;
   const tip=23-3*spot((u-13)/6)+17*step(u,11,32)+.28*Math.max(0,u-29)
    +10*step(u,49,89)+39*step(u,79,103)+1.4*sin(u*.119+s);
   const base=-9+.065*u+8*step(u,53,88)+33*step(u,84,117);
   const jaw=1-step(y,tip-14,tip+5);
   const chin=1-step(u,14,42);
   const lip=spot(u/6.4)*step(y,10,19)*(1-step(y,24,29));
   const link=spot((u-23)/4.3)*step(y,20,28)*(1-step(y,38,44));
   const trim=step(y,34,72)*(1-step(y,71,102));
   const density=Math.max(jaw,lip,.84*link)*step(y,base-5,base+7)
    *(1-step(u,101-4*trim,117-2*trim))*(1-step(y,99,106));
   const patch=.17*sin(.27*u+.19*y+s)+.12*sin(.43*u-.23*y+1.6*s);
   if(rand()>density*(.81+patch))continue;
   // Shorter, thinner ends over the upper cheek. Adjacent hairs curl
   // together, following the lower jaw towards the point of the chin.
   const side=step(u,70,100),edge=step(y,tip-12,tip+3);
   // Finish the taper before the first texel of the atlas.
   const length=Math.min(y+15.35,(2.65+2.85*chin+rand()*3.9)*(1-.52*Math.max(lip,link))*(1-.45*edge));
   const angle=.26*sin(.078*u)+.27*side+.35*signed()+.34*sin(.149*y+u*.146)
    +.43*step(u,14,47)*(1-step(y,16,45))-.3*link;
   const curl=.65*signed()+.31*sin(.32*u+.24*y);
   stroke(s*u,y,-s*angle*length,-length,s*curl,(.88+.09*chin)*(1-.25*edge));
  }
  // Fine, sparse growth on the upper cheeks and around the jaw.
  for(let i=0;i<1530;i++){
   const u=27+87*rand(),y=rand()*88+13;
   const limit=40+.31*(u-27)+7*step(u,48,86)+29*step(u,82,104);
   if(y>limit+signed()*6||y<17*step(u,78,112)+14)continue;
   const length=1.1+2.35*rand();
   stroke(s*u,y,-s*(.22+.42*signed())*length,-length,.35*signed(),.29+.27*rand());
  }
  // Start below each nostril and sweep outwards, clear of the upper lip.
  for(let i=0;i<712;i++){
   const x=.066+rand()*21.6;
   const arch=51.1-5.8*step(x,6,23)+1.4*sin(x*.39);
   const y=arch+1.35*signed()-3.4*rand();
   const span=1.62+4.1*rand()+1.41*sin(x*.13);
   if(rand()<.53*(1-step(x,0,2.1))||rand()<step(x,13,22))continue;
   const end=Math.max(42.2-5.7*step(x,10,22),y-span);
   stroke(x*s,y,s*span*(.37+.53*rand()),end-y,.37*signed()+s*.3,.79);
  }
  for(let i=0;i<34;i++){
   const x=1.6*rand();
   stroke(s*x,47.6+1.6*signed(),s*(x+.48),-1.6-2.7*rand(),.22*signed(),.58);
  }
  // Keep the original brows independent of how many beard hairs grew.
  seed=s<0?4128385850:958272381;
  // Brow roots grow upwards at the bridge and lean towards the temple.
  for(let i=0;i<560;i++){
   const x=10+rand()*38,t=(x-10)/38;
   const half=1.79*(1-step(t,.32,1))+.9;
   if(rand()>.16+.84*step(x,9,16)*(1-step(x,37,51)))continue;
   const y=91+half*signed()-1.32+.41*signed();
   const span=2.4+rand()*1.75;
   stroke(s*x,y,s*span*(.18+1.16*t+.34*rand()),span*(1.04-1.07*t+.29*signed()),.4*signed(),.82);
  }
 }
 return pixels;
}

// Five bits for fractional coverage and three for the hair tone. This
// is a build step, the game never has to trace the individual strands.
const data=grow();
const packed=new Uint8Array(width*height);
for(let i=0;i<packed.length;i++){
 const a=data[2*i],tone=a?Math.round(data[2*i+1]*7/a):0;
 packed[i]=Math.round(a*31/255)*8+tone;
}
// Omit empty regions in eight-pixel spans. A high bit marks literal
// data. The lower seven bits count spans minus one.
const bytes=[];
for(let i=0;i<packed.length;){
 const empty=packed.subarray(i,i+8).every(v=>v<8);
 let end=i+8;
 while(end<packed.length&&end-i<1024&&packed.subarray(end,end+8).every(v=>v<8)===empty)end+=8;
 bytes.push((empty?0:128)+(end-i)/8-1);
 if(!empty)bytes.push(...packed.subarray(i,end));
 i=end;
}
const block=Buffer.from(bytes).toString('base64');
writeFileSync(new URL('../driver-groom-data.js',import.meta.url),
 "// Generated by tools/bake_groom.mjs.\nexport default '"+block+"';\n");

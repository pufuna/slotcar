import * as T from 'three';
import {distantPart,driverRanges} from './driver-distance.js';
import {portrait} from './portrait-model.js';
import {fitLenses} from './driver-glasses.js';
import {fitFlyaways} from './driver-flyaways.js';
import {weightTail} from './driver-tail.js';
import {driverStyle} from './driver-style.js';
import {footing} from './driver-stance.js';
import {runningGear,bindCloth} from './driver-trousers.js';
import {bindWrist} from './trigger-hand.js';
import {armSkin,wristwear} from './driver-arm.js';
import {shirt} from './race-shirt.js';
import {leads,cable} from './pilot-model.js';
import {controller,driverMaterial} from './hand-controller.js';

// One draw per official. Cross-sections are measured in millimetres in
// the local frame of each joint. +Z is forward, +Y up. No external rigs,
// downloads, shadow-map refreshes or overlapping decals on the clothes.
const uniforms=[0x263951,0x465367,0x263f52,0x34455d];
const skin=[0xcca084,0xb7866c,0xdbae90,0xc99070];
const hair=[0x362c29,0x29251f,0x64554c,0x543a29];
export const statures=[1,.971,1.023,.993,1.038,.982,1.012,.962];
export const floor=-.76;
export const shoulders=.19,upper=.315,lower=.268,thigh=.432,shin=.418;

// Each append writes a pair of triangles. Actors are assembled synchronously.
// Reuse typed scratch space for the whole field. Each finished geometry
// receives its own tightly sized attributes.
class ActorFaces{
 constructor(size){
  this.data=new Uint32Array(size);
  this.length=0;
 }
 push(a,b,c,d,e,f){
  const i=this.length;
  if(i+6>this.data.length){
   const next=new Uint32Array(this.data.length*2);
   next.set(this.data);this.data=next;
  }
  const arr=this.data;
  arr[i]=a;arr[i+1]=b;arr[i+2]=c;arr[i+3]=d;arr[i+4]=e;arr[i+5]=f;
  this.length=i+6;
 }
 view(){return this.data.subarray(0,this.length)}
}
let scratch;
function actorBuffers(size,old){
 const alloc=(Type,n,src)=>{
  const array=new Type(size*n);
  if(src)array.set(src);
  return array;
 };
 return {
  triangles:old?.triangles??new ActorFaces(81920),reduced:old?.reduced??new ActorFaces(40000),
  size,points:alloc(Float32Array,3,old?.points),inks:alloc(Float32Array,3,old?.inks),
  surfaces:alloc(Float32Array,3,old?.surfaces),nails:alloc(Uint8Array,4,old?.nails),indices:alloc(Uint16Array,4,old?.indices),
  weights:alloc(Float32Array,4,old?.weights)
 };
}
export function steward(index,driver=false,outfit){
 return person(index,driver,false,outfit);
}

// The photograph ends above the wrists. Skip the lower body, controller,
// hands and leads instead of hiding their triangles behind the podium.
export function prizeWinner(index,outfit){
 return person(index,true,true,outfit);
}

// The profile turntable has no track sockets to carry the cable ends.
export function fitting(outfit,index=0){
 return person(index,true,false,outfit,true);
}

function person(index,driver,photo,outfit,unplugged=false){
 scratch??=actorBuffers(16384);
 const {triangles,reduced}=scratch;
 triangles.length=reduced.length=0;
 const bones=[],joints={},slots={};
 let finish=[.87,0,0],size=0,previous;
 const count=()=>size;
 const shade=new T.Color(),v=new T.Vector3();
 let joint;
 function attach(key){
  const bone=joints[key]=new T.Bone();
  bone.name=key;joint=bones.length;slots[key]=joint;bones.push(bone);
 }
 function vertex(x,y,z,col,k,blend=0,other){
  if(size===scratch.size)scratch=actorBuffers(size*2,scratch);
  const {points,inks,surfaces,indices,weights}=scratch,p=size*3,b=size*4;
  points[p]=.001*x;points[p+1]=.001*y;points[p+2]=.001*z;
  if(col!==previous){shade.setHex(col);previous=col}
  inks[p]=shade.r*k;inks[p+1]=shade.g*k;inks[p+2]=shade.b*k;
  if(driver){
   surfaces[p]=finish[0];surfaces[p+1]=finish[1];surfaces[p+2]=finish[2];
   const coords=finish[4];
   scratch.nails[b]=finish[3]??0;
   scratch.nails[b+1]=coords?.[0]??0;scratch.nails[b+2]=coords?.[1]??0;scratch.nails[b+3]=coords?.[2]??0;
  }
  // Only two bones influence a vertex. The unused components stay zero.
  indices[b]=joint;indices[b+1]=other?slots[other]:0;
  weights[b]=1-blend;weights[b+1]=blend;
  size++;
 }
 // Heights, lateral and fore/aft radii, forward and lateral offsets,
 // ambient occlusion. Adjacent bands share normals across the back seam.
 function loft(col,rings,n=12,fit,nearOnly=false){
  const base=size;
  for(let j=0;j<rings.length;j++){
   const [y,w,d,z=0,x=0,k=1,tint=col]=rings[j];
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,u=Math.sin(a),f=Math.cos(a);
    v.set(x+w*u,y,z+d*f);
    const tone=fit?.(v,a,j);
    if(Array.isArray(tone))vertex(v.x,v.y,v.z,tone[0],tone[1]);
    else vertex(v.x,v.y,v.z,tint,k*(1+.028*Math.cos(3*a+.63*j)));
    if(j){
     const b=base+j*n+i,r=base+j*n+(i+1)%n;
     triangles.push(b-n,r-n,b,b,r-n,r);
    }
   }
  }
  if(driver&&!photo&&!nearOnly)distantPart(reduced,bones[joint].name,base,rings,n,finish[2]);
  const last=base+(rings.length-1)*n;
  for(let i=2;i<n;i++)triangles.push(base,base+i,base+i-1,last,last+i-1,last+i);
 }
 function oval(col,x,y,z,w,h,d,n=10){
  loft(col,[-.99,-.71,0,.71,.99].map(t=>{
   const r=Math.sqrt(1-t*t);
   return [y+h*t,w*r,d*r,z,x,.91+.11*t];
  }),n);
 }
 function patch(col,origin,width,height,slant=0,tilt=0){
  const [x,y,z]=origin,b=size;
  for(const a of [-1,1])for(const t of [-1,1])
   vertex(x+t*width/2+a*slant,y+a*height/2,z+a*tilt,col,1);
  triangles.push(b,b+1,b+2,b+2,b+1,b+3);
  if(driver)reduced.push(b,b+1,b+2,b+2,b+1,b+3);
 }
 const dark=0x182233,shoe=0x161e2a;
 const tools=driver?{flyaways:[],attach,loft,oval,patch,tube:cable(count,triangles,vertex,reduced),vertex,triangles,reduced,
  count,positions:()=>scratch.points,pigments:()=>scratch.inks,finish:(rough=.87,metal=0,light=0,nail=0,coords)=>{finish=[rough,metal,light,nail,coords]}}:null;
 const style=driver?(outfit??driverStyle(index)):null;
 const {accent,jersey,face,hair:beard}=style??{
  accent:index%3===1?0xe59435:0xd14632,jersey:uniforms[index%4],face:skin[index%4],hair:hair[index%4]
 };
 const silver=0xd5dfe2;
 const pants=index%2?0x253142:0x303843,glove=0x252c35;
 const wrinkle=(p,a,j)=>{
  const q=2*Math.sin(11*a+j*.88)+2*Math.cos(7*a-j*.35);
  p.z+=q*Math.cos(a);p.x+=q*Math.sin(a);
 };
 if(driver&&!photo)runningGear(tools,outfit?0:index);
 if(!driver){
  attach('pelvis');
  loft(pants,[[-89,109,66,-9,0,.65],[-39,158,103,-13],[-8,163,113,-9],[72,148,104,0,0,.72]],16);
  for(const side of [-1,1]){
   attach('shoe'+side);
   loft(shoe,[[0,48,123,49,0,.46,0x969ca4],[7,54,128,49,0,1,0xa3a8ae],[18,56,129,50,0,1,0xc8cbcb],[23,55,126,50,0,.9,shoe],
    [39,53,124,48],[54,50,110,38],[72,49,78,8],[97,49,54,0],[104,40,43,0,0,.45]],14);
   for(let i=0;i<4;i++)oval(0x6c7582,0,75-i*5,74+i*14,27,3,5,6);
   attach('leg'+side);
   loft(pants,[[-451,55,54,-2],[-432,66,66,0],[-406,67,73,0],[-373,73,72,-2],
    [-253,79,88,-2],[-157,82,94,-12],[-75,81,101,-7],[-23,80,99,1],[35,65,79,-10,0,.65]],12,wrinkle);
   attach('calf'+side);
   loft(pants,[[-441,56,58,0,0,.62],[-435,64,64,4],[-424,65,65,5],[-416,59,62,-1,0,.78],
    [-390,61,62,1],[-364,57,61,-2],[-240,62,73,-12],[-171,67,79,-14],[-64,62,68],
    [-38,67,71],[-27,66,71,0,0,.87],[0,69,69],[26,61,58]],12,wrinkle);
  }
 }
 attach('torso');
 if(driver)shirt(tools,outfit?0:index,style,photo);
 else{
  const width=1+(index%3-1)*.047;
  loft(jersey,[[-2,150,104,0,0,.73],[6,173,127,0,0,.89],[24,175,128],[34,172,125,2,0,.88],
   [89,163,122,0,0,1],[101,167,124,0,0,.89],[126,162,120,4],[206,156,118,7],
   [277,169,122,5],[329,187,129,2],[388,201,132,2],[423,207,128,-2],[463,214,112,-8],
   [490,207,95,-10],[521,181,75,-15],[552,81,65,-12,0,.73]],24,(p,a,j)=>{
    p.x*=width;wrinkle(p,a,j);
   });
  loft(accent,[[322,191*width,134,3],[329,194*width,136,2],[356,200*width,136,1],[362,201*width,135,1,0,1,silver]],24);
  loft(face,[[518,67,66,-7,0,.6],[578,62,60,3,0,.8],[625,59,53,14]],12);
  loft(dark,[[518,94,88,-6],[549,85,76,-10],[564,77,72,-8]],16);
  patch(dark,[0,463,107],14,116,0,-26);
  for(let i=0;i<3;i++)patch(silver,[68+i*13,407,130],8,24,5,-1);
  for(const s of [-1,1]){
   patch(0x171e2b,[s*20,377,137],10,112,s*10,-4);
   patch(0x171e2b,[s*42,482,106],10,98,s*12,-27);
  }
  patch(0x101a28,[0,303,142],72,98);
  patch(silver,[0,300,143],64,81);
  patch(accent,[0,331,144],64,18);
  patch(dark,[-13,297,144],23,29);
  for(let y=0;y<3;y++)patch(0x607080,[14,308-y*9,144],20,3);
 }
 if(driver&&style.cut==='tied'){
  attach('tail');attach('tailCentre');attach('tailShort');attach('tailLong');
 }
 if(driver)attach('neck');
 const firstHead=count();
 attach('head');
 if(driver)portrait(tools,outfit?0:index,style,photo);
 else{
  // Sculpt cheeks, sockets, nose bridge, jaw and a recessed hairline.
  const jaw=index%2?1:.91;
  loft(face,[[0,25,21,60,0,.63],[8,45*jaw,49,37,0,.82],[28,62*jaw,72,15,0,.85],
   [54,71,88,-2,0,.95],[75,77,92,-7],[93,78,93,-10],[109,77,92,-12,0,.85],
   [123,78,94,-9,0,.84],[144,79,92,-11,0,.78],[175,73,81,-12,0,.7],[201,45,51,-9]],28,(p,a,j)=>{
    if(Math.cos(a)<=0)return;
    const x=Math.abs(p.x);
    if(j===5||j===4)p.z+=8*Math.exp(-((x-37)**2)/300);
    if(j===6)p.z-=7*Math.exp(-((x-30)**2)/240);
    if(j===7)p.z+=5*Math.exp(-((x-30)**2)/250);
   });
  loft(face,[[63,6,6,86,0,.61],[69,15,12,89,0,.84],[75,13,14,93],[88,9,12,85],[112,6,8,80]],10);
  for(const s of [-1,1]){
   oval(face,75*s,82,-6,13,30,17);
   oval(0x9b604d,82*s,84,-4,6,17,10);
   oval(beard,72*s,115,-21,10,34,34);
   oval(beard,31*s,119,81,21,4.6,6);
   oval(0x6d493b,31*s,103,78,15,4,5);
   oval(0xc3ab96,31*s,102,79,12,2.8,5.2);
   oval(0x211b1a,30*s,102,83,3.7,3.8,2,8);
   oval(0x7c4a3c,8*s,68,97,3.1,2,3,6);
  }
  oval(0x8e5348,0,39,85,24,3.1,4.5);
  oval(0x633c32,0,41,87,23,1.6,3);
  oval(beard,0,113,-55,78,67,54,14);
  if(index%4===1||index%4===2){
   loft(beard,[[-6,32,24,60,0,.74],[6,55*jaw,52,38],[25,65*jaw,75,14],[32,67*jaw,74,12]],20);
   oval(beard,0,51,86,23,4,3);
  }
  // Six panel cap with a curved, stitched bill.
  loft(dark,[[125,82,101,-17,0,.72],[131,85,103,-15],[152,86,101,-13],
   [188,79,89,-14],[209,57,69,-13],[221,28,35,-12],[225,4,4,-12]],18,(p,a)=>{p.y+=9*Math.cos(a)});
  oval(jersey,0,224,-12,7,4,7);
  loft(dark,[[133,79,58,92,0,.68],[136,84,64,92,0,1,accent],[141,84,64,92],[143,80,59,91,0,1,jersey]],20,
   (p,a)=>{p.y-=17*Math.sin(a)**2+4*Math.cos(a)});
  for(let i=-1;i<2;i++)patch(silver,[11*i,169,88],7,18,4,-2);
 }
 for(const side of [-1,1]){
  attach('arm'+side);
  if(!driver)loft(face,[[-348,23,25],[-337,38,36],[-320,44,42],[-296,47,49],[-235,51,55,5],[-130,55,60,3,0,.68]]);
  if(!driver)loft(jersey,[[-215,68,69,1,0,.72],[-211,70,71],[-196,71,72,1,0,1,accent],
   [-184,71,74,1,0,1,accent],[-181,71,75],[-135,70,75],[-98,74,78],
   [-37,77,80],[6,73,76],[40,55,63],[57,27,32]],14,wrinkle);
  if(driver)attach('elbow'+side);
  attach('fore'+side);
  if(driver){
   const forearm=armSkin(tools,side,face,photo);
   if(photo)continue;
   wristwear(tools,side,accent);
   attach('wrist'+side);
   attach('hand'+side);
   controller(tools,side,face,accent,forearm);
   continue;
  }
  loft(face,[[-279,29,26],[-250,30,29],[-209,31,30],[-141,39,34,2],[-91,47,42,5],[-45,45,43,3],
   [-16,42,41],[6,43,40],[27,33,31]]);
  loft(glove,[[-287,21,22],[-277,29,28],[-267,32,31],[-249,33,32],[-241,33,32,0,0,1,accent],[-237,32,32]]);
  attach('hand'+side);
  oval(glove,0,0,-3,43,19,58,14);
  oval(glove,0,0,-43,32,23,30);
  oval(0x343d48,0,11,3,36,10,42);
  oval(accent,0,20,-11,18,1.2,4);
  attach('fingers'+side);
  for(let j=0;j<4;j++){
   const x=(j-1.5)*18*side,l=[58,63,59,49][j];
   loft(glove,[[-l,6,6,-1,x],[-l+6,8.6,8,4,x],[-l+23,9.1,9,11,x],[-9,9.6,10,9,x],
    [2,10,14,2,x],[9,8,9,-3,x]],8);
  }
  attach('thumb'+side);
  loft(glove,[[-57,7,7,-1,0],[-51,11,10,-6,side*2],[-25,12,13,-9,side*7],[-4,13,16,-5,side*6],[7,13,12,2]],9);
 }
 if(unplugged)attach('strainRelief');
 else if(driver&&!photo)leads(tools,statures[index%8],-floor,index);
 const geometry=new T.BufferGeometry();
 const attribute=(name,src,n)=>geometry.setAttribute(name,new T.BufferAttribute(src.slice(0,n*size),n));
 attribute('position',scratch.points,3);
 attribute('color',scratch.inks,3);
 attribute('skinIndex',scratch.indices,4);
 attribute('skinWeight',scratch.weights,4);
 let nearCount;
 if(driver&&!photo){
  nearCount=driverRanges(geometry,triangles.view(),reduced.view());
 }
 else{geometry.setIndex(new T.Uint16BufferAttribute(triangles.view(),1));geometry.computeVertexNormals()}
 if(driver){
  attribute('finish',scratch.surfaces,3);
  attribute('nail',scratch.nails,4);
  if(joints.tail)weightTail(geometry,slots);
  // A zero-weight eye reference gives head vertices the current blink
  // amount without adding a uniform or moving the skull with the iris.
  for(let i=0;i<size;i++)if((scratch.surfaces[i*3+2]===-6||scratch.surfaces[i*3+2]===-8)&&!scratch.weights[i*4+1])
   geometry.attributes.skinIndex.setY(i,slots.eyes);
 }
 const material=driver?driverMaterial(style,firstHead,outfit?0:index):new T.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:0});
 const mesh=new T.SkinnedMesh(geometry,material);
 mesh.add(...bones);mesh.bind(new T.Skeleton(bones));
 if(driver){
  if(!photo)bindCloth(joints,thigh,shin);
  // The head is independently animated. Anchor the lower neck to the
  // jersey after binding so its local origin stays under the jaw.
  for(const s of [-1,1]){
   if(!photo)bindWrist(joints,s,lower);
   const elbow=joints['elbow'+s];
   joints['arm'+s].add(elbow);elbow.position.y=-upper;
   const sleeve=joints['sleeve'+s];
   joints['arm'+s].add(sleeve);
   // Sleeve vertices have the same rest coordinates as the chest.
   sleeve.position.set(-s*(photo?.173:.17),photo?-.462:-.47,photo?0:-.005);
  }
  joints.torso.add(joints.neck);
  joints.neck.position.set(0,.57,.012);
 }
 mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.97,.34),1.36);
 mesh.name=driver?'track-pilot':'track-marshal';mesh.receiveShadow=true;
 const lenses=style?.glasses?fitLenses(joints.head,geometry,photo):null;
 const strands=tools?.flyaways.length?fitFlyaways(mesh,tools.flyaways,slots):null;
 return {mesh,joints,nearCount,lenses,strands};
}

// Soft floor contact stays fixed because the feet never move from the post.
// A second, short-lived patch follows the hand across the lane.
function shadePatch(lobes,steps=24){
 const pos=[],color=[],indices=[];
 for(const [x,z,w,d,a,tilt] of lobes){
  for(const [r,k] of [[0,1],[.48,.78],[.8,.29],[1,0]]){
   for(let i=0;i<steps;i++){
    const angle=i*2*Math.PI/steps;
    const u=w*r*Math.cos(angle),v=d*r*Math.sin(angle);
    pos.push(x+u*Math.cos(tilt)+v*Math.sin(tilt),0,z-u*Math.sin(tilt)+v*Math.cos(tilt));
    color.push(.01,.008,.016,a*k);
    if(r){
     const b=pos.length/3-1,c=i===steps-1?b-steps+1:b+1;
     indices.push(b-steps,c-steps,b,b,c-steps,c);
    }
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(color,4));g.setIndex(indices);
 return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
}
export function contacts(index,driver=false){
 const feet=[[0,-.06,.39,.34,.23,0]];
 for(const side of [-1,1]){
  if(driver){
   // A narrow patch under the heel and another under the ball leave
   // some light beneath the arch. The wider penumbra follows the toe.
   const {x,z,yaw}=footing(index).feet[side];
   const u=Math.sin(yaw),v=Math.cos(yaw);
   for(const [d,w,h,a] of [[.056,.107,.196,.38],[-.026,.067,.083,.81],[.119,.081,.099,.79]])
    feet.push([x+d*u,z+d*v,w,h,a,-yaw]);
   continue;
  }
  const x=side*(.155+.013*(index%3)),z=side*(index%2?.075:-.06);
  feet.push([x,z,.097,.184,.54,.17*side],[x,z,.064,.14,.66,.17*side]);
 }
 const base=shadePatch(feet,driver?16:24);
 base.position.y=.0015;
 if(driver)return {base};
 const hand=shadePatch([[0,0,.133,.103,.47,0]]);
 hand.visible=false;
 return {base,hand};
}

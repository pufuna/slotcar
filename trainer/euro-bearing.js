import {juniorPost} from './fr4.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Local dimensions in mm. The seating face is z = 0, +Z towards the
// wheel. Raceways, cage pitch, flange and edge radii are visual estimates.
// GRW gives full envelope dimensions. For Koford the widths, flange,
// M235 OD and ball count are visual estimates. Scale the section by the
// radial space between ID and OD, never stretch a ball into an ellipsoid.
function section({od,bore}){
 const k=(od-bore)/3,pitch=(od+bore)/4;
 return {k,pitch,ball:.43*k,at:r=>pitch+k*(r-1.75)};
}
const turn=(points,n)=>new T.LatheGeometry(points.concat([points[0]]).map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2);
export function bearingParts(spec,detail=false){
 const {length:w,lip,od,bore,balls,shield}=spec;
 const {k,pitch,ball,at}=section(spec);
 const n=detail?96:spec.knownBalls?64:32,r=od/2,b=bore/2+.012,h=w/2,t=lip-h;
 const pieces=[];
 const add=(name,g,finish,z=0)=>pieces.push({name,g,finish,z:z+t});
 const race=side=>Array.from({length:13},(_,i)=>{
  const a=side*(i-6)*.115;
  return [pitch+side*(ball+.018*k)*Math.cos(a),(ball+.018*k)*Math.sin(a)];
 });
 add('outer',turn([[r-.05,-h],[r,-h+.06],[r,h-lip],[r+.38*k,h-lip],[r+.44*k,h-lip+.05],
  [r+.44*k,h-.06],[r+.37*k,h],[at(2.19),h],[at(2.13),h-.04],[at(2.13),h-.125],[at(2.07),h-.16],
  ...race(1).reverse(),[at(2.07),-h+.16],[at(2.13),-h+.125],[at(2.13),-h+.04],[at(2.19),-h]],n),'steel');
 add('inner',turn([[at(1.31),-h],[at(1.37),-h+.07],[at(1.37),-h+.2],...race(-1).reverse(),
  [at(1.37),h-.2],[at(1.37),h-.07],[at(1.31),h],[b+.065,h],[b,h-.065],[b,-h+.065],[b+.065,-h]],n),'steel');
 if(shield){
  for(const s of [-1,1]){
   const plate=turn([[at(1.415),-.025],[at(1.49),-.025],[at(1.52),.012],[at(1.99),.012],
    [at(2.02),-.015],[at(2.105),-.015],[at(2.105),.065],[at(1.415),.065]],n);
   if(s<0)plate.rotateX(Math.PI);
   add(s>0?'front-shield':'rear-shield',plate,'cover',s*(h-.135));
  }
 }
 if(detail||!shield){
  const spheres=[],web=[];
  for(let i=0;i<balls;i++){
   const a=2*Math.PI*i/balls;
   spheres.push(new T.SphereGeometry(ball,detail?28:12,detail?18:8)
    .translate(pitch,0,0).rotateZ(a));
   // Keep both sides of the retainer between the inner and outer
   // race shoulders. The tabs only span the space between pockets.
   web.push(new T.BoxGeometry(.18*k,.51*k,.76*k).translate(pitch,0,0).rotateZ(a+Math.PI/balls));
   for(const s of [-1,1]){
    const pocket=new T.TorusGeometry(.278*k,.029*k,detail?8:5,detail?32:12);
    const arc=new T.TorusGeometry(pitch,.032*k,detail?8:5,detail?12:5,2*Math.PI/balls-2*.166*k*1.75/pitch);
    web.push(pocket.translate(pitch,0,s*.37*k).rotateZ(a),arc.translate(0,0,s*.37*k).rotateZ(a+.166*k*1.75/pitch));
   }
  }
  add('balls',mergeGeometries(spheres),'chrome');
  add('cage',mergeGeometries(web),'brass');
 }
 return pieces;
}

// Fit into both cheeks of the chassis without inheriting the non-uniform
// scale of the 1/32 shell. Keep fixed rings in the normal hardware batches.
export function fitRearBearings({frame,car,rear,spec,add,steel,titanium,metal,id}){
 const scale=car.scale.clone().multiplyScalar(1000);
 const {pitch,ball}=section(spec);
 // Centre of the post plus half its stock and the outer bevel.
 const seat=id==='junior24'?juniorPost.seat:id==='f132'?14.12+.44+.045:id==='g7'?14+1.19/2+.022:14.7*scale.z+.42;
 const rotors=[];
 for(const s of [-1,1]){
  for(const {name,g,z,finish} of bearingParts(spec)){
   if(s<0)g.rotateY(Math.PI);
   g.translate(0,0,s*(seat+z));
   if(name==='balls'||name==='cage'){
    const c=new T.Color(name==='balls'?0xe5e6e8:0xc59746);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));rotors.push(g);
   }else add(finish==='cover'?titanium:steel,g.scale(1/scale.x,1/scale.y,1/scale.z),rear.x,rear.y,0);
  }
 }
 if(!rotors.length)return;
 const material=metal(0xffffff,.64,.24);material.vertexColors=true;
 const mesh=new T.Mesh(mergeGeometries(rotors),material);
 mesh.name='hardware';mesh.userData.frameCount=mesh.geometry.index.count;
 mesh.userData.rearCages=true;
 mesh.position.set(rear.x,rear.y,0);
 mesh.scale.set(1/scale.x,1/scale.y,1/scale.z);
 frame.add(mesh);
 // Fixed outer ring, rolling without slip. The two cages orbit about
 // the axle, slower than the clamped rims. This is a visual ratio only.
 mesh.userData.orbit=(pitch-ball)/(2*pitch);
 return mesh;
}

// Lay the flanges either way up. In the exploded view the two covers
// sit at opposite ends of the row, the rolling elements stay in the cage.
export function bearingDisplay(spec,apart){
 const group=new T.Group(),owned=new Set();
 const finish={steel:[0xb2bac6,.72,.29],cover:[0x6f7681,.62,.38],brass:[0xc29348,.6,.29],chrome:[0xf4f7ff,.85,.18]};
 const materials={};
 for(const [key,[color,metalness,roughness]] of Object.entries(finish)){
  materials[key]=new T.MeshStandardMaterial({color,metalness,roughness});
 }
 const layout=spec.shield?{'rear-shield':-10.7,outer:-5.2,balls:.65,cage:.65,inner:5.1,'front-shield':9.25}:
  {outer:-5.25,balls:1,cage:1,inner:5.9};
 const {k,at}=section(spec);
 const parts=bearingParts(spec,true);
 const base={};
 for(const {name,g} of parts){
  owned.add(g);g.computeBoundingBox();
  const x=layout[name];
  base[x]=Math.max(base[x]??0,-g.boundingBox.min.z);
 }
 const shadows=new Map();
 for(const side of apart?[1]:[-1,1]){
  for(const {name,g,finish,z} of parts){
   const m=new T.Mesh(g,materials[finish]);
   m.name=name;m.castShadow=m.receiveShadow=true;
   const x=apart?layout[name]:side*3.67;
   m.rotation.x=-side*Math.PI/2;
   m.position.set(x,apart?base[x]:spec.length/2+side*(z-spec.lip+spec.length/2),0);
   group.add(m);
   const outer=spec.od/2+.44*k;
   const radius=apart?({outer,inner:at(1.37),balls:at(2.2),cage:at(2.2)}[name]??at(2.1)):outer;
   const hole=apart?at({outer:2.07,cage:1.28,balls:1.28,inner:1}[name]??1.415):spec.bore/2;
   shadows.set(x,{radius,hole});
  }
 }
 const shade=new T.MeshBasicMaterial({color:0x201c18,transparent:true,opacity:.45,vertexColors:true,depthWrite:false});
 for(const [x,{radius:r,hole}] of shadows){
  const patch=new T.RingGeometry(0,r+.78,64,32).rotateX(-Math.PI/2);
  const pos=patch.attributes.position,rgb=[];
  for(let i=0;i<pos.count;i++){
   const d=Math.hypot(pos.getX(i),pos.getZ(i));
   const edge=1-T.MathUtils.smoothstep(d,r-.27,r+.78);
   const cavity=.35+.65*T.MathUtils.smoothstep(d,hole-.51,hole+.1);
   rgb.push(1,1,1,edge*cavity);
  }
  patch.setAttribute('color',new T.Float32BufferAttribute(rgb,4));
  const spot=new T.Mesh(patch,shade);
  spot.position.set(x+.05,.008,.08);group.add(spot);owned.add(patch);
 }
 return {group,floor:0,dispose(){
  for(const g of owned)g.dispose();
  for(const m of Object.values(materials))m.dispose();
  shade.dispose();
 }};
}

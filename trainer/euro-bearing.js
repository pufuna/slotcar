import {juniorPost} from './fr4.js';
import {metal} from './model-finish.js';
import {supportFinish,flipSupport,raceTag,shieldTag,ballTag,cageTag} from './joint-finish.js';
import {ribbonCage} from './bearing-cage.js';
import * as T from 'three';
import {registerTurns} from './shell-detail.js';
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
export function cageRatio(spec){
 const {pitch,ball}=section(spec);
 return (pitch-ball)/(2*pitch);
}
const turn=(points,n)=>new T.LatheGeometry(points.concat([points[0]]).map(([r,z])=>new T.Vector2(r,z)),n).rotateX(Math.PI/2);
export function bearingParts(spec,detail=false){
 const {length:w,lip,od,bore,balls,shield}=spec;
 const {k,pitch,ball,at}=section(spec);
 const n=detail?96:spec.knownBalls?64:32,r=od/2,b=bore/2+.012,h=w/2,t=lip-h;
 const pieces=[];
 const add=(name,g,finish,z=0)=>{
  const tag={steel:raceTag,cover:shieldTag,chrome:ballTag,brass:cageTag}[finish];
  supportFinish(g,tag,bore/2);
  pieces.push({name,g,finish,z:z+t});
 };
 // The track inside a closed bearing is occluded by both dust covers.
 const steps=detail||!shield?6:2;
 const race=side=>Array.from({length:2*steps+1},(_,i)=>{
  const a=side*(i/steps-1)*.69;
  return [pitch+side*(ball+.018*k)*Math.cos(a),(ball+.018*k)*Math.sin(a)];
 });
 add('outer',turn([[r-.05,-h],[r,-h+.06],[r,h-lip],[r+.38*k,h-lip],[r+.44*k,h-lip+.05],
  [r+.44*k,h-.06],[r+.37*k,h],[at(2.19),h],[at(2.13),h-.04],[at(2.13),h-.125],[at(2.07),h-.16],
  ...race(1).reverse(),[at(2.07),-h+.16],[at(2.13),-h+.125],[at(2.13),-h+.04],[at(2.19),-h]],n),'steel');
 add('inner',turn([[at(1.31),-h],[at(1.37),-h+.07],[at(1.37),-h+.2],...race(-1).reverse(),
  [at(1.37),h-.2],[at(1.37),h-.07],[at(1.31),h],[b+.065,h],[b,h-.065],[b,-h+.065],[b+.065,-h]],n),'steel');
 if(shield){
  for(const s of [-1,1]){
   // Folded lip and a shallow annular step on the exposed side.
   const plate=turn([[at(1.415),-.025],[at(1.49),-.025],[at(1.55),.006],[at(1.94),.006],
    [at(1.99),-.028],[at(2.105),-.028],[at(2.105),.054],[at(2.065),.07],
    [at(2.014),.066],[at(1.982),.042],[at(1.937),.078],[at(1.56),.078],
    [at(1.492),.039],[at(1.455),.048],[at(1.415),.039]],n);
   if(s<0)plate.rotateX(Math.PI);
   add(s>0?'front-shield':'rear-shield',plate,'cover',s*(h-.135));
  }
 }
 if(detail||!shield){
  const spheres=[];
  for(let i=0;i<balls;i++){
   const a=2*Math.PI*i/balls;
   spheres.push(new T.SphereGeometry(ball,detail?28:12,detail?18:8)
    .translate(pitch,0,0).rotateZ(a));
  }
  add('balls',mergeGeometries(spheres),'chrome');
  add('cage',ribbonCage({k,pitch,ball},balls,detail),'brass');
 }
 return pieces;
}

// Cancel shell stretch *before* rotating in millimetres. Object3D's
// default T R S order would stretch the ball orbit on ES-32 at 90°.
// Keep a direct mesh child so the setup block and the frame inspector
// can use the same local matrix and draw range as the moving car.
const rotation=new T.Matrix4();
class BearingRotor extends T.Mesh{
 updateMatrix(){
  if(this.scale.x===this.scale.y)return super.updateMatrix();
  this.matrix.makeScale(this.scale.x,this.scale.y,this.scale.z)
   .multiply(rotation.makeRotationFromQuaternion(this.quaternion)).setPosition(this.position);
  this.matrixWorldNeedsUpdate=true;
 }
}

export function fitRearBearings({frame,car,rear,spec,add,steel,titanium,id}){
 const scale=car.scale.clone().multiplyScalar(1000);
 // Centre of the post plus half its stock and the outer bevel.
 const seat=id==='junior24'?juniorPost.seat:id==='f132'?14.12+.44+.045:id==='g7'?14+1.19/2+.022:14.7*scale.z+.42;
 const rotors=[],rings=[];
 for(const s of [-1,1]){
  for(const {name,g,z,finish} of bearingParts(spec)){
   if(s<0)flipSupport(g);
   g.translate(0,0,s*(seat+z));
   if(name==='inner')rings.push(g);
   else if(name==='balls'||name==='cage'){
    const c=new T.Color(name==='balls'?0xe5e6e8:0xc59746);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));rotors.push(g);
   }else add(finish==='cover'?titanium:steel,g.scale(1/scale.x,1/scale.y,1/scale.z),rear.x,rear.y,0);
  }
 }
 function moving(parts,material){
  const mesh=new BearingRotor(registerTurns(mergeGeometries(parts),parts),material);
  mesh.name='hardware';mesh.userData.frameCount=mesh.geometry.index.count;
  mesh.position.set(rear.x,rear.y,0);
  mesh.scale.set(1/scale.x,1/scale.y,1/scale.z);
  frame.add(mesh);
  return mesh;
 }
 // The inner rings turn at shaft speed, but remain in the posts when
 // the shaft slides through them or is withdrawn on the setup block.
 const inner=moving(rings,steel);
 inner.userData.rearRings=true;
 let cages;
 if(rotors.length){
  const material=metal(0xffffff,.64,.24);material.vertexColors=true;
  cages=moving(rotors,material);
  cages.userData.rearCages=true;
  // No slip against a fixed outer track. Only the cage centres orbit.
  cages.userData.orbit=cageRatio(spec);
 }
 return {inner,cages};
}

// Lay the flanges either way up. In the exploded view the two covers
// sit at opposite ends of the row, the rolling elements stay in the cage.
export function bearingDisplay(spec,apart){
 const group=new T.Group(),owned=new Set();
 const finish={steel:[0xb2bac6,.72,.29],cover:[0x6f7681,.62,.38],brass:[0xc29348,.6,.29],chrome:[0xf4f7ff,.85,.18]};
 const materials={};
 for(const [key,[color,metalness,roughness]] of Object.entries(finish)){
  materials[key]=metal(color,metalness,roughness);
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
 const shadows=new Map(),moving=[];
 const ratio=cageRatio(spec);
 let cover;
 // Witness marks are only on the two demonstration bearings, never
 // on race hardware. The left bearing lies flange-down on the block.
 function witness(mesh,side,r,a,z,size){
  const g=new T.CircleGeometry(size,16);
  owned.add(g);
  // Paint is flush with the measured face. Bias the raster depth only,
  // so the dot does not increase the width on the setup block.
  materials.ink??=new T.MeshBasicMaterial({color:0xbe321d,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const dot=new T.Mesh(g,materials.ink);
  dot.position.set(r*Math.cos(a),r*Math.sin(a),side*z);
  if(side<0)dot.rotation.y=Math.PI;
  dot.name='witness';
  mesh.add(dot);
 }
 for(const side of apart?[1]:[-1,1]){
  for(const {name,g,finish,z} of parts){
   const m=new T.Mesh(g,materials[finish]);
   m.name=name;m.castShadow=m.receiveShadow=true;
   const x=apart?layout[name]:side*3.67;
   m.rotation.x=-side*Math.PI/2;
   m.position.set(x,apart?base[x]:spec.length/2+side*(z-spec.lip+spec.length/2),0);
   group.add(m);
   if(!apart){
    if(name==='inner'||name==='balls'||name==='cage')moving.push([m,-side*(name==='inner'?1:ratio)]);
    // Start both marks on the same ray through a rivet. They remain
    // visible along the far side of the opening for the first turn.
    const mark=side*Math.PI*(2*Math.floor((spec.balls-1)/2)-1)/spec.balls;
    if(name==='inner')witness(m,side,(spec.bore/2+at(1.31))/2,mark,spec.length/2,.084*k);
    if(name==='cage')witness(m,side,at(1.75),mark,.106*k,.089*k);
    if(name==='front-shield'&&side>0)cover=m;
   }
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
 function turn(degrees,uncover=false){
  const angle=degrees*Math.PI/180;
  for(const [m,speed] of moving)m.rotation.z=angle*speed;
  if(cover)cover.visible=!uncover;
  return degrees*ratio;
 }
 return {group,floor:0,turn:apart?undefined:turn,dispose(){
  for(const g of owned)g.dispose();
  for(const m of Object.values(materials))m.dispose();
  shade.dispose();
 }};
}

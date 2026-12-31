import {Vector3,Quaternion,MathUtils} from 'three';
import {distanceRings} from './driver-distance.js';

const {smoothstep}=MathUtils;
const v=new Vector3(),u=new Vector3(),w=new Vector3(),q=new Quaternion();
export const pivot=[0,.042,.049],travel=.45;
const base=new Vector3(-.036,.010,.002);
const proximal=.038,middle=.025;
export function fingerFrame(){
 return {base:base.clone(),knuckle:new Vector3(),last:new Vector3(),pad:new Vector3()};
}

// The pad rests on the brass lever 35 mm below the pin. Its 9 mm
// radius puts the pad centre 7 mm forward of the pin in the rest pose.
// Solve the first two phalanges as a triangle with a fixed base at the
// metacarpal. The fingertip stays across the face of the lever.
export function fingerAt(out,angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 const {knuckle,last,pad}=out;
 pad.set(0,pivot[1]-.035*c-.007*s,pivot[2]-.035*s+.007*c);
 last.copy(pad);last.x=-.010;
 v.subVectors(last,base);
 const d=v.length(),a=(proximal*proximal-middle*middle+d*d)/(2*d);
 v.divideScalar(d);
 u.set(-1,.11,0);u.addScaledVector(v,-u.dot(v)).normalize();
 knuckle.copy(base).addScaledVector(v,a).addScaledVector(u,Math.sqrt(Math.max(0,proximal*proximal-a*a)));
 return out;
}
const rest=fingerAt(fingerFrame(),0);
const names=['hand-1','indexBase','indexMid','indexEnd'];
function align(bone,at,start,end,to,grip){
 if(end)q.setFromUnitVectors(u.subVectors(end,start).normalize(),v.subVectors(to,at).normalize());
 else q.identity();
 // All segments share the rest hand coordinates, so a partially weighted
 // ring at a knuckle blends in the same frame on both sides.
 bone.position.copy(at).sub(w.copy(start).applyQuaternion(q)).applyQuaternion(grip.rotation).add(grip.position);
 bone.quaternion.multiplyQuaternions(grip.rotation,q);
}
export function flexIndex(j,grip,frame,angle){
 const {knuckle,last}=fingerAt(frame,angle);
 align(j.indexBase,base,base,rest.knuckle,knuckle,grip);
 align(j.indexMid,knuckle,rest.knuckle,rest.last,last,grip);
 align(j.indexEnd,last,rest.last,null,null,grip);
}

// An elliptical ring normal to the centreline at each cross-section.
// Coordinates and radii below in mm. Each digit has a continuous surface,
// with a broader knuckle and a narrow crease at each interphalangeal fold.
function digit(tools,skin,rings,sign,nearFold,farFold,articulated=false){
 const {vertex,count,triangles,attach}=tools;
 const n=22,start=count(),up=new Vector3(0,1,0);
 // Distal, middle and proximal segments have different lengths. Give
 // their joint lines stable coordinates in the same frame as the skin.
 const lastRow=rings.length-1,along=[];
 along[lastRow]=0;
 for(let i=lastRow-1;i>=0;i--){
  const [x,y,z]=rings[i],[a,b,c]=rings[i+1];
  along[i]=along[i+1]+Math.hypot(a-x,b-y,c-z);
 }
 const before=new Vector3(),after=new Vector3(),norm=new Vector3(),binormal=new Vector3();
 let joint=0;
 for(let i=0;i<rings.length;i++){
  const [x,y,z,r,ao=1,weight=0,flat=1]=rings[i];
  const k=Math.ceil(weight);
  if(articulated&&k>joint){joint=k;attach(names[k])}
  before.fromArray(rings[Math.max(0,i-1)]);
  after.fromArray(rings[Math.min(rings.length-1,i+1)]);
  const axis=after.sub(before).normalize();
  norm.crossVectors(up,axis).normalize();binormal.crossVectors(axis,norm);
  const distal=along[nearFold],proximal=along[farFold];
  const d=i>=nearFold?20*along[i]/distal:i>=farFold?20+24*(along[i]-distal)/(proximal-distal):
    44+along[i]-proximal;
  const jointLine=Math.min(Math.abs(d-20),Math.abs(d-44));
  for(let m=0;m<n;m++){
   const a=m*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);
   const dorsal=sign*c;
   // A gently flattened nail bed, raised knuckle, compressed palmar
   // fold and a rounded pad at the lever. No separate rigid nail object.
   const nail=smoothstep(d,.6,3)*(1-smoothstep(d,12,15))*smoothstep(dorsal,.55,.88);
   const bone=(1-smoothstep(jointLine,1,6))*smoothstep(dorsal,.18,.94);
   const fold=(1-smoothstep(jointLine,.25,2.4))*smoothstep(-dorsal,.05,.79);
   const radius=r+bone*.72-fold*.57;
   const bed=nail*(.2+.67*(1-dorsal));
   tools.finish(d,s,-9+dorsal*.35);
   v.set(x,y,z).addScaledVector(norm,c*radius+sign*bed).addScaledVector(binormal,radius*s*flat);
   const diffuse=(.68+.32*ao)*(.85+.15*dorsal)*(.96+.04*s)*(1-.13*s**8);
   vertex(v.x,v.y,v.z,skin,diffuse,
    joint-weight,names[joint-1]);
   if(i){
    const b=start+i*n+m,next=start+i*n+(m+1)%n;
    triangles.push(b-n,next-n,b,b,next-n,next);
   }
  }
 }
 distanceRings(tools.reduced,start,rings.length,n,6,2);
 const last=start+n*(rings.length-1);
 for(let m=2;m<n;m++)triangles.push(start,start+m,start+m-1,last,last+m-1,last+m);
}

function triggerFinger(tools,skin){
 const {knuckle,last}=rest;
 function at(a,b,t,r,k,weight){
  const pos=v.lerpVectors(a,b,t).multiplyScalar(1000);
  return [pos.x,pos.y,pos.z,r,k,weight];
 }
 digit(tools,skin,[
  [-39,9,-14,8,.77,0],[-38,10,-6,10.6,.95,0],
  at(base,knuckle,0,11,.99,.14),at(base,knuckle,.17,10.5,1,.62),
  at(base,knuckle,.35,9.7,.98,1),at(base,knuckle,.68,9.4,.98,1),
  at(base,knuckle,.87,9.75,.91,1.08),at(base,knuckle,.93,9.45,.75,1.24),
  at(base,knuckle,1,10.1,.98,1.5),at(knuckle,last,.12,9.65,1,1.81),
  at(knuckle,last,.28,9.17,.97,2),at(knuckle,last,.66,8.5,.97,2),
  at(knuckle,last,.88,8.87,.95,2.1),at(knuckle,last,.95,8.5,.76,2.32),
  at(knuckle,last,1,9,.99,2.5),[-6,7,56,9,.98,2.93],[-3,7,56,9,.99,3],
  [0,7,56,9,1,3],[4,7,56,8.85,1,3],[8,7.2,56,8.1,.97,3],
  [11,7.3,56,6.6,.98,3],[13,7.4,56,4.4,.98,3],[14,7.4,56,1.55,.97,3]
 ],-1,13,7,true);
}

function curled(tools,skin,i){
 const d=i*4,y=-12-i*18.6,r=10-i*.65;
 const curl=(a,b,c,k=1,shade=1)=>[a,b+y,c-d,k*r,shade,0,.92];
 digit(tools,skin,[
  curl(-40,0,-13,.82,.71),curl(-36,0,-2,1.19,.96),curl(-33,0,7,1.12),
  curl(-28,-1,16,1.03),curl(-23,-1,22,1.01,.92),curl(-21,-1,24,.98,.79),
  curl(-18,-1,26,1.03),curl(-14,-1,27.5,1.01),curl(-7,0,28,.96),
  curl(0,0,28,.91),curl(6,0,27.5,.88,.86),curl(8,0,27,.85,.75),
  curl(10,0,26,.88,.99),curl(14,.4,24,.86),curl(18,.8,21,.85),
  curl(21,1,17,.83),curl(23,1.4,13+i,.76),curl(24,1.6,10+i,.58),curl(24,1.7,8+i,.26)
 ],-1,11,5);
}

export function sculptHand(tools,side,skin){
 const {loft,finish}=tools;
 finish(.64,0,side<0?-10:-11);
 if(side===-1){
  loft(skin,[[-62,6,9,-17,-30,.72],[-60,11,16,-14,-32,.78],[-57,14,20,-14,-33,.89],
   [-49,16,26,-15,-33],[-41,17,31,-16,-33],[-31,18,36,-16,-34],[-20,19,39,-17,-35],
   [-11,20,40,-18,-35],[0,20,39,-18,-35],[8,19,36,-18,-34],[15,17,31,-20,-32],
   [20,14,25,-20,-30],[23,11,16,-22,-29,.92],[24,5,8,-22,-28,.84]],28,(p,a)=>{
    p.x-=Math.cos(a)*3.3;
    p.x-=smoothstep(-p.z,10,42)*8;
    if(Math.sin(a)<0){
     const u=p.y+13+.13*p.z;
     const tendon=.55+.45*smoothstep(p.z,-38,0);
     p.x-=Math.cos(u*.315)*Math.sin(a)**2*1.31*tendon;
    }
   });
  digit(tools,skin,[[-42,2,-33,17,.84],[-32,6,-34,17],[-17,10,-36,15],
   [0,14,-33,13],[11,15,-26,12],[16,15,-21,11,.84],[21,14,-15,11.3],
   [24,14,-11,11],[26,14,-6,10],[27,14,1,9.2],[27,14,5,8],[27,14,8,6],[27,14,10,2]],1,7,3);
  for(let i=0;i<3;i++)curled(tools,skin,i);
  triggerFinger(tools,skin);
 }else{
  // The supporting hand braces the opposite panel clear of the lever.
  loft(skin,[[-1,8,13,-13,55,.74],[2,14,23,-12,56,.9],[10,19,33,-11,57],
   [16,21,39,-10,56],[21,22,42,-10,55],[28,21,44,-9,54],[32,22,45,-9,54],
   [37,21,46,-7,53],[42,21,46,-6,51],[46,21,47,-6,51],[50,20,46,-5,50],
   [54,20,45,-4,50],[58,18,43,-4,49],[62,17,40,-2,47],[66,16,37,0,46],
   [70,14,32,1,45],[74,11,25,3,44],[77,6,13,6,43]],28,(p,a)=>{
    const u=p.y-.12*(p.z-12);
    const back=Math.max(0,Math.sin(a))**2;
    const tendon=.35+.65*smoothstep(p.z,-32,7);
    p.x+=back*(1.08*Math.cos((u-15)*.355)*tendon-2.7*smoothstep(p.z,-42,5));
    p.x-=smoothstep(p.z,5,40)*6;
    // Keep webbing between the finger roots while breaking up the
    // old straight edge across the back of the hand.
    p.z+=smoothstep(p.z,11,30)*(2.62*Math.cos((p.y-15)*.355)-3.4);
   });
  digit(tools,skin,[[59,34,-33,17,.85],[46,43,-35,16],[35,52,-34,13],
   [31,60,-29,12],[30,67,-26,11,.84],[30,74,-22,11],[30,79,-19,10.7],
   [30,85,-15,10.5],[30,90,-12,10],[30,94,-10,8.5],[30,96,-9,7],[30,98,-8.5,4.7],[30,99,-8,1.5]],-1,6,3);
  for(let i=0;i<4;i++){
   const y=68-17.5*i,r=9.6-i*.59;
   const curve=(x,z,k=1,b=1)=>[x-(i===3?4:0),y,z-i*3,k*r,b,0,.91];
   digit(tools,skin,[curve(45,0,.62,.9),curve(i===0?44:49,15,1.14),
    curve(i===0?42:46,24,1.13),curve(41,30,1.07),
    curve(35,39),curve(33,42,.93,.8),curve(31,45),curve(29,48,.96),
    curve(27.5,54,.92),curve(26.5,60,.9,.83),curve(26,63,.89),
    curve(26,66,.87),curve(25.5,69,.82),curve(25.2,72,.72),curve(25,75,.5),curve(25,76,.22)],1,9,5);
  }
 }
 finish();
}

// Blend the bases of the four supporting fingers into one dorsal arch.
// Do this once in the bind pose, before the hand is moved to the grip.
// The soft transition ends before the first finger fold.
export function softenKnuckles(geometry,hand){
 const {skinIndex,position,normal}=geometry.attributes;
 for(let i=0;i<position.count;i++){
  if(skinIndex.getX(i)!==hand)continue;
  const x=position.getX(i)*1000,y=position.getY(i)*1000,z=position.getZ(i)*1000;
  const t=smoothstep(x,37,48)*smoothstep(z,2,18)*(1-smoothstep(z,30,39))*
   smoothstep(y,4,14)*(1-smoothstep(y,69,77));
  if(!t)continue;
  const phase=(y-15)*.355;
  u.set(1,.32*Math.sin(phase)+.014*(y-36),.24+.022*(z-10)).normalize();
  v.fromBufferAttribute(normal,i).lerp(u,.82*t).normalize();
  normal.setXYZ(i,v.x,v.y,v.z);
 }
}

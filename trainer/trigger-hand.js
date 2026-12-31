import {Vector3,Quaternion} from 'three';
import {inflateSync} from 'fflate';
import {fitGrip} from './driver-grip.js';
import gripData from './driver-grip-data.js';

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

// The elbow solver and the hand deform around the same point on the grip.
export function wristCentre(point,side){
 return point.set(side<0?-.043:.065,side<0?-.012:.028,-.043);
}

export function bindWrist(j,side,lower){
 const bone=j['wrist'+side];
 j['fore'+side].add(bone);
 // Convert grip +Z to forearm -Y, undoing the roll from bake_pilots.
 bone.rotation.set(Math.PI/2,-.60*side,0,'YXZ');
 bone.position.set(0,-lower,0).sub(wristCentre(v,side).applyQuaternion(bone.quaternion));
}

// Both meshes run from a cuff to five fingertips without seams.
// Keep vertex order, nail coordinates and lever weights common to both LODs.
let grips;
function readGrips(){
 const raw=inflateSync(Uint8Array.from(atob(gripData),c=>c.charCodeAt(0)));
 const bytes=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 let p=0;
 const read=()=>{p+=2;return bytes.getUint16(p-2,true)};
 const indices=n=>Uint16Array.from({length:3*n},read);
 return [-1,1].map(side=>{
  const count=read(),full=read(),far=read(),ring=Uint16Array.from({length:read()},read),points=[];
  for(let i=0;i<count;i++,p+=10){
   const angle=bytes.getUint8(p+7)*2*Math.PI/255-Math.PI;
   const d=bytes.getUint8(p+6)/2,blend=bytes.getUint8(p+8);
   points.push({
    x:bytes.getInt16(p,true)/128,y:bytes.getInt16(p+2,true)/128,z:bytes.getInt16(p+4,true)/128,
    d,h:Math.sin(angle),dorsal:Math.cos(angle),nail:bytes.getUint8(p+9),
    weight:d===89?0:blend/85,wrist:d===89?blend/255:0
   });
  }
  const near=indices(full);
  fitGrip(points,side,near);
  return {points,ring,near,far:indices(far)};
 });
}

// Join the two loops in angular order. The hand's 22 points are the
// same for both views. The forearm has 20 near the camera and 10 far away.
function joinWrist(out,base,ring,{start,n},step){
 const a=ring.length,b=n/step,indices=[];
 let i=0,j=0;
 while(i<a||j<b){
  const hand=base+ring[i%a],arm=start+(j%b)*step;
  if((i+1)*b<=(j+1)*a)indices.push(hand,base+ring[++i%a],arm);
  else indices.push(hand,start+(++j%b)*step,arm);
 }
 for(let k=0;k<indices.length;k+=6)out.push(indices[k],indices[k+1],indices[k+2],
  indices[k+3],indices[k+4],indices[k+5]);
}

export function sculptHand(tools,side,skin,forearm){
 grips??=readGrips();
 const {points,ring,near,far}=grips[side<0?0:1];
 const base=tools.count();
 let joint=0;
 for(const {x,y,z,d,h,dorsal,weight,wrist,nail,plate,shade=1} of points){
  while(joint<Math.ceil(weight))tools.attach(names[++joint]);
  tools.finish(d,h,-9+dorsal*.35,nail,plate);
  const factor=shade*(d>75||nail?1:(.83+.17*dorsal)*(1-.13*h**8));
  if(wrist)tools.vertex(x,y,z,skin,factor,wrist,'wrist'+side);
  else tools.vertex(x,y,z,skin,factor,joint-weight,names[joint-1]);
 }
 for(const [target,idx,step] of [[tools.triangles,near,1],[tools.reduced,far,2]]){
  for(let i=0;i<idx.length;i+=6)target.push(base+idx[i],base+idx[i+1],base+idx[i+2],
   base+idx[i+3],base+idx[i+4],base+idx[i+5]);
  joinWrist(target,base,ring,forearm,step);
 }
 tools.finish();
}

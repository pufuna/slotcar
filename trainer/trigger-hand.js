import {Vector3,Quaternion} from 'three';
import {inflateSync} from 'fflate';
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

// Both meshes run from a cuff to five fingertips without seams.
// Keep vertex order, nail coordinates and lever weights common to both LODs.
let grips;
function readGrips(){
 const raw=inflateSync(Uint8Array.from(atob(gripData),c=>c.charCodeAt(0)));
 const bytes=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 let p=0;
 const read=()=>{p+=2;return bytes.getUint16(p-2,true)};
 const indices=n=>Uint16Array.from({length:3*n},read);
 return [-1,1].map(()=>{
  const count=read(),full=read(),far=read(),points=[];
  for(let i=0;i<count;i++,p+=10){
   const angle=bytes.getUint8(p+7)*2*Math.PI/255-Math.PI;
   points.push({
    x:bytes.getInt16(p,true)/128,y:bytes.getInt16(p+2,true)/128,z:bytes.getInt16(p+4,true)/128,
    d:bytes.getUint8(p+6)/2,h:Math.sin(angle),dorsal:Math.cos(angle),weight:bytes.getUint8(p+8)/85,nail:bytes.getUint8(p+9)
   });
  }
  return {points,near:indices(full),far:indices(far)};
 });
}

export function sculptHand(tools,side,skin){
 grips??=readGrips();
 const {points,near,far}=grips[side<0?0:1];
 const base=tools.count();
 let joint=0;
 for(const {x,y,z,d,h,dorsal,weight,nail} of points){
  while(joint<Math.ceil(weight))tools.attach(names[++joint]);
  tools.finish(d,h,-9+dorsal*.35,nail);
  const factor=d>75||nail?1:(.83+.17*dorsal)*(1-.13*h**8);
  tools.vertex(x,y,z,skin,factor,joint-weight,names[joint-1]);
 }
 for(const [target,idx] of [[tools.triangles,near],[tools.reduced,far]]){
  for(let i=0;i<idx.length;i+=6)target.push(base+idx[i],base+idx[i+1],base+idx[i+2],
   base+idx[i+3],base+idx[i+4],base+idx[i+5]);
 }
 tools.finish();
}

// Sample the moving section of the ponytail against the skinned nape,
// collar, top of the shirt and shoulders. Run from trainer after npm ci.
import assert from 'node:assert/strict';
import {Box3,Ray,Vector3} from 'three';
import {driverStyle,localStyle} from '../driver-style.js';
import {steward} from '../marshal-model.js';
import {hold} from '../pilot-model.js';
import {fingerFrame} from '../trigger-hand.js';
import {drivePose,gaze} from '../pilot-scene.js';

let pilots=0,poses=0,segments=0;
function check(id){
 const outfit=id===0?localStyle({cut:3}):undefined;
 const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
 const {mesh,joints:j,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
 const {position,finish}=g.attributes;
 const points=[],edges=new Map(),body=[],hair=new Set();
 const vertex=i=>points[i]??=new Vector3();
 for(let k=0;k<nearCount;k+=3){
  const a=idx[k],b=idx[k+1],c=idx[k+2],part=finish.getZ(a);
  const corners=[a,b,c];
  if(part===-3&&finish.getY(a)===2){
   if(corners.every(i=>position.getY(i)>.098))continue;
   for(const [x,y] of [[a,b],[b,c],[c,a]]){
    const key=Math.min(x,y)*position.count+Math.max(x,y);
    hair.add(vertex(x));hair.add(vertex(y));
    edges.set(key,[vertex(x),vertex(y)]);
   }
  }else if((part===-6&&corners.some(i=>position.getY(i)<.111&&position.getZ(i)<-.02))
   ||([-1,-2,-12].includes(part)&&corners.some(i=>position.getY(i)>.425))){
   body.push({tri:corners.map(vertex),box:new Box3(),part});
  }
 }
 // The transparent filaments are drawn around a moving centreline.
 // Reconstruct each segment from its two connected sections, excluding
 // the duplicate edge vertices and the shader's pixel-wide filter.
 const {strands}=rig,thread=new Map(),index=strands.geometry.index.array;
 function centre(i){
  if(!thread.has(i))thread.set(i,new Vector3());
  return thread.get(i);
 }
 for(let k=0;k<index.length;k+=6){
  const a=centre(index[k]),b=centre(index[k+2]);
  edges.set('hair'+k,[a,b]);hair.add(a);hair.add(b);
 }
 assert.ok(j.tail&&edges.size&&body.length&&thread.size);
 const s={triggerInput:0,pilotBrake:.55,pilotStep:0,v:8};
 const envelope=new Box3(),line=new Box3(),hit=new Vector3(),ray=new Ray(),target=new Vector3();
 const initial=[-11,11,0,1.8,1.8,-1.8,0,0];
 for(let frame=0;frame<137;frame++){
  if(frame<65){
   s.clock=frame/12;
   const x=initial[frame]??Math.tanh(Math.cos(s.clock*4)*6)*9;
   target.set(x,.3,-1.2);
  }else{
   // Track a car just in front of the controller, then look back
   // across the room. Sample the lag after both hard reversals.
   const k=frame-65;
   s.clock=64/12+(k+1)/30;
   if(k<12||k>=48&&k<60)target.set(.05,0,-.24);
   else if(k<24)target.set(-9,.32,-1.6);
   else if(k<36)target.set(9,.32,-1.6);
   else if(k<48)target.set(-8,.24,-1.1);
   else target.set(1,.32,-9);
  }
  drivePose(rig,s,target,false);
  // Examine both limits of the turn, then a straight and a raised head.
  if(frame<4){
   j.head.rotation.set(frame===3?-.093:.05,[1.09,-1.09,0,0][frame],0,'YXZ');
   gaze(j,1,0);
  }
  mesh.updateMatrixWorld(true);
  points.forEach((v,i)=>mesh.getVertexPosition(i,v));
  thread.forEach((v,i)=>strands.getVertexPosition(i,v));
  envelope.makeEmpty();
  for(const p of hair)envelope.expandByPoint(p);
  const nearby=body.filter(({box,tri})=>box.setFromPoints(tri).intersectsBox(envelope));
  for(const [p,q] of edges.values()){
   line.makeEmpty().expandByPoint(p).expandByPoint(q);
   ray.origin.copy(p);ray.direction.subVectors(q,p);
   const lengthSq=ray.direction.lengthSq();
   ray.direction.normalize();
   for(const {box,tri,part} of nearby){
    if(!box.intersectsBox(line))continue;
    if(ray.intersectTriangle(...tri,false,hit)&&hit.distanceToSquared(p)<lengthSq)
     assert.fail('Hair intersects surface '+part+' on pilot '+id+', frame '+frame);
   }
   segments++;
  }
  poses++;
 }
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 pilots++;
}
for(let id=0;id<48;id++)if(!id||driverStyle(id).cut==='tied')check(id);
console.log({pilots,poses,segments});

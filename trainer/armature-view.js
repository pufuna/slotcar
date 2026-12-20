import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Close-up hardware in local motor millimetres. Borrow the car's finishes.
// All extra geometry belongs to the viewer, never to the race model.
export function armDetails(arm,can,steel){
 const copper=arm.getObjectByName('commutator').material;
 const dark=arm.getObjectByName('segments').material;
 const owned=[];
 function add(name,geometries,material,parent=arm){
  const g=mergeGeometries(geometries);
  const piece=new T.Mesh(g,material);
  piece.name=name;piece.castShadow=true;piece.receiveShadow=true;
  parent.add(piece);owned.push(g);
 }
 const ring=(r,t,z)=>new T.TorusGeometry(r,t,8,48).translate(0,0,z);
 const collar=(r,len,z)=>new T.CylinderGeometry(r,r,len,48).rotateX(Math.PI/2).translate(0,0,z);
 const ties=[],shims=[collar(1.35,.72,8.35),collar(1.51,.3,8.83),collar(1.45,.31,-12.97)];
 for(let i=0;i<5;i++)ties.push(ring(2.42,.093,-8.19+i*.18));
 add('binding',ties,can.arm==='ps'?dark:copper);
 add('shims',shims,steel);
 add('oil-rings',[ring(1.28,.14,9.12),ring(1.31,.14,-12.65)],copper);
 // Two recessed balance marks on the green stack. Their location is
 // illustrative. They follow the surface and spin with the armature.
 if(can.arm==='ps'){
  const rims=[],centres=[];
  for(const z of [-1.4,.46]){
   const y=can.diameter/2;
   rims.push(new T.TorusGeometry(.61,.085,6,32).rotateX(Math.PI/2).translate(0,y-.012,z).rotateZ(Math.PI/3));
   centres.push(new T.CylinderGeometry(.56,.49,.075,32).translate(0,y-.018,z).rotateZ(Math.PI/3));
  }
  add('balance-rims',rims,steel);
  add('balance-marks',centres,dark);
 }
 return owned;
}

// A pair of slotted supports places the shaft on the plate and leaves
// room under the stack. The brackets don't rotate with the armature.
export function armStand(group,spec){
 const dark=group.getObjectByName('segments').material;
 const steel=group.getObjectByName('motor-spindle').material;
 const owned=[];
 // Locate the near V just behind the commutator. Centre each shaft
 // in a 90° groove, including 1.25 and 1.5 mm shafts on short motors.
 const radius=spec?.radius??1,cut=radius*Math.SQRT2,lip=cut+.8;
 const shape=new T.Shape([[-4.8,-9],[-4.8,-4],[-3.4,.8],[-lip,.8],[0,-cut],
  [lip,.8],[3.4,.8],[4.8,-4],[4.8,-9]].map(([x,y])=>new T.Vector2(x,y)));
 for(const z of spec?[spec.back+.75,10.8]:[-13.72,14.3]){
  const block=new T.ExtrudeGeometry(shape,{depth:.74,bevelSegments:2,bevelSize:.045,bevelThickness:.045});
  const foot=new T.BoxGeometry(11,.7,3.8);
  for(const [g,m,y,offset] of [[block,steel,0,-.37],[foot,dark,-9.33,0]]){
   const item=new T.Mesh(g,m);
   item.position.set(0,y,z+offset);item.name='v-block';
   item.castShadow=true;group.add(item);owned.push(g);
  }
 }
 return owned;
}

// Clamp the free end of the shaft vertically. The three lamella gaps
// move with the commutator; the scale stays indexed to the iron.
export function timingStand(group,can,mm=1){
 const dark=group.getObjectByName('segments').material;
 const steel=group.getObjectByName('motor-spindle').material;
 const copper=group.getObjectByName('commutator').material;
 const barrel=(r,h,z)=>new T.CylinderGeometry(r,r,h,96).rotateX(Math.PI/2).translate(0,0,z);
 const parts=[barrel(3.2,2,10.5),barrel(11.45,7.9,15.45),barrel(12.15,.85,19.825)];
 const scale=[barrel(11.9,1,11.02)];
 for(let i=0;i<360;i++){
  const length=i%5!==0?.55:i%30!==0?1.12:1.75;
  parts.push(new T.BoxGeometry(length,i%5?.038:.098,.065)
   .translate(11.5-length/2,0,10.5).rotateZ(i*Math.PI/180));
 }
 const accent=[];
 for(let i=0;i<3;i++){
  // The first pole, modelled from +Y, sits at +60° and is turned
  // back by 150°. On the scale (built from +X) this is exactly zero.
  const a=i*2*Math.PI/3;
  const delta=can.timing*Math.PI/180;
  parts.push(new T.BoxGeometry(2.42,.19,.075).translate(10.3,0,10.46).rotateZ(a));
  accent.push(new T.BoxGeometry(2.67,.24,.085).translate(10.38,0,10.45).rotateZ(a+delta));
  accent.push(new T.TorusGeometry(9.74,.086,6,36,delta).rotateZ(a).translate(0,0,10.4));
 }
 group.getObjectByName('armature').rotation.z=-5*Math.PI/6;
 // Apply the motor's local Y rotation first, then tip its shaft up.
 group.rotation.order='ZXY';
 group.rotation.z=-Math.PI/2;
 return [[scale,dark],[parts,steel],[accent,copper]].map(([geos,material])=>{
  const piece=new T.Mesh(mergeGeometries(geos),material);
  piece.scale.setScalar(1/mm);
  piece.name=geos===accent?'timing-marks':'timing-dial';piece.receiveShadow=true;group.add(piece);
  return piece.geometry;
 });
}

// The two magnetic poles remain stationary. For the gap check the
// ground faces retain their installed coordinates. In the exploded
// view only the X offsets change. The backplate holds the spindle.
export function fieldStand(group,shaft,mm,split){
 const steel=group.getObjectByName('motor-spindle').material;
 const dark=group.getObjectByName('segments').material;
 const parts=[];
 for(const part of shaft.children){
  const strap=part.name==='field-strap';
  if(!strap&&part.name!=='field-segments')continue;
  const copy=part.clone();
  if(split)copy.position.x+=copy.userData.side*(strap?7.6:4.1)/mm;
  group.add(copy);
  // The actual 0.022 mm seams become subpixel in the exploded view.
  // Show their position with dark witness lines on the end faces only.
  // Keep the installed magnet geometry unchanged for gap measurements.
  if(split&&part.userData.seams?.length){
   const lines=part.userData.seams.map(([x,y,z,length])=>
    new T.BoxGeometry((length-.1)/mm,.09/mm,.018/mm).translate(x/mm,y/mm,(z-.012)/mm));
   const g=mergeGeometries(lines);
   const detail=new T.Mesh(g,dark);
   detail.name='pole-seams';copy.add(detail);parts.push(g);
  }
  // Steel pedestals run from the plate to the back face of each
  // removed part. Locate the support on the centreline of the cheek.
  const box=new T.Box3().setFromObject(copy,true);
  const height=9.4/mm-box.max.z;
  // A notched drive end needs a support outside the axle relief.
  const meta=part.userData,wall=strap&&meta.radius;
  const y=meta.relief?2.63:0;
  const radius=wall?Math.sqrt(((meta.radius+meta.inside)/2)**2-y*y):null;
  const x=wall?copy.position.x+meta.side*radius/mm:
   meta.side*(Math.max(Math.abs(box.min.x),Math.abs(box.max.x))-(strap?.26:.34)/mm);
  const post=new T.BoxGeometry((wall?.24:strap?.32:.42)/mm,(y?.67:1.4)/mm,height).translate(x,y/mm,box.max.z+height/2-.025);
  const holder=new T.Mesh(post,dark);
  holder.name='pole-support';group.add(holder);parts.push(post);
 }
 const plate=split?17.4:10.6;
 for(const [r,z,h,m] of [[plate,14.85,10.3,dark],[plate-.3,9.48,.5,steel],[2.3,8.6,1.4,dark]]){
  const g=new T.CylinderGeometry(r/mm,r/mm,h/mm,72).rotateX(Math.PI/2).translate(0,0,z/mm);
  const piece=new T.Mesh(g,m);
  piece.name='field-holder';piece.receiveShadow=true;group.add(piece);parts.push(g);
 }
 // Present a pole shoe square to the right-hand magnet.
 group.getObjectByName('armature').rotation.z=-5*Math.PI/6;
 group.rotation.x=Math.PI/2;
 return parts;
}

// The three copper sectors are separate solids in the viewer. Align the
// insulating channels to the slots of the in-car commutator by construction.
export function openArmDetails(arm){
 const comm=arm.getObjectByName('commutator');
 const phase=arm.getObjectByName('segments').rotation.z;
 const sectors=[];
 for(let i=0;i<3;i++){
  const start=5*Math.PI/6+phase+i*2*Math.PI/3;
  const points=[];
  for(const radius of [2.39,1.48]){
   for(let j=0;j<=32;j++){
    const edge=.075/radius;
    const a=start+edge+(2*Math.PI/3-2*edge)*(radius>2?j:32-j)/32;
    points.push(new T.Vector2(radius*Math.cos(a),radius*Math.sin(a)));
   }
  }
  sectors.push(new T.ExtrudeGeometry(new T.Shape(points),{
   depth:2.94,bevelSize:.026,bevelThickness:.03,bevelSegments:2
  }).translate(0,0,-1.47));
 }
 comm.geometry=mergeGeometries(sectors);
 const hub=new T.CylinderGeometry(1.49,1.49,3.02,48).rotateX(Math.PI/2);
 const core=new T.Mesh(hub,arm.getObjectByName('segments').material);
 core.name='comm-core';core.position.z=comm.position.z;arm.add(core);
 return [comm.geometry,hub];
}

import * as T from 'three';
import {steward,contacts,statures,upper,lower,thigh,shin} from './marshal-model.js';
import {bend,floor} from './marshal-pose.js';
import {pilotStation} from './lanes.js';
import {pilotNames} from './pilot-style.js';
import {hold,pivot,panelDistance} from './pilot-model.js';

const {clamp}=T.MathUtils;
const v=new T.Vector3(),pole=new T.Vector3(),sides=[-1,1];
const matrix=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere();

export function showDrivers(pref,level,heat,mode){
 if(pref==='off'||mode==='pilot')return false;
 return mode==='stations'||pref==='all'||!!heat&&(pref==='race'||pref==='auto'&&level>0);
}

function driverId(s,local){
 const roster=pilotNames.indexOf(s.pilotStyle?.name);
 return roster>=0?roster+1:local?0:40+s.index;
}
const poses=Array.from({length:48},(_,i)=>hold(i));

export function stationCamera(camera,aim,course,watch,lens,local){
 const {x,z}=pilotStation(course,watch.index),centre=course.stationX??0;
 if(lens===2){
  const id=driverId(watch,local),scale=statures[id%8],p=poses[id].position;
  aim.set(x-p.x*scale,floor+(p.y+.008)*scale,z+panelDistance-(p.z+.018)*scale);
  camera.position.copy(aim).add(v.set(.39,.164,-.53).multiplyScalar(scale));
  camera.fov=28;
 }else if(lens===1){
  const n=course.lanes;
  const half=Math.max(1.48,(.255*n+.16)/camera.aspect);
  camera.position.set(centre+.48,.87,z-3.18);
  camera.fov=2*Math.atan(half/3.52)*180/Math.PI;
  aim.set(centre,.41,z+.36);
 }else{
  camera.position.set(x+(x>centre?-.67:.67),.65,z-.92);
  camera.fov=37;
  aim.set(x,.522,z+.475);
 }
}

// Neither the driver nor the leads are ever read back into the physics.
// Use the actual trigger before the ESC ramp. The session clock freezes
// on pause, including when a camera switch causes an extra render.
export function drivePose(rig,s,target,cut){
 const {mesh,joints:j,id,grip}=rig;
 const {pelvis,torso,head,lever}=j;
 const elapsed=rig.owner===s?s.clock-rig.time:-1;
 rig.time=s.clock;rig.owner=s;
 const t=s.clock+id*1.17,breathe=Math.sin(t*2.15);
 pelvis.position.set(.004*Math.sin(1.36*t),.915+.002*breathe,-.021);
 torso.position.copy(pelvis.position);
 torso.rotation.set(.103+.024*(id%3)+.008*breathe,0,.005*Math.cos(t),'YXZ');
 head.position.set(0,.572,.012).applyQuaternion(torso.quaternion).add(pelvis.position);
 const k=mesh.scale.x,x=mesh.position.x-head.position.x*k-target.x;
 const z=Math.max(.24,mesh.position.z-head.position.z*k-target.z);
 const y=floor+(head.position.y+.10)*k-target.y;
 const yaw=clamp(Math.atan2(x,z),-1.09,1.09);
 const pitch=clamp(Math.atan2(y,Math.hypot(x,z))-.07,.05,.79);
 const track=elapsed<0?1:-Math.expm1(-elapsed*9);
 rig.yaw+=(yaw-rig.yaw)*track;
 rig.pitch+=(pitch-rig.pitch)*track;
 head.rotation.set(rig.pitch,rig.yaw,.025*Math.sin(t),'YXZ');
 for(const side of sides){
  const leg=j['leg'+side],shoe=j['shoe'+side];
  leg.position.copy(pelvis.position);leg.position.x+=side*.084;
  shoe.position.set(side*.126,0,side*(id%2?.075:-.06)-.048);
  shoe.rotation.y=side*.17;
  v.copy(shoe.position);v.y=.089;
  bend(leg,j['calf'+side],v,pole.set(.21*side,0,1),thigh,shin);
  const arm=j['arm'+side],fore=j['fore'+side],hand=j['hand'+side];
  arm.position.set(side*.158,.47,.005).applyQuaternion(torso.quaternion).add(torso.position);
  hand.position.copy(grip.position);hand.quaternion.copy(grip.rotation);
  v.set(side<0?-.043:.065,side<0?-.012:.028,-.043).applyQuaternion(grip.rotation).add(hand.position);
  bend(arm,fore,v,pole.set(.06*side,-1,-.38),upper,lower);
 }
 lever.position.fromArray(pivot).applyQuaternion(grip.rotation).add(grip.position);
 const power=cut||s.out>0||s.finish!=null||s.servicing||s.clock<s.pitTime?0:clamp(s.triggerInput,0,1);
 lever.quaternion.copy(grip.rotation);lever.rotateX(power*.45);
}

function discard({mesh,base}){
 mesh.skeleton.dispose();
 for(const child of [mesh,base]){
  child.removeFromParent();child.geometry.dispose();child.material.dispose();
 }
}

// Only build rigs that enter the camera. Reuse an identity across lane
// rotations, reclaim it when a different pilot joins the heat.
export function pilotTeam(scene){
 const group=new T.Group();
 scene.add(group);group.name='contestants';group.visible=false;
 const rigs=new Map();
 let frame=0;
 function draw(course,game,car,opponents,heat,camera){
  frame++;group.visible=true;
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  function display(s,body,local){
   const {x,z}=pilotStation(course,s.index);
   // +Z is forward on the human rig. The pilot faces the negative
   // world Z axis regardless of the racing direction on the slot.
   const standing=z+panelDistance;
   bounds.center.set(x,.21,standing-.34);bounds.radius=1.42;
   if(!frustum.intersectsSphere(bounds))return;
   const id=driverId(s,local);
   let rig=rigs.get(id);
   if(!rig){
    rig={...steward(id,true),...contacts(id,true),id,grip:poses[id],yaw:0,pitch:0};
    group.add(rig.mesh,rig.base);rigs.set(id,rig);
   }
   rig.frame=frame;
   const {mesh,base}=rig;
   for(const node of [mesh,base]){
    node.visible=true;
    node.rotation.y=Math.PI;
    node.position.set(x,floor+(node===base?.0015:0),standing);
    node.scale.setScalar(statures[id%8]);
   }
   drivePose(rig,s,body.position,heat?.stoppage||heat?.countdown||heat?.results);
  }
  display(game,car,true);
  for(const {rival,body} of opponents)display(rival,body,false);
  for(const [id,rig] of rigs)if(rig.frame!==frame){
   rig.mesh.visible=rig.base.visible=false;
   if(rigs.size>course.lanes){discard(rig);rigs.delete(id)}
  }
 }
 function release(){
  for(const rig of rigs.values())discard(rig);
  rigs.clear();group.visible=false;
 }
 return {group,draw,release,rigs};
}

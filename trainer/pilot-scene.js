import * as T from 'three';
import {steward,contacts,statures,upper,lower,thigh,shin} from './marshal-model.js';
import {balance,ankleHeight} from './driver-stance.js';
import {bend,floor} from './marshal-pose.js';
import {pilotStation} from './lanes.js';
import {dt} from './simulation.js';
import {pilotOutfit,validOutfit} from './driver-outfit.js';
import {driverId} from './driver-style.js';
import {hold,panelDistance} from './pilot-model.js';
import {fingerFrame,flexIndex,pivot,travel,wristCentre} from './trigger-hand.js';
import {panelPose} from './hand-controller.js';
import {react} from './driver-expression.js';
import {aimEyes} from './driver-eyes.js';
import {followTail,hangTail} from './driver-tail.js';
import {driverDetail} from './driver-distance.js';

const {clamp}=T.MathUtils;
const down=new T.Vector3(0,-1,0);
const v=new T.Vector3(),pole=new T.Vector3(),sides=[-1,1];
const matrix=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Box3();

export function showDrivers(pref,level,heat,mode){
 if(pref==='off'||mode==='pilot')return false;
 return mode==='stations'||pref==='all'||!!heat&&(pref==='race'||pref==='auto'&&level>0);
}

const poses=Array.from({length:48},(_,i)=>hold(i));

export function stationCamera(camera,aim,course,watch,lens,local){
 const {x,z}=pilotStation(course,watch.index),centre=course.stationX??0;
 camera.near=.06;
 if(lens===3){
  // Behind the row the deck cannot cover the driver's knees or feet.
  // At SYuT there is only 1.34 m to the wall. Keep a normal focal
  // length and put the near plane parallel to the row, 65 cm behind it.
  const tight=course.id==='ufa';
  const behind=tight?2.28:1.93,across=tight?0:(x>centre?-.84:.84);
  if(tight)camera.near=behind-.65;
  const half=Math.max(1.055,.389/camera.aspect);
  const range=Math.hypot(across,behind);
  aim.set(x,.127,z+panelDistance);
  camera.position.set(x+across,tight?aim.y:.30,z+panelDistance+behind);
  camera.fov=2*Math.atan(half/(range-.247))*180/Math.PI;
 }else if(lens===2){
  const id=driverId(watch,local),scale=statures[id%8],p=poses[id].position;
  aim.set(x-p.x*scale,floor+(p.y+.008)*scale,z+panelDistance-(p.z+.018)*scale);
  camera.position.copy(aim).add(v.set(.522,.107,-.387).multiplyScalar(scale));
  camera.fov=26;
 }else if(lens===1){
  const n=course.lanes;
  const half=Math.max(1.48,(.255*n+.16)/camera.aspect);
  camera.position.set(centre+.48,.87,z-3.18);
  camera.fov=2*Math.atan(half/3.52)*180/Math.PI;
  aim.set(centre,.41,z+.36);
 }else{
  // Leave room for the cap of a taller neighbour on the near side.
  camera.position.set(x+(x>centre?-.67:.67),.696,z-.98);
  camera.fov=38.5;
  aim.set(x,.599,z+.475);
 }
}

// The local analogue device reports its calibrated stroke independently
// of the curve. Only use it when the applied command came from that sample.
// A staged key can override it, and network packets carry only the command.
export function triggerPosition(s,settings){
 const sample=settings?.stroke;
 if(sample&&sample.owner===s&&s.clock>0&&Math.abs(sample.command-s.triggerInput)<1e-6){
  return clamp(sample.raw,0,1);
 }
 return clamp(s.triggerInput,0,1);
}

export function gaze(j,open,shift,pitch=0,tailMotion){
 const {head,neck,torso}=j;
 // Turning the skull against a fixed collar would compress the blended
 // rings. Let the skin follow part of the twist around the neck centre
 // (18 mm behind the head origin), leaving the shirt stationary.
 neck.rotation.y=.72*(head.rotation.y-torso.rotation.y);
 neck.position.set(0,0,.018).applyQuaternion(neck.quaternion);
 neck.position.y+=.57;neck.position.z-=.006;
 aimEyes(j,open,shift,pitch);
 if(j.tail)hangTail(j,tailMotion);
}

// A racing stance keeps the elbows just outside the ribcage. Fix the
// lateral component first, then intersect the two projected bones in
// the vertical plane. The lower intersection leaves the wrist on the
// controller even when the grip tilts towards the opposite hand.
function raceArm(arm,fore,hand,offset){
 const start=arm.position;
 const dx=hand.x-start.x-offset,dy=hand.y-start.y,dz=hand.z-start.z;
 const u2=upper*upper-offset*offset,r2=lower*lower-dx*dx;
 const d=Math.hypot(dy,dz),a=(u2-r2+d*d)/(2*d);
 if(d<1e-6||u2<a*a){
  // Fallback for a grip outside the lateral plane's reachable range.
  bend(arm,fore,hand,pole.set(Math.sign(offset)*.34,-1,-.38),upper,lower);
  return;
 }
 const h=Math.sqrt(u2-a*a);
 fore.position.set(offset,(a*dy-h*dz)/d,(a*dz+h*dy)/d).add(start);
 arm.quaternion.setFromUnitVectors(down,pole.subVectors(fore.position,start).normalize());
 fore.quaternion.setFromUnitVectors(down,pole.subVectors(hand,fore.position).normalize());
}

// Neither the driver nor the leads are ever read back into the physics.
// Use the actual trigger before the ESC ramp. The session clock freezes
// on pause, including when a camera switch causes an extra render.
export function drivePose(rig,s,target,cut,settings,time=s.clock){
 const {mesh,joints:j,id,grip}=rig;
 const {pelvis,torso,head,lever}=j;
 mesh.material.userData.chronograph.value=s.clock%3600;
 const elapsed=rig.owner===s?time-rig.time:-1;
 react(rig,s,elapsed,cut);
 rig.time=time;rig.owner=s;
 // A shorter inhale and a slower release. Vary the length of successive
 // breaths without frame-based randomness or accumulating phase on pause.
 const t=time+id*1.17,phaseBreath=t*(1.47+.112*(id%6))+.29*Math.sin(.82*t+id);
 const breathe=Math.sin(phaseBreath+.21*Math.sin(phaseBreath));
 const stance=balance(rig,s,target,cut,elapsed,breathe,thigh+shin);
 head.position.set(0,.572,.012).applyQuaternion(torso.quaternion).add(pelvis.position);
 const k=mesh.scale.x,x=mesh.position.x-head.position.x*k-target.x;
 const z=Math.max(.24,mesh.position.z-head.position.z*k-target.z);
 const y=floor+(head.position.y+.10)*k-target.y;
 const yaw=clamp(Math.atan2(x,z),-1.09,1.09);
 const elevation=Math.atan2(y,Math.hypot(x,z));
 const pitch=clamp(elevation-.07,.05,.79);
 const track=elapsed<0?1:-Math.expm1(-elapsed*9);
 rig.yaw+=(yaw-rig.yaw)*track;
 rig.pitch+=(pitch-rig.pitch)*track;
 head.rotation.set(rig.pitch,rig.yaw,.23*torso.rotation.z+.009*Math.sin(t),'YXZ');
 // Closing the lids leaves the rigid eyes unscaled. The first glance
 // toward a fast car is quicker than rotating the whole head.
 const cycle=3.12+.31*(id%6),phase=T.MathUtils.euclideanModulo(t+1.67,cycle);
 // The downstroke is shorter than reopening. Use the same race clock
 // for the lids and gaze, even when the paused scene is redrawn.
 const open=.085+.915*(phase<.11?1-T.MathUtils.smoothstep(phase,.012,.096):
    T.MathUtils.smoothstep(phase,.124,.263));
 if(elapsed!==0){
  rig.glance=clamp((yaw-rig.yaw)*.009,-.0026,.0026);
  rig.eyePitch=clamp(elevation-rig.pitch,-.096,.154);
 }
 gaze(j,open,rig.glance,rig.eyePitch,j.tail?followTail(rig,elapsed):undefined);
 // Move the wrists together with the breath, leaving all three plugs
 // untouched. Only the free end of the leads inherits this translation.
 const shift=j.strainRelief.position,tempo=1.27+.067*(id%7);
 shift.set(.0028*Math.sin(t*tempo)+.013*rig.turn+.005*rig.load,
  .0035*breathe+.009*rig.lean-.003*rig.brace,
  .0022*Math.cos(t*tempo)+.009*rig.lean+.004*rig.brace);
 grip.position.copy(poses[id].position).add(shift);
 for(const side of sides){
  const leg=j['leg'+side],shoe=j['shoe'+side];
  const foot=stance.feet[side];
  // Target the ankle inside the padded collar. The staggered stance
  // lets the loaded knee straighten while the free one stays soft.
  v.copy(shoe.position);v.y=ankleHeight;
  const calf=j['calf'+side];
  // The knee follows the second toe, turning slightly with the hips.
  // Axial twist after the two-bone solve leaves both endpoints fixed.
  const heading=.81*foot.yaw+.19*pelvis.rotation.y+.032*rig.load;
  bend(leg,calf,v,pole.set(Math.sin(heading),0,Math.cos(heading)),thigh,shin);
  leg.rotateY(.65*heading+.35*pelvis.rotation.y);
  calf.rotateY(.48*heading+.52*foot.yaw);
  const arm=j['arm'+side],fore=j['fore'+side],hand=j['hand'+side];
  arm.position.set(side*.17,.47,.005).applyQuaternion(torso.quaternion).add(torso.position);
  hand.position.copy(grip.position);hand.quaternion.copy(grip.rotation);
  wristCentre(v,side).applyQuaternion(grip.rotation).add(hand.position);
  // Allow the leading elbow to open as the ribcage turns toward it.
  const room=.005*Math.max(0,side*(.65*rig.turn+.35*rig.load));
  raceArm(arm,fore,v,side*(.015+.0025*Math.sin(.87*id)+room));
 }
 lever.position.fromArray(pivot).applyQuaternion(grip.rotation).add(grip.position);
 const power=cut||s.out>0||s.finish!=null||s.servicing||s.clock<s.pitTime?0:triggerPosition(s,settings);
 j.handle.position.copy(grip.position);j.handle.quaternion.copy(grip.rotation);
 const angle=power*travel;
 lever.quaternion.copy(grip.rotation);lever.rotateX(angle);
 flexIndex(j,grip,rig.finger,angle);
 panelPose(j,grip,s,settings);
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
 function draw(course,game,car,opponents,heat,camera,controls,height=1080,selected=null){
  frame++;group.visible=true;
  // The competition and bot heat count up from negative ticks. In a
  // remote room the host has already synchronised the green light.
  const before=heat?.tick<0?heat.tick*dt:heat?.startOffset??0;
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  function display(s,body,local){
   const {x,z}=pilotStation(course,s.index);
   // +Z is forward on the human rig. The pilot faces the negative
   // world Z axis regardless of the racing direction on the slot.
   const standing=z+panelDistance;
   // A tall bounding sphere admits most of the row in a close shot.
   // Include the cap, shoes, stretched hand and all three wire loops.
   bounds.min.set(x-.255,floor,standing-.664);
   bounds.max.set(x+.255,1.085,standing+.28);
   if(!frustum.intersectsBox(bounds))return;
   const id=driverId(s,local);
   const code=!s.pilotStyle?validOutfit(s.outfit):0;
   let rig=rigs.get(id);
   if(rig&&rig.code!==code){discard(rig);rigs.delete(id);rig=null}
   if(!rig){
    rig={code,...steward(id,true,pilotOutfit(code)),...contacts(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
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
   const focus=poses[id].position,k=mesh.scale.x;
   driverDetail(rig,camera,v.set(x-k*focus.x,floor+k*focus.y,standing-k*focus.z),height,s===selected);
   drivePose(rig,s,body.position,heat?.stoppage||heat?.countdown||heat?.results,local&&!heat?.spectator?controls:null,before<0?before:s.clock);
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

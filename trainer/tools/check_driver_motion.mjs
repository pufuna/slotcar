// Reproduce a race lap per car and lane. Sample the live rig at 60 Hz
// regardless of the host's frame rate. Run from trainer after npm ci.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {eyeCentre,eyeDepth,eyeLine} from '../driver-eyes.js';
import {steward,statures,floor,thigh,shin,upper,lower} from '../marshal-model.js';
import {ankleHeight} from '../driver-stance.js';
import {drivePose} from '../pilot-scene.js';
import {hold,panelDistance} from '../pilot-model.js';
import {fingerFrame,wristCentre} from '../trigger-hand.js';
import {Session,dt} from '../simulation.js';
import {venues,circuit} from '../track.js';
import {driver} from '../racing.js';
import {classes} from '../classes.js';
import {pilotStation} from '../lanes.js';

const period=Math.round(1/(dt*60)),rigs=new Map();
const target=new Vector3(),ankle=new Vector3(),last=new Vector3();
const atHand=new Vector3(),atArm=new Vector3(),contact=new Vector3(),pad=new Vector3();
let maxWristError=0,maxFingerError=0;
const alongArm=new Vector3(),alongForearm=new Vector3();
let minElbow=180,maxElbow=0,maxElbowError=0;
const socket=new Vector3(),sight=new Vector3();
let shut=0,maxSocketError=0,minPitch=Infinity,maxPitch=-Infinity;
let samples=0,laps=0,offs=0,maxStep=0,minBend=180,maxBend=0;
const forward=new Vector3();
let maxTwist=0,minDifference=180,weighted=0;
function lap(course,i,car,id){
 if(!rigs.has(id)){
  rigs.set(id,{...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0});
 }
 const rig=rigs.get(id),{joints:j,mesh}=rig;
 const post=pilotStation(course,i);
 mesh.scale.setScalar(statures[id%8]);
 mesh.position.set(post.x,floor,post.z+panelDistance);
 mesh.rotation.y=Math.PI;
 const s=new Session(i,car,course),gas=driver(s,2,()=>.999);
 const feet=new Map();
 for(let k=0;k*dt<30&&!s.laps.length;k++){
  s.tick(gas(k),.55);
  if(k%period)continue;
  target.fromArray(s.track.at(s.s));
  drivePose(rig,s,target,false);
  if(j.eyes.scale.y<.09)shut++;
  for(const side of [-1,1]){
   const eye=j['iris'+side];
   socket.set(eyeCentre*side,eyeLine,eyeDepth).applyQuaternion(j.head.quaternion).add(j.head.position);
   maxSocketError=Math.max(maxSocketError,socket.distanceTo(eye.position));
   assert.ok(eye.scale.x===1&&eye.scale.y===1&&eye.scale.z===1);
   sight.set(0,0,1).applyQuaternion(eye.quaternion);
   assert.ok(Number.isFinite(sight.y)&&sight.z>0);
  }
  minPitch=Math.min(minPitch,rig.eyePitch);maxPitch=Math.max(maxPitch,rig.eyePitch);
  // Compare the moving contact in the lever frame with the pad centre
  // in the trigger finger's own frame. The pad radius is 9 mm.
  contact.set(0,-.035,-.002).applyQuaternion(j.lever.quaternion).add(j.lever.position);
  pad.set(0,.007,.056).applyQuaternion(j.indexEnd.quaternion).add(j.indexEnd.position);
  maxFingerError=Math.max(maxFingerError,Math.abs(contact.distanceTo(pad)-.009));
  if(k)maxStep=Math.max(maxStep,last.distanceTo(j.pelvis.position)*mesh.scale.x);
  last.copy(j.pelvis.position);
  let difference=0;
  for(const side of [-1,1]){
   // Follow the same pivot through the forearm and grip hierarchies.
   const fore=j['fore'+side],wrist=j['wrist'+side],hand=j['hand'+side];
   wristCentre(atHand,side).applyQuaternion(hand.quaternion).add(hand.position);
   wristCentre(atArm,side).applyQuaternion(wrist.quaternion).add(wrist.position)
    .applyQuaternion(fore.quaternion).add(fore.position);
   maxWristError=Math.max(maxWristError,atArm.distanceTo(atHand));
   const arm=j['arm'+side];
   alongArm.set(0,-upper,0).applyQuaternion(arm.quaternion);
   alongForearm.set(0,-lower,0).applyQuaternion(fore.quaternion);
   const flex=alongArm.angleTo(alongForearm)*180/Math.PI;
   minElbow=Math.min(minElbow,flex);maxElbow=Math.max(maxElbow,flex);
   maxElbowError=Math.max(maxElbowError,alongArm.add(arm.position).distanceTo(fore.position),
    alongForearm.add(fore.position).distanceTo(atHand));
   const shoe=j['shoe'+side],hip=j['leg'+side].position,knee=j['calf'+side].position;
   if(!k)feet.set(side,{position:shoe.position.clone(),rotation:shoe.quaternion.clone()});
   const foot=feet.get(side);
   assert.ok(foot.position.equals(shoe.position)&&foot.rotation.equals(shoe.quaternion));
   assert.equal(shoe.position.y,0);
   ankle.copy(shoe.position);ankle.y+=ankleHeight;
   assert.ok(Math.abs(knee.distanceTo(ankle)-shin)<1e-6);
   assert.ok(Math.abs(knee.distanceTo(hip)-thigh)<1e-6);
   const d=hip.distanceTo(ankle);
   assert.ok(d<thigh+shin);
   const angle=180-Math.acos((thigh**2+shin**2-d**2)/(2*thigh*shin))*180/Math.PI;
   minBend=Math.min(minBend,angle);maxBend=Math.max(maxBend,angle);
   forward.set(0,0,1).applyQuaternion(j['calf'+side].quaternion);
   const twist=shoe.rotation.y-Math.atan2(forward.x,forward.z);
   maxTwist=Math.max(maxTwist,Math.abs(twist)*180/Math.PI);
   difference-=Math.sign(rig.load)*side*angle;
  }
  if(Math.abs(rig.load)>.55){
   weighted++;
   minDifference=Math.min(minDifference,difference);
  }
  samples++;
 }
 assert.equal(s.laps.length,1);
 laps++;offs+=s.laps[0].offs;
}
for(const venue of venues.filter(v=>!v.plan)){
 const course=circuit(venue.id);
 for(let i=0;i<course.lanes;i++){
  for(const car of classes)lap(course,i,car,laps%48);
 }
 console.log(venue.id,{laps,samples});
}
for(const {mesh} of rigs.values()){
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
}
console.log({weighted,minDifference,maxTwist});
assert.ok(weighted>0&&minDifference>0&&maxTwist<3&&maxStep<.005);
assert.ok(maxSocketError<1e-6&&shut>0&&maxPitch>minPitch);
console.log({shut,maxSocketErrorMm:maxSocketError*1000,minPitch,maxPitch});
assert.ok(maxElbowError<1e-6&&minElbow>0&&maxElbow<150&&minElbow<maxElbow);
console.log({minElbow,maxElbow,maxElbowErrorMm:maxElbowError*1000});
assert.ok(maxWristError<1e-6&&maxFingerError<1e-6);
console.log({samples,laps,offs,maxStepMm:maxStep*1000,minBend,maxBend,
 maxWristErrorMm:maxWristError*1000,maxFingerErrorMm:maxFingerError*1000});

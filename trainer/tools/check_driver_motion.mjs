// Reproduce a race lap per car and lane. Sample the live rig at 60 Hz
// regardless of the host's frame rate. Run from trainer after npm ci.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {steward,statures,floor,thigh,shin} from '../marshal-model.js';
import {ankleHeight} from '../driver-stance.js';
import {drivePose} from '../pilot-scene.js';
import {hold,panelDistance} from '../pilot-model.js';
import {fingerFrame} from '../trigger-hand.js';
import {Session,dt} from '../simulation.js';
import {venues,circuit} from '../track.js';
import {driver} from '../racing.js';
import {classes} from '../classes.js';
import {pilotStation} from '../lanes.js';

const period=Math.round(1/(dt*60)),rigs=new Map();
const target=new Vector3(),ankle=new Vector3(),last=new Vector3();
let samples=0,laps=0,offs=0,maxStep=0,minBend=180,maxBend=0;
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
  if(k)maxStep=Math.max(maxStep,last.distanceTo(j.pelvis.position)*mesh.scale.x);
  last.copy(j.pelvis.position);
  for(const side of [-1,1]){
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
console.log({samples,laps,offs,maxStepMm:maxStep*1000,minBend,maxBend});

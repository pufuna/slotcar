import * as T from 'three';
import {steward} from './marshal-model.js';
import {hold} from './pilot-model.js';
import {fingerFrame} from './trigger-hand.js';
import {drivePose,gaze} from './pilot-scene.js';

window.sheet=(kit,group)=>{
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
 renderer.setDrawingBufferSize(1440,820,1);
 scene.background=new T.Color(0xa6afbb);
 const camera=new T.PerspectiveCamera(20,360/410,.01,6);
 const y=kit?-.162:.104;
 camera.position.set(0,y,kit?2.59:.94);camera.lookAt(0,y,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 scene.add(new T.HemisphereLight(0xfff9f4,0xeed4b9,1.48));
 for(const [x,y,z,k] of [[-.7,1,1,2.4],[1,.55,-1,2.6],[.7,0,1,.62]]){
   const l=new T.DirectionalLight(0xfff9ee,k);l.position.set(x,y,z);scene.add(l);
 }
 renderer.setScissorTest(true);
 for(let cell=0;cell<8;cell++){
  const id=group*8+cell;
  const rig={...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  scene.add(mesh);
  const yaw=kit?.27:[.14,-.6,.88,-.28,-1.28,.42,1.46,0][cell];
  const s={triggerInput:0,pilotBrake:.55,pilotStep:0,clock:1};
  drivePose(rig,s,new T.Vector3(-3*Math.tan(yaw),.4,-3),true);
  j.head.rotation.set(.05,yaw,0,'YXZ');
  gaze(j,1,0);
  mesh.position.copy(j.head.position).negate();
  renderer.setViewport(cell%4*360,cell<4?410:0,360,410);renderer.setScissor(cell%4*360,cell<4?410:0,360,410);
  renderer.render(scene,camera);
  scene.remove(mesh);
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 }
 return renderer.domElement.toDataURL('image/jpeg',.965);
}

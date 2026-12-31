import * as T from 'three';
import {steward} from './marshal-model.js';
import {hold} from './pilot-model.js';
import {fingerFrame} from './trigger-hand.js';
import {drivePose,gaze} from './pilot-scene.js';

window.sheet=(mode,group)=>{
 const blink=mode==='--blink',motion=mode==='--motion';
 const kit=mode==='--kit',hands=mode==='--hands',detail=motion||blink||hands||mode==='--close';
 const [w,h,rows]=detail?[480,640,1]:[360,410,2];
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
 renderer.setDrawingBufferSize(1440,h*rows,1);
 scene.background=new T.Color(0xa6afbb);
 const camera=new T.PerspectiveCamera(20,w/h,.01,6);
 const [y,distance]=motion?[1.284,2.95]:hands?[0,.77]:detail?[.1,.898]:kit?[-.162,2.59]:[.104,.94];
 camera.position.set(0,y,distance);camera.lookAt(0,y,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 scene.add(new T.HemisphereLight(0xfff9f4,0xeed4b9,1.48));
 for(const [x,y,z,k] of [[-.7,1,1,2.4],[1,.55,-1,2.6],[.7,0,1,.62]]){
   const l=new T.DirectionalLight(0xfff9ee,k);l.position.set(x,y,z);scene.add(l);
 }
 renderer.setScissorTest(true);
 for(let cell=0;cell<(detail?3:8);cell++){
  const id=group*8+(detail?2*cell+1:cell);
  const rig={...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  scene.add(mesh);
  const yaw=detail?[.18,-.63,.37][cell]:kit?.27:[.14,-.6,.88,-.28,-1.28,.42,1.46,0][cell];
  const s={triggerInput:detail?cell*.5:0,pilotBrake:.55,pilotStep:0,clock:1};
  drivePose(rig,s,new T.Vector3(-3*Math.tan(yaw),.4,-3),!detail);
  if(!motion){
   j.head.rotation.set(.05,yaw,0,'YXZ');
   gaze(j,blink?[.085,.45,1][cell]:1,blink?.0026:0);
  }
  if(motion){
   mesh.rotation.y=[-.61,.18,2.33][cell];
   mesh.position.x=-.114*Math.sin(mesh.rotation.y);
  }else if(hands){
   mesh.quaternion.setFromEuler(new T.Euler(.18,[1,-.38,-1.2][cell],0,'XYZ'));
   mesh.position.copy(rig.grip.position).applyQuaternion(mesh.quaternion).negate();
  }else mesh.position.copy(j.head.position).negate();
  const left=cell%4*w,bottom=rows===2&&cell<4?h:0;
  renderer.setViewport(left,bottom,w,h);renderer.setScissor(left,bottom,w,h);
  renderer.render(scene,camera);
  scene.remove(mesh);
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 }
 return renderer.domElement.toDataURL('image/jpeg',.965);
}

import * as T from 'three';
import {steward} from './marshal-model.js';
import {localStyle} from './driver-style.js';
import {hold} from './pilot-model.js';
import {fingerFrame} from './trigger-hand.js';
import {drivePose,gaze} from './pilot-scene.js';

window.sheet=(mode,group)=>{
 const legs=mode==='--legs',shoe=mode==='--shoe',body=mode==='--body';
 const smile=mode==='--smile',beard=mode==='--beard',temple=mode==='--temple';
 const full=legs||shoe||body;
 const cap=mode==='--cap',mood=smile||mode==='--mood',cuts=mode==='--cuts';
 const blink=mode==='--blink',motion=mode==='--motion';
 const kit=mode==='--kit',hands=mode==='--hands',detail=beard||temple||full||cap||mood||motion||blink||hands||mode==='--close';
 const [w,h,rows]=detail?[480,640,1]:[360,410,2];
 const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
 renderer.setDrawingBufferSize(1440,h*rows,1);
 scene.background=new T.Color(0xa6afbb);
 const camera=new T.PerspectiveCamera(20,w/h,.01,6);
 const [y,distance]=body?[.85,5.51]:legs?[.48,3.39]:shoe?[.11,1.56]:smile?[.084,.913]:beard?[.074,.789]:temple?[.126,.815]:cap?[.108,1.255]:motion?[1.284,2.95]:hands?[0,.77]:detail?[.1,.898]:kit?[-.162,2.59]:[.104,.94];
 camera.position.set(0,y,distance);camera.lookAt(0,y,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 scene.add(new T.HemisphereLight(0xfff9f4,0xeed4b9,1.48));
 for(const [x,y,z,k] of [[-.7,1,1,2.4],[1,.55,-1,2.6],[.7,0,1,.62]]){
   const l=new T.DirectionalLight(0xfff9ee,k);l.position.set(x,y,z);scene.add(l);
 }
 if(mode==='--sequence'){
  const id=group*8+3;
  const rig={...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  const target=new T.Vector3(),s={pilotBrake:.55,pilotStep:0};
  renderer.setDrawingBufferSize(384,448,1);
  camera.aspect=384/448;
  camera.position.set(0,1.58,.99);
  camera.lookAt(0,1.58,0);camera.updateProjectionMatrix();
  // Feed a repeatable, synthetic exercise to the game rig. Export only
  // real frames, including a full blink on re-entry and the finish.
  window.frameAt=n=>{
   const t=n/20,off=t>=1.15&&t<2.65;
   const load=T.MathUtils.smoothstep(t,.07,.87);
   const exit=T.MathUtils.smoothstep(t,2.65,3.54);
   const yaw=-.32+.59*load-.44*exit;
   target.set(-3*Math.tan(yaw),.328+.069*load,-3);
   s.clock=.45+Math.min(t,3.64);
   s.triggerInput=off?0:.89;
   s.v=off?0:t<1.15?3+6*load:9*exit;
   s.skew=off||t>1.15?0:.518*load;
   s.out=off?2.65-t:0;
   s.finish=t>=3.65?s.clock:null;
   drivePose(rig,s,target,false);
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 92;
 }
 renderer.setScissorTest(true);
 for(let cell=0;cell<(detail?3:8);cell++){
  const id=group*8+(full?[0,5,4][cell]:beard||temple?0:cap?0:mood?3:cuts?[0,3,4,5,7,2,1,6][cell]:detail?2*cell+1:cell);
  const outfit=smile?localStyle({cut:0,tint:0,tone:3,kit:2,beard:1,glasses:0}):beard?localStyle({cut:[5,0,1][cell],tint:[1,5,3][cell],tone:[0,2,4][cell],kit:4,beard:1,glasses:0}):
    temple?localStyle({cut:[0,2,1][cell],tint:[3,0,5][cell],tone:3,glasses:0}):
    cap?localStyle({cut:5,kit:4,print:1,beard:1,glasses:cell===1?1:0}):undefined;
  const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  scene.add(mesh);
  const yaw=beard?[.025,-.76,1.28][cell]:temple?[-.71,.89,1.36][cell]:cap?[0,-.74,1.52][cell]:mood?-.16:cuts?[-.33,.16,.78,-1.03,1.96,-1.83,-.64,1.52][cell]:detail?[.18,-.63,.37][cell]:kit?.27:[.14,-.6,.88,-.28,-1.28,.42,1.46,0][cell];
  const s={triggerInput:detail?cell*.5:0,pilotBrake:.55,pilotStep:0,clock:1};
  if(mood)Object.assign(s,[{v:9,skew:.51,triggerInput:.96},{out:1.21},{finish:23.41}][cell]);
  drivePose(rig,s,new T.Vector3(-3*Math.tan(yaw),.4,-3),!detail);
  if(!motion&&!full){
   j.head.rotation.set(.05,yaw,0,'YXZ');
   gaze(j,blink?[.085,.45,1][cell]:mood?j.eyes.scale.y:1,blink?.0026:0);
  }
  if(full){
   mesh.rotation.y=[-.21,1.29,-2.61][cell];
   if(shoe){
    const foot=j.shoe1.position.clone().applyQuaternion(mesh.quaternion);
    camera.position.set(foot.x,y+.32,distance+foot.z);
    camera.lookAt(foot.x,y,foot.z);
   }
  }else if(motion){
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

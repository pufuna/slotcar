import * as T from 'three';
import {steward,contacts,fitting} from './marshal-model.js';
import {localStyle} from './driver-style.js';
import {hold} from './pilot-model.js';
import {fingerFrame} from './trigger-hand.js';
import {followTail} from './driver-tail.js';
import {drivePose,gaze} from './pilot-scene.js';

window.sheet=(mode,group,options={})=>{
 const fibres=mode==='--fibres';
 const features=mode==='--features';
 const instep=mode==='--instep';
 const legs=mode==='--legs',shoe=instep||mode==='--shoe',body=mode==='--body';
 const smile=mode==='--smile',beard=mode==='--beard',temple=mode==='--temple';
 const tailoring=mode==='--tailoring',folds=mode==='--folds';
 const balance=mode==='--balance',full=legs||shoe||body||balance||tailoring||folds;
 const specs=mode==='--specs',ears=mode==='--ears',lenses=mode==='--lenses';
 const taper=mode==='--taper',rim=mode==='--rim',flax=mode==='--flax',crown=mode==='--crown',fringe=mode==='--fringe',fade=mode==='--fade',whorl=mode==='--whorl';
 const binding=mode==='--binding',coil=mode==='--coil',band=binding||mode==='--band';
 const tips=mode==='--tips',tails=mode==='--tails';
 const tie=tips||tails||coil||band||mode==='--tie',sweep=mode==='--sweep',part=taper||rim||flax||sweep||crown||fringe||fade||whorl||mode==='--part';
 const nape=mode==='--nape',comb=mode==='--comb';
 const cap=mode==='--cap',mood=smile||mode==='--mood',cuts=mode==='--cuts';
 const blink=mode==='--blink',motion=mode==='--motion';
 const elbow=mode==='--elbow',upper=mode==='--upper';
 const cuff=mode==='--cuff',watch=mode==='--watch',wrist=cuff||watch;
 const kit=mode==='--kit',hands=wrist||mode==='--hands',detail=features||specs||ears||tie||part||elbow||upper||comb||nape||beard||temple||full||cap||mood||motion||blink||hands||mode==='--close';
 const [w,h,rows]=detail?[480,640,1]:[360,410,2];
 const renderer=new T.WebGLRenderer({antialias:!fibres||!options.noAA}),scene=new T.Scene();
 renderer.setDrawingBufferSize(1440,h*rows,1);
 scene.background=new T.Color(0xa6afbb);
 const camera=new T.PerspectiveCamera(20,w/h,.01,6);
 const [y,distance]=features?[.063,.625]:specs?[.105,.634]:ears?[.091,.382]:taper?[.107,.434]:rim?[.198,.452]:flax?[.165,.777]:crown?[.153,.789]:fringe?[.163,.706]:fade?[.127,.797]:whorl?[.115,.86]:part?[.16,.727]:tips?[.018,.565]:tails?[.049,.768]:binding?[.11,.345]:coil?[.158,.514]:band?[.084,.615]:tie?[.088,1.21]:comb?[.134,.791]:nape?[.112,.864]:body||balance?[.85,5.51]:tailoring?[.774,1.66]:folds?[.433,1.59]:legs?[.48,3.39]:shoe?[.11,1.56]:smile?[.084,.913]:beard?[.074,.789]:temple?[.126,.815]:cap?[.108,1.255]:elbow?[0,1.22]:upper?[1.224,2.66]:motion?[1.284,2.95]:wrist?[0,.49]:hands?[0,.77]:detail?[.1,.898]:kit?[-.162,2.59]:[.104,.94];
 camera.position.set(0,y,distance);camera.lookAt(0,y,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 scene.add(new T.HemisphereLight(0xfff9f4,0xeed4b9,1.48));
 for(const [x,y,z,k] of [[-.7,1,1,2.4],[1,.55,-1,2.6],[.7,0,1,.62]]){
   const l=new T.DirectionalLight(0xfff9ee,k);l.position.set(x,y,z);scene.add(l);
 }
 function ground(id,mesh){
  const {base}=contacts(id,true);
  base.rotation.copy(mesh.rotation);
  scene.add(base);
  return base;
 }
 // Lock the lens to the controller rather than the wrist. The same
 // framing now exposes gaps and collisions throughout a trigger stroke.
 if(mode==='--nails'||mode==='--grasp'||mode==='--squeeze'){
  const id=group*8+3;
  const rig={...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,grip}=rig;
  scene.add(mesh);
  const target=new T.Vector3(-3,.3,-1.3);
  const show=(power,pitch,yaw,x,y,z,d)=>{
   mesh.position.set(0,0,0);
   drivePose(rig,{clock:3,v:8,triggerInput:power,pilotBrake:.55,pilotStep:0},target,false);
   mesh.quaternion.setFromEuler(new T.Euler(pitch,yaw,0,'XYZ')).multiply(grip.rotation.clone().invert());
   mesh.position.set(x,y,z).applyQuaternion(grip.rotation).add(grip.position)
    .applyQuaternion(mesh.quaternion).negate();
   camera.position.set(0,0,d);
   camera.lookAt(0,0,0);
   camera.updateProjectionMatrix();
   renderer.render(scene,camera);
  };
  if(mode==='--squeeze'){
   renderer.setDrawingBufferSize(448,496,1);
   camera.aspect=448/496;
   window.frameAt=n=>{
    const a=n*Math.PI/32;
    show(.5-.5*Math.cos(a*2),-.15+.25*Math.sin(a),-.56+1.14*Math.sin(a),.006,.018,.036,.603);
    return renderer.domElement.toDataURL();
   };
   return 64;
  }
  const views=mode==='--nails'?[
   [0,.08,-1.41,.027,.059,.054,.323],
   [.5,.14,-.94,.027,-.022,.013,.295],
   [1,.24,-.12,.004,.004,.046,.273]
  ]:[
   [0,-.55,-.81,.013,.006,.003,.55],
   [.5,-.05,-1.57,.026,.027,.027,.614],
   [1,-.38,.73,.006,.005,.028,.48]
  ];
  renderer.setDrawingBufferSize(1440,640,1);
  camera.aspect=480/640;
  renderer.setScissorTest(true);
  for(const [i,args] of views.entries()){
   renderer.setViewport(480*i,0,480,640);
   renderer.setScissor(480*i,0,480,640);
   show(...args);
  }
  return renderer.domElement.toDataURL('image/jpeg',.974);
 }
 // Rotate the rig as a whole, keeping the focus on one side of the
 // face. The path starts in three-quarter view and passes behind the
 // ear. This isolates the shape and lighting from the blink controller.
 if(mode==='--contour'){
  const w=432,h=476;
  renderer.setDrawingBufferSize(w,h,1);
  camera.aspect=w/h;
  camera.position.set(0,.086,.838);
  camera.lookAt(0,.086,0);
  camera.updateProjectionMatrix();
  const outfit=localStyle({cut:2,tint:2,tone:3,kit:4,glasses:0});
  const rig={...steward(0,true,outfit),id:0,grip:hold(0),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},new T.Vector3(0,.45,-3),true);
  j.head.rotation.set(.039,0,0,'YXZ');
  gaze(j,1,0);
  scene.add(mesh);
  window.frameAt=n=>{
   const t=n*Math.PI/40;
   mesh.rotation.y=-1.38+1.08*Math.cos(t);
   mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
   mesh.position.x-=.024*Math.sin(mesh.rotation.y);
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 80;
 }
 // A close view from the aisle. Turn the head through the same
 // angles in both builds, leaving the elastic and the tip visible.
 if(mode==='--gather'||mode==='--flick'||fibres){
  const flick=fibres||mode==='--flick';
  const id=0,outfit=localStyle({cut:3,tint:2,tone:3,kit:4,glasses:0});
  const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},new T.Vector3(0,.35,-2),true);
  mesh.rotation.y=flick?Math.PI:-2.41;
  mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
  scene.add(mesh);
  const width=flick?480:416,height=464;
  renderer.setDrawingBufferSize(width,height,fibres&&options.double?2:1);
  camera.aspect=width/height;
  if(flick){
   camera.position.set(0,.045,.749);
   camera.lookAt(0,.045,0);
  }else{
   camera.position.set(.033,.077,1.016);
   camera.lookAt(.033,.077,0);
  }
  camera.updateProjectionMatrix();
  function turn(frame){
   // A stationary rear camera shows the ends after each turn stops.
   if(flick){
    const shift=(start,span)=>T.MathUtils.smoothstep(frame,start,start+span);
    rig.yaw=.49*shift(7,8)-.98*shift(37,13)+.49*shift(71,10);
    j.head.rotation.set(.075,rig.yaw,0,'YXZ');
    gaze(j,1,0,0,followTail(rig,1/30));
    return;
   }
   const t=frame*Math.PI/48;
   rig.yaw=.84*Math.tanh(1.71*Math.cos(t));
   j.head.rotation.set(.122+.111*Math.sin(2*t+.45),rig.yaw,.031*Math.sin(t),'YXZ');
   gaze(j,1,0,0,followTail(rig,1/20));
  }
  for(let n=-48;n<0;n++)turn(n);
  // Simulate each time step in order even when saving only the six
  // views for the screen-space coverage check.
  const picks=[0,24,30,44,53,63];
  let last=-1;
  window.frameAt=n=>{
   const frame=fibres?picks[n]:n;
   while(last<frame)turn(++last);
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return fibres?picks.length:flick?120:96;
 }
 // Side and rear view check. Hold the lens relative to the shoulders so
 // a rotation of the head cannot hide stretching at the collar.
 if(mode==='--throat'||mode==='--pivot'||mode==='--line'){
  const still=mode!=='--pivot',line=mode==='--line';
  const w=still?480:416,h=still?600:480;
  renderer.setDrawingBufferSize(still?3*w:w,h,1);
  camera.aspect=w/h;
  camera.position.set(0,.053,line?.718:still?1.13:1.04);
  camera.lookAt(0,.053,0);
  camera.updateProjectionMatrix();
  function actor(cell){
   const outfit=localStyle({cut:line?[5,1,2][cell]:[2,0,3][cell],tone:3,tint:cell?2:0,kit:4,glasses:0});
   const rig={...steward(0,true,outfit),id:0,grip:hold(0),finger:fingerFrame(),yaw:0,pitch:0};
   const {mesh,joints:j}=rig;
   drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},new T.Vector3(0,.45,-3),true);
   mesh.rotation.y=still?(line?[2.1,-1.7,-2.62]:[1.46,1.12,-2.29])[cell]:1.57;
   mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
   scene.add(mesh);
   function draw(yaw,pitch){
    j.head.rotation.set(pitch,yaw,0,'YXZ');
    gaze(j,1,0);
    renderer.render(scene,camera);
   }
   return {draw,mesh};
  }
  if(still){
   renderer.setScissorTest(true);
   for(let i=0;i<3;i++){
    renderer.setViewport(i*w,0,w,h);renderer.setScissor(i*w,0,w,h);
    const {draw,mesh}=actor(i);
    draw(line?[0,.22,.77][i]:[.018,.88,.58][i],line?[.14,.36,.15][i]:[.05,.43,.69][i]);
    if(line&&i===2){
     // Rotate the camera, lights and pilot together. All three are
     // stationary relative to one another, so the hairline, its
     // lighting and the shadows should all stay put on screen.
     const gl=renderer.getContext();
     function sample(){
      const pixels=new Uint8Array(4*w*h);
      gl.readPixels(i*w,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
     }
     const before=sample();
     scene.add(camera);
     scene.rotation.y=Math.PI;
     renderer.render(scene,camera);
     const after=sample();
     let error=0;
     for(let k=0;k<before.length;k++)error+=Math.abs(before[k]-after[k]);
     const mean=error/(3*w*h);
     console.info('Head lighting mean difference',mean);
     if(mean>.32)throw Error('World rotation changed head lighting by '+mean);
     scene.rotation.y=0;
     renderer.render(scene,camera);
    }
    scene.remove(mesh);
   }
   return renderer.domElement.toDataURL('image/jpeg',.98);
  }
  const {draw}=actor(0);
  window.frameAt=n=>{
   const t=n*Math.PI/48;
   draw(.94*Math.sin(t),.4-.35*Math.cos(2*t));
   return renderer.domElement.toDataURL();
  };
  return 96;
 }
 // A stationary pose and a moving key isolate material changes from
 // expression, camera and hairstyle. The two endpoints join seamlessly.
 if(mode==='--studio'||mode==='--sweepkey'){
  const strip=mode==='--studio',id=group*8;
  const outfit=localStyle({cut:0,tint:2,tone:group||3,kit:4,glasses:0});
  const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},
    new T.Vector3(0,.35,-2),true);
  j.head.rotation.set(.044,-.29,0,'YXZ');
  gaze(j,1,-.0006);
  mesh.position.copy(j.head.position).negate();
  scene.clear();
  const key=new T.DirectionalLight(0xfff0db,3.8);
  scene.add(mesh,key,new T.HemisphereLight(0xe4efff,0xf5d8c6,1.08));
  const [width,height]=strip?[480,640]:[384,480];
  renderer.setDrawingBufferSize(width*(strip?3:1),height,1);
  camera.aspect=width/height;
  camera.position.set(0,.086,.934);camera.lookAt(0,.086,0);
  camera.updateProjectionMatrix();
  function light(a){
   key.position.set(Math.sin(a),.46+.2*Math.cos(a),Math.cos(a));
   renderer.render(scene,camera);
  }
  if(strip){
   renderer.setScissorTest(true);
   for(let i=0;i<3;i++){
    renderer.setViewport(i*width,0,width,height);renderer.setScissor(i*width,0,width,height);
    light([-1.38,.14,1.91][i]);
   }
   return renderer.domElement.toDataURL('image/jpeg',.98);
  }
  window.frameAt=n=>{
   light(-1.48+2*Math.PI*n/96);
   return renderer.domElement.toDataURL();
  };
  return 96;
 }
 if(mode==='--sight'||mode==='--focus'){
  const id=group*8;
  const rig={...steward(id,true,localStyle({cut:1,tint:1,tone:2,glasses:0})),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  const {mesh,joints:j}=rig;
  drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},new T.Vector3(0,.3,-1),true);
  mesh.position.copy(j.head.position).negate();
  camera.position.set(0,.103,.461);
  camera.lookAt(0,.102,0);
  camera.aspect=480/252;camera.updateProjectionMatrix();
  function look(yaw,open,shift){
   j.head.rotation.set(.01,yaw,0,'YXZ');
   gaze(j,open,shift);
   renderer.render(scene,camera);
  }
  if(mode==='--sight'){
   renderer.setDrawingBufferSize(1440,252,1);
   renderer.setScissorTest(true);
   for(let i=0;i<3;i++){
    renderer.setViewport(i*480,0,480,252);renderer.setScissor(i*480,0,480,252);
    look(0,[1,.51,.085][i],.0022);
   }
   return renderer.domElement.toDataURL('image/jpeg',.98);
  }
  renderer.setDrawingBufferSize(480,252,1);
  window.frameAt=n=>{
   const t=n/24,step=(a,b)=>T.MathUtils.smoothstep(t,a,b);
   const shift=step(.16,.29)-2*step(1.34,1.51)+step(2.42,2.63);
   const yaw=step(.31,.9)-2*step(1.53,2.13)+step(2.61,3.22);
   const close=step(1.32,1.45)-step(1.51,1.73)+step(2.52,2.65)-step(2.69,2.89);
   look(.23*yaw,1-.915*close,shift*.0026);
   return renderer.domElement.toDataURL();
  };
  return 80;
 }
 if(mode==='--follow'){
  const id=group*8,outfit=localStyle({cut:3,tint:3,tone:2,glasses:0});
  const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  const target=new T.Vector3(),s={v:8,triggerInput:.5,pilotBrake:.55,pilotStep:0};
  renderer.setDrawingBufferSize(384,432,1);
  camera.aspect=384/432;
  camera.position.set(0,.098,1.09);
  camera.lookAt(0,.086,0);camera.updateProjectionMatrix();
  const {mesh,joints:j}=rig;
  mesh.rotation.y=Math.PI;
  window.frameAt=n=>{
   const t=n/20,step=(a,b)=>T.MathUtils.smoothstep(t,a,b);
   const yaw=.98*step(.18,.7)-1.96*step(1.23,1.98)+.98*step(2.62,3.06);
   target.set(-3*Math.tan(yaw),.34,-3);
   mesh.position.set(0,0,0);s.clock=1+t;
   drivePose(rig,s,target,false);
   mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 80;
 }
 if(lenses||mode==='--turn'){
  const id=0,outfit=localStyle({cut:group,tint:5,tone:3,glasses:lenses?1:0});
  const rig={...steward(id,true,outfit),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  renderer.setDrawingBufferSize(384,432,1);
  camera.aspect=384/432;
  camera.position.set(0,.153,.897);
  camera.lookAt(0,.104,0);camera.updateProjectionMatrix();
  drivePose(rig,{clock:1,v:0,triggerInput:0,pilotBrake:.55,pilotStep:0},new T.Vector3(0,.3,-1),true);
  const {mesh,joints:j}=rig;
  j.head.rotation.set(.05,0,0,'YXZ');gaze(j,1,0);
  window.frameAt=n=>{
   mesh.rotation.y=lenses?1.26*Math.sin(Math.PI*2*n/80):-Math.PI*2*n/80;
   mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 80;
 }
 if(mode==='--press'||mode==='--reach'){
  const reach=mode==='--reach',id=group*8+(reach?3:6);
  const rig={...steward(id,true),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  const target=new T.Vector3(),s={v:8,pilotBrake:.55,pilotStep:0};
  renderer.setDrawingBufferSize(512,416,1);
  camera.aspect=512/416;
  camera.position.set(0,0,reach?1.34:.68);
  camera.lookAt(0,0,0);camera.updateProjectionMatrix();
  const centre=rig.grip.position.clone();
  window.frameAt=n=>{
   const t=n/20,cycle=Math.PI*2*t/4;
   target.set(-5*Math.cos(cycle),.3,-1.3);
   s.clock=3+t;s.triggerInput=.5-.5*Math.cos(2*cycle);
   const {mesh}=rig;
   mesh.position.set(0,0,0);
   drivePose(rig,s,target,false);
   if(reach){
    mesh.rotation.set(.03,1.28+.61*Math.sin(cycle),0,'XYZ');
    mesh.position.copy(rig.joints['fore-1'].position).applyQuaternion(mesh.quaternion).negate();
    mesh.position.x-=.132;mesh.position.y-=.036;
   }else{
    mesh.quaternion.setFromEuler(new T.Euler(.18,1.35+.46*Math.sin(cycle),0,'XYZ'));
    mesh.position.copy(centre).applyQuaternion(mesh.quaternion).negate();
   }
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 80;
 }
 if(mode==='--rhythm'||mode==='--lineup'){
  const still=mode==='--lineup';
  const people=still?[0,5,4,6,2,7]:[4];
  const width=still?340:336,height=still?688:608;
  renderer.setDrawingBufferSize(people.length*width,height,1);
  renderer.setScissorTest(true);
  camera.aspect=width/height;
  camera.position.set(0,1.05,5.55);
  camera.lookAt(0,.847,0);camera.updateProjectionMatrix();
  const target=new T.Vector3();
  const actors=people.map((i,cell)=>{
   const id=group*8+i;
   const rig={...fitting(undefined,id),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
   scene.add(rig.mesh);
   rig.mesh.rotation.y=still?[-.18,1.45,-.58,2.77,-1.37,.33][cell]:-.73;
   const shadow=ground(id,rig.mesh);
   shadow.visible=rig.mesh.visible=false;
   return {rig,shadow,s:{pilotBrake:.55,pilotStep:0}};
  });
  // Identical race cues reveal differences between pilots. The camera
  // is fixed throughout the start, two passes, deslot and restart.
  function capture(t){
   const ramp=(a,b)=>T.MathUtils.smoothstep(t,a,b);
   const yaw=-.84+1.81*ramp(.68,1.82)-1.9*ramp(2.1,3.54)+1.16*ramp(5.58,6.52);
   const off=t>=4.02&&t<5.52;
   const pace=ramp(.43,.9)-(off?1:0)-(1-ramp(5.52,5.89))*(t>=5.52?1:0);
   const corner=ramp(1.33,1.93)-ramp(2.07,2.64)+ramp(3.21,3.88)-ramp(4.02,4.33);
   target.set(-2.2*Math.tan(yaw),.34,-2.2);
   actors.forEach(({rig,shadow,s},cell)=>{
    s.clock=t+.5;
    s.v=pace*(11-6*corner);
    s.out=off?5.52-t:0;
    s.skew=pace*corner*.49;
    s.triggerInput=pace*(1-.82*corner);
    drivePose(rig,s,target,false);
    shadow.visible=rig.mesh.visible=true;
    renderer.setViewport(cell*width,0,width,height);
    renderer.setScissor(cell*width,0,width,height);
    renderer.render(scene,camera);
    shadow.visible=rig.mesh.visible=false;
   });
   return still?renderer.domElement.toDataURL('image/jpeg',.97):renderer.domElement.toDataURL();
  }
  if(still)return capture(1.89);
  window.frameAt=n=>capture(n/16);
  return 116;
 }
 if(mode==='--shift'||mode==='--lower'){
  const lower=mode==='--lower',id=group*8+4;
  const rig={...(lower?fitting(undefined,id):steward(id,true)),id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  scene.add(rig.mesh);
  rig.mesh.rotation.y=lower?-.54:-.12;
  ground(id,rig.mesh);
  const [width,height]=lower?[384,540]:[320,640];
  renderer.setDrawingBufferSize(width,height,1);
  camera.aspect=width/height;
  camera.position.set(0,lower?.715:1.13,lower?3.29:5.51);
  camera.lookAt(0,lower?.47:.847,0);camera.updateProjectionMatrix();
  const target=new T.Vector3(),s={pilotBrake:.55,pilotStep:0};
  // Two passes in front of one pilot, followed by a brief deslot.
  window.frameAt=n=>{
   const t=n/20,off=t>=3.55&&t<4.9;
   const move=(a,b)=>T.MathUtils.smoothstep(t,a,b);
   const yaw=-.97+1.94*move(.2,1.17)-1.9*move(1.81,2.93)+1.08*move(4.85,5.91);
   target.set(-2.2*Math.tan(yaw),.34,-2.2);
   s.clock=t+.5;
   s.v=off?0:8;
   s.out=off?4.9-t:0;
   s.triggerInput=off?0:.45+.46*Math.cos(4.9*t);
   drivePose(rig,s,target,false);
   renderer.render(scene,camera);
   return renderer.domElement.toDataURL();
  };
  return 128;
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
  const id=tails?[2,16,37][cell]:features?group*8+[0,2,6][cell]:wrist?[6,37,28][cell]:group*8+(balance?4:full?[0,5,4][cell]:beard||temple?0:cap?0:mood?3:cuts?[0,3,4,5,7,2,1,6][cell]:detail?2*cell+1:cell);
  const outfit=tails?undefined:tips?localStyle({cut:3,tint:[8,2,5][cell],tone:3,glasses:0}):specs||ears?localStyle({cut:[0,5,3][cell],tone:[3,0,4][cell],glasses:specs?1:0,tint:[5,2,1][cell]}):
    coil||band?localStyle({cut:coil?4:3,tint:[8,2,5][cell],tone:3,glasses:0}):
    tie?localStyle({cut:[3,3,4][cell],tint:[8,3,5][cell],tone:3,glasses:0}):
    taper?localStyle({cut:[0,1,3][cell],tint:[5,2,1][cell],tone:3,glasses:0}):
    rim?localStyle({cut:[0,1,0][cell],tint:[8,1,5][cell],tone:3,glasses:0}):
    flax?localStyle({cut:[0,1,0][cell],tint:[5,8,8][cell],tone:3,glasses:0}):
    crown?localStyle({cut:[1,0,1][cell],tint:[8,5,1][cell],tone:3,glasses:0}):
    fringe?localStyle({cut:1,tint:[1,5,8][cell],tone:3,glasses:0}):
    fade?localStyle({cut:[1,2,0][cell],tint:[2,0,5][cell],tone:3,glasses:0}):
    whorl?localStyle({cut:[0,1,2][cell],tint:[2,5,0][cell],tone:3,glasses:0}):
    sweep?localStyle({cut:0,tint:[8,0,5][cell],tone:3,glasses:0}):part?localStyle({cut:cell,tint:[2,5,0][cell],tone:3,glasses:0}):nape?localStyle({cut:[0,2,5][cell],tint:[5,0,1][cell],tone:3,glasses:0}):
    comb?localStyle({cut:[1,3,4][cell],tint:[5,8,2][cell],tone:3,glasses:0}):
    smile?localStyle({cut:0,tint:0,tone:3,kit:2,beard:1,glasses:0}):beard?localStyle({cut:[5,0,1][cell],tint:[1,5,3][cell],tone:[0,2,4][cell],kit:4,beard:1,glasses:0}):
    temple?localStyle({cut:[0,2,1][cell],tint:[3,0,5][cell],tone:3,glasses:0}):
    cap?localStyle({cut:5,kit:4,print:1,beard:1,glasses:cell===1?1:0}):undefined;
  // Away from the stations the cable ends have no sockets to rest in.
  const actor=full?fitting(outfit,id):steward(id,true,outfit);
  const rig={...actor,id,grip:hold(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j}=rig;
  scene.add(mesh);
  const yaw=features?[.45,-1.02,1.56][cell]:specs?[.04,.71,1.52][cell]:ears?[-1.12,-1.56,2.13][cell]:taper?[-1.28,3.14,1.71][cell]:rim?[2.14,-1.35,.96][cell]:flax?[.91,-1.15,2.14][cell]:crown?[1.23,-.88,2.88][cell]:fringe?[.025,-.76,1.27][cell]:fade?[-1.38,1.3,-1.62][cell]:whorl?[.17,-2.36,2.4][cell]:sweep?[-.55,0,.91][cell]:part?[-.03,.86,-.47][cell]:tips?[-1.68,Math.PI,2.4][cell]:tails?[-2.08,Math.PI,2.18][cell]:binding?[-1.83,-2.62,2.25][cell]:coil||band?[-1.86,Math.PI,2.42][cell]:tie?[-1.92,3.141,2.4][cell]:nape?[2.36,3.141,-2.62][cell]:comb?[-1.03,-1.83,2.38][cell]:balance?[-1,0,1][cell]:beard?[.025,-.76,1.28][cell]:temple?[-.71,.89,1.36][cell]:cap?[0,-.74,1.52][cell]:mood?-.16:cuts?[-.33,.16,.78,-1.03,1.96,-1.83,-.64,1.52][cell]:detail?[.18,-.63,.37][cell]:kit?.27:[.14,-.6,.88,-.28,-1.28,.42,1.46,0][cell];
  const s={triggerInput:detail?cell*.5:0,pilotBrake:.55,pilotStep:0,clock:1};
  if(wrist||elbow||upper)Object.assign(s,{v:8,clock:3});
  if(balance||tailoring||folds)Object.assign(s,{triggerInput:.8,v:8});
  if(mood)Object.assign(s,[{v:9,skew:.51,triggerInput:.96},{out:1.21},{finish:23.41}][cell]);
  drivePose(rig,s,wrist||elbow||upper?new T.Vector3([-6,6,6][cell],.3,-1):new T.Vector3(-3*Math.tan(yaw),.4,-3),!detail);
  if(!motion&&!full){
   j.head.rotation.set(features?-.067:.05,features||specs||ears||tie||part||nape||comb||cuts||temple?0:yaw,0,'YXZ');
   gaze(j,blink?[.085,.45,1][cell]:mood?j.eyes.scale.y:1,blink?.0026:0);
  }
  let shadow;
  if(full){
   mesh.rotation.y=instep?[0,.83,2.52][cell]:balance?-.12:tailoring?[-.03,1.9,-2.89][cell]:folds?[.33,1.47,2.77][cell]:[-.21,1.29,-2.61][cell];
   shadow=ground(id,mesh);
   camera.position.set(0,y+.28,distance);camera.lookAt(0,y,0);
   if(shoe){
    const foot=j.shoe1.position.clone().applyQuaternion(mesh.quaternion);
    if(instep){
     const centre=new T.Vector3(0,.067,[.084,.055,.022][cell])
      .applyQuaternion(j.shoe1.quaternion).applyQuaternion(mesh.quaternion).add(foot);
     camera.position.copy(centre).add(new T.Vector3(0,[.66,.35,.13][cell],[.395,.984,1.005][cell]));
     camera.lookAt(centre);
    }else{
     camera.position.set(foot.x,y+.32,distance+foot.z);
     camera.lookAt(foot.x,y,foot.z);
    }
   }
  }else if(features||specs||ears||tie||part||nape||comb||cuts||temple){
   // Turn the whole pilot for rear views so the neck stays neutral.
   mesh.rotation.y=yaw;
   if(binding)mesh.rotation.x=[.21,.66,.097][cell];
   if(part)mesh.rotation.x=taper?0:rim?[.56,.024,.372][cell]:flax?[.34,.52,.56][cell]:crown?[.52,.68,.38][cell]:fringe?[.019,.138,.027][cell]:fade?0:whorl?1.12:sweep?[.232,.105,.341][cell]:.175;
   mesh.position.copy(j.head.position).applyQuaternion(mesh.quaternion).negate();
   if(whorl||crown||flax||rim){
    // Pivot through the head centre rather than the neck joint.
    mesh.position.sub(new T.Vector3(0,.11,0).applyQuaternion(mesh.quaternion));
    mesh.position.y+=.11;
   }
   if(taper)mesh.position.x-=[-.026,0,-.021][cell];
   if(rim)mesh.position.x-=[.028,-.016,-.026][cell];
   if(ears)mesh.position.x-=.074*Math.cos(yaw)*Math.sign(-yaw)-.014*Math.sin(yaw);
   if(features)mesh.position.x-=[.028,-.046,.045][cell];
   if(specs)mesh.position.x-=[0,.036,.046][cell];
   if(binding){
    const knot=new T.Vector3(-.003,.102,-.117);
    mesh.position.sub(knot.applyQuaternion(j.head.quaternion).applyQuaternion(mesh.quaternion));
    mesh.position.y+=.11;
   }else if(tips||tails)mesh.position.x+=.145*Math.sin(yaw);
   else if(coil||band)mesh.position.x+=(coil?.115:.122)*Math.sin(yaw);
   else if(tie)mesh.position.x+=[-.07,0,.033][cell];
  }else if(elbow||upper){
   const side=cell===1?-1:1;
   mesh.rotation.y=(elbow?[-1.62,1.06,-2.62]:[-1.53,.61,-2.3])[cell];
   if(elbow){
    mesh.position.copy(j['fore'+side].position).applyQuaternion(mesh.quaternion).negate();
    mesh.position.x-=[-.045,.081,.021][cell];
    mesh.position.y-=.036;
   }else mesh.position.x=-.16*Math.sin(mesh.rotation.y);
  }else if(motion){
   mesh.rotation.y=[-.61,.18,2.33][cell];
   mesh.position.x=-.114*Math.sin(mesh.rotation.y);
  }else if(wrist){
   const angles=(watch?[[-.04,-.95,.1],[.51,-1.27,.1],[-.32,-1.36,.06]]:
    [[.06,1.28,-.05],[.45,1.61,.12],[-.31,1.2,-.08]])[cell];
   mesh.quaternion.setFromEuler(new T.Euler(...angles,'XYZ'));
   const joint=j[watch?'fore1':'fore-1'];
   mesh.position.set(0,-.268,0).applyQuaternion(joint.quaternion)
    .add(joint.position).applyQuaternion(mesh.quaternion).negate();
  }else if(hands){
   mesh.quaternion.setFromEuler(new T.Euler(.18,[1,-.38,-1.2][cell],0,'XYZ'));
   mesh.position.copy(rig.grip.position).applyQuaternion(mesh.quaternion).negate();
  }else mesh.position.copy(j.head.position).negate();
  const left=cell%4*w,bottom=rows===2&&cell<4?h:0;
  renderer.setViewport(left,bottom,w,h);renderer.setScissor(left,bottom,w,h);
  renderer.render(scene,camera);
  if(shadow){
   scene.remove(shadow);shadow.geometry.dispose();shadow.material.dispose();
  }
  scene.remove(mesh);
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 }
 return renderer.domElement.toDataURL('image/jpeg',.965);
}

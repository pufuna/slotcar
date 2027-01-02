import {instruments,instrumentCamera,storedMicrometer} from './bench-instruments.js';
import {placeRoll,rollCamera,withRunningPair} from './bench-roll.js';
import {BenchZoom} from './bench-zoom.js';
import {benchDetail} from './race-detail.js';
import {restFrame} from './setup-block.js';
import {benchLayer} from './graphics.js';
import {benchPass,coversView} from './bench-view.js';
import {inspectPin,pinViews} from './euro-mounts.js';
import {frontViews,frontAxle} from './formula-spec.js';
import {playViews} from './fr4.js';
import {axleReading,gaugeTarget,drawAxleGauge} from './axle-gauge.js';
import {markModel} from './technical-mark.js';
import {fitLaneSticker} from './lane-sticker.js';
import {bellDisplay,bellViews} from './bell-view.js';
import {bearingDisplay} from './euro-bearing.js';
import {bushDisplay,spindleDisplay} from './axle-view.js';
import {axialDisplay} from './bearing-view.js';
import {brushDisplay} from './brush-view.js';
import {motorDisplay} from './motor-view.js';
import {withBareFrame} from './inspection.js';
import {rowPosition,roomYaw,hallView} from './hall-plan.js';
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {targets,pointers} from './bench-targets.js';
import {tray,spareClass,slots as models} from './drawer.js';
import {bench} from './pit-bench.js';
import {pairTray} from './bench-pair.js';
import {tyreDrawer} from './tyre-drawer.js';
import {buildModel,liveries,previewCoat} from './model.js';
import {checkDesk} from './pit-parts.js';

function release(group){
 if(!group)return;
 group.restoreFillets?.();
 group.removeFromParent();
 group.traverse(mesh=>{
  mesh.geometry?.dispose();mesh.material?.map?.dispose();mesh.material?.dispose();
  mesh.shadow?.dispose();
 });
}
function car({id,tyres,setup},paint,spare=false,lane,atBench=false){
 const model=buildModel(id,paint,false,tyres,spare,setup,undefined,lane?.entry);
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  // Simplify paint on spare cars and photo stages. The shadow shader
  // also maps the contact patch into the centre of its larger sun plane,
  // even indoors with zero sunlight. Stripping it stretches the patch.
  const m=mesh.material;
  if(!atBench&&!m.castOffset){
   m.onBeforeCompile=T.Material.prototype.onBeforeCompile;
   m.customProgramCacheKey=T.Material.prototype.customProgramCacheKey;
  }
  if(m.map?.image?.width>1024){
   const src=m.map.image,small=document.createElement('canvas');
   small.width=1024;small.height=Math.round(1024*src.height/src.width);
   small.getContext('2d').drawImage(src,0,0,small.width,small.height);
   m.map.image=small;
  }
  mesh.castShadow=!m.transparent;
 });
 if(lane){
  // Supply the local coordinates normally written by the hall lacquer
  // shader. Project the lane spot before converting the model to mm.
  const surface=model.getObjectByName(id+'-lexan').material;
  surface.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 panelPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n panelPos=position;');
   shader.fragmentShader='varying vec3 panelPos;\n'+shader.fragmentShader;
  };
  if(lane.number)fitLaneSticker(model,id,lane);
  if(lane.entry)markModel(model,id,setup?.frame,lane.entry);
 }
 model.scale.multiplyScalar(1000);
 return model;
}
export {car as displayCar,release as releaseDisplay};
function updateSeat(root,entry,display){
 root.parked?.restore();root.parked=null;
 const {data,profile,paint,name,number,color}=entry,o=checkDesk(data);
 function part(key,values,make){
  const signature=JSON.stringify(values);
  if(root[key]?.signature!==signature){
   release(root[key]);
   root[key]=make();root[key].signature=signature;root.add(root[key]);
  }
  return root[key];
 }
 const rolling=display&&entry.task==='roll';
 const wheelCase=display&&entry.wheelCase;
 if(root.wheelCase&&!wheelCase){release(root.wheelCase);root.wheelCase=null}
 // Borrow a slotted block when the pilot normally works on the mat.
 if(rolling&&o.plate===3)o.plate=0;
 const measurement=rolling&&entry.reading?.measurement;
 if(root.tool&&!measurement){release(root.tool);root.tool=null}
 const {extra,body,paint:second,...items}=o;
 part('bench',[items,name,number,color,!!entry.desk],()=>bench(o,name,number,color,entry.desk));
 if(display&&entry.removed&&!entry.task){
  const {profile,tyres}=entry.removed;
  part('removed',[profile.tyres,tyres],()=>pairTray(entry.removed));
 }else if(root.removed){release(root.removed);root.removed=null}
 if(display&&entry.desk&&!entry.task&&!entry.tray&&o.extras===0)part('micrometer',[],storedMicrometer);
 else if(root.micrometer){release(root.micrometer);root.micrometer=null}
 if(root.contact&&(!display||entry.task!=='solder')){release(root.contact);root.contact=null}
 const jig=root.bench.getObjectByName('setup-block');
 if(jig)jig.rotation.x=display&&entry.task==='solder'?Math.PI:0;
 if(root.displayPart){
  root.displayPart.group.removeFromParent();root.displayPart.dispose();root.displayPart=null;
 }
 if(display){
  const main=part('main',[profile.id,profile.tyres,profile.setup,paint],()=>car(profile,paint,false,undefined,true));
  const level=o.plate===3?3.7:18;
  main.position.set(0,level+.1,121);
  if(entry.task==='solder'){
   const contact=part('contact',[main.uuid],()=>restFrame(main));
   contact.position.set(0,level+.025,121);
   main.position.y=level+.05-contact.userData.floor;
  }
  main.showChassis(entry.bare??!!body);
  // The damaged lip settles against the currently fitted shoulder.
  main.setWear(entry.wear??0);
  main.setDamage(entry.damage??{axle:0,body:0,brush:0});
  const brushes=entry.task?.startsWith('brush')&&profile.kit?.brushes;
  const axle=entry.task?.startsWith('axial')&&profile.kit?.axial;
  const bushes=['bushes','bearingParts','spindle','spindleEnd'].includes(entry.task)&&profile.wheels?.spindle;
  const bell=bellViews.includes(entry.task)&&profile.kit?.bell;
  main.visible=!bell&&!bushes&&!axle&&!brushes&&(!entry.task?.startsWith('rotor')||!(profile.kit?.can?.arm||profile.kit?.armature));
  if(!main.visible){
   root.displayPart=bell?bellDisplay(main,entry.task):
    bushes&&entry.task.startsWith('spindle')?spindleDisplay(profile.wheels,entry.task==='spindleEnd'):
    bushes?.bearing?bearingDisplay(bushes.bearing,entry.task==='bearingParts'):
    bushes?bushDisplay(profile.wheels):
    axle?axialDisplay(main,profile,entry.task):
    brushes?brushDisplay(main,entry.task==='brushOpen'):motorDisplay(main,profile,false,entry.task);
   const {group,floor}=root.displayPart;
   const surface=bell||bushes?level:main.position.y;
   group.position.set(0,surface-floor,121);
   root.add(group);
  }
  if(wheelCase){
   main.visible=false;
   const box=part('wheelCase',wheelCase.fits.map(f=>f.pair),()=>tyreDrawer(wheelCase.fits));
   box.position.set(0,level+.05,121);
   box.select(wheelCase.number);
   box.choose=wheelCase.choose;
  }
  if(measurement){
   main.setWheelTravel(0);
   if(measurement.diameter||measurement.station==='truer')main.visible=false;
   else main.position.y=level+.012;
   const tool=part('tool',[main.uuid,measurement.station,measurement.side,measurement.diameter,main.userData.wear],
    ()=>instruments(main,measurement));
   tool.move(measurement);tool.reading=measurement;tool.turn=entry.turnGauge;
  }else if(rolling)placeRoll(main,entry.reading);
  else if(root.rolling)main.setWheelTravel(0);
  root.rolling=rolling;
 }else if(root.main){
  release(root.main);root.main=null;
 }
 const spare=part('spare',[extra,second],()=>spareClass(extra)?car({id:spareClass(extra)},liveries[second].id,true):new T.Group());
 spare.position.set(-228,4,126);spare.rotation.y=.39;
 spare.visible=!rolling&&!wheelCase;
 // During a race these are distant static props. Restore the spare on
 // entry to the workbench, including after a seat or colour change.
 if(!display&&spare.setWear)root.parked=benchDetail(spare,2);
}
export function pitScene(canvas,world,onLens=()=>{}){
 const {scene,renderer}=world;
 const ctx=canvas.getContext('2d',{alpha:false});
 const perspective=new T.PerspectiveCamera(36,1,.005,60);
 const gauge=new T.OrthographicCamera(-1,1,1,-1,.002,.25);
 let camera=perspective;
 const row=new T.Group();row.name='pilot-benches';row.scale.setScalar(.001);scene.add(row);
 function environment(){
  const pmrem=new T.PMREMGenerator(renderer),sample=new RoomEnvironment();
  try{return pmrem.fromScene(sample,.025)}
  finally{sample.dispose();pmrem.dispose()}
 }
 let env=environment();
 const seats=new Map(),target=new T.Vector3();
 let drawer,tools,editing=false,task,bar,focusSeat,covered=false,gearView=false,pairOnly=false,wheelSide=0;
 let axleCheck=null,boardView=false;
 const points=pointers(canvas,world,invalidate);
 let count=0,x=0,tall=false,detail=false,wide=false,yaw=0,angle=.59,zoom=1,frame,drag,venue;
 const lens=new BenchZoom(),anchor=new T.Vector3();
 const canZoom=()=>count===1&&!!tools&&!editing&&!detail&&!drawer&&!task&&!wide;
 function lensChanged(){
  onLens(canZoom(),lens.factor);
  invalidate();
 }
 // Keep the existing wide pullback. Stop at the seated position when
 // changing between moving the camera and cropping its projection.
 function magnify(command,u,v){
  if(!canZoom())return false;
  const toggle=command==='toggle';
  if(command==='reset'||toggle&&lens.active){
   if(!lens.active&&zoom===1)return false;
   lens.reset();zoom=1;
  }else if(!toggle&&!lens.active&&(zoom>1||command<1)){
   zoom=T.MathUtils.clamp(zoom/command,1,1.48);
  }else{
   if(u==null){
    const pos=points.aim();
    if(pos){
     anchor.copy(pos).applyMatrix4(row.matrixWorld).project(camera);
     u=(1+anchor.x)/2;v=(1-anchor.y)/2;
    }
   }
   lens.scale(toggle?5:command,u,v,toggle);
  }
  lensChanged();
  return true;
 }
 function draw(){
  frame=null;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h||!count)return;
  // Avoid parallax between the ground bore, stack, slots and scale.
  // The gauge keeps the same mm/pixel at every depth, even after zoom.
  camera=axleCheck||task==='bellGap'||task==='rotorField'||task==='rotorEnd'||task==='spindle'?gauge:perspective;
  camera.layers.set(0);camera.layers.enable(4);
  camera.aspect=w/h;
  const width=count*.98;
  const seated=count===1&&!detail&&!drawer&&!wide;
  const support=task==='brace',mount=task==='mount',weigh=task==='ballast';
  const brush=task?.startsWith('brush');
  const rotor=task?.startsWith('rotor');
  const axle=task?.startsWith('axial');
  const play=playViews.includes(task);
  const spindle=task==='spindle'||task==='spindleEnd';
  const bushes=spindle||['bushes','bearingParts'].includes(task),bridge=play||task==='bridge'||task==='posts';
  const bell=bellViews.includes(task);
  const display=(bell||bushes||axle||brush||rotor)&&seats.values().next().value.displayPart;
  let distance;
  if(task==='roll'){
   distance=focusSeat.tool?instrumentCamera(camera,focusSeat.tool,row,zoom,yaw,angle):
    rollCamera(camera,focusSeat.main,row,zoom,yaw,angle,gearView,wheelSide,pairOnly);
  }else if(task==='tyreBox'){
   camera.fov=36;
   distance=Math.max(.254,.37/camera.aspect)*zoom;
   target.set(x,(focusSeat.wheelCase.position.y+18)*.001,.122).applyQuaternion(row.quaternion).add(row.position);
  }else if(wide){
   const view=hallView(venue,count,camera.aspect,0);
   camera.fov=view.fov;
   distance=view.distance*zoom;
   target.set(view.x,view.y,view.z).applyQuaternion(row.quaternion);
  }else{
   camera.fov=seated?55:36;
   const arch=task==='archLeft'?-1:task==='archRight'?1:0;
   const model=(bar||arch)&&seats.values().next().value.main;
   const bracket=mount&&model.getObjectByName('outrunner-bracket')?.userData;
   const fork=bracket?.lands;
   const board=bar&&(task==='escTop'||task==='escBack')&&model.getObjectByName('esc');
   const pin=inspectPin(model,task);
   const front=frontViews.includes(task);
   const rearAxle=bridge&&model.getObjectByName('rear-axle').position;
   const datum=play&&gaugeTarget(axleCheck,boardView,rearAxle.y);
   const k=task==='solder'?Math.max(.253,.369/camera.aspect):arch?Math.max(.052,.073/camera.aspect)*model.scale.y:
    task==='repair'||task==='repairFrame'?Math.max(.23,.32/camera.aspect):pin?.p?(pin.open?Math.max(.025,.039/camera.aspect):Math.max(.019,.024/camera.aspect)):
    task==='pinAll'?Math.max(.163,.236/camera.aspect)*model.scale.x:front?(task==='frontMount'?Math.max(.078,.119/camera.aspect):
    task==='frontRim'?Math.max(.034,.043/camera.aspect):Math.max(.048,.073/camera.aspect)):play?Math.max(.017,.019/camera.aspect):task==='spindleEnd'?Math.max(.009,.012/camera.aspect):bell?(task==='bellBuilt'?Math.max(.052,.054/camera.aspect):task==='bellPair'?Math.max(.046,.068/camera.aspect):Math.max(.037,.037/camera.aspect)):task==='bearingParts'?Math.max(.027,.045/camera.aspect):bushes?Math.max(.019,.026/camera.aspect):bridge?
    (task==='posts'?Math.max(.047,.066/camera.aspect):Math.max(.071,.098/camera.aspect)):
    display?.detailX!=null?Math.max(.018,.021/camera.aspect):axle?Math.max(task==='axialParts'?.059:.044,.076/camera.aspect):brush?Math.max(.034,.042/camera.aspect)*display.group.scale.y:task==='rotorSplit'?Math.max(.058,.067/camera.aspect):task==='rotorHousing'?Math.max(.049,.071/camera.aspect):rotor?Math.max(.037,.068/camera.aspect):board?Math.max(.043,.056/camera.aspect):weigh?Math.max(.175*model.scale.z,.209*model.scale.x/camera.aspect):fork?Math.max(.030,.042/camera.aspect):mount?Math.max(.051,.071/camera.aspect):support?Math.max(.064,.091/camera.aspect):bar?Math.max(.115,.153/camera.aspect):drawer?Math.max(.585,.952/camera.aspect):task?
    (task==='gear'?Math.max(.145,.195/camera.aspect):task==='motor'||task==='wheels'?Math.max(.208,.255/camera.aspect):Math.max(.315,.43/camera.aspect)):
    detail?Math.max(.345,.49/camera.aspect):
    seated?Math.max(tall?1.09:1,.3+1.07/camera.aspect):Math.max(tall?1.415:1.285,.395+width*1.58/camera.aspect);
   distance=zoom*k*(tools&&seated?.91:1);
   if(camera===gauge){
    // Align the raised axle exactly with the ruler at yaw zero.
    const extent=zoom*(datum?datum.span*.001/Math.min(1,camera.aspect):task==='spindle'?Math.max(.015,.035/camera.aspect):
     (task==='bellGap'?.0102:task==='rotorField'?.0124:.0166)/Math.min(1,camera.aspect));
    camera.top=extent;camera.bottom=-extent;
    camera.right=extent*camera.aspect;camera.left=-camera.right;
    distance=.052;
    // In a rear projection the motor window's far wall fills the
    // space under the gear. Show only the axle station in this view.
    // Restore full depth for a free orbit and for other instruments.
    camera.far=datum&&boardView&&angle===0&&yaw===-Math.PI/2?distance+.004:.25;
   }
   const axlePos=arch&&model.getObjectByName('rear-axle').position;
   const height=arch?(model.position.y+(axlePos.y+2)*model.scale.y)*.001:display?(display.group.position.y+(bell||spindle?display.focus:bushes?1.2:task==='rotorField'||task==='rotorSplit'?3:task==='rotorEnd'?6:0))*.001:bar?(model.position.y+(pin?pin.mesh.userData.mounts.y*model.scale.y:front?frontAxle.radius:datum?datum.height:bridge?rearAxle.y*model.scale.y:board?board.position.y*model.scale.y:mount?7:support?5:3.1))*.001:drawer ? .135 : detail ? .026 : seated ? (tall ? .251 : .203) : tall ? .153 : .132;
   const rear=task==='gear'||task==='wheels'||task==='motor';
   const weightX=weigh&&model.getObjectByName('ballast')?.position.x;
   const center=task==='solder'?0:arch?axlePos.x*model.scale.x*.001:pin?(pin.p?.x??0)*model.scale.x*.001:front?frontAxle.x*.001:bridge?rearAxle.x*model.scale.x*.001:display?.detailX!=null?display.detailX*.001:board?board.position.x*model.scale.x*.001:weigh?(weightX||0)*model.scale.x*.001:fork?(fork[0][0]+fork[1][0])*.0005*model.scale.x:mount?-.044:support?-.051*model.scale.x:bar?(task==='frontBar'?.041:task==='rearBar'?-.023:-.019):rear?(task==='motor'?-.029:-.048):0;
   const frontZ=task==='frontMount'?0:task==='frontSplit'?31:28;
   target.set(x+center,height,arch?(model.position.z+arch*40*model.scale.z)*.001:pin?(model.position.z+(pin.z??0))*.001:front?(model.position.z+frontZ)*.001:datum?(model.position.z-datum.z)*.001:drawer ? .042 : fork?(model.position.z-(bracket.inline?0:10)*model.scale.z)*.001:mount?.109:task==='gear'?.139:detail ? .121 : 0).applyQuaternion(row.quaternion).add(row.position);
  }
  if(task!=='roll'){
   camera.position.setFromSphericalCoords(distance,Math.PI/2-angle,yaw+row.rotation.y).add(target);
   camera.near=axleCheck&&angle===0&&yaw===-Math.PI/2?.041:detail ? .002 : .014;
   camera.lookAt(target);
   lens.apply(camera,w,h);
   camera.updateMatrixWorld();
  }
  if(camera.position.y<2.63)camera.layers.enable(1);else camera.layers.disable(1);
  row.updateMatrixWorld();
  points.tick(row.matrixWorld,camera,w,h);
  const near=!!focusSeat&&coversView(camera,row,focusSeat.position.x);
  if(near!==covered){renderer.shadowMap.needsUpdate=true;covered=near}
  if(near){camera.layers.set(benchLayer);camera.layers.enable(4)}
  const render=()=>world.render(camera,venue,lens.active?lens:null,task==='roll'?distance:0);
  benchPass(seats,drawer,camera,renderer.domElement.height,focusSeat,()=>{
   if(bar)withBareFrame(seats.values().next().value.main,render,task,axleCheck?.shift);
   else if(pairOnly)withRunningPair(focusSeat.main,render);
   else render();
  });
  const source=renderer.domElement;
  const scale=Math.min(1.5,Math.max(devicePixelRatio,source.width/w));
  const pxW=Math.floor(w*scale),pxH=Math.floor(h*scale);
  if(canvas.width!==pxW)canvas.width=pxW;
  if(canvas.height!==pxH)canvas.height=pxH;
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  if(axleCheck&&angle===0&&yaw===-Math.PI/2)drawAxleGauge(ctx,axleCheck,boardView,camera.top,scale);
 }
 function invalidate(){if(!frame)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(invalidate);observer.observe(canvas);
 const picker=new T.Raycaster(),inverse=new T.Matrix4();
 function hit(e){
  if(!tools||!count||editing)return;
  const rect=canvas.getBoundingClientRect();
  picker.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
  return points.hit(picker.ray.applyMatrix4(inverse.copy(row.matrixWorld).invert()));
 }
 function hoverPair(number){
  if(task==='tyreBox'&&focusSeat?.wheelCase?.hover(number)){
   renderer.shadowMap.needsUpdate=true;
   invalidate();
  }
 }
 function instrumentHit(e){
  if(task==='tyreBox'){
   const rect=canvas.getBoundingClientRect(),box=focusSeat.wheelCase;
   picker.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
   const number=picker.intersectObject(box,true)[0]?.object.userData.pairNumber;
   hoverPair(number);
   if(number)return {cursor:'pointer',click:()=>box.choose(number)};
   return;
  }
  const tool=task==='roll'&&focusSeat?.tool;
  if(!tool)return;
  const rect=canvas.getBoundingClientRect();
  picker.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
  if(tool.reading.station==='iron'){
   const action=tool.pick(picker);
   return action?{cursor:'pointer',click:()=>tool.turn(action)}:undefined;
  }
  const hit=picker.intersectObject(tool,true)[0];
  if(!hit)return;
  const {point}=hit,m=tool.reading,truer=m.station==='truer';
  const power=hit.object.name==='truer-switch';
  if(truer&&!power&&!['truer-abrasive','truer-feed','truer-handwheel'].includes(hit.object.name))return;
  // Project one millimetre of travel along the real spindle, even when
  // the user has rotated, zoomed or turned the whole hall.
  const axis=truer?new T.Vector3(0,0,-.001):new T.Vector3(.001,0,0);
  const projected=point.clone().add(axis.applyQuaternion(row.quaternion)).project(camera);
  projected.sub(point.project(camera));
  const dx=projected.x*rect.width*.5,dy=-projected.y*rect.height*.5;
  const unit=Math.max(.08,dx*dx+dy*dy);
  return {cursor:power?'pointer':truer?'ns-resize':'ew-resize',
   click:()=>tool.turn(0,power?'motor':true),
   slide:(x,y)=>{
   if(power)return;
   const mm=(x*dx+y*dy)/unit;
   tool.turn(truer?m.feed+mm/Math.max(.1,m.stroke):m.diameter?m.value+mm*1000:mm,false);
  }};
 }
 canvas.onpointerdown=e=>{
  if(e.button)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,angle,pan:lens.active&&!e.shiftKey,instrument:instrumentHit(e)};
 };
 canvas.onpointerup=e=>{
  if(drag&&!drag.moved){
   if(drag.instrument)drag.instrument.click();
   else{const item=hit(e);points.clear();if(item)world.tool(item.action)}
  }
  drag=null;
 };
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointerleave=canvas.onpointercancel=()=>{points.clear();hoverPair()};
 canvas.onpointermove=e=>{
  if(!drag){
   const item=hit(e);
   canvas.style.cursor=instrumentHit(e)?.cursor??(item?'pointer':'grab');
   points.hover(item);
   return;
  }
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<5)return;
  points.clear();drag.moved=true;
  if(drag.instrument?.slide){drag.instrument.slide(e.clientX-drag.x,e.clientY-drag.y);return}
  hoverPair();
  if(drag.pan){
   lens.pan((drag.x-e.clientX)/canvas.clientWidth,(drag.y-e.clientY)/canvas.clientHeight);
   drag.x=e.clientX;drag.y=e.clientY;
   invalidate();return;
  }
  const limit=task==='roll'?1.48:bar||task?.startsWith('arch')||task?.startsWith('repair')||bellViews.includes(task)||task==='bushes'||task==='bearingParts'||task?.startsWith('spindle')||task?.startsWith('axial')||task?.startsWith('rotor')||task?.startsWith('brush')?Infinity:detail ? 1.12 : wide ? .66 : .45;
  yaw=T.MathUtils.clamp(drag.yaw+(drag.x-e.clientX)/220,-limit,limit);
  angle=T.MathUtils.clamp(drag.angle+(e.clientY-drag.y)/227,axleCheck?0:task==='roll'?.015:drawer ? .86 : task==='bellBuilt'?.04:task?.startsWith('rotor')?.18:.17,task==='rotorEnd'||task==='rotorField'||task==='bellGap'?Math.PI/2-.0001:1.54);invalidate();
 };
 // Interaction dots share the canvas coordinates and may intercept wheel
 // events when hints or the controller are active.
 canvas.parentElement.addEventListener('wheel',e=>{
  if(e.target!==canvas&&!e.target.closest('.toolPoints')||!e.deltaY||!count)return;
  points.clear();e.preventDefault();
  const rect=canvas.getBoundingClientRect();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?rect.height:1);
  if(magnify(Math.exp(-delta*.002),(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height))return;
  zoom=T.MathUtils.clamp(zoom*Math.exp(delta*.001),.53,1.48);invalidate();
 },{passive:false});
 function arrange(entries,course,display){
   venue=course;
   const desk=display&&entries[0].desk?entries[0]:null;
   points.set(null);
   task=desk?.task;
   axleCheck=null;
   gearView=!!desk?.gearView;
   pairOnly=!!desk?.pairOnly;
   wheelSide=desk?.wheelSide??0;
   bar=[...pinViews,...frontViews,...playViews,'solder','bridge','posts','frontBar','rearBar','torsion','brace','mount','ballast','escTop','escBack'].includes(task);
   tools=desk&&(!task||desk.tray)?checkDesk(desk.data):null;
   const frames=desk?.variants;
   const items=desk?.tray?(frames??models.map(world.profile)):null;
   const rack=frames?{['frame-'+desk.profile.setup.frame]:{wear:desk.wear,damage:desk.damage}}:desk?.rack;
   const signature=items&&JSON.stringify([desk.profile.id,desk.profile.setup,items.map(p=>p.setup),rack]);
   if(drawer&&drawer.signature!==signature){release(drawer);drawer=null}
   if(items&&!drawer){
    drawer=tray(items,frames?'frame-'+desk.profile.setup.frame:desk.profile.id,profile=>car(profile,undefined,true),!!frames,rack);
    drawer.signature=signature;
    drawer.position.set(0,125,42);
    drawer.traverse(o=>{
     if(o.isMesh)o.layers.enable(benchLayer);
     if(o.material?.isMeshStandardMaterial)o.material.envMap=env.texture;
    });
    row.add(drawer);
   }
   row.rotation.y=roomYaw(course);
   row.position.copy(rowPosition(course,entries.length));
   for(const [lane,root] of seats)if(!entries.some(p=>p.lane===lane)){
    seats.delete(lane);release(root);
   }
   for(const [i,p] of entries.entries()){
    if(!seats.has(p.lane)){
     const root=new T.Group();row.add(root);seats.set(p.lane,root);
    }
    const root=seats.get(p.lane);
    root.position.x=(i-(entries.length-1)/2)*980;
    updateSeat(root,p,display);
    root.traverse(o=>{
     if(o.isMesh)o.layers.enable(benchLayer);
     if(o.material?.isMeshStandardMaterial){
      o.material.envMap=env.texture;o.material.envMapIntensity=.4;
     }
    });
   }
   if(tools)points.set(targets(seats.get(desk.lane),drawer,tools));
   renderer.shadowMap.needsUpdate=true;
 }
 return {
  previewBrush(wear){
   if(!task?.startsWith('brush')||!count||!focusSeat?.displayPart?.wear)return;
   focusSeat.displayPart.wear(wear);
   renderer.shadowMap.needsUpdate=true;
   invalidate();
  },
  slideAxle(mm,board,reset){
   if(!playViews.includes(task)||!count||!focusSeat?.main)return;
   if(boardView!==board||reset){yaw=-Math.PI/2;angle=0;zoom=1}
   boardView=board;
   axleCheck=axleReading(focusSeat.main,mm);
   renderer.shadowMap.needsUpdate=true;
   invalidate();
   return axleCheck;
  },
  turnBearing(degrees,uncover){
   if(task!=='bushes'||!count||!focusSeat?.displayPart?.turn)return;
   const angle=focusSeat.displayPart.turn(degrees,uncover);
   renderer.shadowMap.needsUpdate=true;
   invalidate();
   return angle;
  },
  turnArm(degrees){
   if(task!=='rotorSide'||!count||!focusSeat?.displayPart?.turn)return;
   focusSeat.displayPart.turn(degrees);
   renderer.shadowMap.needsUpdate=true;
   invalidate();
  },
  moveRoll(reading){
   if(task!=='roll'||!count)return;
   if(reading.measurement){
    if(!focusSeat.tool)return;
    focusSeat.tool.move(reading.measurement);focusSeat.tool.reading=reading.measurement;
    renderer.shadowMap.needsUpdate=true;
   }else placeRoll(focusSeat.main,reading);
   invalidate();
  },
  invalidate,magnify,get environment(){return env.texture},
  loseContext(){env.dispose()},
  restoreContext(){
   const previous=env.texture;
   env=environment();
   row.traverse(o=>{
    if(o.material?.envMap===previous)o.material.envMap=env.texture;
   });
   invalidate();
  },
  studio(id){
   const car=seats.values().next().value.main;
   const before=[angle,yaw,zoom];
   editing=true;angle=1.03;yaw=0;zoom=.88;
   lens.reset();lensChanged();
   return (scheme,exit=false)=>{
    if(exit){[angle,yaw,zoom]=before;editing=false;lensChanged()}
    const image=previewCoat(car,id,scheme);invalidate();
    return image;
   };
  },
  orbit(x,y,scale,step){
   if(canZoom()){
    if(scale)magnify(Math.exp(1.8*scale*step));
    if(lens.active){
     if(x||y){points.clear();lens.pan(x*step,y*step);invalidate()}
     return;
    }
    scale=0;
    if(!x&&!y)return;
   }
   points.clear();const edge=task==='roll'?1.48:bar||task?.startsWith('arch')||task?.startsWith('repair')||bellViews.includes(task)||task==='bushes'||task==='bearingParts'||task?.startsWith('spindle')||task?.startsWith('axial')||task?.startsWith('rotor')||task?.startsWith('brush')?Infinity:detail?1.12:wide ? .66 : .45;
   yaw=T.MathUtils.clamp(yaw+x*step*2,-edge,edge);
   angle=T.MathUtils.clamp(angle+y*step*2,axleCheck?0:task==='roll'?.015:drawer ? .86 : task==='bellBuilt'?.04:task?.startsWith('rotor')?.18:.17,task==='rotorEnd'||task==='rotorField'||task==='bellGap'?Math.PI/2-.0001:1.54);
   zoom=T.MathUtils.clamp(zoom-scale*step,.53,1.48);invalidate();
  },
  park(entries,course){
   count=0;arrange(entries,course,false);lens.reset();drag=null;onLens(false,1);
  },
  set(entries,focus,close,overview,reset,course){
   arrange(entries,course,true);
   tall=entries.some(p=>(focus===null||p.lane===focus)&&checkDesk(p.data).box===3);
   detail=close;wide=overview;count=focus===null?entries.length:1;
   focusSeat=seats.get(focus)??(entries.length===1?seats.get(entries[0].lane):null);
   if(playViews.includes(task)){
    axleCheck=axleReading(focusSeat.main);
    if(reset)boardView=false;
   }
   x=(focusSeat?.position.x??0)*.001;
   if(reset||!canZoom()){lens.reset();drag=null}
   onLens(canZoom(),lens.factor);
   if(reset){
    zoom=1;
    if(task==='roll'){
     angle=wheelSide?.31:gearView?1.13:entries[0].coastView?.49:.072;
     yaw=wheelSide?wheelSide*.98:gearView?1.26:entries[0].coastView?-.16:.115;
     if(pairOnly){
      angle=.39;yaw=entries[0].profile.id==='f132'?1.09:-1.32;
     }else if(focusSeat.tool){
      const measure=entries[0].reading.measurement;
      if(measure.station==='iron'){angle=.61;yaw=.35}
      else{
       angle=measure.station==='truer'?.83:measure.diameter?1.26:.36;
       yaw=measure.station==='truer'?.29:measure.diameter?0:measure.station==='gear'||measure.side===-1?-.54:.54;
      }
     }
    }else if(task==='tyreBox'){angle=1.32;yaw=0}
    else if(wide)({angle,yaw}=hallView(course,count,camera.aspect));
    else{
     angle=drawer ? 1.27 : task ? (task==='aero'?.33:task==='gear'?.92:1.13) : detail ? .47 : count===1 ? .35 : .49;
     yaw=drawer ? 0 : task ? (task==='gear'?-.45:task==='wheels'?-.24:.27) : detail ? .48 : count===1 ? -.22 : 0;
     if(task==='axialCover'||task==='axialDrive'){yaw=task==='axialCover'?-.72:.72;angle=.53}
     else if(task?.startsWith('axial')){yaw=task==='axialParts'?-.17:-.38;angle=task==='axialParts'?.95:.53}
     else if(task?.startsWith('brush')){yaw=-.22;angle=1.09}
     else if(task==='rotorHousing'){yaw=-.81;angle=.56}
     else if(task==='rotorSide'){yaw=-.33;angle=.51}
     else if(task==='rotorSplit'){yaw=-.24;angle=1.12}
     else if(task==='rotorEnd'||task==='rotorField'){yaw=0;angle=Math.PI/2-.0001}
     else if(task==='solder'){yaw=-.14;angle=1.09}
     else if(task==='mount'){
      // The C95 tab points inwards. Look over the opposite rail on
      // Aeolos frames to keep the soldered return in front of the fork.
      const car=seats.values().next().value.main;
      const outer=car.getObjectByName('mount-solder')?.userData.edge==='outer';
      const bracket=car.getObjectByName('outrunner-bracket')?.userData;
      if(bracket?.inline){yaw=-1.24;angle=.48}
      else if(bracket?.lands){yaw=3.12;angle=.62}
      else{yaw=outer?3.43:.58;angle=outer?.94:.43}
     }
     else if(task==='escTop'||task==='escBack'){yaw=0;angle=1.19}
     else if(bellViews.includes(task)){
      yaw=task==='bellGap'?0:task==='bellPair'?-.06:.15;
      angle=task==='bellGap'?Math.PI/2-.0001:task==='bellBuilt'?.135:task==='bellInside'?1.49:task==='bellCore'?.89:task==='bellEnd'?.84:1.14;
     }
     else if(task==='spindle'){yaw=0;angle=.82}
     else if(task==='spindleEnd'){yaw=.98;angle=.33}
     else if(task==='bushes'){
      const support=entries[0].profile.wheels.spindle.bearing;
      // Look over the lip and the taller inner race of a shielded
      // bearing. Both witness marks must clear the top edge.
      yaw=-.14;angle=support?.shield?1.34:support?1.18:.87;
     }
     else if(task==='bearingParts'){yaw=-.12;angle=1.06}
     else if(playViews.includes(task)){yaw=-Math.PI/2;angle=0}
     else if(task==='archLeft'||task==='archRight'){yaw=task==='archLeft'?Math.PI+.18:-.18;angle=.24}
     else if(task?.startsWith('repair')){yaw=-.55;angle=.53}
     else if(task==='pinAll'){yaw=0;angle=1.25}
     else if(pinViews.includes(task)){yaw=task.endsWith('Open')?.97:.75;angle=.45}
     else if(task==='frontMount'){yaw=1.44;angle=.77}
     else if(task==='frontRim'){yaw=.56;angle=.28}
     else if(task==='frontSplit'){yaw=1.04;angle=.48}
     else if(task==='bridge'){yaw=-1.26;angle=.49}
     else if(task==='posts'){yaw=-.52;angle=.29}
     else if(task==='ballast'){yaw=.08;angle=1.10}
     else if(bar){yaw=task==='brace'?-1.35:1.42;angle=task==='brace'?.46:.87}
    }
   }
   invalidate();
  }
 };
}

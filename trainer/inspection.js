import {inspectPin} from './euro-mounts.js';
import {frontViews} from './formula-spec.js';
import {playViews,axleTravel} from './fr4.js';
import {hawkClass} from './frame-family.js';
import {gearLabel} from './gearing.js';
import {motorDisplay} from './motor-view.js';
import * as T from 'three';
import {contactUniforms,contactShader} from './contact.js';
import {matPalette} from './pit-bench.js';

// Dedicated orthographic lens. No parallax between grid and undertray
// in plan view. Neither the circuit slope nor the preview distance matter.
export function setPlanLens(camera,aspect,id,angle,pitch,zoom){
 const span=id==='f132'?.142:id==='es32'?.17:hawkClass(id)?.156:.195;
 const tilt=pitch>=1.55?Math.PI/2:Math.max(.45,pitch);
 const c=Math.cos(angle),s=Math.sin(angle);
 const h=span*Math.max(.37,.63/aspect)/zoom;
 camera.top=h;camera.bottom=-h;camera.left=-h*aspect;camera.right=h*aspect;
 camera.position.set(c*Math.cos(tilt),Math.sin(tilt),s*Math.cos(tilt)).multiplyScalar(.45);
 camera.up.set(-c*Math.sin(tilt),Math.cos(tilt),-s*Math.sin(tilt));
 camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function grid(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#b9cac8';ctx.fillRect(0,0,1024,1024);
 for(let i=0;i<80;i++){
  const d=i*12.8;
  ctx.lineWidth=i%10===0?2.3:i%5===0?1.7:.9;
  ctx.strokeStyle=i%10===0?'#ffffffb0':i%5===0?'#ffffff6b':'#ffffff41';
  ctx.beginPath();ctx.moveTo(d,0);ctx.lineTo(d,1024);
  ctx.moveTo(0,d);ctx.lineTo(1024,d);ctx.stroke();
 }
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
 map.repeat.set(16,16);map.anisotropy=4;
 return map;
}

// The first indices in each hardware batch are the frame parts. Mask
// everything else for one draw, including the wheels attached to the car.
// Never leave the drivetrain hidden in the race scene, even after a GL error.
export function withBareFrame(car,draw,focus='frame',travel){
 const chassis=car.getObjectByName('chassis');
 const hidden=[],ranges=[];
 function hide(o){if(o.visible){o.visible=false;hidden.push(o)}}
 // The ride-height pivot wraps the assembly and the rear wheels.
 // Keep the entire ancestor chain visible. Level the unloaded stamping.
 const pivot=car.getObjectByName('rear-ride-height'),rake=pivot.rotation.z;
 const roll=pivot.rotation.x,lift=pivot.position.y;
 const spindle=playViews.includes(focus)&&chassis.getObjectByName('rear-spindle');
 const stops=spindle?.userData?.stops;
 const moved=[];
 const pin=inspectPin(car,focus);
 const front=frontViews.includes(focus)&&car.getObjectByName('front-axle');
 if(front&&focus==='frontSplit'){
  // Move only the removable pieces, keeping the axle seated. The right
  // and left copies share geometry but have independent transforms.
  for(const o of [...front.children,...front.getObjectByName('front-wheels').children]){
   if(!['front-retainer','front-wheel'].includes(o.name))continue;
   moved.push([o,o.position.z]);
   o.position.z+=o.userData.side*(o.name==='front-retainer'?16:9);
  }
 }
 if(stops){
  const delta=-axleTravel(stops,focus,travel);
  const shift=(o,d)=>{moved.push([o,o.position.z]);o.position.z+=d};
  shift(spindle,delta);
  shift(chassis.getObjectByName('gear-bearing'),delta);
  // Chassis Z is mirrored relative to the rear wheel pivot.
  shift(car.getObjectByName('rear-axle'),-delta);
 }
 pivot.rotation.z=pivot.rotation.x=pivot.position.y=0;
 for(let child=chassis;child!==car;child=child.parent){
  for(const o of child.parent.children)if(o!==child&&o!==pin?.mesh&&o!==front&&!(stops&&o.name==='rear-axle'))hide(o);
 }
 const pcb=(focus==='escTop'||focus==='escBack')&&chassis.getObjectByName('esc');
 const tilt=pcb&&pcb.rotation.x;
 if(pcb&&focus==='escBack')pcb.rotation.x=Math.PI;
 const bracket=focus==='mount'&&chassis.getObjectByName('outrunner-bracket');
 for(const o of chassis.children){
  if(pcb){if(o!==pcb)hide(o);continue}
  if(bracket&&o===bracket.parent.parent){
   for(const sibling of bracket.parent.children){
    if(sibling!==bracket&&sibling.name!=='mount-solder')hide(sibling);
   }
   continue;
  }
  if(focus==='ballast'&&o.name==='ballast')continue;
  if(stops&&(o===spindle||o.name==='gear-bearing'))continue;
  if(focus==='bridge'&&o.name==='rear-spindle')continue;
  if(!o.userData.frameCount){hide(o);continue}
  const g=o.geometry;
  ranges.push([g,g.drawRange.start,g.drawRange.count]);
  g.setDrawRange(0,o.userData.frameCount+(focus==='bridge'?(o.userData.spindleCount??0):0));
 }
 const pins=pin?.mesh,visible=pins?.visible,offset=pins?.position.clone();
 if(pins){
  // Show the nominal fit even with a lifted or displaced shell.
  pins.visible=true;
  pins.position.set(0,0,pin.shift);
  if(pin.open){
   const g=pins.geometry;
   ranges.push([g,g.drawRange.start,g.drawRange.count]);
   g.setDrawRange(pin.group.start,pin.group.count);
  }
 }
 try{return draw()}
 finally{
  if(pins){pins.visible=visible;pins.position.copy(offset)}
  if(pcb)pcb.rotation.x=tilt;
  pivot.rotation.z=rake;pivot.rotation.x=roll;pivot.position.y=lift;
  for(const [o,z] of moved)o.position.z=z;
  for(const [g,start,count] of ranges)g.setDrawRange(start,count);
  for(const o of hidden)o.visible=true;
 }
}

// Read the actual installed transforms in the axle bearing coordinate
// system. A uniform local scale keeps the teeth round on stretched shells.
export function pairDisplay(car){
 const gear=car.getObjectByName('driven-gear'),pinion=car.getObjectByName('drive-pinion');
 const group=new T.Group();
 car.updateMatrixWorld(true);
 // Undo the ES-32 mould stretch before decomposing the inclined
 // shaft. Otherwise the freestanding view introduces shear and a
 // different pinion angle from the installed pair.
 const inverse=new T.Matrix4().makeScale(1,1,car.scale.z/car.scale.y)
  .multiply(gear.parent.matrixWorld.clone().invert());
 for(const node of [gear,pinion]){
  const clone=node.clone();
  const local=inverse.clone().multiply(node.matrixWorld);
  local.decompose(clone.position,clone.quaternion,clone.scale);
  group.add(clone);
 }
 group.scale.setScalar(car.scale.y);
 const bounds=new T.Box3().setFromObject(group,true);
 group.position.x=-(bounds.max.x+bounds.min.x)/2;
 return {group,car,length:.026,floor:bounds.min.y,dispose(){}};
}

export function inspectionStand(){
 const lens=new T.OrthographicCamera(-1,1,1,-1,.015,1);
 const studio=new T.Scene();
 const plate=new T.Mesh(new T.PlaneGeometry(1.28,1.28),new T.MeshBasicMaterial({map:grid()}));
 plate.material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,contactUniforms);
  shader.vertexShader='varying vec3 matPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nmatPoint=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 matPoint;'+contactShader+shader.fragmentShader.replace('#include <opaque_fragment>',
   'outgoingLight*=localShadow(matPoint);\n#include <opaque_fragment>');
 };
 plate.rotation.x=-Math.PI/2;plate.position.y=-.022;
 const shade=new T.Mesh(new T.PlaneGeometry(.2,.11),new T.MeshBasicMaterial({transparent:true,opacity:.91,depthWrite:false}));
 shade.rotation.x=-Math.PI/2;shade.position.set(-.001,-.0219,.001);
 const fill=new T.DirectionalLight(0xebf3ff,3);
 fill.position.set(-1,1.3,4);
 const lamp=new T.DirectionalLight(0xfff8ef,2.1);
 lamp.position.set(1,3,-2);
 studio.add(plate,shade,lamp,new T.HemisphereLight(0xf6faff,0x939fa5,1.55));
 let display;
 return {
  clearMotor(){display?.dispose();display=null},
  motor(optics,level,car,profile,aspect,angle,pitch,zoom,mode){
   if(display?.car!==car||display.mode!==mode){
    this.clearMotor();
    display=mode==='pairOnly'?pairDisplay(car):motorDisplay(car,profile,mode==='fieldOnly');
    display.mode=mode;
   }
   const {group,length,floor}=display;
   setPlanLens(lens,aspect,'es32',angle,pitch,zoom*.149/length);
   plate.position.y=floor-.00005;shade.visible=false;
   if(mode==='fieldOnly'||(mode==='motorOnly'&&profile.kit?.brushless))studio.add(fill);
   studio.add(group);
   try{optics.draw(studio,lens,level,0)}
   finally{studio.remove(group,fill)}
  },
  mat(index){plate.material.color.set(matPalette[index]??matPalette[0])},
  draw(optics,level,car,aspect,id,angle,pitch,zoom,bare,contact){
   setPlanLens(lens,aspect,id,angle,pitch,zoom);
   const parent=car.parent;
   shade.material.map=car.getObjectByName('frame-contact').material.map;
   shade.scale.set(car.scale.x*1000,car.scale.z*1000,1);
   plate.position.y=bare?0:-.022;
   shade.visible=!bare;
   car.position.set(0,0,0);car.rotation.set(bare?0:Math.PI,0,0);
   studio.add(car);
   const render=()=>{
    if(bare)contact.draw(studio,car,level,true);
    else contact.release();
    optics.draw(studio,lens,level,0);
   };
   try{if(bare)withBareFrame(car,render);else render()}
   finally{parent.add(car);shade.material.map=null}
  }
 };
}

// A fixed-stock network heat uses a bare class profile with no setup.
export function frameLabel({kit,setup}){
 return kit&&setup?kit.frame+'　·　'+kit.name+'　·　'+gearLabel(setup):'';
}

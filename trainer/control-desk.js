import * as T from 'three';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {photograph} from './podium-view.js';
import {setupBlock} from './setup-block.js';
import {stock,barrel,block,label} from './instrument-parts.js';
import {instruments} from './bench-instruments.js';
import {toolReading} from './control-card.js';

// The plate and instruments share the workbench's millimetre coordinates.
// This is a separate copy of the entered model. The real race stays paused.
function print(w,h,paint){
 const c=document.createElement('canvas');
 c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 tex.anisotropy=4;return tex;
}
function flat(group,map,x,y,z,w,d,opacity=1){
 const face=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({map,transparent:opacity<1,depthWrite:opacity===1,opacity}));
 group.add(face);face.position.set(x,y,z);
 return face;
}
function mat(group){
 const map=print(1536,1536,(c,w,h)=>{
  const wash=c.createRadialGradient(660,650,0,780,800,875);
  wash.addColorStop(0,'#386969');wash.addColorStop(.52,'#23474a');wash.addColorStop(1,'#0e2429');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(let i=0;i<64;i++){
   c.fillStyle=i%4?'#b8e4de26':'#c8eeea52';
   const size=i%4?1:1.55;
   c.fillRect(i*24,0,size,h);c.fillRect(0,i*24,w,size);
  }
  let seed=762;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<1100;j++){
   const x=w*rand(),y=h*rand();
   c.strokeStyle=j%2?'#e7e8d516':'#09141934';c.lineWidth=.4+rand()*.95;
   c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*120-60,y+rand()*80-40);c.stroke();
  }
  for(let j=0;j<84000;j++){
   c.fillStyle=j%2?'#e7e8d512':'#09141924';c.fillRect(w*rand(),h*rand(),1.6,1.1);
  }
 });
 flat(group,map,0,0,0,640,640);
}
function shadow(group,x,z,w,d,angle=0,y=.025){
 const texture=print(512,256,(c,W,H)=>{
  c.fillStyle='#0c0b10';
  for(const size of [14,6,2]){
   c.filter='blur('+size+'px)';c.globalAlpha=.52;c.fillRect(42,27,W-84,H-54);
  }
 });
 flat(group,texture,x,y,z,w*1.21,d*1.27,.83).rotation.y=angle;
}
const steel=0x9ca5ad,navy=0x243241,black=0x181b24,red=0xc23423;
function plate(group,number){
 const base=setupBlock(0,print);base.position.z=0;group.add(base);
 shadow(group,1,1,221,120);
 const fit=stock();
 fit.add(block(218,5,118,1.45),0,2.52,0,navy,.53);
 fit.add(block(211,1.6,111,.65),0,5.25,0,black);
 fit.add(block(208,1.55,3,.44),0,3.8,58.4,red,.41);
 for(const x of [-100,100])for(const z of [-50,50]){
  fit.add(new T.CylinderGeometry(2.1,2.2,.12,32),x,18.033,z,steel,.8);
  fit.add(new T.CylinderGeometry(1,1,.11,6),x,18.11,z,black,.66);
 }
 // Etched reference rule, a millimetre per tick. The zero is on the
 // car datum. It is not used as a substitute for contact measurements.
 const rule=print(2048,88,(c,w,h)=>{
  c.fillStyle='#a8b2b7';c.fillRect(0,0,w,h);
  c.fillStyle='#293341';c.textAlign='center';c.font='bold 34px monospace';
  for(let i=-90;i<=90;i++){
   c.fillRect(w/2+i*11-1,0,i%5?1.7:3,i%10===0?36:i%5===0?27:18);
   if(i%10===0)c.fillText(Math.abs(i),w/2+i*11,h-12);
  }
 });
 flat(group,rule,0,18.04,49.5,2048/11,8);
 // A flush admission strip leaves the path of the feeler clear.
 label(group,-96,18.028,0,55,8.2,'#b82e20','#fff7eb',-Math.PI/2)('ТЕХКОМ'+(number?'   № '+number:''));
 group.children.at(-1).name='entry-strip';
 fit.finish(group,'control-base');
}
function pen(group){
 const pen=new T.Group();pen.rotation.y=-.12;pen.position.set(45,0,-77);group.add(pen);
 const bits=stock();
 bits.add(barrel(5,108),0,5.3,0,navy,.48);
 bits.add(barrel(5.3,34),-32,5.3,0,black,.1,.56,'knurl');
 for(const x of [-51,-14,22,25,48])bits.add(barrel(5.22,1.25),x,5.3,0,steel,.8);
 bits.add(barrel(3.2,9),58.3,5.3,0,steel,.84);
 bits.add(block(37,1.3,3.3),34,11.3,0,steel,.8);
 bits.add(block(4,4,3.3),51,9.4,0,steel,.8);
 bits.add(new T.CylinderGeometry(5,1.1,12,30).rotateZ(-Math.PI/2),-60,5.3,0,steel,.76);
 bits.add(barrel(.8,2),-67,5.3,0,black);
 bits.finish(pen,'pen');shadow(pen,-1,1,127,11);
}
function issueBin(group,number,second){
 // Open foam-lined tray with a recess for the flag at the nose.
 const walls=stock();
 walls.add(block(219,4,143,1.8),0,2.03,9,navy,.42);
 walls.add(block(205,7,111,2),0,7.52,0,black,.02,.88,'sponge');
 for(const z of [-1,1]){
  walls.add(block(204,7,53.35,1),0,14.5,z*29.08,0x3e454c,.04,.89,'sponge');
  walls.add(block(219,22,5,2),0,11.1,z*57,navy,.33);
  walls.add(block(218,2,6,.86),0,22.03,z*57,steel,.61);
  walls.add(block(5,22,111,2),106*z,11.1,0,navy,.33);
  walls.add(block(6,2,110,.86),106*z,22.03,0,steel,.61);
 }
 walls.add(block(216,10,20,1),0,5.33,69,navy,.45);
 walls.add(block(39,1.5,15,1),-81,10.64,69,red);
 label(group,-81,11.43,69,35,12,'#ba3020','#fffaf2')('№ '+number);
 label(group,-9,10.41,69,95,11,'#232f40','#f3eee6')('ЗАКРЫТЫЙ ПАРК');
 label(group,71,10.41,69,57,9,'#dcd7c7','#0d272e')(second?'2 КУЗОВА':'1 КУЗОВ');
 walls.finish(group,'issue-tray');
 shadow(group,2,11,223,146);
}
function baseScene(pits,item,bin){
 const {car,paint,mark,data}=item;
 const world=new T.Scene();
 world.background=new T.Color(0x173538);
 world.environment=pits.environment;world.environmentIntensity=.49;
 const key=new T.DirectionalLight(0xfff3de,1.90),rim=new T.DirectionalLight(0xdce9ff,1.4);
 key.position.set(-2,5,3);rim.position.set(4,2,-4);
 world.add(key,rim,new T.HemisphereLight(0xfff9f2,0xaab3c4,1.1));
 const model=displayCar(car,paint,false,mark,true);
 world.add(model);
 model.position.set(0,18.09,0);model.setWear(data.pair);
 if(data.damage)model.setDamage(data.damage);
 mat(world);
 // Keep the rear contact strips aligned with the actual bearings, including
 // the narrower 1:32 axle and the separate left/right tyre wear.
 const axle=model.getObjectByName('rear-axle').getWorldPosition(new T.Vector3());
 const {offset,rim:disc}=data.pair.wheels;
 for(const side of [-1,1])shadow(world,axle.x,side*offset,3.8,disc.width*.94,0,18.045);
 if(bin)issueBin(world,mark.entry,item.second);
 else{plate(world,mark?.entry);pen(world)}
 return {world,model};
}
function cameraFor(aim,span,yaw,pitch,aspect){
 const camera=new T.PerspectiveCamera(26,aspect,22,1100);
 const d=span/(2*aspect*Math.tan(camera.fov*Math.PI/360));
 camera.position.setFromSphericalCoords(d,Math.PI/2-pitch,yaw).add(aim);
 camera.lookAt(aim);camera.updateMatrixWorld();return camera;
}
function present(canvas,renderer,world,camera,w,h){
 const frame=photograph(renderer,{world,camera},w,h);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 canvas.getContext('2d').drawImage(frame,0,0);
}
export function trayPhoto(canvas,renderer,pits,item){
 const {world}=baseScene(pits,item,true);
 try{
  const wing=item.car.id==='g7';
  const c=cameraFor(new T.Vector3(0,wing?27:14,11),wing?323:280,.025,1.05,1.86);
  present(canvas,renderer,world,c,1116,600);
 }finally{releaseDisplay(world)}
}

export function inspectionDesk(canvas,renderer,pits,item){
 const {world,model}=baseScene(pits,item,false);
 let mode,tool,yaw=0;
 function set(station,closed,delta=0){
  const reading=toolReading(item.data,station,closed);
  if(station!==mode){
   if(tool)releaseDisplay(tool);
   mode=station;yaw=0;
   tool=reading&&instruments(model,reading);
   if(tool)world.add(tool);
   model.showChassis(mode==='frame');
   world.getObjectByName('entry-strip').visible=mode==='deck';
  }
  yaw=T.MathUtils.clamp(yaw+delta,-.64,.64);
  const aim=new T.Vector3();
  let camera;
  if(mode==='deck'){
   camera=cameraFor(aim.set(0,22,0),271,-.28+yaw,.83,1.6);
  }else if(mode==='frame'){
   tool.move(reading);
   model.getObjectByName('rear-axle').getWorldPosition(aim);
   aim.x-=16;aim.y=23;aim.z=tool.position.z*.45;
   camera=cameraFor(aim,111,-1.47+yaw,.39,1.6);
  }else{
   tool.move(reading);tool.position.set(-10,.026,134);
   const name=item.data.single?'СРЕДНИЙ Ø':mode==='left'?'ЛЕВОЕ':'ПРАВОЕ';
   if(!tool.userData.lettered){
    label(tool,-25,.08,-28,23,4.7,'#1c4144','#def1ec')(name);
    tool.userData.lettered=true;
   }
   camera=cameraFor(aim.set(0,8,144),131,yaw,1.03,1.6);
  }
  present(canvas,renderer,world,camera,1280,800);
 }
 return {set,dispose:()=>releaseDisplay(world)};
}

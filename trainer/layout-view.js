import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildCircuit,laneIndex,laneNumber,laneColor,edge,count} from './track.js';
import {pilotStation} from './lanes.js';
import {hall,deckThickness} from './room.js';

const $=id=>document.getElementById(id);
const dot=(a,b)=>a.x*b.x+a.z*b.z;

// Aim along the lower run even after switching the upper branch. Find
// the actual crossing rather than the centre of an asymmetric span.
export function crossing(course){
 if(!course.spans?.length)return;
 const road=course.road,level=road.filter(p=>p.y===0);
 let best=Infinity,hit;
 for(const p of road)if(p.y>=course.spans[0][4]-.0001){
  for(const q of level){
   const d=(p.x-q.x)**2+(p.z-q.z)**2;
   if(d<best){best=d;hit={upper:p,lower:q}}
  }
 }
 return hit;
}

// Horizontal and vertical field limits for the whole deck including
// the projecting driver consoles. The camera looks towards the origin.
export function previewFit(course,aspect,top=false){
 const h=course.halfDepth+.32,w=Math.max(course.halfWidth,Math.abs(course.stationX)+course.lanes*.255);
 if(top)return {height:2.1*Math.max(h,w/aspect)};
 const pitch=.69,fov=38;
 const t=Math.tan(fov*Math.PI/360);
 const distance=h*Math.cos(pitch)+.76*Math.sin(pitch)+
  1.07*Math.max(w/aspect,h*Math.sin(pitch)+.76*Math.cos(pitch))/t;
 return {distance,pitch,fov};
}
function release(root){
 const materials=new Set();
 root.traverse(o=>{
  o.geometry?.dispose();o.shadow?.dispose();
  if(o.material)materials.add(o.material);
 });
 for(const material of materials){material.map?.dispose();material.dispose()}
}
function inspectionTable(course){
 const world=new T.Scene();
 world.background=new T.Color(0xe4ded5);
 hall(world,null,course,null,true);
 const plane=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0xe9e3da}));
 plane.rotation.x=-Math.PI/2;plane.position.y=-.758;plane.receiveShadow=true;world.add(plane);
 const grid=new T.GridHelper(50,50,0x92867e,0xaa9e93);
 grid.position.y=-.755;grid.material.transparent=true;grid.material.opacity=.32;
 world.add(grid);
 const key=new T.DirectionalLight(0xfff8ea,1.9);
 key.position.set(-5,12,4);key.castShadow=true;
 const radius=Math.hypot(course.halfWidth,course.halfDepth)+.6;
 Object.assign(key.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.1,far:32});
 key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0002;key.shadow.normalBias=.002;
 world.add(key,new T.HemisphereLight(0xfffbf4,0xcacdd7,1.52));
 return world;
}
function route(course,index){
 const vertices=[],faces=[],offset=(index-course.mid)*course.pitch;
 for(let i=0;i<=count;i++){
  for(const side of [-.013,.013])vertices.push(...edge(i,offset+side,.002,course.road));
  const k=2*i;
  if(i)faces.push(k-2,k-1,k,k,k-1,k+1);
 }
 const geometry=new T.BufferGeometry();
 geometry.setIndex(faces);geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 const color=laneColor(index,course);
 const band=new T.Mesh(geometry,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
 const path=new T.Shape();
 path.moveTo(.19,0);path.lineTo(-.14,.073);path.lineTo(-.075,0);path.lineTo(-.14,-.073);
 const arrow=new T.Mesh(new T.ShapeGeometry(path),new T.MeshBasicMaterial({color:0xe5331d,side:T.DoubleSide}));
 arrow.rotation.x=-Math.PI/2;arrow.rotation.z=course.reverse?Math.PI:0;
 arrow.position.set(...edge(0,offset,.012,course.road));
 band.add(arrow);return band;
}

export function layoutViewer(){
 const dialog=$('layoutView'),canvas=$('layoutScene'),bar=$('layoutAngles');
 let renderer,course,world,controls,camera,bridge,band,mode,index,frame;
 const aspect=()=>canvas.clientWidth/Math.max(1,canvas.clientHeight);
 function invalidate(){
  if(!frame)frame=requestAnimationFrame(()=>{
   frame=0;if(!dialog.open||!world)return;
   renderer.render(world,camera);
  });
 }
 function focus(id){
  if(!world||id==='bridge'&&!bridge)return;
  mode=id;
  const a=aspect(),top=id==='top',fit=previewFit(course,a,top);
  const target=new T.Vector3();
  controls?.dispose();
  if(top){
   const h=fit.height/2;
   camera=new T.OrthographicCamera(-h*a,h*a,h,-h,.01,100);
   camera.up.set(0,0,-1);camera.position.set(0,35,0);
  }else{
   camera=new T.PerspectiveCamera(fit.fov,a,.006,180);
   if(id==='bridge'){
    const {upper:p,lower:q}=bridge;
    target.set(p.x,(p.y-deckThickness)/2,p.z);
    const dir=new T.Vector3(q.nz,0,-q.nx);
    if(dir.z<0)dir.negate();
    const across=new T.Vector3(q.nx,0,q.nz);
    if(dot(across,p)>0)across.negate();
    camera.position.copy(target).addScaledVector(dir,2.4).addScaledVector(across,.23);
    camera.position.y=.225;camera.fov=30;
   }else if(id==='pilot'){
    const seat=pilotStation(course,index);
    camera.position.set(seat.x,.71,seat.eyeZ);camera.fov=72;
    target.set(seat.x*.25,0,course.station-2.25);
   }else if(id==='start'){
    const p=course.road[0];
    target.set(p.x,0,p.z);
    camera.position.copy(target).add(new T.Vector3(.83,1.65,1.23));
    camera.fov=48;
   }else camera.position.setFromSphericalCoords(fit.distance,Math.PI/2-fit.pitch,0);
  }
  camera.updateProjectionMatrix();camera.lookAt(target);
  controls=new OrbitControls(camera,canvas);
  controls.enableRotate=!top;controls.minDistance=.19;controls.maxDistance=100;
  controls.minZoom=.42;controls.maxZoom=35;controls.maxPolarAngle=top?Math.PI/2:Math.PI*.499;
  controls.target.copy(target);controls.screenSpacePanning=top;
  controls.zoomToCursor=true;controls.addEventListener('change',invalidate);controls.update();
  for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.view===id));
  invalidate();
 }
 function resize(){
  if(!dialog.open||!world||!canvas.clientWidth||!canvas.clientHeight)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,2400/w,1440/h));
  renderer.setSize(w,h,false);focus(mode);
 }
 function select(n){
  const number=1+(n-1+course.lanes)%course.lanes;
  index=laneIndex(number,course);
  if(band){world.remove(band);release(band)}
  band=route(course,index);world.add(band);
  for(const b of $('layoutGrooves').children)b.setAttribute('aria-pressed',String(+b.dataset.number===number));
  $('layoutDistance').textContent='Дорожка '+number+' · '+course.distances[index].at(-1).toFixed(2).replace('.',',')+' м';
  if(mode==='pilot')focus(mode);else invalidate();
 }
 function close(){
  cancelAnimationFrame(frame);frame=0;
  controls?.dispose();controls=null;
  if(world)release(world);
  renderer?.renderLists.dispose();
  world=course=camera=band=bridge=null;
 }
 function show(venue){
  close();
  try{
   if(!renderer){
    renderer=new T.WebGLRenderer({canvas,antialias:true});
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
   }
   course=buildCircuit(venue);
   world=inspectionTable(course);bridge=crossing(course);
   renderer.shadowMap.needsUpdate=true;
   $('layoutTitle').textContent=course.name;
   $('layoutBridge').hidden=!bridge;
   $('layoutHeight').textContent=bridge?'Под мостом '+Math.round((bridge.upper.y-bridge.lower.y-deckThickness)*1000)+' мм':'Один уровень';
   $('layoutGrooves').replaceChildren();
   for(let i=1;i<=course.lanes;i++){
    const b=document.createElement('button');
    b.dataset.number=i;b.textContent=i;b.title='Дорожка '+i;
    b.style.setProperty('--stripe',laneColor(laneIndex(i,course),course));
    b.onclick=()=>select(i);$('layoutGrooves').append(b);
   }
   mode='all';select(1);dialog.showModal();resize();
  }catch(e){if(dialog.open)dialog.close();close();throw e}
 }
 function move(x,y,zoom,step){
  if(!controls)return;
  const offset=camera.position.clone().sub(controls.target);
  if(camera.isOrthographicCamera){
   camera.zoom=T.MathUtils.clamp(camera.zoom*Math.exp(zoom*step*2),.42,35);
   const shift=new T.Vector3(x,0,y).multiplyScalar(camera.top*step/camera.zoom);
   controls.target.add(shift);camera.position.add(shift);camera.updateProjectionMatrix();
  }else{
   const pose=new T.Spherical().setFromVector3(offset);
   pose.theta+=x*step*2;pose.phi=T.MathUtils.clamp(pose.phi+y*step*2,.015,Math.PI*.499);
   pose.radius*=Math.exp(-zoom*step*2);
   camera.position.setFromSpherical(pose).add(controls.target);
  }
  controls.update();invalidate();
 }
 new ResizeObserver(resize).observe(canvas);
 for(const b of bar.children)b.onclick=()=>focus(b.dataset.view);
 $('layoutReturn').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(!dialog.open)close()});
 dialog.onkeydown=e=>{
  const dir={ArrowLeft:[-1,0,0],ArrowRight:[1,0,0],ArrowUp:[0,-1,0],ArrowDown:[0,1,0],Equal:[0,0,1],Minus:[0,0,-1]}[e.code];
  if(dir){e.preventDefault();move(...dir,.07)}
 };
 return {show,move,cycle:step=>select(laneNumber(index,course)+step)};
}

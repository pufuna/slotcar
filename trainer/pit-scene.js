import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {bench} from './pit-bench.js';
import {buildModel,liveries} from './model.js';
import {checkDesk} from './pit-parts.js';

function release(group){
 if(!group)return;
 group.removeFromParent();
 group.traverse(mesh=>{
  mesh.geometry?.dispose();mesh.material?.map?.dispose();mesh.material?.dispose();
  mesh.shadow?.dispose();
 });
}
function car({id,tyres,setup},paint,spare=false){
 const model=buildModel(id,paint,false,tyres,spare,setup);
 model.scale.multiplyScalar(1000);
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  // The race shaders sample the venue's environment in metres. Here the
  // room and all equipment share an independent, millimetre-scale light rig.
  const m=mesh.material;
  m.onBeforeCompile=T.Material.prototype.onBeforeCompile;
  m.customProgramCacheKey=T.Material.prototype.customProgramCacheKey;
  if(m.map?.image?.width>1024){
   const src=m.map.image,small=document.createElement('canvas');
   small.width=1024;small.height=Math.round(1024*src.height/src.width);
   small.getContext('2d').drawImage(src,0,0,small.width,small.height);
   m.map.image=small;
  }
  mesh.castShadow=!m.transparent;
 });
 return model;
}
const models=['prod24','prod32','es32','es24','f132'];
function updateSeat(root,entry){
 const {data,profile,paint,name,number,color}=entry,o=checkDesk(data);
 function part(key,values,make){
  const signature=JSON.stringify(values);
  if(root[key]?.signature!==signature){
   release(root[key]);
   root[key]=make();root[key].signature=signature;root.add(root[key]);
  }
  return root[key];
 }
 const {extra,body,paint:second,...items}=o;
 part('bench',[items,name,number,color],()=>bench(o,name,number,color));
 const main=part('main',[profile.id,profile.tyres,profile.setup,paint],()=>car(profile,paint));
 main.position.set(0,o.plate===3?4:18.5,121);
 main.showChassis(!!body);
 const spare=part('spare',[extra,second],()=>models[extra]?car({id:models[extra]},liveries[second].id,true):new T.Group());
 spare.position.set(-228,4,126);spare.rotation.y=.39;
}
export function pitScene(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,6,18000);
 scene.background=new T.Color(0x303743);
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 const env=pmrem.fromScene(room,.025);
 scene.environment=env.texture;scene.environmentIntensity=.44;
 room.dispose();pmrem.dispose();
 const sun=new T.DirectionalLight(0xfff3e4,1.66);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 sun.shadow.normalBias=.42;sun.shadow.bias=-.00015;sun.shadow.camera.far=7500;
 scene.add(sun,sun.target,new T.HemisphereLight(0xf2f7ff,0xa9a2a3,1.02));
 function backdrop(color,y,z,h,d){
  const mesh=new T.Mesh(new T.BoxGeometry(17000,h,d),new T.MeshStandardMaterial({color}));
  mesh.position.set(0,y,z);mesh.receiveShadow=true;scene.add(mesh);
 }
 backdrop(0x414b5a,0,-411,4500,30);
 backdrop(0x303844,-690,0,44,9000);
 for(let i=0;i<6;i++)backdrop(0x333d4b,100+i*173,-394,5,6);
 backdrop(0x253343,460,-393,75,7);
 backdrop(0xb64331,421,-393,9,7);
 const seats=new Map(),target=new T.Vector3();
 let count=0,x=0,tall=false,detail=false,yaw=0,angle=.59,zoom=1,frame,drag;
 function draw(){
  frame=null;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h||!count)return;
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.setSize(w,h,false);
  camera.aspect=w/h;
  const width=count*980;
  const k=detail?Math.max(345,490/camera.aspect):Math.max(tall?1415:1285,395+width*1.58/camera.aspect);
  const distance=zoom*k;
  target.set(x,detail?26:tall?153:132,detail?121:0);
  camera.position.setFromSphericalCoords(distance,Math.PI/2-angle,yaw).add(target);
  camera.lookAt(target);camera.updateProjectionMatrix();
  sun.position.set(x-550,3100,1250);sun.target.position.x=x;
  const size=detail?430:width*.56+160;
  Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size});
  sun.shadow.camera.updateProjectionMatrix();
  renderer.render(scene,camera);
 }
 function invalidate(){if(!frame)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(invalidate);observer.observe(canvas);
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,angle};
 };
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointermove=e=>{
  if(!drag)return;
  const limit=detail?1.12:.45;
  yaw=T.MathUtils.clamp(drag.yaw+(drag.x-e.clientX)/220,-limit,limit);
  angle=T.MathUtils.clamp(drag.angle+(e.clientY-drag.y)/227,.17,1.54);invalidate();
 };
 canvas.onwheel=e=>{
  e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.53,1.48);invalidate();
 };
 return {
  set(entries,focus,close,reset){
   for(const [lane,root] of seats)if(!entries.some(p=>p.lane===lane)){
    seats.delete(lane);release(root);
   }
   for(const [i,p] of entries.entries()){
    if(!seats.has(p.lane)){
     const root=new T.Group();scene.add(root);seats.set(p.lane,root);
    }
    const root=seats.get(p.lane);
    root.position.x=(i-(entries.length-1)/2)*980;
    updateSeat(root,p);
   }
   tall=entries.some(p=>(focus===null||p.lane===focus)&&checkDesk(p.data).box===3);
   detail=close;count=focus===null?entries.length:1;
   x=seats.get(focus)?.position.x??0;
   if(reset){zoom=1;angle=detail ? .47 : .59;yaw=detail ? .48 : 0}
   invalidate();
  },
  clear(){
   for(const root of seats.values())release(root);
   seats.clear();count=0;renderer.renderLists.dispose();
  },
  dispose(){
   this.clear();observer.disconnect();cancelAnimationFrame(frame);
   release(scene);env.dispose();renderer.dispose();
  }
 };
}

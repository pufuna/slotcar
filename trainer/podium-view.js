import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {circuit} from './track.js';
import {stripeColor} from './lanes.js';
import {liveryFor} from './paint.js';
import {tunedProfile} from './setup.js';
import {equipmentLine} from './opponents.js';
import {podiumLayout,podiumOrder,podiumPick} from './podium.js';
import {celebration} from './prizes.js';

const winners=-2,models=-1;

const $=id=>document.getElementById(id);
const metal=['#ffcb59','#d8e6f4','#ee9863'];
const decimal=n=>n.toFixed(3).replace('.',',');
const score=d=>d.part!=null?decimal(d.laps+d.part)+' кр.':d.laps+' кр.'+(d.finish!=null?'   /   '+decimal(d.finish)+' с':'');
const best=d=>d.best!=null?'Лучший круг   '+decimal(d.best)+' с':'Нет полного круга';

function lettering(index){
 const c=document.createElement('canvas');
 c.width=c.height=256;
 const pen=c.getContext('2d');
 pen.fillStyle=metal[index];pen.font='italic 900 234px Barlow';
 pen.textAlign='center';pen.fillText(String(index+1),120,205);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
}

function rostrum({width:w,height:h,depth:d,x},i){
 const block=new T.Group();
 block.position.x=x;
 function slab(w,h,d,y,colour,radius){
  const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,radius),
   new T.MeshStandardMaterial({color:colour,metalness:.27,roughness:.43}));
  mesh.position.y=y;block.add(mesh);
 }
 slab(w*.978,h-w*.032,d*.975,(h-w*.032)/2,0x262b34,w*.018);
 slab(w*.99,w*.012,d*.99,h-w*.03,metal[i],w*.004);
 slab(w,w*.027,d,h-w*.0135,0x4a4b51,w*.007);
 const s=Math.min(w*.205,h*.82);
 const n=new T.Mesh(new T.PlaneGeometry(s,s),lettering(i));
 n.position.set(0,h*.5-w*.012,d*.489);block.add(n);
 return block;
}

export function visibleBounds(root){
 const bounds=new T.Box3(),box=new T.Box3();
 root.updateMatrixWorld(true);
 root.traverseVisible(mesh=>{
  if(!mesh.geometry||mesh.name==='shadow'||mesh.name==='frame-contact')return;
  const g=mesh.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  bounds.union(box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld));
 });
 return bounds;
}

function presentation(entries,environment){
 const world=new T.Scene();
 world.environment=environment;world.environmentIntensity=.44;
 const key=new T.DirectionalLight(0xfff4e3,2.1),rim=new T.DirectionalLight(0xe4f1ff,2.6);
 key.position.set(-2,5,3);rim.position.set(3,2,-3);
 world.add(key,rim,new T.HemisphereLight(0xfff9f2,0xaab3c4,1.08));
 const cars=entries.map(e=>{
  const model=displayCar(e.profile,e.paint,false,e.mark);
  const bounds=visibleBounds(model),size=bounds.getSize(new T.Vector3()),centre=bounds.getCenter(new T.Vector3());
  model.position.set(-centre.x,0,-centre.z);
  const pivot=new T.Group();pivot.add(model);world.add(pivot);
  return {pivot,size};
 });
 const steps=podiumLayout(cars.map(c=>c.size));
 const blocks=steps.map(rostrum);
 world.add(...blocks);
 const camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
 let ceremony;
 const original={world,camera};
 return {release(){
  if(ceremony){
   ceremony.world.traverse(o=>o.skeleton?.dispose());
   releaseDisplay(ceremony.world);
  }
  releaseDisplay(world);
 },align(focus,angle){
  if(focus===winners){
   ceremony??=celebration(entries,cars,environment);
   ceremony.align(angle);
   return ceremony;
  }
  const single=focus>=0;
  const visible=new T.Box3();
  for(const [i,{pivot}] of cars.entries()){
   if(pivot.parent!==world)world.add(pivot);
   const shown=!single||focus===i;
   pivot.visible=blocks[i].visible=shown;
   if(!shown)continue;
   const step=steps[i];
   pivot.position.set(step.x,step.height,0);
   pivot.rotation.y=angle+(single?-.77: [-.93,-.7,-2.43][i]);
   visible.union(visibleBounds(pivot));
   if(!single)visible.union(visibleBounds(blocks[i]));
  }
  // Fit a stable view to all three plinths. For a detail view use just
  // the car's visible vertices, avoiding the invisible chassis inspector.
  const target=visible.getCenter(new T.Vector3());
  const size=visible.getSize(new T.Vector3()),pitch=single?.48:.385;
  const width=Math.max(size.x,(Math.cos(pitch)*size.y+Math.sin(pitch)*size.z)*3);
  const half=width*(single?.58:.57);
  camera.left=-half;camera.right=half;camera.top=half/3;camera.bottom=-half/3;
  camera.position.set(0,Math.sin(pitch)*1250,Math.cos(pitch)*1250).add(target);
  camera.lookAt(target);camera.updateProjectionMatrix();
  return original;
 }};
}

// Render to a temporary sRGB buffer on the game's existing context.
// The main camera, viewport, lighting and shadow maps stay untouched.
export function photograph(renderer,stage,w=1920,h=640){
 const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,samples:Math.min(4,renderer.capabilities.maxSamples)});
 const old=renderer.getRenderTarget(),pixels=new Uint8Array(w*h*4);
 const alpha=renderer.getClearAlpha(),colour=renderer.getClearColor(new T.Color());
 const shadow=renderer.shadowMap.enabled;
 try{
  renderer.shadowMap.enabled=false;
  renderer.setRenderTarget(target);renderer.setClearColor(0,0);
  renderer.clear();renderer.render(stage.world,stage.camera);
  renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
 }finally{
  renderer.setRenderTarget(old);renderer.setClearColor(colour,alpha);
  renderer.shadowMap.enabled=shadow;target.dispose();
 }
 const photo=document.createElement('canvas');
 photo.width=w;photo.height=h;
 const ctx=photo.getContext('2d'),image=ctx.createImageData(w,h);
 for(let y=0;y<h;y++)image.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
 ctx.putImageData(image,0,0);
 return photo;
}

function poster(canvas,photo,record,entries,venue,focus){
 const ctx=canvas.getContext('2d'),w=canvas.width,ink='#2b2422',muted='#625c58',red='#c23424';
 const single=focus>=0,order=single?[focus]:podiumOrder(entries.length);
 const fill=(x,y,b,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,b,h)};
 function type(text,x,y,size,weight=750,color=ink,max=w,face='Manrope'){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+face+', sans-serif';ctx.fillText(text,x,y,max);
 }
 const backdrop=ctx.createLinearGradient(0,0,0,796);
 backdrop.addColorStop(0,'#fffaf3');backdrop.addColorStop(.52,'#f3ece2');backdrop.addColorStop(1,'#d7cfc2');
 fill(0,0,w,1000,backdrop);
 ctx.textAlign='left';
 for(let i=0;i<3;i++){
  ctx.save();ctx.translate(59+18*i,40);ctx.transform(1,0,-.35,1,0,0);fill(0,0,11,45,red);ctx.restore();
 }
 type('SLOT',120,84,59,'italic 900',ink,140,'Barlow');
 type('CAR',249,84,59,'italic 900',red,120,'Barlow');
 type(venue.city+'   /   '+venue.name,397,81,39,800,ink,970);
 ctx.textAlign='right';
 type(entries[0].profile.name,1865,82,55,800,red,415);
 const note=record.snapshot?'Места на момент твоего финиша':record.defaultPaint?'Старый протокол · стандартные цвета':'';
 type([record.mode,note].filter(Boolean).join('    ·    '),1865,135,31,680,muted,1400);
 fill(52,164,1816,2,'#4439332c');
 for(let i=0;i<8;i++)for(let j=0;j<2;j++)if((i+j)%2===0)fill(51+i*17,104+j*17,17,17,'#40373038');
 if(focus===models){
  ctx.save();ctx.translate(960,684);ctx.scale(1,.13);
  const shade=ctx.createRadialGradient(0,0,95,0,0,954);
  shade.addColorStop(0,'#231d18b0');shade.addColorStop(.81,'#231d184d');shade.addColorStop(1,'#231d1800');
  fill(-960,-960,1920,1920,shade);ctx.restore();
 }
 ctx.drawImage(photo,0,147);
 fill(0,787,w,213,'#fffaf4');
 ctx.textAlign='center';
 for(const [j,i] of order.entries()){
  const entry=entries[i],span=w/order.length,x=span*(j+.5);
  if(j)fill(j*span,825,2,127,'#51413831');
  const label=single?(i+1)+' место   /   '+record.drivers[i].name:entry.name;
  type(label,x,853,48,800,ink,single?682:span-82);
  type(score(entry),x,912,40,800,i?ink:red,span-76);
  type(best(entry),x,962,31,650,muted,span-72);
  if(single){
   ctx.textAlign='left';
   if(entry.lane)type('Дорожка '+entry.lane,54,870,35,800,ink,440);
   type(entry.tyres==='colour'?'Цветная резина':'Чёрная резина',54,925,30,650,muted);
   ctx.textAlign='right';
   type(entry.profile.kit.frame,1865,870,34,800,ink,540);
   type(equipmentLine(entry.profile,true).split(' · ').slice(-2).join(' · '),1865,925,30,650,muted,570);
  }
 }
}

export function awardsView(renderer,pits){
 const dialog=$('podium'),canvas=$('awards'),list=$('podiumFocus');
 let stage,focus=winners,angle=0,record,entries,venue,overview,overviewAngle,pointed;
 function highlight(key){
  const button=key==null?null:list.children[key-winners];
  if(button===pointed)return;
  pointed?.classList.remove('pointed');
  pointed=button;
  pointed?.classList.add('pointed');
  canvas.style.cursor=button?(key<0?'zoom-out':'zoom-in'):'';
 }
 function pick(event){
  if(!stage)return null;
  const r=canvas.getBoundingClientRect();
  const i=podiumPick(entries.length,(event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);
  return i!=null&&focus>=0?overview:i;
 }
 function select(index,restore=false){
  highlight(null);
  if(focus<0){overview=focus;overviewAngle=angle}
  focus=index;angle=restore?overviewAngle:0;draw();
 }
 canvas.onpointermove=e=>highlight(pick(e));
 canvas.onpointerleave=()=>highlight(null);
 canvas.onclick=e=>{
  const index=pick(e);
  if(index!=null)select(index,index<0);
 };
 function draw(){
  if(!stage)return;
  const photo=photograph(renderer,stage.align(focus,angle));
  poster(canvas,photo,record,entries,venue,focus);
  for(const [i,b] of [...list.children].entries())b.setAttribute('aria-pressed',String(i+winners===focus));
  const summary=entries.map((e,i)=>(i+1)+' место, '+e.name+', '+score(e)+', '+best(e));
  canvas.setAttribute('aria-label',focus<0?(focus===winners?'Призёры. ':'Модели. ')+summary.join('. '):summary[focus]);
 }
 function turn(step){angle+=step*Math.PI/4;draw()}
 function clear(){
  highlight(null);stage?.release();
  stage=record=entries=venue=null;list.replaceChildren();
 }
 function show(result){
  if(!result||dialog.open)return;
  clear();
  record=result;focus=overview=winners;angle=overviewAngle=0;
  venue=circuit(record.course);
  entries=record.drivers.map(d=>{
   const scheme=liveryFor(record.model,d.paint);
   const profile=tunedProfile(record.model,d.tyres,d.setup,scheme.shape);
   const mark=d.lane?{number:d.lane,entry:d.entry,color:stripeColor(d.lane,venue.lanes)}:undefined;
   const duplicate=record.drivers.some(other=>other!==d&&other.name===d.name);
   const name=duplicate&&d.lane?d.name+' · дорожка '+d.lane:d.name;
   return {...d,name,profile,mark};
  });
  for(let i=winners;i<entries.length;i++){
   const button=document.createElement('button'),entry=entries[i];
   button.textContent=entry?(i+1)+' · '+entry.name:i===winners?'Призёры':'Модели';
   button.title=entry?equipmentLine(entry.profile):i===winners?'Фото с кубками · Y':'Все модели · X';
   button.onclick=()=>select(i);
   list.append(button);
  }
  stage=presentation(entries,pits.environment);
  draw();dialog.showModal();
 }
 dialog.addEventListener('close',()=>{if(!dialog.open)clear()});
 dialog.onkeydown=e=>{
  if(!e.repeat&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();turn(e.key==='ArrowRight'?1:-1);
  }
 };
 $('podiumBack').onclick=()=>dialog.close();
 $('podiumLeft').onclick=()=>turn(-1);
 $('podiumRight').onclick=()=>turn(1);
 $('podiumSave').onclick=()=>{
  const a=document.createElement('a');
  a.download='Slotcar-'+record.model+'-'+(focus===winners?'winners':focus===models?'podium':'place-'+(focus+1))+'.png';
  canvas.toBlob(blob=>{
   if(!blob)return;
   a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
 };
 return {show,turn};
}

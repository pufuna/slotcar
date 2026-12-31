import * as T from 'three';
import {options,normalizeLook,originalLook,localStyle} from './driver-style.js';
import {prizeWinner,upper} from './marshal-model.js';
import {gaze} from './pilot-scene.js';
import {photograph} from './podium-view.js';

const $=id=>document.getElementById(id);
const hex=n=>'#'+n.toString(16).padStart(6,'0');
const titles={
 tone:['Медовый','Ореховый','Светлый','Песочный','Бежевый','Карамельный','Персиковый','Золотистый'],
 tint:['Тёмный каштан','Чёрный','Светлый каштан','Каштан','Вороной','Русый','Шоколадный','Тёмно-русый','Золотистый','Пепельный'],
 kit:['Синяя с золотым','Красная','Белая с синим','Графит с оранжевым','Бирюзовая','Серая с зелёным','Синяя с красным','Фиолетовая','Бордовая','Белая с чёрным','Морская волна','Оранжевая'],
 cut:['Набок','Короткая','Под машинку','Хвост','Пучок','Кепка']
};

export function outfitEditor(renderer,commit){
 const dialog=$('outfit'),canvas=$('driverPhoto'),ctx=canvas.getContext('2d');
 const world=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
 world.add(new T.HemisphereLight(0xfffaf3,0xe3d3cc,1.3));
 for(const [x,y,z,k,c] of [[-.7,.84,1,2.1,0xffeee0],[1,.55,-1,2.7,0xb7d2ff],[.7,0,1,.46,0xfff3e7]]){
  const key=new T.DirectionalLight(c,k);key.position.set(x,y,z);world.add(key);
 }
 let pick,yaw,zoom,mesh,drag,frame;
 function release(model){
  if(!model)return;
  model.skeleton.dispose();model.material.dispose();model.geometry.dispose();
 }
 function detach(){
  const old=mesh;
  if(old)world.remove(old);
  mesh=null;
  return old;
 }
 function draw(){
  if(frame){cancelAnimationFrame(frame);frame=0}
  if(!mesh){
   const rig=prizeWinner(0,localStyle(pick)),j=rig.joints;
   mesh=rig.mesh;
   world.add(mesh);
   j.head.position.set(0,.569,.015);
   j.head.rotation.set(-.035,-.08,-.021,'YXZ');
   gaze(j,1,0);
   for(const side of [-1,1]){
    const arm=j['arm'+side],fore=j['fore'+side];
    arm.position.set(.173*side,.462,0);
    arm.rotation.z=side*.144;arm.rotation.x=.14;
    fore.position.set(0,-upper,0).applyQuaternion(arm.quaternion).add(arm.position);
    fore.rotation.x=-.12;
   }
  }
  mesh.rotation.y=yaw;
  const h=zoom?.176:.362;
  camera.left=-.9*h;camera.right=.9*h;camera.top=h;camera.bottom=-h;
  camera.position.set(0,zoom?.68:.604,2.4);camera.lookAt(0,zoom?.673:.533,0);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(photograph(renderer,{world,camera},canvas.width,canvas.height),0,0);
  $('outfitLens').setAttribute('aria-pressed',String(zoom));
  $('outfitLens').textContent=zoom?'Общий план':'Крупный план';
 }
 function previewKit(){
  const nodes=dialog.querySelector('[data-pick=kit]').children;
  for(const [i,palette] of options.kit.entries()){
   const [main,stripe,accent]=palette.map(hex);
   const diag=(angle,offset=0)=>'linear-gradient('+angle+'deg,'+main+' '+(39+offset)+'%,'+stripe+' '+(39+offset)+'% '+(58+offset)+'%,'+main+' '+(58+offset)+'% '+(62+offset)+'%,'+accent+' '+(62+offset)+'% '+(67+offset)+'%,'+main+' '+(67+offset)+'%)';
   const chevron=(a,k)=>diag(a,k)+' left center / 50.1% 100% no-repeat,'+diag(360-a,k)+' right center / 50% 100% no-repeat';
   nodes[i].style.background=[
    diag(161),chevron(204,-2),diag(209), 'linear-gradient(100deg,'+main+' 15%,'+stripe+' 15% 23%,'+main+' 23% 26%,'+accent+' 26% 29%,'+main+' 29% 71%,'+accent+' 71% 74%,'+main+' 74% 77%,'+stripe+' 77% 85%,'+main+' 85%)',chevron(160,1),diag(187)
   ][pick.print];
  }
 }
 const fields={cut:$('chooseCut'),print:$('choosePrint')};
 const toggles={beard:$('chooseBeard'),glasses:$('chooseGlasses')};
 const groups=[...dialog.querySelectorAll('[data-pick]')];
 function update(state){
  const before=pick?.print;
  pick=normalizeLook(state);
  if(before!==pick.print)previewKit();
  for(const [key,field] of Object.entries(fields))field.selectedIndex=pick[key];
  for(const [key,b] of Object.entries(toggles))b.setAttribute('aria-pressed',String(!!pick[key]));
  for(const group of groups)Array.from(group.children,(b,i)=>b.setAttribute('aria-pressed',String(i===pick[group.dataset.pick])));
  // Three drops a shader when its last material is disposed. Transfer
  // ownership to the next portrait before releasing the previous one.
  const old=detach();
  try{draw()}finally{release(old)}
 }
 for(const [key,field] of Object.entries(fields)){
  for(const name of titles[key]??options[key])field.add(new Option(name));
  field.onchange=()=>update({...pick,[key]:field.selectedIndex});
 }
 for(const [key,b] of Object.entries(toggles))b.onclick=()=>update({...pick,[key]:1-pick[key]});
 for(const group of groups){
  const key=group.dataset.pick;
  for(const [i,item] of options[key].entries()){
   const b=document.createElement('button');
   b.title=titles[key][i];b.setAttribute('aria-label',b.title);
   if(key!=='kit')b.style.background=hex(item);
   b.onclick=()=>update({...pick,[key]:i});group.append(b);
  }
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  drag={id:e.pointerId,x:e.clientX,angle:yaw};
  canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  yaw=drag.angle+(e.clientX-drag.x)*Math.PI*2/canvas.clientWidth;
  if(!frame)frame=requestAnimationFrame(draw);
 };
 canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
 canvas.ondblclick=()=>$('outfitLens').click();
 $('outfitLeft').onclick=()=>{yaw-=Math.PI/6;draw()};
 $('outfitRight').onclick=()=>{yaw+=Math.PI/6;draw()};
 $('outfitLens').onclick=()=>{zoom=!zoom;draw()};
 $('outfitReset').onclick=()=>{yaw=.16;zoom=false;update(originalLook)};
 $('outfitCancel').onclick=$('outfitClose').onclick=()=>dialog.close();
 $('outfitSave').onclick=()=>{
  if(!commit(pick)){$('outfitError').hidden=false;return}
  dialog.close();
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  if(frame)cancelAnimationFrame(frame);
  frame=0;drag=null;release(detach());
 };
 return (value,name)=>{
  if(dialog.open)return;
  $('outfitError').hidden=true;
  $('outfitName').textContent=name;
  yaw=.16;zoom=false;
  update(value);dialog.showModal();
  $('chooseCut').focus({preventScroll:true});
 };
}

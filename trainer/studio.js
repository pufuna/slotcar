import {changePigment,pigmentName} from './pigments.js';
import {brush,number,lettering,cleanText,stencils,layerLimit,paintLimit,printStencil,encodeArt,decodeArt} from './stencils.js';

const $=id=>document.getElementById(id);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));
const hint='Добавьте трафарет и перетащите его по развёртке. Справа модель можно вращать мышью.';
export function editCoat(profile,scheme,pits,apply,colour=null){
 const id=profile.id,formula=id==='f132',dialog=$('studio'),map=$('coatMap'),pen=map.getContext('2d');
 const rect=formula?[-50,-32,128,64]:[-85,-75,170,150];
 const [left,top,w,h]=rect,scale=map.width/w;
 map.height=Math.round(h*scale);
 map.style.aspectRatio=w+'/'+h;
 map.style.width='min(100%, '+(w/h*43)+'vh)';
 const view=$('pitView'),dock=view.parentElement,preview=pits.studio(id);
 $('coatView').append(view);
 $('coatCar').textContent=profile.name;
 $('coatMapTitle').textContent=formula?'Обтекатель':'Развёртка кузова';
 let art={base:scheme.base,accent:scheme.accent,stock:scheme.stock??true,layers:structuredClone(scheme.layers??[])};
 let index=art.layers.length-1,painting=false,drag,frame,ink=scheme.accent,weight=26,mirror=false;
 const active=()=>art.layers[index],past=[],future=[];
 const slot=()=>'sketch-'+id+'-'+$('coatSlot').selectedIndex;
 const message=text=>$('coatHint').textContent=text;
 const snapshot=()=>({code:encodeArt(art),index});
 let last=snapshot();
 function restore(s){
  art=decodeArt(s.code);index=s.index;last=s;painting=false;sync();
 }
 function record(){
  const s=snapshot();
  if(s.code.length>paintLimit||art.layers.length>layerLimit){
   restore(last);message('Эскиз заполнен. Удалите один из слоёв, чтобы продолжить.');return false;
  }
  if(last.code!==s.code){
   past.push(last);if(past.length>64)past.shift();
   last=s;future.length=0;
  }
  sync();return true;
 }
 function step(from,to){
  if(!from.length)return;
  to.push(snapshot());restore(from.pop());
 }
 function draw(){
  frame=0;
  const image=preview(art);
  pen.setTransform(1,0,0,1,0,0);pen.clearRect(0,0,map.width,map.height);
  const sx=(image.width-w*image.width/(formula?128:204.8))/2;
  const sy=(image.height-h*image.height/(formula?64:153.6))/2;
  pen.drawImage(image,sx,sy,image.width-2*sx,image.height-2*sy,0,0,map.width,map.height);
  pen.setTransform(scale,0,0,scale,-left*scale,-top*scale);
  pen.lineWidth=.48;pen.strokeStyle='#fffc';pen.setLineDash([2,2]);
  if(!formula)for(const y of [-41,41]){
   pen.beginPath();pen.moveTo(-85,y);pen.lineTo(85,y);pen.stroke();
  }
  pen.setLineDash([]);
  const l=active();
  if(l&&!painting){
   pen.beginPath();pen.arc(l.x/10,l.y/10,2.4,0,2*Math.PI);
   pen.strokeStyle='#0a0d16';pen.lineWidth=1.48;pen.stroke();
   pen.strokeStyle='#fff';pen.lineWidth=.69;pen.stroke();
  }
 }
 function update(){
  const l=active();
  $('coatSizeText').textContent=((l?.size??weight)/10).toFixed(1).replace('.',',');
  $('coatAngleText').textContent=(l?.angle??0)+'°';
  $('coatAlphaText').textContent=(l?.alpha??100)+'%';
  if(!frame)frame=requestAnimationFrame(draw);
 }
 function sync(){
  drag=null;
  const l=active(),list=$('coatLayers'),size=$('coatSize');
  $('coatBase').value=art.base;$('coatAccent').value=art.accent;$('coatStock').checked=art.stock;
  $('coatCount').textContent=art.layers.length+' / '+layerLimit;
  $('coatUndo').disabled=!past.length;$('coatRedo').disabled=!future.length;
  $('coatLoad').disabled=!localStorage.getItem(slot());
  list.replaceChildren(...art.layers.map((item,i)=>new Option((i+1)+' · '+stencils[item.type],i)).reverse());
  if(!l)list.add(new Option(painting?'Новый штрих':'Нет слоёв','-1'));
  list.value=index;list.disabled=!art.layers.length;
  for(const name of ['Copy','Delete','Angle','Alpha'])$('coat'+name).disabled=!l;
  $('coatUp').disabled=!l||index>=art.layers.length-1;$('coatDown').disabled=index<=0;
  $('coatTitleWrap').hidden=l?.type!==lettering;$('coatText').value=l?.text??'';
  $('coatNumWrap').hidden=l?.type!==number;$('coatNum').value=l?.num??24;
  $('coatScaleName').textContent=painting?'Толщина':'Размер';size.max=l?.type===brush?240:1960;
  size.disabled=!l&&!painting;size.value=l?.size??weight;
  $('coatInk').value=l?.color??ink;$('coatMirror').checked=l?.mirror??mirror;
  $('coatAngle').value=l?.angle??0;$('coatAlpha').value=l?.alpha??100;
  for(const [i,b] of [...$('coatTemplates').children].entries())
   b.setAttribute('aria-pressed',String(i===brush?painting:!painting&&i===l?.type));
  map.style.cursor=painting?'crosshair':'move';
  message(painting?'Рисуйте на развёртке. Каждый штрих создаёт слой. Нажмите «Кисть» ещё раз, чтобы переместить штрих.':hint);
  update();
 }
 function add(layer){
  index=art.layers.push(layer)-1;
 }
 function fresh(type){
  return {type,x:formula?365:425,y:0,size:type===brush?weight:type===number||type===8?172:formula?365:660,
   color:ink,angle:type===number?-90:0,alpha:100,mirror};
 }
 const templates=$('coatTemplates');templates.replaceChildren();
 for(const [i,name] of stencils.entries()){
  const b=document.createElement('button'),icon=document.createElement('canvas');
  icon.width=152;icon.height=84;
  const c=icon.getContext('2d');c.translate(76,42);c.fillStyle=c.strokeStyle='#44362e';
  const k=[5,8,number].includes(i)?.79:1.35;c.scale(k,k);printStencil(c,i,24);
  b.append(icon,name);b.title=name;b.dataset.mask=i;
  b.onclick=()=>{
   if(i===brush){
    painting=!painting;
    if(painting&&active()?.type!==brush)index=-1;
    if(!painting&&index===-1)index=art.layers.length-1;
    sync();return;
   }
   painting=false;
   const l=fresh(i);
   if(i===lettering){l.text=cleanText(localStorage.pilotName??'').trim()||'ПИЛОТ';l.x=formula?340:-630;l.size=formula?335:360}
   if(i===number)l.num=formula?7:id.endsWith('32')?32:24;
   if(i===0||i===1){l.size=formula?1050:1790;l.x=formula?130:0;l.y=formula?60:266}
   add(l);record();
  };
  templates.append(b);
 }
 function move(step){
  const layers=art.layers;
  [layers[index],layers[index+step]]=[layers[index+step],layers[index]];
  index+=step;painting=false;record();
 }
 $('coatUp').onclick=()=>move(1);$('coatDown').onclick=()=>move(-1);
 $('coatDelete').onclick=()=>{
  art.layers.splice(index,1);index=Math.min(index,art.layers.length-1);painting=false;record();
 };
 $('coatCopy').onclick=()=>{
  const copy=structuredClone(active());copy.y+=copy.y>0?-80:80;painting=false;add(copy);record();
 };
 $('coatLayers').onchange=e=>{index=+e.target.value;painting=false;last.index=index;sync()};
 $('coatUndo').onclick=()=>step(past,future);$('coatRedo').onclick=()=>step(future,past);
 $('coatSlot').onchange=sync;
 $('coatStore').onclick=()=>{
  localStorage.setItem(slot(),encodeArt(art));sync();message('Эскиз сохранён для '+profile.name+'.');
 };
 $('coatLoad').onclick=()=>{
  const loaded=decodeArt(localStorage.getItem(slot()));
  if(loaded){art=loaded;index=art.layers.length-1;painting=false;record()}
 };
 for(const [key,field] of Object.entries({Base:'base',Accent:'accent',Stock:'stock',Ink:'color',Size:'size',Alpha:'alpha',Angle:'angle',Mirror:'mirror',Num:'num'})){
  const input=$('coat'+key);
  input.oninput=()=>{
   const value=input.type==='checkbox'?input.checked:input.type==='color'?input.value:clamp(+input.value,+input.min,+input.max);
   if(key==='Ink')ink=value;
   if(key==='Mirror')mirror=value;
   if(key==='Size'&&painting)weight=value;
   const dest=['Base','Accent','Stock'].includes(key)?art:active();
   if(dest)dest[field]=value;
   update();
  };
  input.onchange=()=>{
   input.oninput();
   if(record()&&input.type==='color'){
    const field={Base:'Основа',Accent:'Акцент',Ink:active()?'Трафарет':'Кисть'}[key];
    message(field+' · '+(pigmentName(input.value)??input.value.toUpperCase())+'　/　← → или LB и RB для выбора краски');
   }
  };
  if(input.type==='color'){
   input.title='Краски из ящика · ← → или LB и RB';
   input.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();changePigment(input,e.key==='ArrowRight'?1:-1);
   };
  }
 }
 $('coatText').oninput=e=>{
  const clean=cleanText(e.target.value);
  if(e.target.value!==clean)e.target.value=clean;
  if(active()?.type===lettering)active().text=clean.trim()||'ПИЛОТ';
  update();
 };
 $('coatText').onchange=()=>record();
 const position=e=>{
  const r=map.getBoundingClientRect();
  return [clamp(10*(left+w*(e.clientX-r.left)/r.width),left*10,(w+left)*10),
   clamp(10*(top+h*(e.clientY-r.top)/r.height),top*10,(h+top)*10)];
 };
 map.onpointerdown=e=>{
  if(e.button||!e.isPrimary)return;
  const [x,y]=position(e);
  if(painting){
   const l=fresh(brush);
   add({...l,x,y,points:[0,0]});
   drag={x,y,stroke:true};
  }else{
   if(!active())return;
   const l=active(),near=Math.hypot(x-l.x,y-l.y)<70;
   drag={dx:near?x-l.x:0,dy:near?y-l.y:0};
  }
  map.setPointerCapture(e.pointerId);map.onpointermove(e);
 };
 map.onpointermove=e=>{
  if(!drag||!active())return;
  const [x,y]=position(e),l=active();
  if(drag.stroke){
   if(Math.hypot(x-drag.x,y-drag.y)>8){
    l.points.push(x-l.x,y-l.y);drag.x=x;drag.y=y;
    if(encodeArt(art).length>paintLimit){l.points.length-=2;drag.full=true}
   }
  }else{
   l.x=clamp(x-drag.dx,left*10,(left+w)*10);l.y=clamp(y-drag.dy,top*10,(top+h)*10);
  }
  update();
 };
 map.onpointerup=map.onpointercancel=map.onlostpointercapture=()=>{
  if(!drag)return;
  const {full}=drag;drag=null;
  if(record()&&full)message('Достигнут предел размера рисунка. Штрих сохранён до этого места.');
 };
 dialog.onkeydown=e=>{
  if(e.ctrlKey&&['KeyZ','KeyY'].includes(e.code)){
   e.preventDefault();$(e.code==='KeyZ'&&!e.shiftKey?'coatUndo':'coatRedo').click();
  }
  if(e.code==='Delete'&&!['number','text'].includes(e.target.type))$('coatDelete').click();
 };
 // The native close event is queued. Return the camera and canvas before
 // another action can switch back to the desk or open a second paint pot.
 function finish(){
  dialog.onclose=dialog.oncancel=null;
  cancelAnimationFrame(frame);
  preview(scheme,true);dock.append(view);
  if(dialog.returnValue==='save')apply(encodeArt(art));
 }
 function leave(result){
  if(!dialog.open)return;
  dialog.close(result);finish();
 }
 $('coatCancel').onclick=()=>leave('cancel');
 $('coatApply').onclick=()=>leave('save');
 dialog.oncancel=e=>{e.preventDefault();leave('cancel')};
 dialog.onclose=()=>{if(!dialog.open)finish()};
 dialog.returnValue='';dialog.showModal();
 // Open the pot as the first undoable edit, keeping the previous finish until Apply.
 if(colour){
  $('coatBase').value=colour;$('coatBase').onchange();
 }else sync();
}

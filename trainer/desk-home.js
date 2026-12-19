import {editMould,shapeOptions} from './forming.js';
import {editCoat} from './studio.js';
import {encodeArt} from './stencils.js';
import {slots} from './drawer.js';
import {shellNames,finishId,liveryFor} from './paint.js';
import {localDesk} from './pit-parts.js';
import {classes} from './classes.js';
import {worst} from './damage.js';
import {maintenanceDue} from './mechanics.js';
const $=id=>document.getElementById(id);
const label=id=>classes.find(c=>c.id===id).name;
const titles={case:'Открыть ящик с моделями',body:'Кузов и цвет',spare:'Взять вторую модель',
 tyres:'Задние шины',service:'Обслужить привод',repair:'Настройка и ремонт'};
export function workplace(ui){
 let home=false,style=false,page='',bare=false;
 const table=$('desk'),buttons=new Map();
 function refresh(reset=false){
  if(!style&&!home)return;
  const entry=ui.entry(),{id,kit}=entry.profile;
  const paint=liveryFor(id,entry.paint);
  if(!style){
   const tray=page==='case',preview=page==='body';
   Object.assign(entry,{desk:true,tray,preview,bare:preview?bare:!!entry.data[11]});
   $('deskModes').hidden=$('deskBar').hidden=!!page;
   $('caseBar').hidden=!tray;$('bodyBar').hidden=!preview;
   table.dataset.page=page;
   $('practice').lastChild.textContent=ui.resume()?'Продолжить':'Тренировка';
   $('deskLane').style.setProperty('--lane',entry.color);
   $('deskLane').lastChild.textContent='Дорожка '+entry.number;
   $('modelCard').querySelector('b').textContent=entry.profile.name;
   $('modelCard').querySelector('span').textContent=kit.frame;
   $('modelCard').style.setProperty('--body',paint.base);
   const car=ui.session();
   $('deskTyres').title='Клиренс '+car.tyres.clearance.toFixed(2).replace('.',',')+' мм';
   $('deskTyres').classList.toggle('needs',car.tyres.clearance<.18||!!car.tyres.rub);
   $('pitService').classList.toggle('needs',!!maintenanceDue(car.mechanics,car.car));
   $('pitTune').classList.toggle('needs',worst(entry.damage)>0);
   for(const [key,b] of buttons)b.setAttribute('aria-pressed',String(id===key));
   if(preview){
    const select=$('shellShape');
    select.replaceChildren(...shellNames(id).map((text,i)=>new Option(text,i)),
     ...shapeOptions(id,paint.shape).map(([code,text])=>new Option(text,code)));
    select.value=String(paint.shape??0);
    $('bareFrame').textContent=bare?'Поставить кузов':'Снять кузов';
   }
  }
  ui.pits.atTable(entry,style,reset);
 }
 function show(next=''){
  if(!home)return;
  if(page==='body'&&next!=='body'){
   $('finish').insertBefore($('paints'),$('previewControls'));
   $('finish').insertBefore($('paintMix'),$('previewControls'));
   $('finish').insertBefore($('tyreChoice'),$('previewControls'));
  }
  if(next==='body'){
   $('colourPick').append($('paints'),$('paintMix'));bare=false;
  }
  page=next;refresh(true);
 }
 function enter(){
  if(!home){
   home=true;table.hidden=false;document.body.classList.add('atDesk');
   ui.resize();
  }
  show();
 }
 function leave(){
  if(!home)return;
  if(page)show();
  home=false;table.hidden=true;document.body.classList.remove('atDesk');
  ui.pits.hide();ui.resize();
 }
 function station(edit){
  if(style===edit)return;
  style=edit;
  if(!style&&!home)ui.pits.hide();
  else refresh(true);
 }
 function choose(id){
  if(!home)return;
  ui.pick(id);show();
 }
 function tool(key){
  if(!home||style)return;
  if(slots.includes(key))choose(key);
  else if(key==='spare')choose(slots[localDesk()[9]]);
  else if(key==='body'&&page==='body')$('bareFrame').click();
  else if(key==='body'||key==='case')show(key);
  else $({tyres:'deskTyres',service:'pitService',repair:'pitTune'}[key]).click();
 }
 function colour(id,shape){
  const entry=ui.entry(),scheme=liveryFor(entry.profile.id,entry.paint);
  let choice=id?liveryFor(entry.profile.id,id):scheme;
  if(scheme.layers&&id&&!choice.layers&&shape===undefined){
   choice={id:encodeArt({...scheme,base:choice.base,accent:choice.accent})};
  }
  const next=finishId(choice,shape??scheme.shape);
  bare=false;
  if(next!==scheme.id)ui.paint(next);
  refresh();
 }
 for(const id of slots){
  const b=document.createElement('button');buttons.set(id,b);
  b.textContent=label(id);b.onclick=()=>choose(id);b.dataset.take=id;
  $('rackList').append(b);
 }
 for(const id of ['friends','bots','cup','career']){
  const target=$(id),b=document.createElement('button');
  b.id='desk-'+id;b.append(target.firstElementChild.cloneNode(true),target.textContent);
  b.onclick=()=>target.click();$('deskModes').append(b);
 }
 $('deskLane').onclick=()=>$('laneButton').click();
 $('practice').onclick=()=>{leave();$('run').click()};
 $('deskInspect').onclick=()=>ui.inspect();
 $('deskTyres').onclick=()=>$('wearButton').click();
 $('openCase').onclick=()=>show('case');
 $('shell').onclick=()=>show('body');
 $('bareFrame').onclick=()=>{bare=!bare;refresh()};
 $('openStudio').onclick=()=>{
  if(bare){bare=false;refresh()}
  const entry=ui.entry();
  editCoat(entry.profile,liveryFor(entry.profile.id,entry.paint),ui.pits,colour);
 };
 $('openMould').onclick=()=>{
  editMould(ui.entry(),ui.pits,code=>{
   if(code)colour(null,code);else refresh(true);
  });
 };
 $('shellShape').onchange=e=>{
  const value=e.target.value;
  colour(null,value.length===1?+value:value);
 };
 $('deskResetPaint').onclick=()=>colour(liveryFor(ui.entry().profile.id).id,0);
 for(const b of table.querySelectorAll('.toDesk'))b.onclick=()=>show();
 $('modal').addEventListener('close',()=>{
  if(!$('modal').open){
   station(false);
   if(home)refresh();
  }
 });
 return {enter,leave,station,refresh,tool,colour,
  hint:key=>titles[key]||'Взять '+label(key),get active(){return home},get styling(){return style},
  back:()=>{if(page)show()},
  camera:()=>{if(!page)$('pitHall').ariaPressed==='true'?$('pitHome').click():$('pitHall').click()},
  orbit:(...args)=>ui.pits.orbit(...args)
 };
}

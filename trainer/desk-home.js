import {solderable} from './solder-job.js';
import {rollControls} from './roll-controls.js';
import {editMould,shapeOptions} from './forming.js';
import {editCoat} from './studio.js';
import {encodeArt} from './stencils.js';
import {slots,spareClass} from './drawer.js';
import {shellNames,finishId,liveryFor} from './paint.js';
import {localDesk} from './pit-parts.js';
import {classes} from './classes.js';
import {worst} from './damage.js';
import {displayCondition,maintenanceDue} from './mechanics.js';
import {spareFit} from './refit.js';
const $=id=>document.getElementById(id);
const label=id=>classes.find(c=>c.id===id).name;
const titles={measure:'Микрометр и щуп',case:'Ящик с моделями · Выбрать шасси',body:'Кузов и окраска',spare:'Вторая модель · Выбрать раму',
 tyres:'Шины и запасные пары',removed:'Примерить снятую пару',service:'Обслужить привод',repair:'Ремонт модели',inspect:'Осмотреть модель на трассе',
 ride:'Настроить ходовую',paint:'Покраска и трафареты',gear:'Трибка и ведомая шестерня',wheels:'Диски и проточка шин',
 aero:'Настроить крыло',check:'Техком',bench:'Сравнить на стенде',motor:'Настроить мотор'};
function serviceNote(car){
 if(worst(car.damage)>0)return 'Нужен ремонт';
 if(car.tyres.clearance<.18||car.tyres.rub)return 'Смените резину';
 return maintenanceDue(car.mechanics,car.car)?'Обслужите привод':'';
}
const clearance=car=>car.tyres.clearance.toFixed(2).replace('.',',')+' мм';
export function workplace(ui){
 let home=false,style=false,page='',bare=false;
 const table=$('desk'),buttons=new Map(),roll=rollControls(ui.pits,refresh,ui);
 function refresh(reset=false){
  if(!style&&!home)return;
  const entry=ui.entry(),{id,kit}=entry.profile;
  const paint=liveryFor(id,entry.paint);
  if(!style){
   const tray=page==='case',preview=page==='body';
   Object.assign(entry,{desk:true,tray,preview,bare:preview?bare:!!entry.data[11]});
   $('deskModes').hidden=$('deskBar').hidden=!!page;
   $('caseBar').hidden=!tray;$('bodyBar').hidden=!preview;
   $('rollHead').hidden=$('rollBar').hidden=page!=='roll';
   table.dataset.page=page;
   $('practice').lastChild.textContent=ui.resume()?'Продолжить':'Тренировка';
   $('modelCard').querySelector('b').textContent=entry.profile.name;
   const code=entry.profile.setup.frame;
   $('homeFrame').querySelector('b').textContent=/^c[0-9]+$/.test(code)?'JK '+code.toUpperCase():kit.frame.split(' · ')[0];
   $('homeFrame').title=kit.frame;
   const {pinion,spur}=entry.profile.setup;
   $('homePair').querySelector('b').textContent=pinion+' / '+spur;
   $('homePilot').querySelector('span').textContent=entry.name;
   $('homePilot').querySelector('b').textContent=String(entry.number).padStart(2,'0');
   $('modelCard').style.setProperty('--body',paint.base);
   if(page==='roll')roll.set(entry);
   const car=ui.session();
   if(!page&&car.sparePair)entry.removed=spareFit(car);
   const needs=serviceNote(car);
   $('benchStatus').querySelector('small').textContent=needs?'Обслуживание':'Клиренс';
   $('benchStatus').querySelector('b').textContent=needs||clearance(car);
   $('benchStatus').onclick=()=>tool(worst(entry.damage)>0?'repair':needs==='Обслужите привод'?'service':'tyres');
   $('benchStatus').classList.toggle('needs',!!needs);
   if(tray){
    entry.rack={};
    for(const [key,b] of buttons){
     const current=key===id,s=current?car:ui.stored(key);
     b.setAttribute('aria-pressed',String(current));
     const note=s&&serviceNote(s);
     b.classList.toggle('stored',!!s&&!current);
     b.classList.toggle('attention',!!note);
     if(!s){
      b.title=label(key)+' · Новая модель';
     }else{
      const laps=(s.otherLaps??0)+s.laps.length;
      const info=laps+' кр. · '+clearance(s);
      b.title=[label(key),s.car.kit.frame,info,note,s.sparePair?'Снятая пара':''].filter(Boolean).join(' · ');
      entry.rack[key]={info,note,wear:s.tyres,damage:displayCondition(s)};
     }
     b.setAttribute('aria-label',b.title);
    }
   }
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
 function show(next='',benchMode='rear'){
  if(!home)return;
  if(next==='roll'||page==='roll')roll.reset(benchMode);
  if(table.classList.contains('showAngles'))$('homeCamera').click();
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
  ui.tune('case',id);
 }
 function tool(key){
  if(!home||style)return;
  if(slots.includes(key))choose(key);
  else if(key==='spare')choose(spareClass(localDesk()[9]));
  else if(key==='body'&&page==='body')$('bareFrame').click();
  else if(key==='body'||key==='case')show(key);
  else if(key==='paint'||key.startsWith('ink-')){
   show('body');studio(key==='paint'?null:'#'+key.slice(4));
  }else if(key==='measure'||key==='truer')show('roll',key);
  else if(key==='iron')show('roll','iron');
  else if(key==='inspect')ui.inspect();
  else if(key==='removed')ui.removed();
  else if(key==='tyres')ui.tyres();
  else if(key==='service')ui.service();
  else ui.tune(key);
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
 for(const [id,key] of Object.entries({homeFrame:'case',modelCard:'case',homePair:'gear',homeInspect:'inspect'}))$(id).onclick=()=>tool(key);
 for(const [id,key] of Object.entries({homePad:'pad',homeSetup:'display',homeUpdate:'updates',homeInspect:'inspect'})){
  $(id).prepend($(key).querySelector('svg').cloneNode(true));
  if(key!=='inspect')$(id).onclick=()=>$(key).click();
 }
 $('homeTrack').onclick=()=>$('location').click();
 $('homePlace').onclick=()=>{
  $('display').click();
  $('tabs').querySelector('[data-page="stationPage"]').click();
 };
 $('practice').onclick=()=>{leave();$('run').click()};
 $('pitRoll').onclick=()=>show('roll');
 $('homeCamera').onclick=()=>{
  const visible=table.classList.toggle('showAngles');
  $('homeCamera').setAttribute('aria-expanded',visible);
 };
 $('pitAngles').addEventListener('click',()=>{
  if(table.classList.contains('showAngles'))$('homeCamera').click();
 });
 $('toolHints').onclick=()=>{
  const marked=table.classList.toggle('marked');
  $('toolHints').setAttribute('aria-pressed',marked);
 };
 $('bodyInspect').onclick=ui.inspect;
 $('bareFrame').onclick=()=>{bare=!bare;refresh()};
 $('openStudio').onclick=()=>studio();
 function studio(ink){
  if(bare){bare=false;refresh()}
  const entry=ui.entry();
  editCoat(entry.profile,liveryFor(entry.profile.id,entry.paint),ui.pits,colour,ink);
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
 return {enter,leave,station,refresh,tool,colour,home:()=>show(),
  hint:key=>key==='iron'?(solderable(ui.session().car)?'Пайка мотора':'Промер зацепления'):key.startsWith('ink-')?'Примерить краску':key.startsWith('frame-')?
   'Примерить '+($('frameCards').querySelector('[data-frame="'+key.slice(6)+'"] strong')?.textContent??key.slice(6)):
   key==='body'&&page==='body'?(bare?'Поставить кузов':'Снять кузов'):titles[key]||buttons.get(key)?.title||'Шасси · '+label(key),get active(){return home},get styling(){return style},
  back:()=>{if(page)show();else if(!style)ui.pits.magnify('reset')},
  get rolling(){return home&&!style&&page==='roll'},
  rollPad:roll.handle,
  get spindle(){return roll.spindle},
  rollKey(e){
   if(style)return;
   if(e.code==='KeyS'&&(!page||page==='roll')){
    if(!e.repeat){if(page)roll.handle('iron');else show('roll','iron')}
    return true;
   }
   if(e.code==='KeyT'&&(!page||page==='roll')){
    if(!e.repeat){if(page)roll.handle('truer');else show('roll','truer')}
    return true;
   }
   if(e.code==='KeyV'&&(!page||page==='roll')){show(page?'':'roll');return true}
   if(page!=='roll')return false;
   if(e.target===$('rollAngle')&&e.code.startsWith('Arrow'))return false;
   if(e.target===$('meshSet')&&e.code.startsWith('Arrow'))return false;
   if((!$('rollWheels').hidden||!$('rollPair').hidden)&&(e.code==='KeyQ'||e.code==='KeyE')){
    if(!e.repeat)roll.handle(e.code==='KeyQ'?'up':'down');
    return true;
   }
   if(e.code==='KeyN'){roll.handle('rear');return true}
   if(!$('ironPanel').hidden){
    if(e.repeat&&['Space','KeyX','Enter','KeyC'].includes(e.code))return true;
    if(e.code==='Enter'&&e.target.tagName!=='BUTTON'){roll.handle('start');return true}
    if(e.code==='ArrowUp'||e.code==='ArrowDown'){roll.handle(e.code==='ArrowUp'?'up':'down');return true}
   }
   if(!$('truerPanel').hidden){
    if(e.repeat&&['Space','KeyX','Enter'].includes(e.code))return true;
    if(e.code==='Enter'&&e.target.tagName!=='BUTTON'){roll.handle('start');return true}
    if(e.code==='ArrowUp'||e.code==='ArrowDown'){roll.handle(e.code==='ArrowUp'?'up':'down');return true}
   }
   if(!$('measurePanel').hidden){
    if(e.code==='Space'&&e.repeat)return true;
    if(e.code==='ArrowUp'||e.code==='ArrowDown'){roll.handle(e.code==='ArrowUp'?'up':'down');return true}
   }
   if(e.code==='KeyM'){roll.handle('view');return true}
   if(e.code==='KeyB'){roll.handle('chassis');return true}
   if(!$('coastPanel').hidden){
    if(e.code==='Space'&&e.target.tagName==='BUTTON')return false;
    if(e.code==='ArrowUp'||e.code==='ArrowDown'){roll.handle(e.code==='ArrowUp'?'up':'down');return true}
   }
   if(!$('meshPanel').hidden){
    if(e.code==='Enter'&&e.target.tagName!=='BUTTON'){roll.handle('start');return true}
    if(e.code==='ArrowUp'||e.code==='ArrowDown'){roll.handle(e.code==='ArrowUp'?'up':'down');return true}
   }
   const action={KeyC:'camera',KeyX:'inspect',Space:'accept',Home:'prev',End:'next',ArrowLeft:'left',ArrowRight:'right'}[e.code];
   if(!action)return false;
   roll.handle(action);return true;
  },
  magnify:command=>!page&&!style&&ui.pits.magnify(command),
  camera:()=>{if(!page)$('pitHall').ariaPressed==='true'?$('pitHome').click():$('pitHall').click()},
  orbit:(...args)=>ui.pits.orbit(...args)
 };
}

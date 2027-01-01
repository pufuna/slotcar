import {fittings,localDesk,presets,selectDesk,saveDesk} from './pit-parts.js';
import {pitScene} from './pit-scene.js';

const $=id=>document.getElementById(id);
const groups=[
 ['Стол',[0,1,2,12,14]],
 ['Оснащение',[3,4,7,8,13]],
 ['Свет и модели',[5,6,9,10,11]]
];
function button(text,action){
 const el=document.createElement('button');el.textContent=text;el.onclick=action;return el;
}
export function pitMenu(world){
 let venue,wide=false,racing=false,trial;
 let scene,members=[],own,focus=null,close=false,onchange,variant=+localStorage.getItem('pit-variant')||0;
 if(!Number.isInteger(variant)||!presets[variant])variant=0;
 const view=$('pitView'),box=$('pitFields');
 const active=(btn,ok)=>btn.setAttribute('aria-pressed',String(ok));
 const lens=$('homeLoupe');
 function showLens(available,factor){
  const active=factor>1;
  $('benchLens').hidden=!available;
  $('lensTools').hidden=!active;
  if(lens.ariaPressed!==String(active)){
   lens.ariaPressed=String(active);
   lens.ariaLabel=active?'Весь стол':'Приблизить';
   lens.title=active?'Весь стол · Esc или F':'Приблизить · колесо мыши или F';
   lens.querySelector('path').setAttribute('d','m15 15 6 6M7 10h6'+(active?'':'M10 7v6'));
  }
  const scale=factor.toFixed(1).replace('.',',')+'×';
  if($('lensScale').textContent!==scale)$('lensScale').textContent=scale;
  $('lensMore').disabled=factor>=8;
 }
 lens.onclick=()=>scene?.magnify('toggle');
 $('lensLess').onclick=()=>scene?.magnify(1/1.5);
 $('lensMore').onclick=()=>scene?.magnify(1.5);
 const selects=fittings.map(([key,title,values],i)=>{
  const label=document.createElement('label'),select=document.createElement('select');
  select.id='pit-'+key;
  values.forEach((v,n)=>select.add(new Option(v,n)));
  select.onchange=()=>{
   const data=localDesk();data[i]=+select.value;change(data);
  };
  label.append(title,select);return label;
 });
 function tab(n){
  box.replaceChildren(...groups[n][1].map(i=>selects[i]));
  [...$('pitTabs').children].forEach((b,i)=>active(b,i===n));
 }
 groups.forEach(([name],i)=>$('pitTabs').append(button(name,()=>tab(i))));
 tab(0);
 function change(data){
  saveDesk(variant,data);
  members.find(m=>m.lane===own).data=data;
  update(false);onchange?.(data);
 }
 ['Кейс','Дерево','Компакт','Два яруса'].forEach((name,i)=>{
  const b=button(name,()=>{variant=i;change(selectDesk(i))});
  b.id='pitStyle'+i;
  $('pitStyles').append(b);
 });
 $('pitReset').onclick=()=>change([...presets[variant]]);
 function choose(lane,detail=false,hall=false){if(!members.length)return;focus=lane;close=detail;wide=hall;update(true)}
 $('pitHall').onclick=()=>choose(null,false,true);
 $('pitHome').onclick=()=>choose(own);
 $('pitAll').onclick=()=>choose(null);
 $('pitCloseup').onclick=()=>choose(focus??own,!close);
 $('pitCanvas').ondblclick=()=>{if(!members[0]?.desk&&!members[0]?.fitting)$('pitCloseup').click()};
 function update(reset){
  const me=members.find(m=>m.lane===own);
  const showing=members.find(m=>m.lane===focus);
  const other=showing&&focus!==own;
  $('pitControls').hidden=!!other||!!me.desk;
  $('pitReadOnly').hidden=!other;
  $('pitAll').hidden=members.length===1;
  $('pitHome').textContent=other?'К себе':'Моё место';
  active($('pitHome'),focus===own&&!close);active($('pitCloseup'),close);
  active($('pitAll'),focus===null&&!wide);active($('pitHall'),wide);
  $('pitSeats').replaceChildren();
  if(members.length>1)for(const m of members){
   const b=button(m.number+' · '+m.name+(m===me?' · ты':''),()=>choose(m.lane));
   b.style.setProperty('--swatch',m.color);
   active(b,focus===m.lane);$('pitSeats').append(b);
  }
  $('pitCaption').textContent=venue.city+' · '+venue.name+'   /   '+(showing??me).profile.name+'   /   '+(showing??me).name;
  [...$('pitStyles').children].forEach((b,i)=>active(b,i===variant));
  selects.forEach((el,i)=>el.lastChild.value=me.data[i]);
  selects[10].lastChild.disabled=me.data[9]===5;
  selects[6].lastChild.disabled=me.data[5]===3;
  scene??=pitScene($('pitCanvas'),world,showLens);
  if(!trial)scene.set(members,focus,close,wide,reset,venue);
 }
 // A temporary view reuses the workbench, even in a friend's room.
 // Keep incoming seat updates separate from the uncommitted parts.
 function restore(){
  if(!trial)return;
  trial=null;
  (members.length>1||onchange?$('pitDock'):$('deskStage')).append(view);
  if(members.length)update(true);
  else park();
 }
 function fit(profile,task,variants,damage,force=false,wear=0,wheelCase=null){
  const next=members.find(p=>p.lane===own)??world.entry();
  const entry={...next,profile,desk:true,task,variants,wheelCase,tray:!!variants,damage,
   bare:!['aero','repair','archLeft','archRight'].includes(task),wear,paint:world.paint(profile.id)};
  $('fitView').append(view);
  const reset=force||trial!==task;
  trial=task;
  scene??=pitScene($('pitCanvas'),world,showLens);
  scene.set([entry],entry.lane,!variants,false,reset,venue??world.course());
 }
 function park(){
  if(!racing&&!members.length){
   scene??=pitScene($('pitCanvas'),world,showLens);
   scene.park([world.entry()],world.course());
  }
 }
 function hide(start=false){
  restore();
  if(!members.length&&!racing)return;
  racing=start;
  if(start)scene.park(members,venue);
  members=[];onchange=null;
  world.end();park();
  $('pitDock').hidden=true;$('deskStage').append(view);
 }
 return {
  get environment(){return scene?.environment},
  loseContext:()=>scene?.loseContext(),
  restoreContext:()=>scene?.restoreContext(),
  hide,park,fit,restore,studio:id=>scene.studio(id),
  orbit:(...args)=>scene?.orbit(...args),
  magnify:command=>scene?.magnify(command),
  previewBrush:wear=>scene?.previewBrush(wear),
  turnArm:degrees=>scene?.turnArm(degrees),
  turnBearing:(degrees,uncover)=>scene?.turnBearing(degrees,uncover),
  slideAxle:(mm,board,reset)=>scene?.slideAxle(mm,board,reset),
  moveRoll:reading=>scene?.moveRoll(reading),
  atTable(entry,style,reset=false){
   const dest=$(entry.fitting?'formView':style?'stationPage':'deskStage');
   const entering=view.parentNode!==dest;
   if(entering&&!trial)dest.append(view);
   venue=world.course();members=[entry];own=entry.lane;onchange=null;
   if(entering||reset||focus!==null&&focus!==own){
    focus=own;wide=false;close=!!entry.preview||entry.task==='roll';
   }
   $('pitTitle').textContent='Рабочее место';
   update(entering||reset);
  },
  invalidate:()=>scene?.invalidate(),
  get active(){return members.length>0},
  show(list,lane,notify,track=world.course()){
   venue=track;
   const entering=!members.length||own!==lane||view.parentNode!==$('pitDock');
   own=lane;members=list;onchange=notify;
   const dest=$('pitDock');
   if(!trial&&view.parentNode!==dest)dest.append(view);
   dest.hidden=false;

   $('pitTitle').textContent='Рабочие места';
   if(entering||focus!==null&&!members.some(m=>m.lane===focus)){
    wide=true;focus=null;close=false;
   }
   update(entering);
  }
 };
}

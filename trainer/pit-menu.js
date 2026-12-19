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
export function pitMenu(){
 let scene,members=[],own,focus=null,close=false,onchange,variant=+localStorage.getItem('pit-variant')||0;
 if(!Number.isInteger(variant)||!presets[variant])variant=0;
 const view=$('pitView'),box=$('pitFields');
 const active=(btn,ok)=>btn.setAttribute('aria-pressed',String(ok));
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
 function choose(lane,detail=false){focus=lane;close=detail;update(true)}
 $('pitHome').onclick=()=>choose(own);
 $('pitAll').onclick=()=>choose(null);
 $('pitCloseup').onclick=()=>choose(focus??own,!close);
 $('pitCanvas').ondblclick=()=>$('pitCloseup').click();
 function update(reset){
  const me=members.find(m=>m.lane===own);
  const showing=members.find(m=>m.lane===focus);
  const other=showing&&focus!==own;
  $('pitControls').hidden=!!other;
  $('pitReadOnly').hidden=!other;
  $('pitAll').hidden=members.length===1;
  $('pitHome').textContent=other?'К себе':'Моё место';
  active($('pitHome'),focus===own&&!close);active($('pitCloseup'),close);
  active($('pitAll'),focus===null);
  $('pitSeats').replaceChildren();
  if(members.length>1)for(const m of members){
   const b=button(m.number+' · '+m.name+(m===me?' · ты':''),()=>choose(m.lane));
   b.style.setProperty('--swatch',m.color);
   active(b,focus===m.lane);$('pitSeats').append(b);
  }
  $('pitCaption').textContent=(showing??me).profile.name+'   /   '+(showing??me).name;
  [...$('pitStyles').children].forEach((b,i)=>active(b,i===variant));
  selects.forEach((el,i)=>el.lastChild.value=me.data[i]);
  selects[10].lastChild.disabled=me.data[9]===5;
  selects[6].lastChild.disabled=me.data[5]===3;
  scene??=pitScene($('pitCanvas'));
  scene.set(members,focus,close,reset);
 }
 function hide(){
  members=[];scene?.clear();onchange=null;
  $('pitDock').hidden=true;$('pitSolo').append(view);
 }
 $('modal').addEventListener('close',()=>{if(!$('modal').open&&view.parentNode===$('pitSolo'))hide()});
 return {
  hide,
  show(list,lane,notify){
   const entering=!members.length||own!==lane;
   own=lane;members=list;onchange=notify;
   const dest=$(notify?'pitDock':'pitSolo');
   if(view.parentNode!==dest)dest.append(view);
   dest.hidden=false;
   $('pitTune').hidden=!!notify;
   $('pitTitle').textContent=notify?'Общий гараж':'Мой гараж';
   if(entering||!members.some(m=>m.lane===focus)){
    focus=notify?null:own;close=false;
   }
   update(entering);
  }
 };
}

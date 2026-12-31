import {archFit,closedArch,shellShift} from './shell-fit.js';
import {displayCondition} from './mechanics.js';
import {shellCoast} from './bench.js';
import {impact,intact,parts,straighten,worst} from './damage.js';
const $=id=>document.getElementById(id);
const mm=v=>v.toFixed(2).replace('.',',')+' мм';

// A repair is a reversible preview until the pilot accepts the work.
// Always replay the chosen operations from the actual car. Deselecting
// a body repair must restore its original offset and both folded arches.
export function repairSelection(game,redraw){
 const service=$('tuneService'),caption=document.createElement('div'),status=document.createElement('small');
 const all=document.createElement('button'),buttons=new Map(),selected=new Set();
 const damaged=Object.keys(parts).filter(k=>game.damage[k]>0);
 const count=damaged.length;
 status.setAttribute('role','status');
 all.type='button';all.hidden=count<2||!!game.out;
 all.onclick=()=>{
  if(selected.size===count)selected.clear();
  else for(const key of damaged)selected.add(key);
  update();redraw();
 };
 caption.append(status,all);service.replaceChildren(caption);
 const effect={brush:'Восстановить контакт с токоведущими шинами',axle:'Устранить биение задней оси',body:'Выправить кузов и вернуть его по центру'};
 for(const [key,name] of Object.entries(parts)){
  const b=document.createElement('button'),label=document.createElement('span'),value=document.createElement('b');
  b.type='button';b.dataset.part=key;
  b.disabled=!game.damage[key]||!!game.out;
  b.onclick=()=>{
   if(!selected.delete(key))selected.add(key);
   update();redraw();
  };
  label.textContent=name;b.append(label,value);service.append(b);buttons.set(key,b);
 }
 const row=document.createElement('div'),readout=document.createElement('small'),clean=document.createElement('button');
 const {dustL,dustR}=game.mechanics;
 const level=Math.max(dustL,dustR);
 let cleaning=false;
 row.className='dustRow';
 readout.setAttribute('role','status');
 clean.type='button';clean.id='cleanCar';
 clean.disabled=!level||!!game.out;
 clean.onclick=()=>{cleaning=!cleaning;update();redraw()};
 row.append(readout,clean);service.append(row);
 const percent=x=>x>0&&x<.01?'<1%':Math.round(100*x)+'%';
 function update(){
  readout.textContent='Резиновая пыль · '+(cleaning?'после чистки 0%':level?
   'слева '+percent(dustL)+' · справа '+percent(dustR):'чисто');
  clean.textContent=cleaning?'Отменить чистку':'Очистить';
  clean.title='Снять пыль с кузова и шасси. Шины и повреждения останутся как есть.';
  clean.setAttribute('aria-pressed',String(cleaning));
  status.textContent=game.out?'Модель возвращается в паз':!count?'Повреждений нет':
   selected.size?'К ремонту · '+selected.size+' из '+count:'Выберите детали для ремонта';
  all.textContent=selected.size===count?'Снять выбор':'Выбрать всё';
  for(const [key,b] of buttons){
   const on=selected.has(key),n=game.damage[key];
   b.setAttribute('aria-pressed',String(on));
   b.lastChild.textContent=!n?'В норме':on?percent(n)+' → 0%':percent(n);
   b.title=on?'Отменить выбор':n?effect[key]:'Ремонт не требуется';
   b.style.setProperty('--loss',n?Math.max(1,n*100)+'%':'0%');
  }
 }
 function apply(d){
  for(const key of selected){
   if(key==='body')straighten(d);
   else d[key]=0;
  }
  return d;
 }
 update();
 return {
  get changed(){return selected.size>0},
  get cleaning(){return cleaning},
  preview:()=>apply(displayCondition(game,cleaning)),
  commit(){
   if(cleaning)game.mechanics.dustL=game.mechanics.dustR=0;
   apply(game.damage);
  }
 };
}

export function repairView(game,redraw){
 const id=game.car.id;
 const arch=closedArch(id),slider=$('impactSpeed'),example=$('exampleHit');
 const angles=[...$('repairViews').children];
 let view='repair',sample=false;
 const side=()=>view==='archLeft'?-1:view==='archRight'?1:0;
 slider.value='9';
 slider.oninput=redraw;
 for(const b of angles){
  b.hidden=!arch&&b.dataset.view.startsWith('arch');
  b.onclick=()=>{
   view=b.dataset.view;
   if(!side())sample=false;
   redraw();
  };
 }
 example.hidden=!arch;
 example.onclick=()=>{
  sample=!sample;
  if(sample&&!side())view='archLeft';
  redraw();
 };
 return {
  get view(){return view},
  draw(profile,damage,tyres,repaired,reset){
   const s=side();
   for(const b of angles)b.setAttribute('aria-pressed',view===b.dataset.view);
   $('tuneService').hidden=sample;
   $('impactControls').hidden=!sample;
   $('foldReadings').hidden=!arch;
   example.setAttribute('aria-pressed',sample);
   example.textContent=sample?'К своей модели':'Пример удара';
   $('impactValue').textContent=slider.value.replace('.',',')+' м/с';
   const d=sample?intact():damage;
   if(sample)impact({car:profile,damage:d},+slider.value,-.65,-s);
   const shift=shellShift(id,d);
   $('shellOffset').textContent=Math.abs(shift)<.005?'По центру':mm(Math.abs(shift))+(shift>0?' вправо':' влево');
   $('fitName').textContent=s?(s<0?'Левая':'Правая')+' арка':view==='repairFrame'?profile.kit.frame:profile.name;
   $('fitLabel').textContent=(sample?'Пример удара':'Ремонт')+'   /   '+profile.name;
   const note=$('shellNote');
   const reading=(key,side)=>{
    const f=archFit(id,d,tyres,side);
    $(key).classList.toggle('warn',f.compression>0);
    $(key).textContent=f.fold?mm(f.fold):'Без вмятины';
    return f;
   };
   const l=arch&&reading('leftFold',-1),r=arch&&reading('rightFold',1);
   const f=s<0?l:r;
   const text=!arch?'У этой модели нет закрытых задних арок.':
    s?(f.compression?'Край арки трёт шину. Расчётное сжатие '+mm(f.compression)+'.':
      f.overlap<=0?'Край арки снаружи колеса. Боковой зазор '+mm(-f.overlap)+'.':
      'Зазор над шиной '+mm(f.gap)+'. Касания нет.'):
    l.compression||r.compression?'Шина трёт об арку. Проверьте кузов перед заездом.':
     'Обе шины вращаются свободно.';
   note.textContent=text;
   note.classList.toggle('warn',!!(s?f.compression:l.compression||r.compression));
   const compare=sample||(!reset&&worst(game.damage)>0);
   $('coastCompare').hidden=!compare;
   if(compare){
    const preview=sample?null:repaired?d:intact();
    const {before,after}=shellCoast(profile,game,sample?d:game.damage,tyres,preview);
    $('rollAfterLabel').textContent=sample?'После правки':repaired?'После работ':'Полный ремонт';
    for(const [key,value] of [['rollBefore',before],['rollAfter',after]]){
     const label=$(key);
     label.textContent=value.toFixed(2).replace('.',',')+' м';
     label.previousElementSibling.style.setProperty('--length',100*value/Math.max(.001,before,after)+'%');
    }
   }
   return d;
  }
 };
}

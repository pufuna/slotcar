import {archFit,closedArch,shellShift} from './shell-fit.js';
import {displayCondition} from './mechanics.js';
import {archSection} from './arch-section.js';
import {forecastPair,forecastNote,gearWarning} from './wheel-ui.js';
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

function drawSection(id,tyres,side,fit){
 const {diameter,touch,label,value,x,y,foam,sheet,guide,zoom}=archSection(id,tyres,side,fit);
 $('archSection').classList.toggle('contact',touch);
 $('archScale').textContent=zoom===1?'1 мм':'0,25 мм';
 $('archZoom').textContent=zoom===1?'':'×4';
 $('archSide').setAttribute('transform',side<0?'translate(168 0) scale(-1 1)':'translate(0 0)');
 $('archFoam').setAttribute('d',foam);
 $('archSheet').setAttribute('d',sheet);
 $('archDim').setAttribute('d',guide);
 $('archDim').setAttribute('stroke-dasharray',touch?'3 2':'none');
 $('archTouch').setAttribute('cx',x);
 $('archTouch').setAttribute('cy',y);
 $('archDiameter').textContent=mm(diameter);
 $('archDent').textContent=mm(fit.fold);
 $('archMetric').textContent=label;
 $('archReading').textContent=value>0&&value<.005?'< 0,01 мм':mm(value);
}

export function repairView(game,redraw){
 const id=game.car.id;
 const arch=closedArch(id),slider=$('impactSpeed'),example=$('exampleHit');
 const angles=[...$('repairViews').children];
 let view='repair',sample=false;
 const side=()=>view==='archLeft'?-1:view==='archRight'?1:0;
 const time=$('archTime');
 time.value=0;
 time.oninput=redraw;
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
  time.value=0;
  if(sample&&!side())view='archLeft';
  redraw();
  // On a laptop show the sliders and the resulting two coast distances
  // together. Leave the scroll position alone during subsequent drags.
  if(sample)$('repairPanel').scrollIntoView({block:'nearest'});
 };
 return {
  get view(){return view},
  draw(profile,damage,installed,repaired,reset){
   const s=side();
   const minutes=sample?+time.value:0;
   const tyres=minutes?forecastPair(profile,installed,minutes):installed;
   if(sample){
    const limit=forecastNote(installed.firstContact,minutes),warning=gearWarning(installed);
    $('archTimeValue').textContent=minutes?'+'+minutes+' мин':'Сейчас';
    time.setAttribute('aria-valuetext',$('archTimeValue').textContent);
    $('archLimit').classList.toggle('warn',!!warning||limit.critical);
    $('archLimit').textContent=warning||(limit.critical?limit.text:'Пример удара и износ не сохраняются.');
   }
   for(const b of angles)b.setAttribute('aria-pressed',view===b.dataset.view);
   $('tuneService').hidden=sample;
   $('impactControls').hidden=!sample;
   $('foldReadings').hidden=!arch||!!s;
   $('archSection').hidden=!s;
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
   if(s)drawSection(id,tyres,s,f);
   const text=!arch?'У этой модели нет закрытых задних арок.':
    s?(f.compression?'Край арки трёт шину. Красная точка отмечает контакт.':
      f.overlap<=0?'Край арки снаружи колеса. Касания нет.':'Шина проходит под аркой свободно.'):
    l.compression||r.compression?'Шина трёт об арку. Проверьте кузов перед заездом.':
     'Обе шины вращаются свободно.';
   note.textContent=text;
   note.classList.toggle('warn',!!(s?f.compression:l.compression||r.compression));
   const compare=sample||(!reset&&worst(game.damage)>0);
   $('coastCompare').hidden=!compare;
   if(compare){
    const preview=sample?null:repaired?d:intact();
    const {before,after}=shellCoast(profile,game,sample?d:game.damage,tyres,preview,installed===game.tyres);
    $('rollAfterLabel').textContent=sample?'После правки':repaired?'После работ':'Полный ремонт';
    for(const [key,value] of [['rollBefore',before],['rollAfter',after]]){
     const label=$(key);
     label.textContent=value.toFixed(2).replace('.',',')+' м';
     label.previousElementSibling.style.setProperty('--length',100*value/Math.max(.001,before,after)+'%');
    }
   }
   return {damage:d,tyres};
  }
 };
}

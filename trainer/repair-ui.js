import {archFit,closedArch,shellShift} from './shell-fit.js';
import {shellCoast} from './bench.js';
import {impact,intact} from './damage.js';
const $=id=>document.getElementById(id);
const mm=v=>v.toFixed(2).replace('.',',')+' мм';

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
  draw(profile,damage,tyres){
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
   const compare=arch&&(sample||!!d.body);
   $('coastCompare').hidden=!compare;
   if(compare){
    const {before,after}=shellCoast(profile,game,d,tyres);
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

import {cornerSurvey} from './corner-survey.js';

const $=id=>document.getElementById(id);
const fixed=(n,k=2)=>n.toFixed(k).replace('.',',');
const left=m=>m<.01?Math.max(1,Math.round(m*1000))+' мм':m<.995?Math.round(m*100)+' см':fixed(m)+' м';
const time=cell=>fixed(cell.seconds,3)+' с';
const gasLabel=cell=>cell.percent+'% · '+(cell.ms?cell.ms+' мс':'сразу');

function hint(cell){
 const rise=cell.ms?'за '+fixed(cell.ms*cell.percent/100,0)+' мс':'сразу';
 const drive='Полное нажатие даёт '+cell.percent+'% '+rise+'.';
 if(cell.status==='finished')return drive+' Финиш за '+time(cell)+' на скорости '+fixed(cell.speed,1)+' км/ч.';
 if(cell.status==='off')return drive+' Вылет за '+left(cell.remaining)+' до финиша.';
 return drive+' За 5 с до финиша не хватило '+left(cell.remaining)+'.';
}
export function forecast(run){
 const cell=run.trial;
 if(!cell)return;
 $('cornerTarget').textContent='Предел '+gasLabel(cell);
 let result=cell.status==='finished'?'Расчёт '+time(cell):
  cell.status==='off'?'Расчёт · вылет за '+left(cell.remaining)+' до финиша':'Расчёт · дольше 5 с';
 if(run.changed)result='Тормоз или чок изменились. Откройте подбор заново.';
 else if(run.status==='finished'&&cell.status==='finished'){
  const ms=Math.round(run.seconds*1000)-Math.round(cell.seconds*1000);
  result+=ms?' · '+Math.abs(ms)+' мс '+(ms>0?'медленнее':'быстрее'):' · время совпало';
 }
 $('cornerForecast').textContent=result;
}

// Use the same focus for mouse, keyboard and pad. Tabbing to the two
// actions is independent of arrow navigation inside the matrix.
export function moveCell(direction){
 const cells=[...$('gasRows').querySelectorAll('button')];
 const i=cells.indexOf(document.activeElement);
 const row=Math.floor(i/3),col=i%3;
 const jump={left:col>0?-1:0,right:col<2?1:0,up:row>0?-3:0,down:row+1<cells.length/3?3:0};
 cells[i<0?0:i+jump[direction]]?.focus();
}
export function showSheet(run,keys,brake,step,preferredMs,accept){
 const {start,goal}=run;
 const {best,rows}=cornerSurvey(start,keys,brake,step);
 const sheet=$('gasSheet'),body=$('gasRows');
 $('gasModel').textContent=$('cornerTitle').textContent;
 $('gasConditions').textContent=[
  start.id==='press'?'С нажатия':'С подхода',fixed(goal)+' м',fixed(start.create().v*3.6,1)+' км/ч',
  'Тормоз '+Math.round(brake*100)+'%','Чок '+step
 ].join('   ·   ');
 body.replaceChildren();
 let current,quickest,preferred,timeout=false;
 for(const {percent,names,cells} of rows){
  const row=body.insertRow(),title=document.createElement('th');
  title.scope='row';title.textContent=percent+'%';
  const label=document.createElement('span');
  label.textContent=names.join(' / ');title.append(label);row.append(title);
  for(const cell of cells){
   const b=document.createElement('button');
   b.type='button';
   b.dataset.state=cell.status;
   b.dataset.ms=cell.ms;b.dataset.percent=percent;
   if(cell.status==='timeout')timeout=true;
   b.textContent=cell.status==='finished'?time(cell):cell.status==='off'?left(cell.remaining):'> 5 с';
   if(best===cell){
    b.dataset.best='true';quickest=b;
    const mark=document.createElement('small');mark.textContent='Лучшее время';b.append(mark);
   }
   if(preferredMs===cell.ms&&percent===keys.maximum)preferred=b;
   if(run.trial?.percent===percent&&run.trial.ms===cell.ms){
    current=b;b.setAttribute('aria-current','true');
   }
   b.setAttribute('aria-label',gasLabel(cell)+'. '+hint(cell));
   b.onfocus=()=>{$('gasDetail').textContent=hint(cell)};
   b.onpointermove=e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY)&&document.activeElement!==b)b.focus()};
   b.onclick=()=>accept(cell);
   row.insertCell().append(b);
  }
 }
 $('gasTimeout').hidden=!timeout;
 $('gasNormal').onclick=()=>accept(null);
 $('gasBack').onclick=()=>accept();
 $('cornerRun').classList.add('choosing');
 sheet.hidden=false;
 (preferred??current??quickest??body.querySelector('button')).focus();
}
export function hideSheet(){
 $('gasSheet').hidden=true;
 $('gasNormal').onclick=$('gasBack').onclick=null;
 $('gasRows').replaceChildren();
 $('cornerRun').classList.remove('choosing');
}

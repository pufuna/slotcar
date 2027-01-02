import {cornerSurvey,openingDelays} from './corner-survey.js';
import {conditions} from './corner-run.js';
import {cooled} from './simulation.js';

const $=id=>document.getElementById(id);
const fixed=(n,k=2)=>n.toFixed(k).replace('.',',');
const left=m=>m<.01?Math.max(1,Math.round(m*1000))+' мм':m<.995?Math.round(m*100)+' см':fixed(m)+' м';
const time=cell=>fixed(cell.seconds,3)+' с';
const pauseLabel=cell=>cell.delay?'Пауза '+cell.delay+' мс · ':'';
const gasLabel=cell=>cell.percent+'% · '+(cell.ms?cell.ms+' мс':'сразу');

const titles={recorded:'Как в заезде',tyres:'Новые шины',cold:'Остывший мотор',clean:'Без наката'};

function conditionLabels(s){
 const range=(a,b,k,unit)=>fixed(a,k)===fixed(b,k)?fixed(b,k)+unit:fixed(a,k)+' → '+fixed(b,k)+unit;
 const tyres=s.tyres;
 return {
  recorded:'Без изменений',
  tyres:range(tyres.clearance,tyres.initial,2,' мм'),
  cold:range(s.motorTemp,cooled(),0,' °C'),
  clean:range(100*s.contact.lane.coverage(),0,1,'%')
 };
}
function delta(cell,base){
 if(cell.status!==base.status){
  if(cell.status==='finished')return base.status==='off'?'Вместо вылета':'Вместо лимита';
  if(base.status==='finished')return 'Вместо финиша';
  return base.status==='off'?'Был вылет':'Был лимит';
 }
 if(cell.status==='finished'){
  const ms=Math.round(cell.seconds*1000)-Math.round(base.seconds*1000);
  return ms?(ms<0?'−':'+')+Math.abs(ms)+' мс':'То же время';
 }
 const extra=base.remaining-cell.remaining;
 return Math.abs(extra)<.0005?'Там же':(extra>0?'Дальше на ':'Раньше на ')+left(Math.abs(extra));
}

function hint(cell){
 const rise=cell.ms?'за '+fixed(cell.ms*cell.percent/100,0)+' мс':'сразу';
 if(cell.delay&&cell.opening==null)return cell.status==='finished'?
  'Финиш без газа за '+time(cell)+'.':'Вылет до подачи газа за '+left(cell.remaining)+' до финиша.';
 const before=cell.delay?'Пауза '+cell.delay+' мс'+(cell.opening>0?' ('+left(cell.opening)+')':'')+'. ':'';
 const drive=before+cell.percent+'% '+rise+'.';
 if(cell.status==='finished')return drive+' Финиш за '+time(cell)+' на скорости '+fixed(cell.speed,1)+' км/ч.';
 if(cell.status==='off')return drive+' Вылет за '+left(cell.remaining)+' до финиша.';
 return drive+' За 5 с до финиша не хватило '+left(cell.remaining)+'.';
}
export function forecast(run){
 const cell=run.trial;
 const label=titles[run.condition];
 if(!cell){
  $('cornerTarget').textContent=label;
  $('cornerForecast').textContent='Мои настройки газа';
  return;
 }
 $('cornerTarget').textContent=(run.condition==='recorded'?'':label+' · ')+pauseLabel(cell)+'Предел '+gasLabel(cell);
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
export function moveDelay(direction){
 const items=[...$('gasDelays').children];
 const selected=items.findIndex(b=>b.ariaPressed==='true');
 items[selected+direction]?.click();
}
export function moveCondition(direction){
 const items=[...$('gasVariants').children];
 const selected=items.findIndex(b=>b.ariaPressed==='true');
 items[(selected+direction+items.length)%items.length]?.click();
}

export function showSheet(run,keys,brake,step,preferredMs,accept){
 const {start,goal}=run,seed=start.create();
 const sheet=$('gasSheet'),body=$('gasRows'),tabs=$('gasVariants');
 const labels=conditionLabels(seed),cache=new Map(),pauses=$('gasDelays');
 let delay=run.trial?.delay??0;
 function survey(id,wait=delay){
  const key=id+'/'+wait;
  if(!cache.has(key))cache.set(key,cornerSurvey(start,keys,brake,step,id,wait));
  return cache.get(key);
 }
 $('gasModel').textContent=$('cornerTitle').textContent;
 $('gasConditions').textContent=[
  start.id==='press'?'С нажатия':'С подхода',fixed(goal)+' м',fixed(seed.v*3.6,1)+' км/ч',
  'Тормоз '+Math.round(brake*100)+'%','Чок '+step
 ].join('   ·   ');
 let selected,choice;
 function choose(condition){
  const {rows,best}=survey(condition);
  selected=condition;
  const different=condition!=='recorded',compare=different||delay>0;
  // Vary one thing at a time: same delay on other tyres, same state
  // with no waiting on the recorded tab.
  const base=survey('recorded',different?delay:0);
  for(const tab of pauses.children)tab.ariaPressed=String(+tab.dataset.delay===delay);
  for(const tab of tabs.children)tab.ariaPressed=String(tab.dataset.condition===condition);
  $('gasRule').textContent=different?'Сравнение с «Как в заезде» при той же паузе. В столбцах — время набора газа.':
   delay?'Сравнение с подачей без паузы. В столбцах — время набора газа от 0 до 100%.':
   'В столбцах — время набора от 0 до 100%. Выберите ячейку и удерживайте газ до финиша.';
  body.replaceChildren();
  let current,quickest,preferred,restore,timeout=false;
  for(const [i,{percent,names,cells}] of rows.entries()){
   const row=body.insertRow(),title=document.createElement('th');
   title.scope='row';title.textContent=percent+'%';
   const label=document.createElement('span');
   label.textContent=names.join(' / ');title.append(label);row.append(title);
   for(const [j,cell] of cells.entries()){
    const b=document.createElement('button');
    b.type='button';
    b.dataset.state=cell.status;
    b.dataset.ms=cell.ms;b.dataset.percent=percent;
    if(cell.status==='timeout')timeout=true;
    b.textContent=cell.status==='finished'?time(cell):cell.status==='off'?left(cell.remaining):'> 5 с';
    if(best===cell){b.dataset.best='true';quickest=b}
    const initial=base.rows[i].cells[j];
    if(compare||best===cell){
     const mark=document.createElement('small');
     if(compare)mark.className='gasDiff';
     mark.textContent=compare?delta(cell,initial):'Лучшее время';
     b.append(mark);
    }
    if(choice?.percent===percent&&choice.ms===cell.ms)restore=b;
    if(preferredMs===cell.ms&&percent===keys.maximum)preferred=b;
    if(run.trial?.percent===percent&&run.trial.ms===cell.ms&&(run.trial.delay??0)===delay&&run.condition===condition){
     current=b;b.setAttribute('aria-current','true');
    }
    const detail=hint(cell);
    const baseline=compare?(different?'Как в заезде · ':'Без паузы · ')+(initial.status==='finished'?time(initial)+' · '+fixed(initial.speed,1)+' км/ч':
     initial.status==='off'?'вылет за '+left(initial.remaining)+' до финиша':'дольше 5 с'):'';
    b.setAttribute('aria-label',titles[condition]+'. '+pauseLabel(cell)+gasLabel(cell)+'. '+detail+' '+baseline);
    b.onfocus=()=>{
     choice=cell;
     const panel=$('gasDetail');panel.textContent=detail;
     const extra=document.createElement('span');
     extra.textContent=baseline||'Попробуйте дать газ позже, увеличив паузу вверху.';
     panel.append(extra);
    };
    b.onpointermove=e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY)&&document.activeElement!==b)b.focus()};
    b.onclick=()=>accept(cell,condition);
    row.insertCell().append(b);
   }
  }
  $('gasTimeout').hidden=!timeout;
  (restore??preferred??current??quickest??body.querySelector('button')).focus();
 }
 tabs.replaceChildren();
 for(const id of conditions){
  const tab=document.createElement('button'),value=document.createElement('small');
  tab.type='button';tab.dataset.condition=id;tab.textContent=titles[id];
  value.textContent=labels[id];tab.append(value);
  tab.title={recorded:'Состояние на входе в упражнение',tyres:'Клиренс с новой парой того же типа',
   cold:'Температура двигателя на входе',clean:'Средний накат дорожки. Временный прогрев тоже сброшен.'}[id];
  tab.onclick=()=>choose(id);tabs.append(tab);
 }
 pauses.replaceChildren();
 for(const ms of openingDelays){
  const tab=document.createElement('button');
  tab.type='button';tab.textContent=ms;tab.dataset.delay=ms;
  tab.setAttribute('aria-label',ms?'Пауза перед газом '+ms+' мс':'Без паузы перед газом');
  tab.onclick=()=>{delay=ms;choose(selected)};
  pauses.append(tab);
 }
 $('gasNormal').onclick=()=>accept(null,selected);
 $('gasBack').onclick=()=>accept();
 $('cornerRun').classList.add('choosing');
 sheet.hidden=false;
 choose(run.condition);
}
export function hideSheet(){
 $('gasSheet').hidden=true;
 $('gasNormal').onclick=$('gasBack').onclick=null;
 $('gasRows').replaceChildren();$('gasVariants').replaceChildren();$('gasDelays').replaceChildren();
 $('cornerRun').classList.remove('choosing');
}

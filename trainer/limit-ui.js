import {limitPlan,limitMarks,limitCSV} from './exit-limit.js';
import {saveCSV} from './results.js';

const $=id=>document.getElementById(id);
const set=(id,label)=>$(id).textContent=label;
const decimal=(n,d=2)=>n.toFixed(d).replace('.',',');
const presets=()=>[...$('limitPresets').children];

function plot(plan,trial){
 const root=$('limitPlot');
 root.replaceChildren();
 function draw(tag,attrs,label){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
  if(label!=null)node.textContent=label;
  root.append(node);
 }
 const {reference,length}=plan;
 const peak=Math.max(10,Math.ceil(Math.max(...reference.steps.map(p=>p.speed),...trial.steps.map(p=>p.speed))/10)*10);
 const x=at=>33+437*Math.min(1,at/length),y=speed=>145-speed*131/peak;
 for(const v of [0,peak/2,peak]){
  draw('line',{x1:33,x2:470,y1:y(v),y2:y(v),stroke:'#d6cbbf'});
  draw('text',{x:25,y:y(v)+4,'text-anchor':'end'},v);
 }
 for(const label of [0,.5,1]){
  const anchor=label===0?'start':label===1?'end':'middle';
  draw('text',{x:x(label*length),y:168,'text-anchor':anchor},label?decimal(label*length)+' м':'0');
 }
 const marks=limitMarks(plan,trial);
 for(const {actual} of marks){
  const px=x(actual.at);
  draw('line',{x1:px,x2:px,y1:14,y2:145,stroke:'#b1a195','stroke-dasharray':'3 4'});
 }
 for(const [run,key,stroke] of [[reference,'actual','#413732'],[trial,'other','#08735f']]){
  const path=run.steps.map(p=>x(p.at).toFixed(2)+','+y(p.speed).toFixed(2)).join(' ');
  draw('polyline',{points:path,stroke,fill:'none','stroke-width':2.8,
   'stroke-dasharray':key==='actual'?'none':'6 4','stroke-linejoin':'round'});
  for(const mark of marks){
   const p=mark[key];
   if(p)draw('circle',{cx:x(p.at),cy:y(p.speed),r:4.3,fill:stroke,stroke:'#fffaf4','stroke-width':1.5});
  }
 }
 if(trial.steps.at(-1).source<reference.steps.length-1){
  const p=trial.steps.at(-1);
  draw('circle',{cx:x(p.at),cy:y(p.speed),r:5.5,fill:'#c73225',stroke:'#fffaf4','stroke-width':2});
 }
 const rows=$('limitRows');
 rows.replaceChildren();
 for(const {label,actual,other} of marks){
  const row=rows.insertRow();
  for(const value of [label,decimal(actual.at),decimal(actual.speed),other?decimal(other.speed):'—'])
   row.insertCell().textContent=value;
 }
}

function verdict(plan,trial){
 if(!trial.changed)return 'Газ в записи не превышал этот предел. Вылет повторился в той же точке.';
 const end=trial.steps.at(-1),left=plan.length-end.at;
 if(trial.status==='stopped')return 'Модель остановилась за '+decimal(left)+' м до места вылета.';
 if(trial.status==='timeout')return 'За 6 с модель не дошла до места вылета.';
 if(trial.off){
  const where=left>.005?'за '+decimal(left)+' м до отметки':'у отметки из записи';
  return 'Вылет '+where+' · '+(trial.off.clear?'подъём флажка':'боковая перегрузка')+'.';
 }
 const delta=Math.round(100*end.speed)-Math.round(100*plan.reference.steps.at(-1).speed);
 const speed=delta?'На '+decimal(Math.abs(delta)/100)+' км/ч '+(delta<0?'медленнее':'быстрее')+'.':'Скорость та же.';
 return 'На отметке вылета модель ещё в пазу. '+speed;
}

export function clearLimit(){
 $('exitLimit').hidden=$('limitPanel').hidden=true;
 $('exitLimit').onclick=$('limitBack').onclick=$('limitExport').onclick=$('limitRange').oninput=null;
 for(const b of presets())b.onclick=null;
 $('limitRows').replaceChildren();$('limitPlot').replaceChildren();
}

export function prepareLimit(report,course,lane){
 const plan=limitPlan(report),open=$('exitLimit');
 open.hidden=!plan;
 if(!plan)return;
 const input=$('limitRange');
 const {reference,length,peak}=plan;
 set('limitLane','Дорожка '+lane);
 set('limitSpan','Подход · '+decimal(length)+' м за '+decimal(reference.steps.at(-1).time,3)+' с');
 set('limitPeak','Пик газа в записи · '+decimal(peak,1)+'%');
 input.value=Math.min(93,Math.ceil(peak)-1);
 function draw(){
  const percent=+input.value,trial=plan.compare(percent);
  set('limitValue',percent+'%');
  input.setAttribute('aria-valuetext',percent+'%');
  for(const b of presets())b.setAttribute('aria-pressed',String(+b.dataset.limit===percent));
  plot(plan,trial);
  set('limitResult',verdict(plan,trial));
  $('limitResult').classList.toggle('reached',trial.status==='reached');
 }
 input.oninput=draw;
 for(const b of presets())b.onclick=()=>{input.value=b.dataset.limit;draw();input.focus()};
 open.onclick=()=>{
  $('exitPanel').hidden=true;$('limitPanel').hidden=false;
  draw();input.focus({preventScroll:true});
 };
 $('limitBack').onclick=()=>{
  $('limitPanel').hidden=true;$('exitPanel').hidden=false;
  $('exitPosition').focus({preventScroll:true});
 };
 $('limitExport').onclick=()=>saveCSV(limitCSV(plan,+input.value,lane),
  'Slotcar-limit-'+course.id+'-'+lane+'-'+input.value+'.csv');
}

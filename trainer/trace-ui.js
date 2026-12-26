import {lane,laneIndex} from './track.js';
import {stripeColor} from './lanes.js';
import {journalTime} from './lap-journal.js';
import {intervals,referenceLap,traceCSV} from './practice-trace.js';
import {saveCSV} from './results.js';

const $=id=>document.getElementById(id);
const set=(id,label)=>$(id).textContent=label;
const decimal=n=>n.toFixed(1).replace('.',',');
const at=(t,i)=>Math.round(t.time[i]*1000);
const duration=(t,i,j)=>at(t,j)-at(t,i);
function delta(node,value){
 node.textContent=value==null?'—':(value>0?'+':'')+journalTime(value);
 node.style.color=value?value<0?'var(--good)':'var(--red)':'';
}
function svg(parent,tag,attributes){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
 parent.append(node);
 return node;
}
function plan(track){
 const map=$('traceMap');
 map.replaceChildren();
 const points=Array.from({length:intervals+1},(_,i)=>track.at(track.length*i/intervals));
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]);
 const x=Math.min(...xs),z=Math.min(...zs),w=Math.max(...xs)-x,h=Math.max(...zs)-z;
 const r=Math.max(w,h)/42;
 map.setAttribute('viewBox',[x-2*r,z-2*r,w+4*r,h+4*r].join(' '));
 const d=points.map(([x,,z],i)=>(i?'L':'M')+x+' '+z).join('');
 svg(map,'path',{d,fill:'none',stroke:'#c5bab0','stroke-width':r*1.35,'stroke-linejoin':'round'});
 const progress=svg(map,'path',{d,fill:'none',stroke:'#cc3927','stroke-width':r*.7,
  'stroke-linecap':'round','stroke-linejoin':'round',pathLength:intervals});
 svg(map,'circle',{r:r*.85,cx:xs[0],cy:zs[0],fill:'#282322'});
 const car=svg(map,'circle',{r,stroke:'#fffaf4','stroke-width':r*.45,fill:'#cc3927'});
 return i=>{
  progress.setAttribute('stroke-dasharray',i+' '+intervals);
  car.setAttribute('cx',xs[i]);car.setAttribute('cy',zs[i]);
 };
}
function plot(trace,ref){
 const chart=$('tracePlot');
 chart.replaceChildren();
 const peak=Math.max(1,...trace.speed,...(ref?.speed??[]));
 const x=i=>640*i/intervals;
 for(const y of [5,60,115,137,195]){
  svg(chart,'line',{x1:0,x2:640,y1:y,y2:y,stroke:'#d9cec4'});
 }
 for(const i of [intervals/3,2*intervals/3]){
  svg(chart,'line',{x1:x(i),x2:x(i),y1:0,y2:200,stroke:'#b7aba1','stroke-dasharray':'4 4'});
 }
 function line(data,base,scale,color,ghost){
  const d=Array.from(data,(v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+(base-scale*v).toFixed(2)).join('');
  svg(chart,'path',{d,fill:'none',stroke:ghost?'#85786c':color,'stroke-width':ghost?1.6:2.1,
   'vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-dasharray':ghost?'4 4':'none'});
 }
 for(const t of [ref,trace])if(t){
  line(t.speed,115,110/peak,'#cc3927',t===ref);
  line(t.gas,195,.58,'#08735f',t===ref);
 }
 const cursor=svg(chart,'g',{stroke:'#282322'});
 svg(cursor,'line',{x1:0,x2:0,y1:0,y2:200,'stroke-width':1.5});
 const rpm=svg(cursor,'circle',{r:5,fill:'#cc3927',stroke:'white','stroke-width':2});
 const gas=svg(cursor,'circle',{r:5,fill:'#08735f',stroke:'white','stroke-width':2});
 return i=>{
  cursor.setAttribute('transform','translate('+x(i)+' 0)');
  rpm.setAttribute('cy',115-110*trace.speed[i]/peak);gas.setAttribute('cy',195-.58*trace.gas[i]);
 };
}

export function closeTrace(){
 $('lapBook').classList.remove('analysing');
 $('analysis').hidden=true;
 for(const id of ['tracePosition','traceLap','traceBack','traceCSV']){
  const el=$(id);
  el.oninput=el.onchange=el.onpointermove=el.onpointerdown=el.onclick=null;
 }
 for(const id of ['traceLap','traceMap','tracePlot','traceSectors'])$(id).replaceChildren();
 $('lapBook').oncancel=null;
}

export function openTrace(course,rows,first,button){
 const options=rows.filter(l=>l.trace).sort((a,b)=>b.index-a.index);
 const road=lane(laneIndex(first.lane,course),course);
 const move=plan(road),select=$('traceLap'),position=$('tracePosition');
 const dialog=$('lapBook');
 let lap,ref,follow;
 const goBack=()=>{closeTrace();button.focus({preventScroll:true})};
 $('traceBack').onclick=goBack;
 dialog.oncancel=e=>{e.preventDefault();goBack()};
 set('traceLane','Дорожка '+first.lane);
 $('traceLane').style.setProperty('--swatch',stripeColor(first.lane,course.lanes));
 set('traceEnd',decimal(road.length)+' м');
 select.replaceChildren(...options.map(l=>new Option('Круг '+l.index+'  ·  '+journalTime(l.time)+' с',l.index)));
 position.max=intervals;position.value=intervals;
 function show(){
  const i=+position.value,t=lap.trace;
  const time=at(t,i),mark=decimal(i*road.length/intervals)+' м';
  set('traceSpeed',decimal(t.speed[i]));
  set('traceGas',t.gas[i]);
  set('traceTime',journalTime(time));
  set('traceMark',mark+' от старта');
  delta($('traceDelta'),ref?time-at(ref.trace,i):null);
  position.setAttribute('aria-valuetext',mark+', '+journalTime(time)+' с, '+decimal(t.speed[i])+' км/ч, газ '+t.gas[i]+'%');
  move(i);follow(i);
  const sector=Math.max(0,Math.ceil(3*i/intervals)-1);
  [...$('traceSectors').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===sector));
 }
 function choose(){
  lap=options[select.selectedIndex];ref=referenceLap(options,lap);
  const label=$('traceRef');
  label.classList.toggle('hasRef',!!ref);
  label.textContent=ref?'Лучший из остальных · круг '+ref.index+' · '+journalTime(ref.time)+' с':
   'Для сравнения нужен ещё круг с этой настройкой';
  follow=plot(lap.trace,ref?.trace);
  const sectors=$('traceSectors');
  sectors.replaceChildren();
  for(let n=1;n<=3;n++){
   const i=(n-1)*intervals/3,j=n*intervals/3,value=duration(lap.trace,i,j);
   const item=document.createElement('button'),title=document.createElement('small');
   const time=document.createElement('b'),diff=document.createElement('span');
   title.textContent='Участок '+n;
   time.textContent=journalTime(value)+' с';
   delta(diff,ref?value-duration(ref.trace,i,j):null);
   item.append(title,time,diff);
   item.onclick=()=>{position.value=j;show();position.focus()};
   sectors.append(item);
  }
  show();
 }
 position.oninput=show;
 position.onpointermove=e=>{
  if(e.pointerType!=='mouse'||e.buttons)return;
  const box=position.getBoundingClientRect();
  position.value=Math.round(intervals*(e.clientX-box.left)/box.width);
  show();
 };
 select.onchange=choose;
 $('traceCSV').onclick=()=>saveCSV(traceCSV(lap,ref),'Slotcar-'+course.id+'-'+lap.lane+'-'+lap.index+'.csv');
 select.value=first.index;
 choose();
 dialog.classList.add('analysing');$('analysis').hidden=false;
 position.focus();
}

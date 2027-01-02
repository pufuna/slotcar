import {prepareLimit,clearLimit} from './limit-ui.js';
import {prepareFilm,closeFilm,filmKey,screening} from './exit-cinema.js';
import {lane,laneIndex} from './track.js';
import {stripeColor} from './lanes.js';
import {journalTime} from './lap-journal.js';
import {intervals,referenceLap,traceCSV,releaseCSV} from './practice-trace.js';
import {exitTrials,exitConditions,trialId,isExitTrial} from './exit-trial.js';
import {driveReadings} from './drive-meter.js';
import {exitReason,exitCSV,beforeExit,exitReferences,alignExit,lastPress,wheelspin} from './exit-trace.js';
import {saveCSV} from './results.js';
import {alignLap,sampleTrace,splitGaps} from './compare-trace.js';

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
function plan(track,gaps,jump,map=$('traceMap'),segment){
 map.replaceChildren();
 const points=Array.from({length:intervals+1},(_,i)=>track.at(track.length*i/intervals));
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]);
 const x=Math.min(...xs),z=Math.min(...zs),w=Math.max(...xs)-x,h=Math.max(...zs)-z;
 const r=Math.max(w,h)/42;
 map.setAttribute('viewBox',[x-2*r,z-2*r,w+4*r,h+4*r].join(' '));
 const d=points.map(([x,,z],i)=>(i?'L':'M')+x+' '+z).join('');
 svg(map,'path',{d,fill:'none',stroke:'#c5bab0','stroke-width':r*1.35,'stroke-linejoin':'round'});
 if(segment){
  const part=Array.from(segment,(distance,i)=>{
   const [x,,z]=track.at(distance);
   return (i?'L':'M')+x+' '+z;
  }).join('');
  svg(map,'path',{d:part,fill:'none',stroke:'#cc3927','stroke-width':r*.85,'stroke-linecap':'round','stroke-linejoin':'round'});
  const [x,,z]=track.at(segment.at(-1));
  svg(map,'circle',{r:r*1.6,cx:x,cy:z,fill:'none',stroke:'#cc3927','stroke-width':r*.45});
 }
 const progress=!gaps&&!segment&&svg(map,'path',{d,fill:'none',stroke:'#cc3927','stroke-width':r*.7,
  'stroke-linecap':'round','stroke-linejoin':'round',pathLength:intervals});
 if(gaps)for(const {start,end,gap} of gaps){
  const seg=points.slice(start,end+1).map(([x,,z],i)=>(i?'L':'M')+x+' '+z).join('');
  const path=svg(map,'path',{d:seg,fill:'none',stroke:gap>0?'#cc3927':gap<0?'#08735f':'#9f9489',
   'stroke-width':r*1.1,'stroke-linejoin':'round',class:'tracePart'});
  svg(path,'title',{}).textContent=decimal(start*track.length/intervals)+'–'+decimal(end*track.length/intervals)+
   ' м · '+(gap>0?'+':'')+journalTime(gap)+' с';
  path.onclick=()=>jump(end);
 }
 map.setAttribute('aria-label',segment?'Участок до вылета и положение модели на дорожке':gaps?'Потери времени красным, выигрыш зелёным. Выберите отрезок на трассе.':'Точка на схеме дорожки');
 svg(map,'circle',{r:r*.85,cx:xs[0],cy:zs[0],fill:'#282322'});
 const car=svg(map,'circle',{r,stroke:'#fffaf4','stroke-width':r*.45,fill:'#cc3927'});
 return i=>{
  if(progress)progress.setAttribute('stroke-dasharray',i+' '+intervals);
  const [x,,z]=track.at(i*track.length/intervals);
  car.setAttribute('cx',x);car.setAttribute('cy',z);
 };
}
function plot(trace,ref,chart=$('tracePlot'),press=-1,spin){
 chart.replaceChildren();
 const peak=Math.max(1,...trace.speed,...(ref?.speed??[]));
 const last=trace.speed.length-1;
 const x=i=>last?640*i/last:640;
 const height=spin?292:200;
 const ghostSpin=spin&&ref?wheelspin(ref):null;
 const spinScale=spin?70/Math.max(1,...spin.values,...(ghostSpin?.values??[])):0;
 const blue='#245f9e';
 if(spin){
  const area=spin.values.map((n,i)=>x(i).toFixed(2)+','+(286-spinScale*n).toFixed(2));
  svg(chart,'polygon',{points:[x(0)+',286',...area,'640,286'].join(' '),fill:'#277bc126'});
 }
 for(const y of spin?[5,60,115,137,195,216,286]:[5,60,115,137,195]){
  svg(chart,'line',{x1:0,x2:640,y1:y,y2:y,stroke:'#d9cec4'});
 }
 for(const i of [last/3,2*last/3]){
  svg(chart,'line',{x1:x(i),x2:x(i),y1:0,y2:height,stroke:'#b7aba1','stroke-dasharray':'4 4'});
 }
 function line(data,base,scale,color,ghost,steps=false){
  // A trace that starts on the grid has no reference before the line.
  const d=Array.from(data,(v,i)=>{
   if(v==null)return '';
   const px=x(i).toFixed(2),py=(base-scale*v).toFixed(2);
   if(data[i-1]==null)return 'M'+px+' '+py;
   return steps?'H'+px+'V'+py:'L'+px+' '+py;
  }).join('');
  svg(chart,'path',{d,fill:'none',stroke:ghost?'#85786c':color,'stroke-width':ghost?1.6:2.1,
   'vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-dasharray':ghost?'4 4':'none'});
 }
 for(const t of [ref,trace])if(t){
  line(t.speed,115,110/peak,'#cc3927',t===ref);
  line(t.gas,195,.58,'#08735f',t===ref,chart.id==='exitPlot');
  if(spin)line((t===ref?ghostSpin:spin).values,286,spinScale,blue,t===ref);
 }
 // Rounded line caps keep points circular when a short window
 // compresses the graph vertically but leaves its width unchanged.
 function dot(parent,fill,edge,radius){
  const node=svg(parent,'g',{});
  for(const [color,r] of [[edge,radius],[fill,radius-1.6]]){
   svg(node,'line',{x1:0,x2:.001,y1:0,y2:0,stroke:color,'stroke-linecap':'round',
    'stroke-width':r*2,'vector-effect':'non-scaling-stroke'});
  }
  return node;
 }
 const place=(node,x,y)=>node.setAttribute('transform','translate('+x+' '+y+')');
 if(ref?.condition&&ref.press>0){
  const px=x(ref.press);
  svg(chart,'line',{class:'conditionBegin',x1:px,x2:px,y1:0,y2:height,stroke:'#08735f','stroke-dasharray':'3 3'});
 }
 if(isExitTrial(ref)&&ref.off!=null&&ref.off<last){
  const px=x(ref.off);
  svg(chart,'line',{class:'trialEnd',x1:px,x2:px,y1:0,y2:height,stroke:'#95591a','stroke-width':1.4,'stroke-dasharray':'5 3'});
  for(const y of [115-110*ref.speed[ref.off]/peak,195-.58*ref.gas[ref.off],286-spinScale*ghostSpin.values[ref.off]]){
   place(dot(chart,'#fffaf4','#95591a',4.3),px,y);
  }
 }
 if(press>=0)svg(chart,'path',{d:'M'+x(press)+' 133 l-6 -10 h12 Z',fill:'#08735f',class:'pressPoint'});
 for(const p of trace.lifts??[]){
  const at=x(p.distance*intervals/trace.length);
  svg(chart,'path',{d:'M'+at+' 132 l-5 -9 h10 Z',fill:'#cc3927','class':'liftPoint'});
 }
 if(spin?.peak>=0){
  const {peak:i,values}=spin;
  const p=dot(chart,'white',blue,5.6);
  p.setAttribute('class','spinPoint');
  place(p,x(i),286-spinScale*values[i]);
 }
 const cursor=svg(chart,'g',{stroke:'#282322'});
 svg(cursor,'line',{x1:0,x2:0,y1:0,y2:height,'stroke-width':1.5});
 const rpm=dot(cursor,'#cc3927','white',4.5);
 const gas=dot(cursor,'#08735f','white',4.5);
 const tyre=spin&&dot(cursor,blue,'white',4.5);
 return (i,speed,throttle)=>{
  if(tyre)place(tyre,0,286-spinScale*spin.values[i]);
  cursor.setAttribute('transform','translate('+x(i)+' 0)');
  place(rpm,0,115-110*speed/peak);place(gas,0,195-.58*throttle);
 };
}

function detailBack(dialog,back){
 // Chromium can send a non-cancellable cancel if the view was opened
 // with a gamepad. Handle the key before it dismisses the entire log.
 function dismiss(){
  if(screening())closeFilm(true);
  else if(!$('limitPanel').hidden)$('limitBack').click();
  else back();
 }
 dialog.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();if(!e.repeat)dismiss()}
  else if(screening())filmKey(e);
  else if(!$('limitPanel').hidden)return;
  else if(e.code==='KeyL'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!$('exitLimit').hidden){
   e.preventDefault();if(!e.repeat)$('exitLimit').click();
  }
  else if(e.code==='KeyP'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!$('exitPanel').hidden&&!$('spinMarks').hidden){
   e.preventDefault();if(!e.repeat)$('spinPeak').click();
  }
  else if(e.code==='KeyD'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!$('exitDrive').hidden){
   e.preventDefault();if(!e.repeat)$('exitDrive').click();
  }
 };
 dialog.oncancel=e=>{e.preventDefault();dismiss()};
}
export function closeTrace(){
 closeFilm();clearLimit();
 $('exitMovie').hidden=true;$('exitMovie').onclick=null;
 $('exitDrive').hidden=true;$('exitDrive').onclick=null;
 $('lapBook').classList.remove('analysing');
 $('analysis').hidden=$('exitPanel').hidden=true;
 for(const id of ['exitPosition','exitCSV','exitBack','exitPrev','exitNext','exitPress','exitEnd','exitTrialJump','spinStart','spinPeak']){
  const el=$(id);
  el.oninput=el.onpointermove=el.onclick=null;
 }
 $('exitMap').replaceChildren();$('exitPlot').replaceChildren();
 $('exitPanel').classList.remove('comparing');
 $('exitPress').hidden=$('exitDelta').hidden=true;
 $('exitPair').hidden=true;$('exitCompare').onchange=null;$('exitCompare').replaceChildren();
 $('analysis').onkeydown=null;
 $('analysis').classList.remove('comparing');
 for(const id of ['tracePosition','traceLap','traceCompare','traceLoss','traceBack','traceCSV','traceEarlier','traceLater','traceLiftCSV']){
  const el=$(id);
  el.oninput=el.onchange=el.onpointermove=el.onpointerdown=el.onclick=null;
 }
 for(const id of ['traceLap','traceCompare','traceMap','tracePlot','traceSectors'])$(id).replaceChildren();
 $('lapBook').onkeydown=$('lapBook').oncancel=null;
}

export function openTrace(course,rows,first,button,rivals=[]){
 const options=rows.filter(l=>l.trace).sort((a,b)=>b.index-a.index);
 const road=lane(laneIndex(first.lane,course),course);
 const select=$('traceLap'),position=$('tracePosition'),compare=$('traceCompare');
 const dialog=$('lapBook');
 let lap,ref,follow,move,selected=-1;
 const comparisons=new Map();
 const goBack=()=>{closeTrace();button.focus({preventScroll:true})};
 $('traceBack').onclick=goBack;
 detailBack(dialog,goBack);
 set('traceLane','Дорожка '+first.lane);
 $('traceLane').style.setProperty('--swatch',stripeColor(first.lane,course.lanes));
 set('traceEnd',decimal(road.length)+' м');
 select.replaceChildren(...options.map(l=>new Option('Круг '+l.index+'  ·  '+journalTime(l.time)+' с',l.index)));
 position.max=intervals;position.value=intervals;
 function show(index=-1){
  selected=index;
  const t=lap.trace,p=t.lifts[index];
  const i=p?p.distance*intervals/t.length:+position.value;
  const time=p?Math.round(p.time*1000):at(t,i);
  const mark=p?p.distance.toFixed(2).replace('.',',')+' м':decimal(i*road.length/intervals)+' м';
  const speed=p?p.speed:t.speed[i],throttle=p?0:t.gas[i];
  if(p)position.value=Math.round(i);
  set('traceLift',p?'Сброс '+(index+1)+' из '+t.lifts.length:'Сбросы газа · '+t.lifts.length);
  set('traceBrake',p?'Тормоз '+p.brake+' % · '+journalTime(time)+' с':'Потеря скорости от 3 км/ч');
  set('traceSpeed',decimal(speed));
  set('traceGas',throttle);
  set('traceTime',journalTime(time));
  // A release can fall between two spatial samples on the comparison lap.
  const sample=ref&&(ref.at?ref.at(i):sampleTrace(ref.trace,i));
  set('traceMark',sample?.distance==null?mark+' от старта':
   'Д'+lap.lane+' · '+mark+'  /  Д'+ref.lane+' · '+decimal(sample.distance)+' м');
  const other=sample?Math.round(1000*sample.time):null;
  delta($('traceDelta'),ref?time-other:null);
  if(sample){
   set('otherSpeed',decimal(sample.speed));
   set('otherGas',sample.gas);
   set('otherTime',journalTime(other));
   set('otherDelta',ref.trace.setup===t.setup?'Та же сборка':'Другая сборка');
  }
  position.setAttribute('aria-valuetext',mark+', '+journalTime(time)+' с, '+decimal(speed)+' км/ч, газ '+throttle+'%');
  move(i);follow(i,speed,throttle);
  const sector=Math.max(0,Math.ceil(3*i/intervals)-1);
  [...$('traceSectors').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===sector));
 }
 function jump(i){
  position.value=i;show();position.focus({preventScroll:true});
 }
 function choose(){
  const previous=compare.value;
  lap=options[select.selectedIndex];
  const auto=referenceLap(options,lap);
  const label=$('traceRef');
  label.classList.toggle('hasRef',!!auto);
  label.textContent=auto?'Лучший из остальных · круг '+auto.index+' · '+journalTime(auto.time)+' с':
   'Для сравнения нужен ещё круг с этой настройкой';
  comparisons.clear();
  compare.replaceChildren(new Option(auto?'Авто · круг '+auto.index+' · '+journalTime(auto.time)+' с':'Без сравнения','auto'));
  if(auto)compare.add(new Option('Без сравнения','none'));
  function group(title,key,lines,pilot){
   if(!lines.length)return;
   const section=document.createElement('optgroup');section.label=title;
   for(const [i,row] of lines.entries()){
    const id=key+'-'+row.index;
    const prefix=pilot?pilot+' · Д'+row.lane+' · ':'';
    const item=new Option(prefix+'Круг '+row.index+' · '+journalTime(row.time)+' с',id);
    if(pilot&&!i)item.dataset.best='true';
    section.append(item);
    comparisons.set(id,pilot?{...row,pilot}:row);
   }
   compare.append(section);
  }
  for(const [i,r] of rivals.entries())group(r.name+' · дорожка '+r.lane+' · по времени','pilot-'+i,r.rows,r.name);
  group('Эта сборка · дорожка '+lap.lane,'own',
   options.filter(other=>other!==lap&&other.trace.setup===lap.trace.setup&&other.lane===lap.lane));
  label.hidden=!!comparisons.size;$('tracePair').hidden=!comparisons.size;
  if(comparisons.has(previous)||previous==='none'&&auto)compare.value=previous;
  compare.onchange=()=>draw(auto);
  draw(auto);
 }
 function draw(auto){
  const choice=comparisons.get(compare.value);
  ref=choice?alignLap(course,lap,choice):compare.value==='auto'?auto:null;
  compare.title=compare.selectedOptions[0].textContent;
  $('analysis').classList.toggle('comparing',!!choice);
  const gaps=choice?splitGaps(lap.trace,ref.trace):null;
  move=plan(road,gaps,jump);
  const loss=$('traceLoss');
  loss.hidden=true;loss.onclick=null;
  if(gaps){
   const worst=gaps.reduce((a,b)=>a.gap>=b.gap?a:b);
   const main=worst.gap>0?worst:gaps.reduce((a,b)=>a.gap<=b.gap?a:b);
   if(main.gap){
    loss.hidden=false;
    loss.textContent=(main.gap>0?'Потеря +':'Выигрыш ')+journalTime(main.gap)+' с →';
    loss.title='Перейти к концу отрезка '+decimal(road.length*main.start/intervals)+'–'+decimal(road.length*main.end/intervals)+' м';
    loss.classList.toggle('gain',main.gap<0);
    loss.onclick=()=>jump(main.end);
   }
  }
  const empty=!lap.trace.lifts.length;
  $('traceHint').hidden=!empty;
  $('traceReleases').hidden=$('traceLiftCSV').hidden=empty;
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
   item.onclick=()=>jump(j);
   sectors.append(item);
  }
  show();
 }
 function step(direction){
  const {lifts,length}=lap.trace,n=lifts.length;
  if(!n)return;
  const at=+position.value*length/intervals;
  const next=selected!==-1?selected+direction:direction>0?
   lifts.findIndex(p=>p.distance>at):lifts.findLastIndex(p=>p.distance<at);
  show(next===-1&&direction>0?0:(next+n)%n);
 }
 $('traceEarlier').onclick=()=>step(-1);
 $('traceLater').onclick=()=>step(1);
 $('analysis').onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='BracketLeft'||e.code==='BracketRight'){
   e.preventDefault();step(e.code==='BracketLeft'?-1:1);
  }
 };
 $('traceLiftCSV').onclick=()=>saveCSV(releaseCSV(lap),'Slotcar-lift-'+course.id+'-'+lap.lane+'-'+lap.index+'.csv');
 position.oninput=()=>show();
 position.onpointermove=e=>{
  if(e.pointerType!=='mouse'||e.buttons)return;
  const box=position.getBoundingClientRect();
  position.value=Math.round(intervals*(e.clientX-box.left)/box.width);
  show();
 };
 select.onchange=choose;
 $('traceCSV').onclick=()=>saveCSV(traceCSV(lap,ref),'Slotcar-'+course.id+'-'+lap.lane+'-'+lap.index+
  (ref?.pilot?'-vs-'+ref.lane+'-'+ref.index:'')+'.csv');
 select.value=first.index;
 choose();
 dialog.classList.add('analysing');$('analysis').hidden=false;
 position.focus();
}

// In contrast to distance-indexed lap traces, a solo departure is sampled
// on every physics tick. It can cross the timing line or predate lap one.
export function openExit(course,entry,button){
 const {lane:number,exit:r}=entry;
 const dialog=$('lapBook'),position=$('exitPosition'),last=r.speed.length-1;
 const road=lane(laneIndex(number,course),course);
 const move=plan(road,null,null,$('exitMap'),r.distance);
 const candidates=exitReferences(entry),compare=$('exitCompare'),press=lastPress(r);
 let ref,follow;
 prepareLimit(r,course,number);
 const trials=exitTrials(r),conditions=exitConditions(r),spin=wheelspin(r);
 const estimates=[...trials,...conditions];
 const option=lap=>new Option('Чистый круг '+lap.index+' · '+journalTime(lap.time)+' с',lap.index);
 const simulations=trials.map(t=>new Option('Расчёт · плавно за '+t.ms+' мс',trialId(t)));
 compare.replaceChildren(...candidates.map(option),...simulations,new Option('Без сравнения',''));
 if(conditions.length){
  const group=document.createElement('optgroup');
  group.label='Тот же газ, тормоз и чок';
  for(const t of conditions)group.append(new Option(t.title,trialId(t)));
  compare.append(group);
 }
 $('exitPair').hidden=compare.options.length===1;
 function select(i){
  const lap=candidates[compare.selectedIndex];
  const trial=estimates.find(t=>compare.value===trialId(t));
  ref=lap?alignExit(r,lap):trial;
  $('exitTrial').hidden=!trial;
  const different=trial?.condition,early=trial?.off!=null&&trial.off<last;
  $('exitTrialJump').hidden=!different&&!early;
  set('exitTrialJump',early?'К вылету в расчёте':'К началу');
  set('exitMovie',different?'Сравнить в 3D':'Повтор 3D');
  set('exitTrialName',different?trial.initial:'Расчёт');
  if(trial){
   const {off,gap}=trial,cm=gap[last];
   const offset=Math.abs(cm)<.05?'в той же точке':'на '+decimal(Math.abs(cm))+' см '+(cm>0?'впереди':'позади');
   const verdict=off===null?'К моменту вылета модель ещё в пазу, '+offset+'.':
    (off===last?'Вылет в тот же момент':'Вылет на '+ms(off)+' мс раньше')+' · '+exitReason(trial).toLowerCase()+'.';
   set('exitVerdict',different?'Те же команды · '+verdict:verdict);
   $('exitTrial').classList.toggle('released',off!==null);
  }
  $('exitPanel').classList.toggle('comparing',!!ref);
  follow=plot(r,ref,$('exitPlot'),press,spin);
  show(i);
 }
 compare.onchange=()=>select(+position.value);
 const back=()=>{closeTrace();button.focus({preventScroll:true})};
 $('exitBack').onclick=back;
 detailBack(dialog,back);
 set('exitLane','Дорожка '+number);
 $('exitLane').style.setProperty('--swatch',stripeColor(number,course.lanes));
 set('exitLap','Последний вылет · '+(r.lap[last]?'Круг '+r.lap[last]:'До старта'));
 set('exitReason',exitReason(r));
 const ms=i=>Math.round(beforeExit(r,i));
 set('exitBegin',last?'За '+ms(0)+' мс':'Один шаг');
 const {start,peak}=spin;
 $('spinMarks').hidden=peak<0;
 if(peak>=0){
  const at=i=>i===last?'при вылете':'−'+ms(i)+' мс';
  const excess=driveReadings(r.speed[peak],r.wheel[peak])[2];
  $('spinStart').hidden=start===peak;
  set('spinStart',start===0?'С начала записи':'Начало · '+at(start));
  set('spinPeak','Пик +'+decimal(excess/10)+' км/ч · '+at(peak));
 }
 const fixed=n=>n.toFixed(2).replace('.',',');
 const load=decimal(r.load[last])+'% порога';
 const reason=r.clear?'Флажок поднялся на '+fixed(r.depth)+' мм и вышел из паза.'+
  (r.lateral?' Боковая перегрузка также превысила порог.':''):
  'Накопленная боковая перегрузка достигла '+load+'.';
 set('exitNote','При вылете · '+reason+' '+decimal(r.speed[last])+' км/ч · газ '+decimal(r.gas[last])+
  '% · мотор '+decimal(r.temperature)+' °C · клиренс '+fixed(r.clearance)+' мм');
 position.max=last;
 function show(j){
  const i=Math.max(0,Math.min(last,j));
  if(i!==peak)spin.selected=false;
  position.value=i;
  const speed=r.speed[i],gas=r.gas[i],lift=r.lift[i],load=r.load[i],distance=r.distance[i];
  const mark=fixed(Math.abs(distance))+(distance<0?' м до старта':' м от старта');
  set('exitMark',(r.lap[i]&&r.lap[i]!==r.lap[last]?'Круг '+r.lap[i]+' · ':'')+mark);
  const [,wheel,extra]=driveReadings(speed,r.wheel[i]);
  set('exitSpeed',decimal(speed));set('exitGas',decimal(gas));set('exitTime',ms(i));
  set('exitTread',decimal(wheel/10));set('exitSpin',decimal(extra/10));
  const paired=ref?.speed[i]!=null;
  $('exitDelta').hidden=!paired;
  for(const key of ['exitRefSpeed','exitRefGas','exitRefTread','exitRefSpin'])
   $(key).classList.toggle('noEstimate',!paired);
  if(paired){
   const difference=Math.round(speed*10)-Math.round(ref.speed[i]*10);
   set('exitDelta',difference?'На '+decimal(Math.abs(difference)/10)+' км/ч '+(difference>0?'быстрее':'медленнее'):'Та же скорость');
  }
  if(ref){
   set('exitRefSpeed',paired?decimal(ref.speed[i]):'—');
   set('exitRefGas',paired?decimal(ref.gas[i]):'—');
   const pair=paired&&driveReadings(ref.speed[i],ref.wheel[i]);
   set('exitRefTread',paired?decimal(pair[1]/10):'—');
   set('exitRefSpin',paired?decimal(pair[2]/10):'—');
   set('exitRefMark',isExitTrial(ref)?(paired?'В тот же момент':i<ref.press?(ref.condition?'До расчёта':'До нажатия'):'После вылета'):(paired?'В той же точке':'До старта'));
  }
  const estimated=paired&&isExitTrial(ref);
  $('exitCalcLoad').hidden=$('exitCalcLift').hidden=!estimated;
  if(estimated){
   set('exitCalcLoad',decimal(ref.load[i])+'%');
   set('exitCalcLift',fixed(ref.lift[i])+' мм');
  }
  set('exitLoad',decimal(load)+'% порога');
  set('exitRise',fixed(lift)+' / '+fixed(r.depth)+' мм');
  for(const [id,value] of [['exitLoadBar',load],['exitRiseBar',100*lift/r.depth]]){
   $(id).style.width=Math.min(100,value)+'%';
   $(id).classList.toggle('atLimit',value>=100);
  }
  $('exitPrev').disabled=i===0;
  $('exitNext').disabled=$('exitEnd').disabled=i===last;
  position.setAttribute('aria-valuetext',ms(i)+' мс до вылета, '+mark+', '+decimal(speed)+' км/ч, газ '+decimal(gas)+'%'+
   ', задние шины '+decimal(wheel/10)+' км/ч, пробуксовка '+decimal(extra/10)+' км/ч'+
   (paired?(ref.condition?', расчёт · '+ref.title+', ':ref.ms?', расчёт с плавным газом за '+ref.ms+' мс, ':', чистый круг '+ref.index+', ')+decimal(ref.speed[i])+' км/ч, газ '+decimal(ref.gas[i])+'%':''));
  move(distance*intervals/road.length);follow(i,speed,gas);
 }
 function jump(i){show(i);position.focus({preventScroll:true})}
 prepareFilm(course,road,r,number,position,jump,spin);
 $('spinStart').onclick=()=>jump(start);
 $('spinPeak').onclick=()=>{spin.selected=true;jump(peak)};
 $('exitPrev').onclick=()=>jump(+position.value-12);
 $('exitNext').onclick=()=>jump(+position.value+12);
 $('exitPress').hidden=press<0;
 $('exitPress').onclick=()=>jump(press);
 $('exitEnd').onclick=()=>jump(last);
 $('exitTrialJump').onclick=()=>{
  if(isExitTrial(ref))jump(ref.off!=null&&ref.off<last?ref.off:ref.press);
 };
 $('exitCSV').onclick=()=>saveCSV(exitCSV(r,number,ref),'Slotcar-exit-'+course.id+'-'+number+'-'+r.lap[last]+'.csv');
 position.oninput=()=>show(+position.value);
 position.onpointermove=e=>{
  if(e.pointerType!=='mouse'||e.buttons)return;
  const box=position.getBoundingClientRect();
  show(Math.round(last*(e.clientX-box.left)/box.width));
 };
 select(last);
 dialog.classList.add('analysing');$('exitPanel').hidden=false;
 position.focus();
}

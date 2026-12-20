import {venues,circuit,laneIndex} from './track.js';
import {stripeColor,slots} from './lanes.js';
import {classes,recordKey} from './classes.js';
import {saveCSV} from './results.js';
import {statModes,statReport,statCSV,statDate} from './pilot-stats.js';
import {journalTime} from './lap-journal.js';

const $=id=>document.getElementById(id);
function field(el,value){
 const span=document.createElement('span');span.textContent=value;el.append(span);return span;
}
const name=v=>v.city+' · '+v.name+(v.plan?' · '+v.length.toFixed(2).replace('.',',')+' м '+(v.reverse?'←':'→'):'');
const time=ms=>journalTime(ms??null);
// Historic best times are per setup and solo only. Display them alongside
// the measured data, without guessing how many laps the record took.
function personal(venue,model,n){
 const key=recordKey(model.id,laneIndex(n,venue),venue.id,model.tyres)+(model.setupKey??'');
 try{
  const t=Number(localStorage.getItem(key));
  if(t>0&&Number.isFinite(t))return Math.round(t*1000);
 }catch{}
}

export function statisticsPanel(stats,current,open){
 const course=$('statsVenue'),model=$('statsModel'),mode=$('statsMode');
 let places=false,selected=0;
 const setNote=(heading,message)=>{
  $('statHeading').textContent=heading;$('statInfo').textContent=message;
 };
 function render(){
  const v=venues.find(t=>t.id===course.value),id=model.value,filter=mode.value,n=slots(v);
  const title=classes.find(c=>c.id===id).name;
  const report=statReport(stats.book(v.id,id),n,filter);
  const {laps,races,wins,podiums,rows,log,fastest}=report;
  const desk=current().model;
  const historic=desk.id===id&&(!filter||filter==='solo')?rows.map(r=>personal(circuit(v.id),desk,r.number)):[];
  const compare=historic.some(Boolean);
  $('statError').hidden=!stats.unsaved;
  $('statsLaps').textContent=laps;
  $('statsPB').textContent=time(fastest?.best.ms);
  $('statsRaces').textContent=races;
  $('statsWins').textContent=wins;
  $('statsPodiums').textContent=podiums;
  $('statsByPlace').ariaPressed=String(places);
  $('statsByLane').ariaPressed=String(!places);
  $('statLanes').hidden=places;
  $('statRaces').hidden=!places;
  $('statList').scrollTop=0;
  $('statExport').disabled=places?!log.length:!laps&&!compare;
  $('statExport').onclick=()=>saveCSV(statCSV(report,name(v),title,filter,places,historic),
   'Slotcar-'+(places?'results':'lanes')+'-'+v.id+'-'+id+'-'+(filter||'all')+'.csv');
  const history=$('statHistory'),lanes=$('statRows');
  history.replaceChildren();lanes.replaceChildren();
  if(places){
   for(const r of log){
    const row=document.createElement('div');row.className='statGrid';
    field(row,statDate(r.date));field(row,statModes[r.mode]);field(row,r.laps);field(row,r.field);
    field(row,r.place||'ДСК');if(r.place===1)row.classList.add('first');
    history.append(row);
   }
   if(!log.length)setNote('Пока нет финишей','Для просмотра мест выбери гонку с ботами, с друзьями, соревнования, карьеру или все режимы.');
   else setNote('Места в итоговом протоколе','Показано до 30 последних результатов на режим. В соревнованиях учитывается один итог на всю серию. Круги квалификации считаются отдельно.');
   return;
  }
  $('statLanes').classList.toggle('compare',compare);
  $('statLegacy').hidden=!compare;
  if(!rows.some(r=>r.number===selected&&r.laps))selected=fastest?.number||rows.find(r=>r.laps)?.number||0;
  function show(row){
   selected=row.number;
   for(const b of lanes.children)b.ariaPressed=String(+b.dataset.lane===selected);
   const b=row.best;
   if(!b&&historic[selected-1]){
    setNote('Дорожка '+selected+'   /   '+time(historic[selected-1])+' с','Личный рекорд в одиночной тренировке на модели со стапеля. История кругов ведётся с версии 0.81.0.');return;
   }
   if(!b){setNote('Дорожка '+selected,'Пока есть только круги с переходом на другую дорожку или сменой настройки.');return}
   const extra=row.timed<row.laps?' · Время учтено для '+row.timed+' из '+row.laps+' кр.':'';
   setNote('Дорожка '+selected+'   /   '+statModes[b.mode]+'   /   '+statDate(b.date)+extra,b.spec);
  }
  for(const row of rows){
   const b=document.createElement('button');b.className='statGrid';b.dataset.lane=row.number;
   const lane=field(b,row.number);lane.style.setProperty('--slot',stripeColor(row.number,n));
   field(b,row.laps||'—');field(b,time(row.best?.ms));field(b,time(row.avg));
   field(b,row.best?.label??'—');
   if(compare)field(b,time(historic[row.number-1])).title=$('statLegacy').title;
   if(row.best&&row.best.ms===fastest.best.ms)b.classList.add('first');
   b.disabled=!row.laps&&!historic[row.number-1];b.onclick=()=>show(row);lanes.append(b);
  }
  if(selected)show(rows[selected-1]);
  else setNote('Пока нет кругов в этом режиме',compare?
   'В последнем столбце показаны личные рекорды с настройкой со стапеля. Новая статистика ведётся с версии 0.81.0.':
   'Заверши круг на выбранной трассе и открой статистику снова. В соревнованиях круги добавятся после окончания заезда.');
 }
 for(const s of [course,model,mode])s.onchange=()=>{selected=0;render()};
 $('statsByLane').onclick=()=>{places=false;render()};
 $('statsByPlace').onclick=()=>{places=true;render()};
 return ()=>{
  course.replaceChildren(...venues.map(v=>new Option(name(v),v.id)));
  model.replaceChildren(...classes.map(c=>new Option(c.name,c.id)));
  mode.replaceChildren(new Option('Все режимы',''),...Object.entries(statModes).map(([id,t])=>new Option(t,id)));
  const entry=current();course.value=entry.course.id;model.value=entry.model.id;
  places=false;selected=0;render();open();
 };
}

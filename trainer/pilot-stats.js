import {recordKey} from './classes.js';
import {laneNumber} from './track.js';
import {standings} from './heat.js';
import {classification} from './career.js';
import {equipmentLine} from './opponents.js';
import {csvRows,safeName} from './results.js';
import {journalTime} from './lap-journal.js';

export const statModes={
 solo:'Тренировка',group:'Тренировка с ботами',sprint:'Гонка с ботами',
 practice:'С друзьями · Тренировка',online:'С друзьями · Гонка',
 trial:'Пробные выезды',qual:'Квалификация',cup:'Соревнования',career:'Карьера'
};
const modes=Object.keys(statModes);
const raceModes=['sprint','online','cup','career'];
const historyLimit=30;
// Share the layout revision with the existing personal records. Unlike
// those records, a book covers all setups in one class on this layout.
export const statsKey=(venue,id)=>'pilot-v1-'+recordKey(id,'book',venue);
const tally=()=>({laps:0,timed:0,total:0,best:null});
const results=()=>({races:0,wins:0,podiums:0,log:[]});
const blank=()=>({lanes:{},finishes:{}});
const valid=n=>Number.isSafeInteger(n)&&n>=0;
function readBook(text){
 if(!text)return blank();
 const {lanes,finishes}=JSON.parse(text);
 for(const [mode,slots] of Object.entries(lanes)){
  if(!modes.includes(mode))throw Error('mode');
  for(const [number,x] of Object.entries(slots)){
   if(!/^[1-8]$/.test(number)||![x.laps,x.timed,x.total].every(valid)||x.timed>x.laps||
    (x.timed?(!valid(x.best?.ms)||!valid(x.best.date)||typeof x.best.spec!=='string'||typeof x.best.label!=='string'):x.best!==null))throw Error('lane');
  }
 }
 for(const [mode,f] of Object.entries(finishes)){
  if(!raceModes.includes(mode)||![f.races,f.wins,f.podiums].every(valid)||!Array.isArray(f.log)||
   f.log.some(r=>![r.date,r.place,r.field,r.laps].every(valid)||r.place>r.field))throw Error('result');
 }
 return {lanes,finishes};
}

export function pilotStats(storage,now=Date.now){
 const cache=new Map(),unwritten=new Set(),counted=new WeakMap(),finished=new WeakSet();
 function book(venue,id){
  const key=statsKey(venue,id);
  if(!cache.has(key)){
   try{cache.set(key,readBook(storage.getItem(key)))}
   catch{cache.set(key,blank());unwritten.add(key)}
  }
  return cache.get(key);
 }
 function save(venue,id){
  const key=statsKey(venue,id);
  try{storage.setItem(key,JSON.stringify(cache.get(key)));unwritten.delete(key)}
  catch{unwritten.add(key)}
 }
 // Each lane owns its lap array. It may return on a different Session
 // after a manual lane change. A late network packet can add several laps.
 function drive(s,mode,carry=false){
  const laps=s.laps,first=counted.get(laps)??0;
  if(first>=laps.length)return;
  const {course,car}=s,n=laneNumber(s.index,course);
  const slots=book(course.id,car.id).lanes[mode]??={};
  const row=slots[n]??=tally();
  for(let i=first;i<laps.length;i++){
   const lap=laps[i];
   if(!Number.isFinite(lap.time)||lap.time<=0)continue;
   row.laps++;
   if(lap.mixed||carry&&i===0)continue;
   const ms=Math.round(lap.time*1000);
   row.timed++;row.total+=ms;
   if(!row.best||ms<row.best.ms){
    // Equal-car online rooms use the stock race profile, which has
    // no tunable parts. Never substitute the setup on the local bench.
    const standard=car.name+' · Стандарт'+(car.tyres==='colour'?' · Цветная резина':'');
    row.best={ms,date:now(),label:car.kit?equipmentLine(car,true):standard,spec:car.kit?equipmentLine(car):standard};
   }
  }
  counted.set(laps,laps.length);
  save(course.id,car.id);
 }
 function finish(token,venue,id,mode,place,field,laps){
  if(finished.has(token))return;
  finished.add(token);
  const f=book(venue,id).finishes[mode]??=results();
  f.races++;if(place===1)f.wins++;if(place>0&&place<=3)f.podiums++;
  f.log.unshift({date:now(),place,field,laps});
  if(f.log.length>historyLimit)f.log.length=historyLimit;
  save(venue,id);
 }
 function sprint(s,cars,online=false){
  const mode=online?'online':'sprint';
  drive(s,mode);
  if(s.finish==null||finished.has(s)||online&&cars.some(c=>c.finish==null))return;
  finish(s,s.course.id,s.car.id,mode,standings(cars).indexOf(s)+1,cars.length,s.laps.length);
 }
 // Commit only a completed stint. Exiting and replaying a checkpoint
 // must not enter the abandoned attempt. Never use a spectator's focus.
 function checkpoint(heat){
  if(!heat.results)return;
  const {series,qual,trial}=heat,c=series.config;
  const mode=c.career?'career':'cup';
  const s=heat.sessions[0];
  if(s&&!heat.spectator){
   const carry=!qual&&(s.carried.seconds>0||s.carried.part>0);
   drive(s,trial?'trial':qual?'qual':mode,carry);
  }
  if(!trial&&!c.career)conclude(series);
 }
 // Career can complete its last stint without entering the scene.
 // Count only results accepted by the series, including a simulated final.
 function conclude(series){
  if(!series.done||finished.has(series))return;
  const c=series.config,pilot=series.pilots[0];
  const place=pilot.dsq?0:classification(series).indexOf(0)+1;
  const laps=pilot.history.reduce((total,h)=>total+(h.phase==='qual'?0:h.times.length),0);
  finish(series,c.course,c.model,c.career?'career':'cup',place,series.pilots.length,laps);
 }
 return {drive,sprint,checkpoint,conclude,book,get unsaved(){return unwritten.size>0}};
}

export function statReport(book,lanes,filter=''){
 const rows=Array.from({length:lanes},(_,i)=>({number:i+1,...tally()}));
 const report={...results(),rows};
 for(const mode of modes){
  if(filter&&filter!==mode)continue;
  for(const row of rows){
   const r=book.lanes[mode]?.[row.number];
   if(!r)continue;
   row.laps+=r.laps;row.timed+=r.timed;row.total+=r.total;
   if(r.best&&(!row.best||r.best.ms<row.best.ms||r.best.ms===row.best.ms&&r.best.date<row.best.date))
    row.best={...r.best,mode};
  }
  const f=book.finishes[mode];
  if(!f)continue;
  report.races+=f.races;report.wins+=f.wins;report.podiums+=f.podiums;
  for(const race of f.log)report.log.push({...race,mode});
 }
 report.log.sort((a,b)=>b.date-a.date);
 report.laps=rows.reduce((n,r)=>n+r.laps,0);
 report.timed=rows.reduce((n,r)=>n+r.timed,0);
 for(const row of rows){
  row.avg=row.timed?Math.round(row.total/row.timed):null;
  if(row.best&&(!report.fastest||row.best.ms<report.fastest.best.ms))report.fastest=row;
 }
 return report;
}

export const statDate=t=>new Date(t).toLocaleDateString('ru-RU',{year:'numeric',month:'2-digit',day:'2-digit'});
export function statCSV(report,title,model,filter,places,personal=[]){
 const scope=[safeName(title),model];
 if(places)return csvRows([['Трасса','Класс','Дата','Режим','Место','Участников','Круги'],
  ...report.log.map(r=>[...scope,statDate(r.date),statModes[r.mode],r.place||'ДСК',r.field,r.laps])]);
 const compare=personal.some(Boolean);
 return csvRows([['Трасса','Класс','Выбор','Дорожка','Все круги','На одной дорожке без смены настройки','Лучший, с','Средний, с','Дата рекорда','Режим рекорда','Модель и передача',...(compare?['Тренировка с моделью со стапеля, с']:[])],
  ...report.rows.map(r=>[...scope,statModes[filter]||'Все режимы',r.number,r.laps,r.timed,
   r.best?journalTime(r.best.ms):'',r.timed?journalTime(r.avg):'',r.best?statDate(r.best.date):'',
   r.best?statModes[r.best.mode]:'',r.best?.spec??'',...(compare?[personal[r.number-1]?journalTime(personal[r.number-1]):'']:[])])]);
}

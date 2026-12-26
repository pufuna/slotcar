import {traceFor} from './practice-trace.js';
import {laneNumber,venues} from './track.js';
import {classes} from './classes.js';
import {csvRows,safeName} from './results.js';
import {stageName,widthOf} from './competition.js';

const ms=t=>Math.round(t*1000);
export const journalTime=t=>t==null?'—':(t/1000).toFixed(3).replace('.',',');

export const journalDuration=t=>Math.floor(t/60000)+':'+journalTime(t%60000).padStart(6,'0');

// Snapshots only. Sorting a qualification attempt must never reorder the
// underlying history, which is also used for seeding and CSV protocols.
function stint(lane,title,laps,round=null){
 return {lane,title,round,rows:laps.map((lap,i)=>({
  lane,round,index:i+1,time:ms(lap.time??lap),
  mixed:!!lap.mixed,temperature:lap.temperature,clearance:lap.clearance
 }))};
}

export function practiceJournal(s,name,group=false){
 const {course}=s,lanes=new Map(s.otherLanes);
 lanes.set(s.index,s.laps);
 const entries=Array.from(lanes,([i,laps])=>{
  const n=laneNumber(i,course);
  const entry=stint(n,'Дорожка '+n,laps);
  for(const [j,row] of entry.rows.entries()){
   const trace=traceFor(laps[j]);
   if(trace)row.trace=trace;
  }
  return entry;
 }).sort((a,b)=>a.lane-b.lane);
 return {course,name,model:s.car.name,mode:group?'Тренировка с ботами':'Тренировка',practice:true,
  selected:entries.findIndex(e=>e.lane===laneNumber(s.index,course)),entries};
}

export function sprintJournal(s,name){
 const lane=laneNumber(s.index,s.course);
 return {course:s.course,name,model:s.car.name,mode:'Гонка с ботами',selected:0,
  entries:[stint(lane,'Дорожка '+lane,s.laps)]};
}

// Reopen a stage from a checkpoint without building a live heat or
// borrowing the current workbench's track, car or lane numbering.
export function savedCupJournal(series,id=0,wanted){
 const pilot=series.pilots[id],{config}=series;
 if(!pilot?.history?.length)return null;
 const stages=[...new Set(pilot.history.map(h=>h.phase))];
 const phase=stages.includes(wanted)?wanted:stages.at(-1);
 const venue=venues.find(v=>v.id===config.course),model=classes.find(c=>c.id===config.model);
 if(!venue||!model)return null;
 const course={city:venue.city,name:venue.name,id:venue.id,lanes:widthOf(series)};
 const qual=phase==='qual',runs=pilot.history.filter(h=>h.phase===phase);
 const entries=runs.map(h=>stint(h.lane,(qual?'Попытка ':'Заезд ')+(h.round+1),h.times??[],h.round+1));
 const choices=stages.map(value=>{
  const group=pilot.history.find(h=>h.phase===value).group;
  const groups=new Set(series.pilots.map(p=>p.history.find(h=>h.phase===value)?.group));
  groups.delete(undefined);
  return {value,title:stageName(value,group,groups.size)};
 });
 const mode=choices.find(o=>o.value===phase).title;
 return {course,name:pilot.name,model:model.name,mode,qual,entries,selected:entries.length===1?0:-1,
  saved:{phase,choices,distance:qual?null:runs.map(h=>h.stint),score:runs.at(-1).score}};
}

export function tourJournal(heat,id){
 const pilot=heat.series.pilots[id],s=heat.sessions[id],{course,car}=heat.player;
 // Advancement may already have reset series.round or moved the field
 // on to the next phase. An eliminated pilot retains their last phase.
 const phase=s?heat.phase:pilot.history.at(-1)?.phase;
 const qual=phase==='qual'&&!heat.trial;
 const entry=(lane,round,times)=>stint(lane,
  heat.trial?'Дорожка '+lane:(qual?'Попытка ':'Заезд ')+(round+1),times,heat.trial?null:round+1);
 const entries=heat.trial?[]:pilot.history.filter(h=>h.phase===phase)
  .map(h=>entry(h.lane,h.round,h.times));
 // Trials are never recorded. A completed scoring stint is already
 // present in history, including when phase or group has just changed.
 if(s&&(heat.trial||!heat.results))entries.push(entry(laneNumber(s.index,course),heat.round,s.laps));
 return {course,name:pilot.name,model:car.name,mode:heat.trial?heat.title:stageName(phase,0,1),
  qual,selected:entries.length===1?0:-1,entries};
}

export function lapStats(rows){
 let best=null,total=0;
 // Every crossing contributes to elapsed time. Only uninterrupted
 // setups can set the fastest lap. A marshal return still counts.
 for(const {time,mixed} of rows){
  if(!mixed&&(best===null||time<best))best=time;
  total+=time;
 }
 return {count:rows.length,best,average:rows.length?Math.round(total/rows.length):null,total};
}

export function journalRows(book,index,fastest=false){
 const rows=index<0?book.entries.flatMap(e=>e.rows):book.entries[index].rows.slice();
 // Practice changes may alternate between lanes. Show only a single
 // lane in practice, where numbering starts at one on each lane.
 if(fastest)rows.sort((a,b)=>Number(!!a.mixed)-Number(!!b.mixed)||a.time-b.time);
 else rows.reverse();
 return rows;
}

// The CSV always covers the entire session, including previously visited
// lanes. It is independent of page, sort order and selection in the UI.
export function journalCSV(book){return csvRows(journalData(book))}
function journalData(book){
 const {course,model,name,mode}=book;
 const header=['Трасса','Класс','Пилот','Режим','Заезд','Дорожка','Круг','Время круга, с','К лучшему в заезде, с'];
 const combined=!book.practice&&book.entries.length>1;
 const stageBest=combined?lapStats(book.entries.flatMap(e=>e.rows)).best:null;
 if(combined)header.push('К лучшему на этапе, с');
 if(book.practice)header.push('Мотор, °C','Клиренс, мм','Настройка или обслуживание на круге');
 const data=[header],info=[safeName(course.city+' · '+course.name),model,safeName(name),mode];
 const number=(x,n)=>Number.isFinite(x)?x.toFixed(n).replace('.',','):'';
 for(const entry of book.entries){
  const {best}=lapStats(entry.rows);
  for(const lap of entry.rows){
   const row=[...info,lap.round??'',lap.lane,lap.index,journalTime(lap.time),best===null?'':journalTime(lap.time-best)];
   if(combined)row.push(journalTime(lap.time-stageBest));
   if(book.practice)row.push(number(lap.temperature,1),number(lap.clearance,2),lap.mixed?'Да':'');
   data.push(row);
  }
 }
 return data;
}

// Group practice has no podium or places. A fixed driver number identifies
// people with the same nickname even when they visit the same physical slot.
export function groupPracticeCSV(heat,name){
 const out=[];
 for(const [id,s] of heat.cars.entries()){
  const book=practiceJournal(s,name(s),true);
  const [header,...laps]=journalData(book);
  if(!id)out.push(['№ пилота',...header]);
  for(const row of laps)out.push([id+1,...row]);
 }
 return csvRows(out);
}

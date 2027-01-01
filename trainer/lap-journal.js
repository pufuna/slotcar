import {personalRuns,scheduleFor} from './career.js';
import {countedPart} from './pit-service.js';
import {runCondition,visit} from './run-readings.js';
import {stintCondition} from './stint-condition.js';
import {choices} from './setup.js';
import {lapSetup,setupAtLine,crossingOrder} from './lap-setup.js';
import {traceFor} from './practice-trace.js';
import {lastExit} from './exit-trace.js';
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

// Number builds by their first crossing, independently of lane order.
// The same physical setup keeps its number after a visit to the bench.
function describeBuilds(builds){
 const first=builds[0].spec;
 const keys=new Set(builds.flatMap(b=>Object.keys(b.spec.parts??{})));
 const changed=[...keys].filter(k=>!['pinion','spur'].includes(k)
  &&new Set(builds.map(b=>b.spec.parts?.[k])).size>1);
 const gears=new Set(builds.map(({spec:{parts:p}})=>p&&p.pinion+'/'+p.spur)).size>1;
 const rubber=new Set(builds.map(b=>b.spec.tyres)).size>1;
 const shells=[...new Set(builds.map(b=>b.spec.shell))];
 for(const build of builds){
  const {id,parts,tyres,shell,frame,motor}=build.spec;
  const fields=[],details=[frame,motor];
  const selection=parts?choices(id,parts):{};
  const ratio=parts&&parts.pinion+'/'+parts.spur;
  const colour=id==='prod32'?(tyres==='colour'?'Цветная резина':'Чёрная резина'):null;
  if(rubber&&colour)fields.push(colour);
  if(gears&&ratio)fields.push(ratio);
  if(shells.length>1)fields.push('Кузов '+(shells.indexOf(shell)+1));
  // Many different adjustments may have been tried in a long practice.
  // Show just the deviations from build 1 when the complete list is long.
  const differences=[];
  if(colour&&tyres!==first.tyres)differences.push(colour);
  if(parts&&(parts.pinion!==first.parts?.pinion||parts.spur!==first.parts?.spur))differences.push(ratio);
  if(shell!==first.shell)differences.push('Кузов '+(shells.indexOf(shell)+1));
  for(const key of changed){
   if(!selection[key])continue;
   const [label,options,names]=selection[key],value=parts[key];
   const shown=names?.[options.indexOf(value)]??String(value).replace('.',',');
   const item=label+' '+shown;
   fields.push(item);
   if(value!==first.parts?.[key])differences.push(item);
  }
  if(!gears)details.push(ratio);
  if(!rubber)details.push(colour);
  const full=fields.join(' · ');
  build.label=full.length<=64?full:differences.slice(0,3).join(' · ');
  if(build.label.length>72)build.label=build.label.slice(0,70)+'…';
  else if(full.length>64&&differences.length>3)build.label+='…';
  if(!build.label)build.label=ratio||frame||'Стандарт';
  build.description=[...details,...fields].filter(Boolean).join(' · ');
 }
 return builds;
}

export function practiceJournal(s,name,group=false){
 const profiles=new Map();
 function tag(spec,order){
  let build=profiles.get(spec.key);
  if(!build){
   build={spec,order};profiles.set(spec.key,build);
  }else build.order=Math.min(build.order,order);
  return build;
 }
 const {course}=s,lanes=new Map(s.otherLanes);
 lanes.set(s.index,s.laps);
 const entries=Array.from(lanes,([i,laps])=>{
  const n=laneNumber(i,course);
  const entry=stint(n,'Дорожка '+n,laps);
  if(!group&&lastExit(laps))entry.exit=lastExit(laps);
  for(const [j,row] of entry.rows.entries()){
   const trace=traceFor(laps[j]);
   if(!group)row.build=tag(setupAtLine(laps[j],s.car),crossingOrder(laps[j]));
   if(trace)row.trace=trace;
  }
  return entry;
 }).sort((a,b)=>a.lane-b.lane);
 let visits;
 if(group&&s.runStart){
  const lanes=new Map(entries.map(e=>[e.lane,e.rows]));
  visits=[...(s.visits??[]),visit(s)].map(({index,first,last,condition},i,all)=>{
   const lane=laneNumber(index,course),round=i+1;
   return {lane,round,condition,title:'Заезд '+round,rows:lanes.get(lane).slice(first,last),
    live:i===all.length-1&&s.finish==null};
  });
 }
 const current=group?null:tag(lapSetup(s.car),Infinity);
 const builds=profiles.size>1?describeBuilds([...profiles.values()].sort((a,b)=>a.order-b.order)):[];
 builds.forEach((build,i)=>build.number=i+1);
 return {builds,visits,current:current?.number,course,name,style:group?s.pilotStyle:undefined,model:s.car.name,mode:group?'Тренировка с ботами':'Тренировка',practice:true,
  selected:entries.findIndex(e=>e.lane===laneNumber(s.index,course)),entries};
}

// In a lap race the clock runs from green. The first 24 cm precede
// lap one. Round each crossing only after adding the unrounded lap times.
export function sprintJournal(s,name,online=false,stopped=false){
 const lane=laneNumber(s.index,s.course),entry=stint(lane,'Дорожка '+lane,s.laps);
 for(const [i,row] of entry.rows.entries()){
  const trace=traceFor(s.laps[i]);
  if(trace)row.trace=trace;
 }
 if(s.runStart){
  entry.condition=runCondition(s);
  entry.live=s.finish==null&&!stopped;
  if(s.finish==null&&stopped)entry.status='На финише игрока';
 }
 const split={elapsed:ms(s.finish??s.clock),finished:s.finish!=null,
  gas:s.firstGas==null?null:ms(s.firstGas),line:null,full:null};
 if(s.firstLine!=null){
  let at=s.firstLine;
  split.line=ms(at);
  for(const [i,row] of entry.rows.entries()){
   at+=s.laps[i].time;
   row.elapsed=ms(at);
  }
  split.full=ms(at)-split.line;
 }
 return {course:s.course,name,style:online?undefined:s.pilotStyle,model:s.car.name,mode:online?'Гонка с друзьями':'Гонка с ботами',
  selected:0,split,entries:[entry]};
}

// Snapshot the same heat when a pilot opens the journal. Training may
// include earlier lanes. Do not retain another car or put it in a save.
export function withRivals(book,subject,field,name){
 const rivals=[];
 for(const s of field){
  if(s===subject||s.course!==book.course||s.car.id!==subject.car.id)continue;
  const lanes=new Map(book.practice?s.otherLanes:[]);
  lanes.set(s.index,s.laps);
  for(const [index,laps] of lanes){
   const lane=laneNumber(index,book.course),rows=[];
   for(let j=0;j<laps.length;j++){
    const trace=traceFor(laps[j]);
    if(trace&&!laps[j].mixed)rows.push({lane,index:j+1,time:ms(laps[j].time),trace});
   }
   if(rows.length)rivals.push({lane,name:name(s),rows:rows.sort((a,b)=>a.time-b.time||a.index-b.index)});
  }
 }
 return {...book,rivals:rivals.sort((a,b)=>a.lane-b.lane)};
}

// A crossing belongs to the lane where it ends, while the distance
// earned on that lane excludes the fraction brought from the previous one.
function stageEntry(run,qual,before){
 const {lane,round,times,score}=run;
 const entry=stint(lane,(qual?'Попытка ':'Заезд ')+(round+1),times??[],round+1);
 if(run.condition)entry.condition=run.condition;
 if(!qual&&score){
  const total=score.laps+score.part;
  const gained=run.stint??total-(before?.laps??0)-(before?.part??0);
  entry.distance={from:before?.part??0,to:score.part,gained,total};
 }
 return entry;
}
function stageEntries(runs,qual){
 return runs.map((run,i)=>stageEntry(run,qual,runs[i-1]?.score));
}
function recordedTitle(series,pilot,phase){
 const group=pilot.history.find(h=>h.phase===phase).group;
 const groups=new Set(series.pilots.map(p=>p.history.find(h=>h.phase===phase)?.group));
 groups.delete(undefined);
 return stageName(phase,group,groups.size);
}

function recordedJournal(config,lanes,name,history,choices,wanted){
 if(!choices.length)return null;
 const choice=choices.find(o=>o.value===wanted)??choices.at(-1),phase=choice.value;
 const venue=venues.find(v=>v.id===config.course),model=classes.find(c=>c.id===config.model);
 if(!venue||!model)return null;
 const course={city:venue.city,name:venue.name,id:venue.id,lanes};
 const qual=phase==='qual',runs=history.filter(h=>h.phase===phase);
 const entries=stageEntries(runs,qual);
 return {course,name,model:model.name,mode:choice.title,qual,entries,selected:entries.length===1?0:-1,
  saved:{phase,choices,distance:qual?null:entries.map(e=>e.distance.gained),score:runs.at(-1).score}};
}

// Reopen a stage from a checkpoint without building a live heat or
// borrowing the current workbench's track, car or lane numbering.
export function savedCupJournal(series,id=0,wanted){
 const pilot=series.pilots[id];
 if(!pilot?.history?.length)return null;
 const stages=[...new Set(pilot.history.map(h=>h.phase))];
 const choices=stages.map(value=>({value,title:recordedTitle(series,pilot,value)}));
 return recordedJournal(series.config,widthOf(series),pilot.name,pilot.history,choices,wanted);
}

export function careerJournal(state,index,wanted){
 const round=scheduleFor(state)[index];
 if(!round)return null;
 const series=state.active?.series;
 const active=series?.config.career.index===index;
 const history=active?personalRuns(series):state.results[index]?.runs;
 if(!history?.length)return null;
 const choices=history.filter(h=>h.round===0)
  .map(({phase:value,group,groups})=>({value,title:stageName(value,group,groups)}));
 const book=recordedJournal(round,8,state.name,history,choices,wanted);
 if(!book)return null;
 const {season,category}=state;
 const caption=(category==='u14'?'6–13 лет':category==='u18'?'6–17 лет':'Карьера')+' · Сезон '+season;
 book.saved.career={caption,index,season,category};
 book.mode=caption+' · '+round.date+' · '+book.mode;
 return book;
}

export function tourJournal(heat,id){
 const pilot=heat.series.pilots[id],s=heat.sessions[id],{course,car}=heat.player;
 // Advancement may already have reset series.round or moved the field
 // on to the next phase. An eliminated pilot retains their last phase.
 const phase=s?heat.phase:pilot.history.at(-1)?.phase;
 const qual=phase==='qual'&&!heat.trial;
 const runs=pilot.history.filter(h=>h.phase===phase);
 const entries=heat.trial?[]:stageEntries(runs,qual);
 let mode;
 if(heat.trial){
  mode=heat.title;
  const lane=laneNumber(s.index,course);
  entries.push(stint(lane,'Дорожка '+lane,s.laps));
 }else if(s&&!heat.results){
  // The actual guide can be ahead of the counted position after a repair.
  // Read only the scored distance, just like the race table.
  const part=countedPart(s),before=s.carried;
  const score={laps:before.laps+s.laps.length,part};
  entries.push(stageEntry({lane:laneNumber(s.index,course),round:heat.round,times:s.laps,score},qual,before));
  mode=stageName(phase,heat.grids.findIndex(grid=>grid.includes(s)),heat.grids.length);
 }else mode=recordedTitle(heat.series,pilot,phase);
 if(s?.startReadings&&(heat.trial||!heat.results)){
  entries.at(-1).condition=stintCondition(heat,s);
  entries.at(-1).live=!heat.results;
 }
 return {course,name:pilot.name,style:s?.pilotStyle,model:car.name,mode,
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

export function journalRows(book,index,fastest=false,build=0){
 let rows=index<0?book.entries.flatMap(e=>e.rows):book.entries[index].rows.slice();
 if(build)rows=rows.filter(row=>row.build?.number===build);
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
 const distances=!!book.entries[0]?.distance;
 if(distances)header.push('За заезд, кр.','Неполный круг на старте','Неполный круг в конце','С начала этапа, кр.');
 if(book.practice)header.push('Мотор, °C','Клиренс, мм','Настройка или обслуживание на круге');
 if(book.split)header.push('От сигнала до первого газа, с','От сигнала до линии старта, с','От сигнала до конца круга, с','Мотор, °C','Клиренс, мм');
 const several=book.builds?.length>0;
 if(several)header.push('Сборка на финише','Оснащение','К лучшему на этой сборке и дорожке, с');
 const data=[header],info=[safeName(course.city+' · '+course.name),model,safeName(name),mode];
 const number=(x,n)=>Number.isFinite(x)?x.toFixed(n).replace('.',','):'';
 for(const entry of book.entries){
  const {best}=lapStats(entry.rows);
  const fastest=new Map();
  if(several)for(const {mixed,build,time} of entry.rows){
   if(!mixed)fastest.set(build,Math.min(fastest.get(build)??Infinity,time));
  }
  // Write the stint totals once, even if the car never reached the line.
  // A blank lap number distinguishes this from a timed crossing.
  const d=entry.distance;
  const summary=d?[d.gained,d.from,d.to,d.total].map(n=>journalTime(ms(n))):null;
  if(d&&!entry.rows.length)data.push([...info,entry.round,entry.lane,'','','',...(combined?['']:[]),...summary]);
  for(const lap of entry.rows){
   const row=[...info,lap.round??'',lap.lane,lap.index,journalTime(lap.time),best===null?'':journalTime(lap.time-best)];
   if(combined)row.push(journalTime(lap.time-stageBest));
   if(distances)row.push(...(lap.index===1?summary:['','','','']));
   if(book.practice)row.push(number(lap.temperature,1),number(lap.clearance,2),lap.mixed?'Да':'');
   if(book.split){
    for(const t of [book.split.gas,book.split.line,lap.elapsed])row.push(t==null?'':journalTime(t));
    row.push(number(lap.temperature,1),number(lap.clearance,3));
   }
   if(several)row.push(lap.build.number,safeName(lap.build.description),
    lap.mixed?'':journalTime(lap.time-fastest.get(lap.build)));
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

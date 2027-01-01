import {stripeColor} from './lanes.js';
import {openTrace,closeTrace,openExit} from './trace-ui.js';
import {saveCSV} from './results.js';
import {conditionCSV} from './stint-condition.js';
import {drawCondition} from './stint-condition-ui.js';
import {entryNumber} from './ru-race.js';
import {finalRows} from './competition.js';
import {careerJournal,savedCupJournal,lapStats,journalRows,journalCSV,journalTime,journalDuration} from './lap-journal.js';

const $=id=>document.getElementById(id);
const set=(id,t)=>$(id).textContent=t;
const make=(tag,label)=>{const el=document.createElement(tag);el.textContent=label;return el};

// Use a real focusable control in each result row. The same row can be
// opened from a touchscreen or a controller while the race stays paused.
export function pilotTimes(row,cell,name,read){
 const button=make('button',name);
 button.className='pilotTimes';button.title='Круги и замеры';
 button.setAttribute('aria-haspopup','dialog');
 button.setAttribute('aria-label','Время кругов · '+name);
 cell.append(button);
 row.onclick=()=>openJournal(read());
}

// The same lap table, sorting and export serve live heats and saved
// stages. Keep the two selectors mounted when only their data changes.
export function openCupHistory(series){
 // Show the finishing order after a completed cup, including pilots
 // eliminated at earlier stages. Keep the local pilot selected on open.
 const entrants=series.pilots.filter(p=>p.history.length);
 if(series.done){
  const order=[...finalRows(series).map(r=>r.id),...(series.eliminated??[])];
  const place=id=>{const i=order.indexOf(id);return i<0?Infinity:i+1};
  entrants.sort((a,b)=>place(a.id)-place(b.id));
 }
 const options=entrants.map((p,i)=>{
  const no=entryNumber(series.config,p.id);
  const position=series.done?(p.dsq?'ДСК · ':(i+1)+' место · '):'';
  return new Option(position+(no?'№ '+no+' · ':'')+p.name,p.id);
 });
 selectJournal(options,0,'Пилот','Этап',(id,phase)=>savedCupJournal(series,id,phase));
}
export function openCareerHistory(state,events,index){
 const options=events.map(e=>new Option(e.title,e.index));
 selectJournal(options,index,'Этап сезона','Заезды',(id,phase)=>careerJournal(state,id,phase));
}
function selectJournal(options,index,first,second,read){
 const pilot=$('bookPilot'),stage=$('bookStage');
 set('bookPilotLabel',first);set('bookStageLabel',second);
 pilot.replaceChildren(...options);
 if(options.some(o=>+o.value===index))pilot.value=String(index);
 function select(){
  const book=read(+pilot.value,stage.value);
  if(!book)return;
  stage.replaceChildren(...book.saved.choices.map(o=>new Option(o.title,o.value)));
  stage.value=book.saved.phase;
  openJournal(book);
 }
 stage.replaceChildren();
 pilot.onchange=stage.onchange=select;
 select();
}

// Draw in crossing order even when the time sheet is sorted by pace.
// The first point is the grid reading, then one point per full lap.
function motorChart(entry){
 const panel=$('bookHeat'),initial=entry?.condition?.start.temp;
 panel.hidden=true;
 if(initial==null||!entry.rows.length||!entry.rows.every(row=>Number.isFinite(row.temperature)))return;
 panel.hidden=false;
 const values=[initial/10,...entry.rows.map(row=>row.temperature)];
 const last=values.length-1,low=Math.min(...values),range=Math.max(1,Math.max(...values)-low);
 const points=values.map((v,i)=>[4+228*i/last,55-50*(v-low)/range]);
 const degrees=i=>values[i].toFixed(1).replace('.',',')+' °C';
 const line=points.map(p=>p.join(',')).join(' ');
 $('heatLine').setAttribute('points',line);
 $('heatArea').setAttribute('d','M'+line+' L232 55 H4 Z');
 set('heatFrom','Старт '+degrees(0));
 set('heatTitle','Температура мотора по кругам. Старт '+degrees(0)+', последний круг '+degrees(last));
 function show(i=last){
  const [x,y]=points[i],dot=$('heatDot');
  dot.setAttribute('cx',x);dot.setAttribute('cy',y);
  set('heatAt','Круг '+i+' · '+degrees(i));
 }
 show();
 return show;
}

export function openJournal(book,showWear=false){
 const dialog=$('lapBook'),lanes=$('bookLanes'),body=$('bookRows');
 // A quick reopen may precede the previous dialog's queued close event.
 if(dialog.classList.contains('analysing'))closeTrace();
 const {name,model,mode,course,practice,entries,qual,split}=book;
 const wear=$('bookWear'),panel=$('bookCondition');
 wear.hidden=!book.visits?.length&&!entries.some(e=>e.condition);
 let inspect=!wear.hidden&&(showWear||dialog.open&&!panel.hidden);
 const distance=!!entries[0]?.distance;
 const laps=n=>journalTime(Math.round(n*1000));
 dialog.classList.toggle('distanceBook',distance);
 $('bookDistance').hidden=!distance;
 set('bookCountLabel',distance?'Засечки':'Круги');
 $('bookStart').hidden=$('bookElapsed').hidden=!split;
 dialog.classList.toggle('sprintBook',!!split);
 const highlight=motorChart(split?entries[0]:null);
 if(split){
  const seconds=t=>t==null?'—':journalTime(t)+' с';
  set('bookStartTitle',split.finished?'Финиш':'Время заезда');
  set('bookRaceTime',seconds(split.elapsed));
  set('bookGas',seconds(split.gas));
  set('bookLine',seconds(split.line));
 }
 let selected=book.selected,fastest=!!qual,page=0,rows,best;
 const perPage=8,session=lapStats(entries.flatMap(e=>e.rows));
 const multi=!practice&&entries.length>1;
 const buttons=new Map(),summaries=[];
 const many=!!book.builds?.length,picker=$('bookBuild');
 let filter=0;
 $('bookBuildPicker').hidden=!many;
 picker.replaceChildren();
 picker.onchange=null;
 if(many){
  picker.add(new Option('Все сборки',0));
  for(const build of book.builds){
   const label='№ '+build.number+(build.number===book.current?' · Сейчас':'')+' · '+build.label;
   const option=new Option(label,build.number);
   option.title=build.description;
   picker.add(option);
  }
  picker.onchange=()=>{
   filter=Number(picker.value);
   picker.title=picker.selectedOptions[0].title;
   for(const update of summaries)update();
   draw();
  };
  picker.title='';
 }
 $('bookPicker').hidden=!book.saved;
 const career=book.saved?.career;
 set('bookMode',career?career.caption:book.saved?model:mode+'  /  '+model);
 set('bookVenue',course.city+' · '+course.name);
 $('bookStyle').hidden=!book.style;
 set('bookStyle',book.style?.description??'');
 set('bookRun',many?'Сборка':qual?'Попытка':'Заезд');
 dialog.classList.toggle('practiceBook',!!practice);
 dialog.classList.toggle('multiBook',multi||many);
 const visits=book.visits;
 const currentList=()=>inspect&&visits?visits:entries;
 function add(index,title,lane,round){
  const button=make('button','');
  const label=make('span','');
  const caption=make('span',round?round+' · дор. '+lane:title);
  if(round){
   const kind=make('span',qual?'Попытка ':'Заезд ');
   kind.className='bookKind';caption.prepend(kind);
  }
  label.append(caption);
  if(lane){
   const chip=make('i','');
   chip.style.background=stripeColor(lane,course.lanes);
   label.prepend(chip);
  }
  const count=make('span',''),time=make('strong','');
  button.append(label,count,time);
  function update(){
   const stats=index<0?session:lapStats(currentList()[index].rows.filter(r=>!filter||r.build.number===filter));
   count.textContent=distance?laps(index<0?entries.at(-1).distance.total:entries[index].distance.gained):stats.count;
   time.textContent=journalTime(stats.best);
   button.setAttribute('aria-label',title+' · кругов '+count.textContent+' · лучший '+time.textContent);
  }
  summaries.push(update);update();
  button.onclick=()=>{selected=index;draw()};
  lanes.append(button);buttons.set(index,button);
 }
 // Lap times remain grouped by lane. Wear follows the real visit
 // order, so returning to a lane doesn't fold two services together.
 let lastVisit=visits?visits.length-1:0;
 function navigation(){
  const list=currentList();
  lanes.replaceChildren();buttons.clear();summaries.length=0;
  set('bookBy',practice&&list===entries?'Дорожка':qual?'Попытка':'Заезд');
  if(multi||list===visits&&list.length>1)add(-1,qual?'Обе попытки':'Все заезды',null);
  for(const [i,e] of list.entries())add(i,e.title,e.lane,e.round);
 }
 if(inspect&&visits)selected=lastVisit;
 navigation();
 function renderPage(){
  const start=page*perPage;
  body.replaceChildren();
  highlight?.();
  for(const lap of rows.slice(start,start+perPage)){
   const tr=body.insertRow(),delta=best===null?null:lap.time-best;
   const quickest=!lap.mixed&&delta===0;
   if(quickest)tr.className='quickest';
   const run=tr.insertCell();
   if(many){
    run.textContent='№ '+lap.build.number;run.title=lap.build.description;
   }else run.textContent=lap.round==null?'':qual?lap.round:lap.round+' · дор. '+lap.lane;
   const number=tr.insertCell();
   if(lap.trace){
    const show=make('button',lap.index);
    show.className='openTrace';
    show.title='Разбор круга '+lap.index;
    show.setAttribute('aria-label',show.title);
    show.onclick=()=>openTrace(course,rows,lap,show,book.rivals);
    number.append(show);
   }else number.textContent=lap.index+(lap.mixed?' *':'');
   tr.insertCell().textContent=journalTime(lap.time);
   tr.insertCell().textContent=quickest?'Лучший':(delta>0?'+':'')+journalTime(delta);
   if(split)tr.insertCell().textContent=journalTime(lap.elapsed);
   if(highlight){
    tr.onpointerenter=()=>highlight(lap.index);
    tr.onpointerleave=()=>highlight();
   }
   if(practice||split){
    for(const [metric,n] of [[lap.temperature,1],[lap.clearance,split?3:2]]){
     tr.insertCell().textContent=Number.isFinite(metric)?metric.toFixed(n).replace('.',','):'—';
    }
   }
  }
  $('bookPages').hidden=rows.length<=perPage;
  $('bookPrev').disabled=!page;$('bookNext').disabled=start+perPage>=rows.length;
  set('bookPage',(start+1)+'–'+Math.min(start+perPage,rows.length)+' из '+rows.length);
  $('bookTimes').scrollTop=0;
 }
 function draw(){
  for(const [i,b] of buttons)b.setAttribute('aria-pressed',selected===i);
  panel.hidden=!inspect;
  const section=inspect?'Замеры':'Круги';
  set('bookTitle',career?name:section+(book.saved?' кубка':' · '+name));
  wear.textContent=inspect?'Круги':'Износ и сервис';
  wear.title=(inspect?'Время кругов':'Износ и сервис')+' · X на геймпаде';
  $('bookCSV').disabled=!inspect&&!session.count&&!distance;
  highlight?.();
  const exit=$('bookExit'),entry=entries[selected];
  const available=!inspect&&entry?.exit&&(!filter||book.builds[filter-1]?.spec.key===entry.exit.setup);
  exit.hidden=!available;
  exit.onclick=available?()=>openExit(course,entry,exit):null;
  if(inspect){
   $('bookTrace').hidden=true;
   const list=currentList();
   drawCondition(panel,book,selected,index=>{
    selected=index;draw();buttons.get(index).focus();
   });
   set('bookNote',selected<0?
    (list.some(e=>e.live)?'Последняя строка показывает состояние на паузе.':'Показаны замеры на финише каждого заезда.'):
    split&&list[selected].condition?.start.temp==null?'В комнате есть старая версия. Для совместимости нагрев выключен у всех.':
    list[selected].status?'Состояние соперника на момент вашего финиша.':
    visits?'Повторный выезд на ту же дорожку показан отдельно. Температура расчётная.':
    split?'Показаны замеры этой модели. Температура мотора расчётная.':
    'Температура расчётная. Повреждения показаны до правки в перерыве.');
   return;
  }
  rows=journalRows(book,selected,fastest,filter);
  const stats=lapStats(rows);best=stats.best;
  set('bookCount',stats.count);set('bookBest',journalTime(best));set('bookMean',journalTime(stats.average));
  set('bookTotal',stats.count?journalDuration(split?.full??stats.total):'—');
  set('bookSort',fastest?'Сначала лучшие':'Сначала новые');
  $('bookSort').disabled=rows.length<2;
  const first=rows.find(l=>l.trace);
  const trace=$('bookTrace');
  trace.hidden=!first;
  trace.title='Разбор круга · '+(wear.hidden?'X':'Y')+' на геймпаде';
  trace.onclick=first?()=>openTrace(course,rows,first,trace,book.rivals):null;
  $('bookEmpty').hidden=!!rows.length;
  set('bookEmpty',filter?'На этой дорожке ещё нет кругов с выбранной сборкой.':practice?'Заверши первый круг на этой дорожке.':'Нет завершённых кругов.');
  const mixed=rows.some(l=>l.mixed);
  const note=split?entries[0].condition?.start.temp===null?
   'В комнате есть старая версия. Для совместимости нагрев выключен у всех.':
   'Время от старта считается с сигнала. Температура и клиренс записаны на линии.':practice?'Вся тренировка · '+session.count+' кр. · '+journalDuration(session.total)+(mixed?'　* Настройка или обслуживание. Круг вне зачёта лучшего времени.':'　CSV по всем дорожкам.'):
   qual?'При равном времени сравниваются следующие лучшие круги.':
    multi?'Круг указан в том заезде, где модель пересекла линию счёта.':'Показано время полных кругов.';
  if(distance){
   const all=selected<0;
   const d=(all?entries.at(-1):entries[selected]).distance;
   set('bookEarnedLabel',all?'За этап':'За заезд');
   set('bookEarned',laps(all?d.total:d.gained)+' кр.');
   set('bookFromLabel',all?'Дорожки':'На старте');
   set('bookFrom',all?entries.length+' из '+course.lanes:laps(d.from));
   set('bookToLabel',all?'Неполный круг':'В конце');
   set('bookTo',laps(d.to));
   $('bookCumulative').hidden=all;
   set('bookThrough',laps(d.total));
   set('bookNote',all?'Круг записан на дорожку, где модель пересекла линию счёта.':
    'Из числа засечек вычитается доля круга на старте и прибавляется доля в конце.');
  }else set('bookNote',note);
  page=0;renderPage();
 }
 $('bookPrev').onclick=()=>{if(page>0){page--;renderPage()}};
 $('bookNext').onclick=()=>{if((page+1)*perPage<rows.length){page++;renderPage()}};
 $('bookSort').onclick=()=>{fastest=!fastest;draw()};
 wear.onclick=()=>{
  if(visits){
   if(inspect){
    lastVisit=selected;
    selected=selected<0?book.selected:entries.findIndex(e=>e.lane===visits[lastVisit].lane);
   }else{
    const lane=entries[selected].lane;
    const sameLane=lastVisit<0?selected===book.selected:visits[lastVisit].lane===lane;
    selected=sameLane?lastVisit:visits.findLastIndex(e=>e.lane===lane);
   }
  }
  inspect=!inspect;
  if(visits)navigation();
  draw();buttons.get(selected)?.scrollIntoView({block:'nearest'});
 };
 const category=career?.category?career.category+'-':'';
 const file=career?'Slotcar-'+category+'season-'+career.season+'-round-'+(career.index+1)+'-'+book.saved.phase:'Slotcar-laps-'+course.id;
 $('bookCSV').onclick=()=>inspect?
  saveCSV(conditionCSV(book),file.replace('Slotcar-laps-','Slotcar-')+'-service.csv'):
  saveCSV(journalCSV(book),file+'.csv');
 $('bookClose').onclick=$('bookBack').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  if(dialog.open)return;
  // Drop the detached snapshot and handlers, including long practices.
  closeTrace();lanes.replaceChildren();body.replaceChildren();
  panel.replaceChildren();panel.hidden=wear.hidden=true;wear.onclick=null;
  for(const id of ['bookPilot','bookStage','bookBuild']){
   $(id).onchange=null;$(id).replaceChildren();
  }
  $('bookPicker').hidden=true;$('bookBuildPicker').hidden=true;
  for(const id of ['bookPrev','bookNext','bookCSV','bookSort','bookTrace','bookExit'])$(id).onclick=null;
 };
 draw();if(!dialog.open)dialog.showModal();
 buttons.get(selected)?.scrollIntoView({block:'nearest'});
}

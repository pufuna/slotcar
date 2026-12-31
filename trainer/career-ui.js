import {openCareerHistory} from './lap-journal-ui.js';
import {journalTime} from './lap-journal.js';
import {saveCSV} from './results.js';
import {gearLabel} from './gearing.js';
import {classes} from './classes.js';
import {circuit} from './track.js';
import {youthEvent,youthSeries} from './youth.js';
import {sealBodies,stageName} from './competition.js';
import {nickname} from './heat.js';
import {personalRuns,eventTimes,defaultOmission,careerProtocol,finishFinal,appointment,careerCar,checkpointCareer,loadCareer,lockFor,nextEvent,nextSeason,
 purchase,rankOf,ranks,resumeCareer,saveCareer,scheduleFor,careerNames,meetingsFor,junior,startCareer,teamClasses,teams,teamTable,titles,upgrades} from './career.js';

const $=id=>document.getElementById(id);
const label=id=>classes.find(c=>c.id===id).name;
function tag(name,text='',style=''){
 const e=document.createElement(name);e.textContent=text;
 if(style)e.className=style;
 return e;
}
function action(id,text,fn,style=''){
 const b=tag('button',text,style);
 b.id=id;b.onclick=fn;return b;
}
function field(name,id,values,value,change){
 const l=tag('label',name),s=tag('select');s.id=id;
 for(const [key,text] of values)s.add(new Option(text,key,false,key===value));
 s.onchange=()=>change(s.value);
 l.append(s);return l;
}
function map(course){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const trace=document.createElementNS(svg.namespaceURI,'polygon');
 trace.setAttribute('points',course.road.filter((p,i)=>i%5===0).map(p=>p.x+','+p.z).join(' '));
 svg.setAttribute('viewBox',[-course.halfWidth,-course.halfDepth,course.halfWidth*2,course.halfDepth*2].join(' '));
 svg.append(trace);
 const start=document.createElementNS(svg.namespaceURI,'circle');
 start.setAttribute('cx',course.road[0].x);start.setAttribute('cy',course.road[0].z);start.setAttribute('r','.23');
 svg.append(start);return svg;
}
function table(labels){
 const t=tag('table'),h=t.createTHead().insertRow();
 for(const name of labels)h.append(tag('th',name));
 t.createTBody();return t;
}
function row(t,values,selected=false){
 const r=t.tBodies[0].insertRow();if(selected)r.className='chosen';
 for(const value of values)r.insertCell().textContent=value;
}
export function careerMenu(ui){
 const root=$('seasonBody'),note=$('seasonNote');
 let state,past=false,tab='race',entry='prod24',omit='f132',event='april',message='',dirty=false;
 const selected='slotcar-career-selected';
 function selectSeries(category){
  if(dirty&&!save()){draw();return false}
  try{
   const next=loadCareer(localStorage,category);
   next.name ||= nickname(localStorage.pilotName);
   state=next;past=false;
  }catch{
   const text='Не удалось прочитать сохранение. Файл оставлен без изменений.';
   if(state){message=text;draw()}else root.textContent=text;
   return false;
  }
  try{localStorage.setItem(selected,category)}catch{}
  event=junior(state)?state.category:state.entries.october?'october':'april';
  entry=state.draft?.entry??'prod24';omit=state.draft?.omit??defaultOmission(state,entry);
  message='';
  return true;
 }
 function save(){
  try{saveCareer(state);dirty=false;return true}
  catch{dirty=true;return false}
 }
 function draw(){
  root.replaceChildren();
  const level=rankOf(state),[rank,xp]=ranks[level],next=ranks[level+1];
  $('seasonNo').textContent='КАРЬЕРА   /   СЕЗОН '+state.season;
  $('careerRank').textContent=rank;
  $('careerXP').textContent=state.xp+(next?' / '+next[1]:'')+' XP';
  $('xpMeter').value=next?(state.xp-xp)/(next[1]-xp):1;
  $('credits').textContent=state.balance+' кр.';
  for(const b of $('careerSeries').children)b.setAttribute('aria-pressed',b.dataset.series===(state.category??'adult'));
  for(const b of $('seasonNav').children)b.setAttribute('aria-pressed',b.dataset.season===tab);
  if(tab==='shop')shop();
  else if(tab==='calendar')calendar();
  else if(tab==='teams')standings();
  else race();
  note.textContent=dirty?'Не удалось сохранить карьеру. Не закрывай игру.':message;
  if(dirty)note.append(action('seasonRetry','Повторить',()=>{save();draw()}));
  $('modal').scrollTop=0;
 }
 function race(){
  const schedule=scheduleFor(state),youth=junior(state);
  const item=nextEvent(state),last=state.results.at(-1),active=state.active?.series;
  if(last){
   const prev=schedule[last.index];
   root.append(tag('p',label(prev.model)+' · '+circuit(prev.course).city+'　 /　'+(last.place?last.place+' место　 +'+last.xp+' XP　 +'+last.prize+' кр.':'Дисквалификация'),last.place?'earned':'blocked'));
   if(last.runs?.length)root.append(action('lastLaps','Круги этапа',()=>openCareerHistory(state,
    state.results.filter(r=>r.runs?.length).map(r=>({index:r.index,title:schedule[r.index].date+' · '+label(schedule[r.index].model)})),last.index)));
   if(last.inspection)root.append(action('lastCheck','Итоговый Техком',()=>ui.verifyFinish(last.inspection)));
   if(last.podium)root.append(action('lastPodium','Подиум этапа',()=>ui.podium(last.podium)));
  }
  if(!item){
   root.append(tag('h3','Сезон завершён'),tag('p','Побед — '+state.results.filter(r=>r.place===1).length+
    '. «Вираж» · '+meetingsFor(state).map(e=>titles[e]+' — '+teamTable(state,e).find(t=>t.name===teams[0]).rank+' место').join(', ')+
    '. Новый сезон сохраняет опыт, бюджет и все приобретённые детали.'));
   const next=action('seasonAgain','Новый сезон',()=>{
    if(next.dataset.confirm){nextSeason(state);past=false;entry='prod24';omit=defaultOmission(state,entry);event=youth?state.category:'april';message='';save();draw()}
    else {next.dataset.confirm='1';next.textContent='Подтвердить новый сезон'}
   },'hot');
   root.append(next);return;
  }
  const {model,course,event:meet,date,minutes}=item;
  const venue=circuit(course),car=careerCar(state,model);
  const card=tag('div','','eventCard'),intro=tag('div');
  intro.append(tag('small',(state.results.length+1)+' / '+schedule.length+'　·　'+titles[meet]+'　·　'+date),
   tag('h3',label(model)),tag('div',venue.city+' · '+venue.name+' · '+String(venue.length).replace('.',',')+' м'));
  card.append(intro,map(venue));root.append(card);
  const inputs=tag('div','','seasonFields');
  if(!state.results.length&&!active){
   const name=tag('label','Пилот'),input=tag('input');
   input.id='seasonDriver';input.type='text';input.maxLength=16;input.placeholder='Твой ник';input.value=state.name;
   input.oninput=()=>{state.name=nickname(input.value);save()};
   name.append(input);inputs.append(name);
  }
  if(!active){
   inputs.append(field('Длительность','seasonLength',[[true,'Быстро · 15 с'],[false,'Полностью · '+minutes+' мин']],state.short,v=>{
    state.short=v==='true';save();draw();
   }),field('Квалификация','seasonLane',Array.from({length:8},(_,i)=>[i+1,'Дорожка '+(i+1)]),state.lane,v=>{
    state.lane=+v;save();
   }));
   if(!youth&&meet!=='club'&&!state.entries[meet])inputs.append(field('За команду','seasonEntry',
    teamClasses.map(id=>[id,label(id)]),entry,v=>{entry=v;draw()}));
   if(model==='prod32')inputs.append(field('Резина','seasonTyres',[['black','Чёрная'],['colour','Цветная']],state.tyres,v=>{
    state.tyres=v;save();draw();
   }));
   root.append(inputs);
   if(youth&&!state.entries[meet]){
    const {classes:youthClasses}=youthSeries[meet];
    const picks=tag('div','','seasonFields nominations');
    const changed=()=>{state.draft={entry,omit};save();draw()};
    picks.append(field('Мой класс за «Вираж»','seasonEntry',youthClasses.map(id=>[id,label(id)]),entry,v=>{
     if(omit===v)omit=entry;
     entry=v;changed();
    }),field('Без заявки команды','seasonOmit',youthClasses.filter(m=>m!==entry).map(id=>[id,label(id)]),omit,v=>{
     omit=v;changed();
    }));
    root.append(picks);
   }
  }
  const times=state.short?'30 с + 15 с на дорожке':'1 мин + '+minutes+' мин на дорожке';
  const phase=active?stageName(active.phase,0,1)+(active.phase==='qual'?'':' · '+(active.round+1)+'/8'):
   youth?Math.ceil(item.count/8)+' группы финала':model.startsWith('prod')?'Финал двух групп':'Два полуфинала и финал';
  const count=item.count??16;
  const unit={one:'пилот',few:'пилота',many:'пилотов'}[new Intl.PluralRules('ru').select(count)];
  root.append(tag('p',count+' '+unit+' · '+times+' · '+phase));
  if(meet!=='club'){
   const role=appointment(state,meet,model);
   const name=role===null?'Личный зачёт':role===0?'Ты выступаешь за «Вираж»':'За «Вираж» выступает '+careerNames(state,model)[role];
   root.append(tag('p',state.entries[meet]?name:youth?
    'Личный зачёт во всех пяти классах. За команду едут четыре пилота, каждый в одном классе. Заявка закрепляется при старте.':
    'Выбери один командный класс до старта. Лично ты едешь во всех пяти классах.','crewLine'));
  }
  const parts=tag('div','','raceSetup');
  parts.append(tag('b',car.kit.frame+' · '+car.kit.name),tag('span','Передача '+gearLabel(car.setup)+
   ' · '+car.weight.toFixed(1).replace('.',',')+' г · Клиренс '+String(car.setup.clearance).replace('.',',')+' мм'));
  root.append(parts);
  if(car.kit.issues.length)root.append(tag('p',car.kit.issues.join(' '),'blocked'));
  const controls=tag('div','','buttons');
  if(!active)controls.append(action('seasonTune','Рабочее место',()=>{
   ui.workshop(car,venue,key=>lockFor(state,key),setup=>{
    if(setup){state.setups[model]=setup;save()}
    draw();ui.show();
   });
  }));
  else{
   const retire=action('seasonRetire','Начать этап заново',()=>{
    if(!retire.dataset.confirm){retire.dataset.confirm='yes';retire.textContent='Сбросить этот этап?';return}
    state.active=null;message='Этап сброшен. Заявка команды сохранена.';save();draw();
   });
   controls.append(retire);
  }
  let second;
  if(!active&&!car.kit.issues.length){
   const check=action('seasonBodies','Техком · запасной кузов',()=>{
    ui.technical(null,car,ui.paint(model),1,second,card=>{
     second=card;check.textContent=card?'Техком · два кузова':'Техком · запасной кузов';
    });
   });
   controls.append(check);
  }
  const go=action('seasonGo',active?'Продолжить':'На квалификацию',()=>{
   if(!active&&meet!=='club')event=meet;
   const packet=active?resumeCareer(state):startCareer(state,entry,omit);
   if(!active){
    packet.series.config.paint=ui.paint(model);
    packet.series.config.outfit=ui.outfit();
    if(!sealBodies(packet.series,car,second))throw Error('Техком · повторите заявку кузова');
    checkpointCareer(state,packet.series,packet.banks);
   }
   if(!save()){draw();return}
   message='';ui.start(packet);
  },'hot');
  if(active?.eliminated?.includes(0)){
   go.textContent='Смотреть финал';
   controls.append(action('seasonAuto','Рассчитать финал',async()=>{
    root.replaceChildren();
    const status=tag('h3'),bar=tag('progress'),stop=action('seasonStop','Отменить',draw);
    bar.max=8;root.append(status,bar,stop);
    note.textContent='Пилоты проходят оставшиеся заезды без показа на трассе.';
    let stamp=0;
    const final=await finishFinal(state,venue,async(n,part)=>{
     if(performance.now()-stamp>60){
      stamp=performance.now();bar.value=n+part;
      status.textContent='Финал · '+(n+1)+' / 8';
      await new Promise(resolve=>setTimeout(resolve,1));
     }
     return $('modal').open&&stop.isConnected;
    });
    if(!final||!stop.isConnected)return;
    const result=checkpointCareer(state,final,[]);
    if(result)ui.conclude(final);
    message=result?'Финал завершён.':'Зачётных кругов нет. Повтори этап.';
    save();draw();
   }));
  }
  go.disabled=!!car.kit.issues.length&&!active;
  controls.append(go);root.append(controls);
 }
 function calendar(){
  const view=past&&state.previous?state.previous:state;
  const list=scheduleFor(view),events=[];
  const controls=tag('div','','calendarTools');
  if(state.previous){
   controls.append(field('Календарь','seasonArchive',
    [[state.season,'Сезон '+state.season],[state.previous.season,'Сезон '+state.previous.season+' · архив']],
    view.season,v=>{past=+v!==state.season;draw();$('seasonArchive').focus()}));
  }else controls.append(tag('h3','Сезон '+view.season));
  if(view.results.length)controls.append(action('seasonExport','Протокол сезона · CSV',()=>{
   saveCSV(careerProtocol(view),(junior(view)?'Slotcar-'+view.category.toUpperCase()+'-':'Slotcar-Season-')+view.season+'.csv');
  }));
  const totals=tag('div','','seasonTotals');
  const sum=key=>view.results.reduce((n,r)=>n+(r[key]??0),0);
  for(const [text,value] of [['Завершено',view.results.length+' из '+list.length],
   ['Победы',view.results.filter(r=>r.place===1).length],['Опыт','+'+sum('xp')+' XP'],['Призовые',sum('prize')+' кр.']]){
   const item=tag('div');item.append(tag('small',text),tag('b',value));totals.append(item);
  }
  const time=t=>t==null?'—':journalTime(Math.round(t*1000));
  const t=table(['Дата','Трасса','Класс','Место','Квалиф., с','Гонка, с','Круги']);
  t.id='seasonCalendar';
  const live=view.active?.series;
  let legacy=false;
  list.forEach(({date,course,model},i)=>{
   const r=view.results[i],current=i===view.results.length;
   const history=r?.runs??(current&&live?personalRuns(live):null);
   const detail=!!history?.length;
   const timing=detail?eventTimes(history):null;
   const venue=circuit(course);
   const location=course==='ufa'?'Уфа · СЮТ':course==='umelets'?'Умелец':course==='anaconda'?'Анаконда':venue.city;
   row(t,[date,location,label(model),r?r.place||'ДСК':current?(live?'Идёт':'Старт'):'—',
    time(timing?.qualifying),time(timing?.racing),timing?.laps??r?.laps??'—'],current);
   const cells=t.rows[i+1].cells;
   if(timing?.racing!=null)cells[5].className='raceBest';
   cells[1].title=venue.city+' · '+venue.name;
   if(r?.inspection)cells[2].append(action('seasonCheck'+i,'Техком',()=>ui.verifyFinish(r.inspection)));
   if(r?.podium){
    const podium=action('seasonPodium'+i,String(r.place||'ДСК'),()=>ui.podium(r.podium),'seasonPlace');
    podium.title='Подиум этапа';podium.setAttribute('aria-label',date+' · '+label(model)+' · '+podium.textContent+' · Подиум');
    cells[3].replaceChildren(podium);
   }
   if(detail){
    events.push({index:i,title:date+' · '+label(model)});
    const laps=action('seasonLaps'+i,String(timing.laps),()=>openCareerHistory(view,events,i),'seasonLaps');
    laps.title='Открыть журнал кругов';
    laps.setAttribute('aria-label',date+' · '+label(model)+' · Круги · '+timing.laps);
    cells[6].replaceChildren(laps);
   }else if(r){
    // Versions before 0.110 saved one best lap across every phase.
    cells[4].colSpan=2;cells[4].textContent=time(r.best)+' за этап';cells[5].remove();
    legacy=true;
   }
  });
  const scroller=tag('div','','seasonTable');scroller.append(t);
  root.append(controls,totals);
  if(events.length)root.append(tag('p','Время лучшего круга указано в секундах. Нажмите на место для просмотра подиума, на круги — для журнала.','calendarNote'));
  root.append(scroller);
  if(legacy)root.append(tag('p','Для старых этапов сохранено только общее лучшее время.','calendarNote'));
  if(past)root.append(tag('p','Архив прошлого сезона. Баланс и уровень вверху относятся к текущей карьере.','calendarNote'));
  else if(live)root.append(tag('p','В текущем этапе показаны завершённые заезды.','calendarNote'));
  root.append(tag('p',junior(state)?'Санкт-Петербург · 2–5 апреля 2026 года. По 8 дорожек в каждом классе.':'Петербург · расписание 2026 года. Четыре клубных этапа добавлены для игры.','calendarNote'));
  for(const a of state.archives)if(!past||a.season===view.season)root.append(tag('p','Сезон '+a.season+' · Побед '+a.wins+' · Места команды '+a.teamPlaces.join(' / '),'calendarNote'));
 }
 function standings(){
  const youth=junior(state);
  if(!youth)root.append(field('Соревнования','seasonMeet',meetingsFor(state).map(k=>[k,titles[k]]),event,v=>{event=v;draw()}));
  const rows=teamTable(state,event);
  const labels=rows[0].cells.map(c=>label(c.model).replace('Production-','Pr-'));
  const t=table(['Место','Команда',...labels,...(youth?['Σ мест']:[]),'Очки']);
  for(const trow of rows)row(t,[trow.total?trow.rank:'—',trow.name,...trow.cells.map(c=>c.id===null&&state.entries[event]?'×':c.pts||'—'),
   ...(youth?[trow.sum||'—']:[]),trow.total],trow.name===teams[0]);
  root.append(t,tag('h3','Вираж · состав'));
  if(!state.entries[event])root.append(tag('p','В начале соревнования ты выберешь свой командный класс. Остальные три места займут напарники.'));
  else{
   const team=table(['Класс','Пилот','Место',...(youth?['Среди заявленных']:[]),'Очки']);
   for(const c of rows.find(t=>t.name===teams[0]).cells){
    const name=c.id===null?'Без заявки':careerNames(state,c.model)[c.id];
    row(team,[label(c.model),name,c.place||'—',...(youth?[c.scoringPlace||'—']:[]),c.pts||'—'],c.id===0);
   }
   root.append(team);
  }
  root.append(tag('p',youth?
   '× — без заявки. Очки зависят от места среди заявленных за команду. При равенстве очков выше команда с меньшей суммой личных мест (Σ мест).':
   'При равенстве очков выше команда с меньшей суммой мест. Production-32 идёт только в личный зачёт.'));
 }
 function shop(){
  root.append(tag('p','За этап с зачётным кругом ты получишь опыт и кредиты. Чем выше место, тем больше награда. Покупки действуют во всех классах выбранной серии.'));
  for(const item of upgrades){
   const box=tag('div','','pack'),info=tag('div');
   const owned=state.parts.includes(item.id),locked=rankOf(state)<item.rank;
   info.append(tag('b',item.name),tag('span',item.hint));
   const b=action('buy-'+item.id,owned?'Куплено':locked?'С уровня «'+ranks[item.rank][0]+'»':item.cost+' кр.',()=>{
    if(!purchase(state,item.id))return;
    message='Куплено · '+item.name;save();draw();
   });
   b.disabled=owned||locked||state.balance<item.cost;
   box.append(info,b);root.append(box);
  }
 }
 for(const b of $('careerSeries').children)b.onclick=()=>{
  if(state&&b.dataset.series===(state.category??'adult'))return;
  if(selectSeries(b.dataset.series))draw();
 };
 for(const b of $('seasonNav').children)b.onclick=()=>{tab=b.dataset.season;message='';draw()};
 return {
  open(){
   if(!state){
    let category='adult';
    try{const saved=localStorage.getItem(selected);if(youthEvent(saved))category=saved}catch{}
    if(!selectSeries(category)){ui.show();return}
   }
   past=false;tab='race';draw();ui.show();
  },
  checkpoint(series,banks){
   const result=checkpointCareer(state,series,banks);
   if(result)ui.conclude(series);
   if(series.done)message=result?'':'Проедь хотя бы один полный круг после квалификации. Этап можно повторить.';
   return save();
  }
 };
}

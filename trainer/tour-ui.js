import {jobName,willTransfer,serviceMs} from './pit-service.js';
import {dt} from './simulation.js';
import {childEntry} from './post-race.js';
import {custodyPanel} from './call-ui.js';
import {callPlan} from './custody.js';
import {postMap} from './post-map.js';
import {cupPodium} from './podium.js';
import {stopLabel} from './marshal.js';
import {partsMode,partsPicker} from './parts-controls.js';
import {partsRival} from './rival-parts.js';
import {motorTrials} from './motor-trials.js';
import {tourJournal} from './lap-journal.js';
import {pilotTimes,openCupHistory,openJournal} from './lap-journal-ui.js';
import {saveCSV} from './results.js';
import {equipmentLine} from './opponents.js';
import {tear,mountLabel} from './body-entry.js';
import {assessment} from './damage.js';
import {classes} from './classes.js';
import {slots,sequence,stripeColor} from './lanes.js';
import {venues} from './track.js';
import {maintenanceDue,operations} from './mechanics.js';
import {entryNumber,qualifyingRuns,ruTable,isProduction,maxField,validField,placesRU,stagesRU} from './ru-race.js';
import {packBytes,unpackBytes,groupName,finalRows,freeLanes,pickLane,service,widthOf,stageName,assignedLane,protocol,saveSurface,readSurface} from './competition.js';

const $=id=>document.getElementById(id);
const set=(id,t)=>$(id).textContent=t;
const fmt=n=>(Math.round(n*1000)/1000).toFixed(3).replace('.',',');
const key='club-cup-v1';
export function saveCup(series,banks,storage=localStorage){
 try{
  // Keep config.course readable for the track library's deletion guard.
  const snapshot={series,roads:series.done?[]:banks.map(saveSurface)};
  const history=JSON.stringify(series.pilots);
  if(history.length>300000){
   const bytes=new TextEncoder().encode(history);
   snapshot.series={...series,pilots:{size:bytes.length,data:packBytes(bytes)}};
  }
  storage.setItem(key,JSON.stringify(snapshot));
  return true;
 }catch{return false}
}
export function loadCup(storage=localStorage){
 try{
  const {series,roads}=JSON.parse(storage.getItem(key));
  if(!Array.isArray(series.pilots)){
   const {size,data}=series.pilots;
   if(!Number.isInteger(size)||size<=0||size>32*1024*1024)return;
   series.pilots=JSON.parse(new TextDecoder().decode(unpackBytes(data,size)));
  }
  const {course,count}=series.config;
  const n=slots(venues.find(v=>v.id===course));
  if(widthOf(series)!==n||!Number.isInteger(series.config.lane)||series.config.lane<1||series.config.lane>n)return;
  if(!classes.some(c=>c.id===series.config.model)||!venues.some(v=>v.id===course)||!validField(n,series.config.russian,count)||series.pilots.length!==count||(!series.done&&series.groups.length!==roads.length))return;
  return {series,banks:roads.map(readSurface)};
 }catch{return null}
}
function exportCSV(series){
 saveCSV(protocol(series),'Slotcar-'+series.config.course+'-'+series.config.model+'.csv');
}
export function raceLabel(heat,watch=heat.player){
 if(heat.stoppage)return stopLabel(heat.stoppage);
 const player=heat.spectator?watch:heat.player;
 const focus=heat.spectator?player.pilotId:heat.focus;
 const pit=player.pitTime-player.clock;
 if(pit>1e-8&&!heat.countdown&&!heat.results){
  const visit=player.pitLog?.at(-1);
  const action=visit?jobName(visit.job,heat.qual,player.car.id):operations[player.servicing]?.title??'Сервис';
  const end=willTransfer(heat,player)?' · Перенос на следующую дорожку':
   visit?visit.bench||visit.continued?' · За датчиками':' · На месте':'';
  return action+' · '+Math.ceil(pit-1e-8)+' с'+end;
 }
 const left=heat.remaining;
 const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
 const rows=heat.rows(),rank=rows.findIndex(r=>r.id===focus)+1;
 const best=heat.qual?rows[rank-1]?.best:null;
 const round=heat.qual||heat.trial?'':' '+(heat.round+1)+'/'+widthOf(heat.series);
 return (heat.spectator?'Наблюдение · '+heat.series.pilots[focus].name+'　':'')+heat.title+round+'　·　'+(heat.countdown?'Старт через '+heat.countdown:
  (heat.results?'Итоги':time)+'　·　'+rank+' из '+heat.carsCount+(best!=null?'　·　Лучший '+fmt(best)+' с':''))+'　·　Esc';
}
function route(first,size){
 const rotation=sequence(size);
 const bar=$('tourRoute');bar.replaceChildren();
 if(!first)return;
 for(let j=0;j<size;j++){
  const n=rotation[(rotation.indexOf(first)+j)%size],chip=document.createElement('b');
  chip.textContent=n;chip.style.borderColor=stripeColor(n,size);bar.append(chip);
 }
}
export function cupMenu(heat,options){
 const {show,leave,start,proceed,back,description,saved}=options;
 const series=heat?.series;
 const n=series?widthOf(series):options.lanes;
 const result=!!heat?.results;
 const number=$('tourNumber');
 $('chooseEntry').hidden=!!heat;
 $('tourEntry').hidden=!series?.config.russian;
 let second;
 function nomination(card){
  second=card;
  set('checkEntry',heat?'Техком · № '+heat.player.entry:second?'Техком · два кузова':'Техком · проверка модели');
 }
 nomination();
 $('postToggle').setAttribute('aria-expanded','false');
 custodyPanel(heat);
 $('practiceEnd').hidden=!heat?.practice||!!heat.results;
 $('practiceEnd').onclick=options.finishPractice??null;
 $('lanePick').hidden=true;$('tourGo').disabled=false;
 $('tourConfig').hidden=!!heat;$('tourStandings').hidden=!heat;
 $('tourGo').hidden=!!series?.done;
 set('tourStatus','');set('tourInfo',description);
 $('tourExit').hidden=!!heat&&!series.config.career;
 set('tourExit',series?.config.career?'В карьеру':'Назад');
 $('tourExit').onclick=heat?leave:back;
 $('tourCSV').hidden=true;
 const previous=heat?null:loadCup();
 const report=(series??previous?.series)?.inspection;
 $('tourReport').hidden=!report;
 set('tourReport',heat?'Итоговый Техком':'Прошлый Техком');
 $('tourReport').onclick=report?()=>options.verifyFinish(report):null;
 const podium=cupPodium(series??previous?.series);
 $('tourPodium').hidden=!podium;
 $('tourPodium').textContent=heat?'Подиум':'Последний подиум';
 $('tourPodium').onclick=()=>options.podium(podium);
 if(!heat){
  const resume=previous&&!previous.series.done;
  set('tourLabel','КЛУБНЫЙ КУБОК');set('tourTitle','Соревнования');
  const hasRuns=!!previous?.series.pilots[0].history.length;
  $('tourSaved').hidden=!resume&&!hasRuns;
  $('tourResume').hidden=!resume;$('tourHistory').hidden=!hasRuns;
  $('tourResume').onclick=resume?()=>start(previous):null;
  $('tourHistory').onclick=hasRuns?()=>openCupHistory(previous.series):null;
  if(resume||hasRuns){
   const {config,round,phase}=previous.series;
   const lane=assignedLane(previous.series,0);
   const venue=venues.find(v=>v.id===config.course);
   const name=config.course==='ufa'?'Уфа · СЮТ':config.course==='umelets'?'Уфа · Умелец':
    venue.plan?venue.name:venue.city;
   const attempts=phase==='qual'?qualifyingRuns(config):widthOf(previous.series);
   const step=stageName(phase,0,1)+(attempts>1?' '+(round+1)+'/'+attempts:'');
   set('tourSavedLabel',resume?'Сохранённый кубок · '+step:'Последний кубок');
   set('tourSavedInfo',name+' · '+classes.find(c=>c.id===config.model).name);
   set('tourResume',lane?'Продолжить · дор. '+lane:'Наблюдать');
  }
  if(hasRuns){
   $('tourCSV').hidden=false;$('tourCSV').onclick=()=>exportCSV(previous.series);
  }
  const size=$('tourCount'),timer=$('tourTime'),cut=$('tourCut');
  const model=options.profile.id,prod=isProduction(model);
  if(timer.options.length===7)for(let minutes=6;minutes<=20;minutes++)
   timer.add(new Option(minutes+' минут',60*minutes));
  const counts=()=>{
   const ru=$('tourFormat').value==='ru';
   const keep=size.dataset.width===String(n)&&validField(n,ru,+size.value)?+size.value:n;
   const values=ru?Array.from({length:maxField-1},(_,i)=>i+2):[n,n*2];
   const ending=new Intl.PluralRules('ru');
   const word={one:'пилот',few:'пилота',many:'пилотов'};
   size.replaceChildren(...values.map(k=>new Option(k+' '+word[ending.select(k)],k)));
   size.dataset.width=n;size.value=String(keep);
  };
  const children=new Set();
  const toggle=$('childToggle'),roster=$('childRoster');
  function expand(open){
   roster.hidden=!open;
   toggle.setAttribute('aria-expanded',String(open));
   toggle.textContent='Детский зачёт · '+(children.size?'заявлено '+children.size:'без заявок')+(open?'　−':'　+');
  }
  toggle.onclick=()=>expand(roster.hidden);
  expand(false);
  function drawChildren(){
   const count=+size.value;
   for(const i of children)if(i>count)children.delete(i);
   expand(!roster.hidden);
   $('childNumbers').replaceChildren(...Array.from({length:count},(_,i)=>{
    const entry=i+1,b=document.createElement('button');
    b.type='button';b.textContent='№ '+entry;
    if(entry===+number.value){b.className='own';b.textContent='Вы · '+entry;b.title='Ваш номер';b.setAttribute('aria-label','Ваш номер '+entry)}
    b.setAttribute('aria-pressed',children.has(entry));
    b.onclick=()=>{
     if(!children.delete(entry))children.add(entry);
     b.setAttribute('aria-pressed',children.has(entry));
     expand(true);
    };
    return b;
   }));
  }
  number.onchange=()=>{nomination();drawChildren()};
  const picker=partsPicker('tourParts',options.profile,()=>rules());
  const rules=()=>{
   const count=+size.value,large=count===2*n;
   const ru=$('tourFormat').value==='ru';
   $('tourEntry').hidden=!ru;
   if(ru&&number.options.length!==count){
    const selected=+number.value;
    number.replaceChildren(...Array.from({length:count},(_,i)=>new Option('№ '+(i+1),i+1)));
    number.value=String(selected&&selected<=count?selected:1);
   }
   if(second&&(!ru||second.entry!==+number.value))nomination();
   $('childField').hidden=!ru||model!=='prod32';
   if(!$('childField').hidden)drawChildren();
   $('tourJudge').hidden=!ru;
   $('tourBracket').hidden=!ru||prod||count<=2*n;
   if(count<=2*n)cut.value='full';
   const attempts=qualifyingRuns({russian:ru,model});
   $('tourQual').querySelector('[value="60"]').textContent=attempts>1?'2 × 1 минута':'1 минута';
   $('tourQual').disabled=ru;
   for(const option of timer.options)option.disabled=ru&&+option.value<60;
   if(ru){
    $('tourQual').value='60';
    if(+timer.value<60)timer.value='60';
   }
   const stages=stagesRU({model,count,laneCount:n,cut:cut.value});
   const time=attempts*+$('tourQual').value+(ru?stages.length:large?2:1)*n*+timer.value;
   set('tourLabel',ru?'РОССИЙСКИЕ ПРАВИЛА · АДАПТАЦИЯ':'КЛУБНЫЙ КУБОК');
   const custom=$('tourCars').value==='parts';
   picker(custom,ru);
   const preview=$('tourPartsGrid');
   preview.hidden=!custom;
   if(custom){
    const {parts}=partsMode('parts','tourParts');
    preview.replaceChildren(...Array.from({length:count-1},(_,i)=>{
     const {changes}=partsRival(options.profile,i,parts,ru);
     const line=document.createElement('div');
     line.textContent='Соперник '+(i+1)+' · '+(changes.join(' · ')||'Как у меня');
     return line;
    }));
   }
   const plan=$('tourMotorPlan');
   plan.hidden=$('tourCars').value!=='trials';
   if(!plan.hidden){
    const choices=motorTrials(options.profile,ru);
    const used=choices.slice(0,count-1);
    plan.textContent=used.length?
     'Шасси, передача и шины как у тебя. Вариантов двигателя в группе — '+used.length+
     (used.length<count-1?' с повторами. ':'. ')+used.slice(0,3).map(t=>t.name).join(' / ')+(used.length>3?' и другие.':'.'):
     'Для этой сборки нет подходящих замен двигателя. Соперники поедут на копиях твоей машины.';
   }
   $('tourGo').disabled=ru&&options.profile.kit.issues.length>0;
   set('tourStatus',$('tourGo').disabled?'Техком · '+options.profile.kit.issues.join(' ')+' Исправьте на рабочем месте или выберите клубный формат.':'');
   if(ru){
    const bracket=stages.map(phase=>stageName(phase,0,1)).join(' → ');
    const groups=Math.ceil(count/n),partial=count%n;
    const field=groups>1?'Групп — '+groups+(partial?', в первой — '+partial:'')+'. ':'';
    set('tourRules',(attempts>1?'Две попытки по минуте на одной дорожке. В зачёт идёт лучший круг из обеих. ':'Квалификация по лучшему кругу. ')+
     (prod?'Финал Production с общим зачётом. ':bracket+'. ')+field+'До финиша — '+time/60+' мин езды.'+
     (model.startsWith('junior')?' На первенстве России 2026 года в Санкт-Петербурге в юниорских ES ехали по 5 мин на дорожке.':''));
    return;
   }
   set('tourRules','Лучший круг определяет стартовую дорожку. '+(large?
    'В финал А проходят по '+Math.floor(n/2)+' из каждого полуфинала'+(n%2?' и лучший из оставшихся по дистанции':'')+'. Остальные едут в финале Б.':
    'После квалификации все пилоты выходят в финал.')+
    ' Смена после каждого заезда. Выигрывает пилот с наибольшей дистанцией в финале. Время на трассе — '+Math.floor(time/60)+' мин '+time%60+' с.');
  };
  for(const id of ['tourCount','tourTime','tourQual','tourCut','tourCars'])$(id).onchange=rules;
  $('tourFormat').onchange=()=>{counts();rules()};
  counts();rules();route(1,n);
  set('tourGo','На квалификацию');
  let confirmed=false;
  $('checkEntry').onclick=()=>options.technical(null,options.profile,options.paint,+number.value,second,nomination,{
   replace:!!previous,
   send:()=>{
    // Only the explicit replacement button in the cup menu may discard
    // an existing event, even after a second visit to the control desk.
    confirmed=false;
    $('tourGo').click();
   }
  });
  $('tourGo').onclick=()=>{
   if(previous&&!confirmed){
    confirmed=true;set('tourStatus','Новый кубок заменит сохранённый. Можно сначала выгрузить протокол.');
    set('tourGo','Заменить и начать');return;
   }
   start(null,$('childField').hidden?undefined:[...children],second);
  };
 }else{
  $('checkEntry').onclick=()=>options.technical(heat,options.profile,options.paint,+number.value,second,nomination);
  const {groups,done}=series;
  const ru=!!series.config.russian;
  const combined=ru&&heat.grids.length>1;
  const clubFinal=!ru&&done&&heat.grids.length>1;
  const globalRows=clubFinal?finalRows(series):combined?ruTable(heat.grids.map((g,i)=>heat.rows(i))):heat.rows();
  const children=globalRows.filter(r=>childEntry(series.config,r.id));
  const eliminated=series.eliminated?.includes(0);
  const overallPlace=eliminated?series.pilots.length-series.eliminated.length+1+series.eliminated.indexOf(0):globalRows.findIndex(r=>!r.id)+1;
  const repeat=result&&heat.qual&&heat.round+1<heat.attempts;
  const finalRound=result&&heat.round===n-1;
  const cutoff=ru&&!heat.trial?placesRU(series,heat.phase):0;
  const distance=series.config.byDistance&&!heat.qual;
  const allPlaces=clubFinal||ru&&done&&series.eliminated?.length;
  const title=heat.title+(heat.qual||heat.trial?'':' · '+(heat.round+1)+' / '+n);
  set('tourLabel',done?'КУБОК ЗАВЕРШЁН':result?'ИТОГИ ЗАЕЗДА':'ПАУЗА');
  const render=group=>{
   $('tourRows').replaceChildren();
   postMap(heat,group<0?heat.active:group);
   const all=group===-2,youth=group===-3;
   set('tourTitle',youth?'Детский зачёт':all?'Итоги соревнований':group<0?stageName(heat.phase,0,1)+' · Общий зачёт':
    heat.grids.length>1?stageName(heat.phase,group,heat.grids.length)+' · '+(heat.round+1)+' / '+n:title);
   set('tourPrimary',heat.qual?'Лучший, с':'Круги');
   set('tourSecondary',heat.qual?'Круги':'Лучший, с');
   $('tourGap').hidden=!heat.qual;
   const childPlace=children.findIndex(r=>!r.id)+1;
   const summary=youth?(series.pilots[0].dsq&&childPlace?'Дисквалификация. См. итоговый Техком.':
    childPlace?'Ваше место в детском зачёте — '+childPlace+' из '+children.length+'.':'В детском зачёте участвуют только заявленные номера.'):
    all&&clubFinal?'Сначала идут пилоты финала А, затем финала Б. Внутри каждого финала решает дистанция.':
    series.inspection?'Итоговый Техком · Проверено моделей — '+report.records.length+(report.records.some(r=>r.dsq)?'. ДСК — дисквалификация.':'.'):all?'Места по этапам. Для каждого пилота показан его последний этап.':
    distance?'Сохранённый финал. Ранее начислено '+fmt(series.pilots[0].credit/1000)+' кр.':
    cutoff&&group===-1?'Дальше проходят первые '+cutoff+' по сумме кругов на всех дорожках.':
    heat.attempts>1?(heat.round?'Лучший круг и число полных кругов за обе попытки. При равенстве сравниваются следующие лучшие времена.':'Предварительные места по лучшему кругу первой попытки.'):
    heat.qual?'Места по лучшему кругу. При равенстве сравниваются следующие лучшие времена.':'';
   set('tourSummary',summary);$('tourSummary').hidden=!summary;
   const rows=youth?children:group<0?globalRows.slice():heat.rows(group);
   if(all&&!clubFinal)for(const id of series.eliminated){
    const p=series.pilots[id],last=p.history.at(-1);
    rows.push({id,name:p.name,lane:last.lane,...last.score});
   }
   rows.forEach((r,i)=>{
    const row=$('tourRows').insertRow();
    if(!r.id)row.classList.add('me');
    if(group===-1&&cutoff===i+1)row.classList.add('through');
    const best=r.best!=null?fmt(r.best):'—';
    const gap=heat.qual&&i&&r.best!=null?'+'+fmt((Math.round(r.best*1000)-Math.round(rows[0].best*1000))/1000):'—';
    const data=heat.qual?[best,r.laps,gap]:[fmt(r.laps+r.part),best];
    if(r.dsq)row.classList.add('disqualified');
    [r.dsq?'ДСК':i+1,r.name,r.lane,...data].forEach((t,k)=>{
     const cell=row.insertCell();cell.textContent=t;
     if(k===3)cell.className='score';
     if(k===1){
      cell.replaceChildren();
      pilotTimes(row,cell,r.name,()=>tourJournal(heat,r.id));
      if(ru){
       const tag=document.createElement('span');
       tag.className='entryTag';tag.textContent='№ '+entryNumber(series.config,r.id);
       cell.prepend(tag);
      }
      if(heat.sessions[r.id])cell.title=equipmentLine(heat.sessions[r.id].car);
      if(all||r.credit!=null){
       const note=document.createElement('small');
       const last=series.pilots[r.id].history.at(-1);
       note.textContent=all?stageName(last.phase,last.group,clubFinal?groups.length:1):
        fmt(r.raced/1000)+' + '+fmt(r.credit/1000);
       cell.append(note);
      }
     }
     if(k===2)cell.style.borderLeft='4px solid '+stripeColor(r.lane,n);
    });
   });
   for(const b of $('tourGroups').children)b.setAttribute('aria-pressed',+b.dataset.group===group);
   // Initial render happens while the results dialogue is still closed.
   requestAnimationFrame(()=>{
    const scroller=$('tourRows').closest('.tableScroll');
    const me=$('tourRows').querySelector('.me');
    scroller.scrollTop=0;
    if(me&&me.offsetTop+me.offsetHeight>scroller.clientHeight)
     scroller.scrollTop=me.offsetTop-scroller.clientHeight/2;
   });
  };
  $('tourGroups').replaceChildren();
  const tab=(index,label)=>{
   const b=document.createElement('button');b.textContent=label;b.dataset.group=index;
   b.onclick=()=>render(index);$('tourGroups').append(b);
  };
  if(allPlaces)tab(-2,'Все места');
  const separate=done&&children.length>0&&children.length<globalRows.length;
  if(combined||separate)tab(-1,'Общий зачёт');
  if(separate)tab(-3,'Детский зачёт');
  if(heat.grids.length>1){
   const order=heat.grids.map((g,i)=>i);
   if(ru)order.reverse();
   for(const j of order)tab(j,(order.length>4?'':'Группа ')+groupName(j)+(j===heat.active&&!heat.spectator?' · вы':''));
  }else if(allPlaces)tab(0,'Финал');
  render(allPlaces?-2:(combined||separate)&&result?-1:heat.active);
  const next=assignedLane(series,0);
  const nextGroup=groups.findIndex(g=>g.includes(0));
  const place=clubFinal?overallPlace:heat.rows().findIndex(r=>!r.id)+1;
  set('tourNext',done?'Ваше место в кубке — '+place+' из '+series.pilots.length+
   '. Победитель — '+heat.rows(0)[0].name+'.':result?
   'Далее — '+stageName(series.phase,nextGroup,groups.length)+' · Заезд '+(series.round+1)+' · Дорожка '+next+
   (finalRound||heat.qual?'. Счёт начинается с нуля.':series.pilots[0].pendingRepair?'. Ремонт продолжится после старта.':'. Незавершённый круг продолжится.') :
   'До конца заезда '+heat.remaining+' с. Пауза останавливает всех пилотов.');
  if(repeat)set('tourNext','Вторая попытка · Дорожка '+next+' · 1 минута. Старт с исходной позиции. Лучший круг сохранится.');
  if(heat.trial&&!heat.practice&&result)set('tourNext','Пробная минута завершена. Круги не учитываются. Старт на дорожке '+next+'.');
  if(ru&&done)set('tourNext',(series.pilots[0].dsq?'Ваша модель дисквалифицирована.':'Общий зачёт — '+overallPlace+' из '+series.pilots.length+'.')+
   (globalRows[0].dsq?' Нет зачётных результатов.':' Победитель Кубка — '+globalRows[0].name+'.'));
  else if(eliminated)set('tourNext','Ваше место — '+overallPlace+'. Дальше можно наблюдать за пилотом '+series.pilots[groups[0][0]].name+'.');
  if(series.config.career&&eliminated&&!done&&result)
   set('tourNext','Ваше место — '+overallPlace+'. Можно смотреть финал или выбрать «В карьеру» и рассчитать оставшиеся заезды.');
  const choices=result?freeLanes(series):[];
  if(choices.length){
   $('lanePick').hidden=false;
   const selector=$('finalLane');
   selector.replaceChildren(...choices.map(n=>new Option('Дорожка '+n,n,false,n===next)));
   selector.onchange=()=>{if(pickLane(series,+selector.value))options.service()};
  }
  const p=series.pilots[0],car=heat.player;
  $('tourWear').onclick=()=>{
   const book=tourJournal(heat,heat.focus);
   book.selected=book.entries.length-1;
   openJournal(book,true);
  };
  set('tourCondition',result&&p.pit?'Ремонт и замена шин · Выезд через 3 с после старта':
   (result?'Финиш · ':'')+assessment(car.damage)+' · '+fmt(car.tyres.clearance)+' мм · ≈ '+Math.round(car.motorTemp)+' °C');
  const torn=tear(car.damage);
  if(torn)$('tourCondition').textContent+=' · Надрывы у булавок · '+mountLabel(car.damage);
  const gap=series.handover?.at(-1)?.newPair?.[0];
  if(ru&&result&&gap!=null&&!heat.spectator)set('tourCondition',
   'Повторный Техком · '+fmt(gap)+' мм. Новый комплект перед серией · '+fmt(car.tyres.initial)+' мм.');
  const due=maintenanceDue(car.mechanics,car.car);
  $('raceService').textContent=due?'Привод !':'Привод';
  $('raceService').title=due?'Требует внимания · '+operations[due].title:'Осмотр и обслуживание привода';
  $('raceService').onclick=options.diagnose;
  set('tourRepair',ru&&heat.qual?'Ремонт без шин · 3 с':'Ремонт и шины · 3 с');
  $('tourRepair').hidden=!result||done||p.pit;
  $('tourRepair').title='Ремонт и замена шин за 3 секунды следующего заезда';
  $('tourRepair').onclick=()=>{service(p);options.service()};
  if(ru){
   $('tourRepair').hidden=true;
   set('raceService',due||torn?'Ремонт и привод !':'Ремонт и привод');
   if(torn)$('raceService').title='Надрыв у булавки. Откройте «На столе» для ремонта или замены кузова.';
  }else $('tourRepair').disabled=false;
  route(done||repeat||!result&&heat.qual?0:next,n);
  set('tourStatus',!saved?'Не удалось сохранить кубок. Продолжайте в этом окне.':
   done?'Итоги сохранены.':result?'Переход сохранён.':'При выходе текущий заезд начнётся заново.');
  set('tourGo',result?heat.qual||finalRound?'Начать этап':'На следующую дорожку':'Продолжить');
  if(ru&&result&&!done&&saved&&!p.pendingRepair&&!heat.trial&&!heat.qual&&heat.round<n-1)set('tourStatus','К следующему старту щётки и кузов поправлены. Ось и шины без замены.');
  if(ru&&!result&&!heat.trial&&!heat.spectator&&saved)set('tourStatus',car.servicing?
   'Модель снята. '+raceLabel(heat)+'.':
   'Ремонт доступен после старта. При выходе текущая дорожка начнётся заново.');
  if(ru&&result&&p.pendingRepair&&!heat.spectator)set('tourCondition',
   'Зачтены полные круги. '+jobName(p.pendingRepair.job,false,car.car.id)+' · Через '+fmt(serviceMs(p.pendingRepair.ticks*dt)/1000)+' с модель вернётся за датчики.');
  if(heat.stoppage){
   set('tourStatus',stopLabel(heat.stoppage)+'. Время и ремонт остановлены.');
   $('tourRepair').hidden=true;
  }
  if(repeat)set('tourGo','Вторая попытка');
  if(heat.trial&&!heat.practice&&result)set('tourGo','На старт');
  if(eliminated&&result)set('tourGo',series.phase==='final'?'Смотреть финал':'Смотреть дальше');
  if(heat.trial){
   set('tourTitle',heat.title);
   set('tourSummary','Вне зачёта · Время и круги не войдут в результат серии.');
   $('tourSummary').hidden=false;
   if(!result&&saved)set('tourStatus','При выходе выезд завершится и сохранится.');
  }
  if(heat.practice){
   set('tourNext',result?'Далее вызов группы на дорожку '+next+'. Пробная минута остаётся доступной.':
    'Можно завершить тренировку досрочно. До конца подготовки '+Math.floor(heat.remaining/60)+' мин '+heat.remaining%60+' с.');
  }
  if(result&&callPlan(series))set('tourGo',repeat?'К повторному вызову':'К вызову группы');
  $('tourGo').onclick=proceed;
  $('tourCSV').hidden=!series.pilots[0].history.length;
  $('tourCSV').onclick=()=>exportCSV(series);
 }
 show();
}

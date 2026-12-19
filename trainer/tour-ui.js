import {saveCSV} from './results.js';
import {equipmentLine} from './opponents.js';
import {assessment} from './damage.js';
import {classes} from './classes.js';
import {slots,sequence,stripeColor} from './lanes.js';
import {venues} from './track.js';
import {maintenanceDue,operations} from './mechanics.js';
import {ruTable,requestPit,canPit} from './ru-race.js';
import {freeLanes,pickLane,service,widthOf,stageName,assignedLane,protocol,saveSurface,readSurface} from './competition.js';

const $=id=>document.getElementById(id);
const set=(id,t)=>$(id).textContent=t;
const fmt=n=>n.toFixed(3).replace('.',',');
const key='club-cup-v1';
export function saveCup(series,banks){
 try{
  localStorage.setItem(key,JSON.stringify({series,roads:series.done?[]:banks.map(saveSurface)}));
  return true;
 }catch{return false}
}
export function loadCup(){
 try{
  const {series,roads}=JSON.parse(localStorage.getItem(key));
  const {course,count}=series.config;
  const n=slots(venues.find(v=>v.id===course));
  if(widthOf(series)!==n||!Number.isInteger(series.config.lane)||series.config.lane<1||series.config.lane>n)return;
  if(!classes.some(c=>c.id===series.config.model)||!venues.some(v=>v.id===course)||![n,n*2].includes(count)||series.pilots.length!==count)return;
  return {series,banks:roads.map(readSurface)};
 }catch{return null}
}
function exportCSV(series){
 saveCSV(protocol(series),'Slotcar-'+series.config.course+'-'+series.config.model+'.csv');
}
export function raceLabel(heat){
 const pit=heat.player.pitTime-heat.player.clock;
 if(pit>1e-8&&!heat.countdown)return (operations[heat.player.servicing]?.title??'Сервис')+' · До выезда '+Math.ceil(pit)+' с';
 const left=heat.remaining;
 const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
 const rank=heat.rows().findIndex(r=>r.id===heat.focus)+1;
 const round=heat.qual||heat.trial?'':' '+(heat.round+1)+'/'+widthOf(heat.series);
 return (heat.spectator?'Наблюдение · '+heat.series.pilots[heat.focus].name+'　':'')+heat.title+round+'　·　'+(heat.countdown?'Старт через '+heat.countdown:
  (heat.results?'Итоги':time)+'　·　'+rank+' из '+heat.carsCount)+'　·　Esc';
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
 $('tourTrial').hidden=true;
 $('lanePick').hidden=true;$('tourGo').disabled=false;
 $('tourConfig').hidden=!!heat;$('tourStandings').hidden=!heat;
 $('tourGo').hidden=!!series?.done;
 set('tourStatus','');set('tourInfo',description);
 set('tourExit',series?.config.career?'В карьеру':heat?'В тренировку':'Назад');
 $('tourExit').onclick=heat?leave:back;
 $('tourCSV').hidden=true;
 if(!heat){
  const previous=loadCup();
  const resume=previous&&!previous.series.done;
  set('tourLabel','КЛУБНЫЙ КУБОК');set('tourTitle','Соревнования');
  $('tourResume').hidden=!resume;
  if(resume){
   const {config,round,phase}=previous.series;
   set('tourResume','Продолжить · '+venues.find(v=>v.id===config.course).city+' · '+classes.find(c=>c.id===config.model).name+' · '+stageName(phase,0,1)+' '+(round+1));
   $('tourResume').onclick=()=>start(previous);
  }
  if(previous?.series.pilots[0].history.length){
   $('tourCSV').hidden=false;$('tourCSV').onclick=()=>exportCSV(previous.series);
  }
  const size=$('tourCount'),largeField=size.selectedIndex===1;
  const timer=$('tourTime');
  if(timer.options.length===7)for(let minutes=6;minutes<=20;minutes++)
   timer.add(new Option(minutes+' минут',60*minutes));
  size.replaceChildren(...[n,n*2].map(k=>new Option(k+(k===4?' пилота':' пилотов'),k)));
  size.selectedIndex=largeField?1:0;
  const rules=()=>{
   const large=+$('tourCount').value===2*n;
   const ru=$('tourFormat').value==='ru';
   const prod=options.profile.id.startsWith('prod');
   $('tourQual').disabled=ru;
   for(const option of $('tourTime').options)option.disabled=ru&&+option.value<60;
   if(ru){
    $('tourQual').value='60';
    if(+$('tourTime').value<60)$('tourTime').value='60';
   }
   const time=+$('tourQual').value+(large&&!(ru&&prod)?2*n:n)*+$('tourTime').value;
   set('tourLabel',ru?'РОССИЙСКИЕ ПРАВИЛА · АДАПТАЦИЯ':'КЛУБНЫЙ КУБОК');
   $('tourGo').disabled=ru&&options.profile.kit.issues.length>0;
   set('tourStatus',$('tourGo').disabled?'Техосмотр · '+options.profile.kit.issues.join(' ')+' Исправьте на рабочем месте или выберите клубный формат.':'');
   if(ru){
    set('tourRules','Квалификация по лучшему кругу. '+(prod?'Система Production. Сразу финал, общий зачёт всех групп.':
     large?'Два полуфинала. В финал выходят лучшие по общей дистанции. Мест в финале — '+n+'.':'После квалификации все пилоты выходят в финал.')+
     ' Смена после каждого заезда. Ремонт во время гонки. Чистое время — '+time/60+' мин.');
    return;
   }
   set('tourRules','Лучший круг определяет стартовую дорожку. '+(large?
    'В финал А проходят по '+Math.floor(n/2)+' из каждого полуфинала'+(n%2?' и лучший из оставшихся по дистанции':'')+'. Остальные едут в финале Б.':
    'После квалификации все пилоты выходят в финал.')+
    ' Смена после каждого заезда. Выигрывает пилот с наибольшей дистанцией в финале. Время на трассе — '+Math.floor(time/60)+' мин '+time%60+' с.');
  };
  for(const id of ['tourCount','tourTime','tourQual','tourFormat'])$(id).onchange=rules;
  rules();route(1,n);
  set('tourGo','На квалификацию');
  let confirmed=false;
  $('tourGo').onclick=()=>{
   if(previous&&!confirmed){
    confirmed=true;set('tourStatus','Новый кубок заменит сохранённый. Можно сначала выгрузить протокол.');
    set('tourGo','Заменить и начать');return;
   }
   start(null);
  };
 }else{
  const {groups,done}=series;
  const ru=!!series.config.russian;
  const combined=ru&&heat.grids.length>1;
  const globalRows=combined?ruTable(heat.grids.map((g,i)=>heat.rows(i))):heat.rows();
  const eliminated=series.eliminated?.includes(0);
  const overallPlace=eliminated?n+1+series.eliminated.indexOf(0):globalRows.findIndex(r=>!r.id)+1;
  const finalRound=result&&heat.round===n-1;
  set('tourLabel',done?'КУБОК ЗАВЕРШЁН':result?'ИТОГИ ЗАЕЗДА':'ПАУЗА');
  set('tourTitle',heat.title+(heat.qual||heat.trial?'':' · '+(heat.round+1)+' / '+n));
  const render=group=>{
   $('tourRows').replaceChildren();
   (group===-1?globalRows:heat.rows(group)).forEach((r,i)=>{
    const row=$('tourRows').insertRow();
    if(!r.id)row.className='me';
    [i+1,r.name,r.lane,fmt(r.laps+r.part),r.best?fmt(r.best):'—',r.offs,r.impacts].forEach((t,k)=>{
     const cell=row.insertCell();cell.textContent=t;
     if(k===1)cell.title=equipmentLine(heat.sessions[r.id].car);
     if(k===2)cell.style.borderLeft='4px solid '+stripeColor(r.lane,n);
    });
   });
   [...$('tourGroups').children].forEach((b,j)=>b.setAttribute('aria-pressed',(j===heat.grids.length?-1:j)===group));
   $('tourRows').parentNode.parentNode.scrollTop=0;
  };
  $('tourGroups').replaceChildren();
  if(heat.grids.length>1)heat.grids.forEach((g,j)=>{
   const b=document.createElement('button');b.textContent='Группа '+(j?'Б':'А')+(j===heat.active?' · вы':'');
   b.onclick=()=>render(j);$('tourGroups').append(b);
  });
  if(combined){
   const b=document.createElement('button');b.textContent='Общий зачёт';
   b.onclick=()=>render(-1);$('tourGroups').append(b);
  }
  render(combined&&result?-1:heat.active);
  const next=assignedLane(series,0);
  const nextGroup=groups.findIndex(g=>g.includes(0));
  const place=heat.rows().findIndex(r=>!r.id)+1;
  set('tourNext',done?'Ваше место в кубке — '+(place+n*heat.active)+' из '+series.pilots.length+
   '. Победитель — '+heat.rows(0)[0].name+'.':result?
   'Далее — '+stageName(series.phase,nextGroup,groups.length)+' · Заезд '+(series.round+1)+' · Дорожка '+next+
   (finalRound||heat.qual?'. Счёт начинается с нуля.':'. Незавершённый круг продолжится.') :
   'До конца заезда '+heat.remaining+' с. Пауза останавливает всех пилотов.');
  if(ru&&result&&!series.tried&&series.round===0&&!done&&!eliminated){
   $('tourTrial').hidden=false;
   $('tourTrial').onclick=options.warmup;
  }
  if(heat.trial&&result)set('tourNext','Пробная минута завершена. Круги не учитываются. Старт на дорожке '+next+'.');
  if(ru&&done)set('tourNext','Ваше место — '+overallPlace+' из '+series.pilots.length+'. Победитель — '+globalRows[0].name+'.');
  else if(eliminated)set('tourNext','Ваше место — '+overallPlace+'. Финал в режиме наблюдения за пилотом '+series.pilots[heat.focus||groups[0][0]].name+'.');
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
  set('tourCondition',result&&p.pit?'Ремонт и замена шин · Выезд через 3 с после старта':
   assessment(result&&!heat.spectator?p.damage:car.damage)+' · '+fmt(car.tyres.clearance)+' мм · ≈ '+Math.round(car.motorTemp)+' °C');
  const due=maintenanceDue(car.mechanics,car.car);
  $('raceService').textContent=due?'Привод !':'Привод';
  $('raceService').title=due?'Требует внимания · '+operations[due].title:'Осмотр и обслуживание привода';
  $('raceService').onclick=options.diagnose;
  set('tourRepair',ru&&heat.qual?'Ремонт без шин · 3 с':'Ремонт и шины · 3 с');
  $('tourRepair').hidden=!result||done||p.pit;
  $('tourRepair').title='Ремонт и замена шин за 3 секунды следующего заезда';
  $('tourRepair').onclick=()=>{service(p);options.service()};
  if(ru){
   $('tourRepair').hidden=result||heat.trial||heat.spectator||!!heat.countdown;
   $('tourRepair').disabled=!canPit(heat,car);
   $('tourRepair').title='Сервис занимает три секунды гоночного времени';
   $('tourRepair').onclick=()=>{if(requestPit(heat,car))proceed()};
  }else $('tourRepair').disabled=false;
  route(done||!result&&heat.qual?0:next,n);
  set('tourStatus',!saved?'Не удалось сохранить кубок. Продолжайте в этом окне.':
   done?'Итоги сохранены.':result?'Переход сохранён.':'При выходе текущий заезд начнётся заново.');
  set('tourGo',result?heat.qual||finalRound?'Начать этап':'На следующую дорожку':'Продолжить');
  if(ru&&result&&!done&&saved&&!heat.trial&&!heat.qual&&heat.round<n-1)set('tourStatus','Переход сохранён. Щётки и кузов поправлены, ось и шины без замены.');
  if(ru&&!result&&!heat.trial&&!heat.qual&&!heat.spectator&&saved)set('tourStatus','Повреждения и шины — 3 с. Для обслуживания мотора выбери «Привод». При выходе заезд начнётся заново.');
  if(heat.trial&&result)set('tourGo','На старт');
  if(eliminated&&result)set('tourGo','Смотреть финал');
  $('tourGo').onclick=proceed;
  $('tourCSV').hidden=!series.pilots[0].history.length;
  $('tourCSV').onclick=()=>exportCSV(series);
 }
 show();
}

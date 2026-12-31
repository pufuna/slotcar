import {gearWarning} from './wheel-ui.js';
import {mountLabel,shellName,tear} from './body-entry.js';
import {productionFrameClass} from './frame-family.js';
import {axialLabel} from './axial.js';
import {brushLabel,brushResistance} from './contacts.js';
import {gearLabel} from './gearing.js';
import {applicable,binding,contactResistance,maintenanceDue,meshEfficiency,operations,overhaul} from './mechanics.js';
import {canPit,requestPit,jobName,pitPlan,pitSeconds,serviceMs,afterGate,trackside,willTransfer} from './pit-service.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
const turns=n=>Math.round(n).toLocaleString('ru');
const part=(kind,text)=>{
 const el=document.createElement(kind);el.textContent=text;return el;
};
function restriction(heat,car){
 if(heat?.spectator)return 'Наблюдение за участником. Доступен только осмотр.';
 if(heat?.stoppage)return 'Судейский стоп. Работа продолжится после сигнала.';
 if(heat?.practice)return 'Во время подготовки доступен только осмотр.';
 if(heat?.trial)return 'Во время пробной минуты разрешён только осмотр.';
 if(heat?.results)return 'Заезд окончен. Работы с приводом доступны во время следующего заезда.';
 if(heat?.countdown)return 'Обслуживание доступно после старта.';
 if(car.out)return 'Дождись возвращения модели в паз.';
 if(car.clock+1e-8<car.pitTime)return 'Сервис уже идёт. Осталось '+fmt(serviceMs(car.pitTime-car.clock)/1000,3)+' с.';
 return '';
}
export function serviceMenu(car,heat,back,resume,serviced){
 const m=car.mechanics,profile=car.car,kit=profile.kit,blocked=restriction(heat,car);
 const jobs=$('driveJobs'),stats=$('driveStats'),notes=$('driveNotes');
 const gap=car.tyres.gearGap;
 const ru=!!heat?.series?.config.russian,choices=$('pitChoices'),order=$('pitOrder');
 let bench=ru&&!!car.servicing&&!trackside(car.servicing);
 $('drivePanel').querySelector('h2').textContent=ru?'Ремонт и привод':'Двигатель и передача';
 const display=confirm=>{
  choices.hidden=!ru||confirm;
  order.hidden=!confirm;
  $('serviceBodies').hidden=confirm||!ru||!car.shells;
  for(const el of [jobs,notes,$('driveLoss'),$('driveBack').parentElement])el.hidden=confirm;
 };
 function review(job,source){
  const {seconds,carry,part:progress,from}=pitPlan(heat,car,job);
  const reset=bench||carry>0,remaining=serviceMs(carry)/1000;
  display(true);
  $('pitKindLabel').textContent=(bench?'На столе':'У трассы')+' · '+seconds+' с';
  $('pitOperation').textContent=job==='swap'?shellName(car.shells.active)+' → '+shellName(3-car.shells.active).toLowerCase()+' кузов':
   jobName(job,heat.qual,profile.id);
  $('pitFrom').textContent=car.started?fmt(from,2)+' м от старта':'До старта круга';
  $('pitTo').textContent=reset?'За датчиками · '+Math.round(afterGate*100)+' см':'На то же место';
  $('pitPlan').textContent=carry>0?
   'До смены дорожки — '+fmt(seconds-remaining,3)+' с. На следующей дорожке останется '+fmt(remaining,3)+' с работы. В перерыве таймер остановится.':
   'После подтверждения гонка продолжится. Время ремонта входит во время круга.';
  $('pitEffect').textContent=reset?
   'Зачтутся полные круги. Потеря дистанции — '+fmt(progress,3)+' круга.':
   'Пройденная часть круга сохранится.';
  if(job==='swap')$('pitPlan').textContent+=' Снятый кузов сохранит повреждения. Шины, ось и щётки останутся на месте.';
  if(job==='patch')$('pitPlan').textContent+=' Кузов выправят и усилят у булавок. Шины и ось останутся на месте.';
  $('pitEffect').classList.toggle('warning',!!reset);
  $('pitAccept').textContent=carry?'Начать с переносом':'Начать · '+seconds+' с';
  $('pitAccept').onclick=()=>{if(requestPit(heat,car,job,true))resume()};
  $('pitCancel').onclick=()=>{display(false);notes.hidden=!notes.textContent;source.focus()};
  $('pitCancel').focus();
 }
 function select(on){
  bench=on;draw();
 }
 $('pitLocal').onclick=()=>select(false);
 $('pitBench').onclick=()=>select(true);
 $('driveModel').textContent=profile.name+'   /   '+kit.name+'   /   '+gearLabel(profile.setup);
 $('driveBack').onclick=back;
 const title=key=>key==='supports'&&productionFrameClass(profile.id)?'Втулки оси':operations[key].title;
 function draw(message){
  display(false);
  $('pitLocal').setAttribute('aria-pressed',!bench);
  $('pitBench').setAttribute('aria-pressed',bench);
  const visit=car.servicing&&car.pitLog?.at(-1);
  $('pitRule').textContent=visit&&!heat.results?jobName(visit.job,heat.qual,profile.id)+' · '+
   (willTransfer(heat,car)?'Возврат за датчиками на следующей дорожке.':
    visit.bench||visit.continued?'Возврат за датчиками.':'Модель вернут на место снятия.'):bench?
   'Возврат за датчиками. В зачёте останутся полные круги.':
   'Возврат в точку снятия, если работа закончится до смены дорожки.'+(heat?.qual?' В квалификации смена шин запрещена.':'');
  const due=maintenanceDue(m,profile);
  stats.replaceChildren();jobs.replaceChildren();
  const metrics=[['Вал двигателя',turns(m.motorTurns)+' об.'],['Задняя ось',turns(m.axleTurns)+' об.'],
   ['Температура','≈ '+Math.round(car.motorTemp)+' °C'],gap==null?
    ['Ход за оборот',fmt(profile.rollout/car.tyres.ratio,2)+' мм']:['Под шестернёй',fmt(gap,2)+' мм']];
  for(const [label,value] of metrics){
   const cell=part('div',label);cell.append(part('b',value));stats.append(cell);
  }
  function add(job,name,value,label,needed=value>0){
   const row=document.createElement('div');
   const gauge=document.createElement('progress');gauge.max=1;gauge.value=value;
   gauge.setAttribute('aria-label',name);
   const detail=part('span',name);detail.append(gauge);
   const amount=part('b',value>0&&value<.0005?'< 0,1%':fmt(100*value)+'%');
   const action=part('button',label+(heat?' · '+pitSeconds(heat,job)+' с':''));
   action.id='service-'+job;
   action.disabled=!!blocked||!needed||!!heat&&!canPit(heat,car,job,ru);
   if(value>=.8)row.className='due';
   if(!blocked&&needed&&action.disabled)action.title='Недостаточно времени до конца заезда';
   if(ru&&needed&&!action.disabled&&pitPlan(heat,car,job).carry>0){
    action.classList.add('carry');
    action.title='Работа продолжится на следующей дорожке';
   }
   action.onclick=()=>{
    if(ru){review(job,action);return}
    if(heat){if(requestPit(heat,car,job))resume();return}
    if(!blocked&&overhaul(m,profile,job)){
     serviced?.();
     draw('Готово · '+name);
    }
   };
   row.append(detail,amount,action);jobs.append(row);
  }
  if(ru){
   const set=car.shells,display=$('serviceBodies');
   display.replaceChildren();
   if(set){
    for(const n of [1,2]){
     const active=n===set.active,d=active?car.damage:set.other;
     const item=part('div','');
     if(active)item.className='mounted';
     const title=shellName(n)+(active?' · на модели':d?' · на столе':' · не заявлен');
     item.append(part('b',title),part('span',d?'Деформация '+fmt(100*d.body,0)+'%　·　Надрывы '+mountLabel(d):'Заявка на Техкоме до квалификации'));
     display.append(item);
    }
    if(!bench&&!visit)$('pitRule').textContent+=' На столе можно '+(set.other?'сменить кузов или ':'')+'усилить крепления.';
   }
   if(bench){
    if(set?.other)add('swap','Повреждение второго кузова',Math.max(set.other.body,tear(set.other)),'Поставить '+shellName(3-set.active).toLowerCase(),true);
    if(set)add('patch','Надрывы у булавок',tear(car.damage),'Усилить крепления');
    add('repair','Задняя ось · повреждение',car.damage.axle,set?(heat.qual?'Ось, щётки и правка':'Ось, щётки, правка и шины'):heat.qual?'Ремонт без шин':'Полный ремонт и шины',true);
   }
   else{
    add('adjust','Щётки и кузов',Math.max(car.damage.brush,car.damage.body),'Поправить');
    if(!heat.qual)add('tyres','Износ шин · клиренс '+fmt(car.tyres.clearance,3)+' мм',1-car.tyres.clearance/Math.max(.001,car.tyres.initial),'Заменить шины',car.tyres.seconds>0);
   }
  }
  for(const [job,op] of Object.entries(operations)){
   if(!applicable(profile,job)||ru&&trackside(job)===bench)continue;
   add(job,title(job),m[op.keys[0]],jobName(job,false,profile.id));
  }
  const b=kit.brushes;
  const torque=b?meshEfficiency(m)*(1+b.contact-b.bypass)/(1+brushResistance(b,m)):meshEfficiency(m)/(1+contactResistance(m));
  $('driveLoss').textContent='Потеря тяги привода ≈ '+fmt(100*(1-torque))+'%   ·   Сопротивление привода при 10 м/с ≈ '+fmt(binding(m,10),2)+' м/с²';
  if(b)$('driveLoss').textContent+=' · '+brushLabel(kit,true);
  if(kit.axial?.modified)$('driveLoss').textContent+=' · '+axialLabel(kit);
  notes.textContent=blocked||message||gearWarning(car.tyres)||(due?'Пора обслужить узел «'+title(due)+'».':'');
  notes.hidden=!notes.textContent;
  $('driveHelp').textContent=ru&&!blocked?'До конца заезда '+heat.remaining+' с. Выберите работу, чтобы уточнить время и место возврата.':
   blocked?'Расчётная оценка. Полосы показывают износ и расход смазки.':
   heat?.lapRace?'Выбери работу, чтобы продолжить гонку. Пока идёт сервис, соперники едут, время круга идёт.':
   heat?'До конца заезда '+heat.remaining+' с. Выбери работу, чтобы продолжить гонку. Отсчёт сервиса пойдёт после снятия паузы.':
   'Износ и расход смазки рассчитаны для этой тренировки. Работы выполняются сразу. Круги, температура и шины сохраняются.';
 }
 draw();
}

import {productionFrameClass} from './frame-family.js';
import {axialLabel} from './axial.js';
import {brushLabel,brushResistance} from './contacts.js';
import {gearLabel} from './gearing.js';
import {applicable,binding,contactResistance,maintenanceDue,meshEfficiency,operations,overhaul} from './mechanics.js';
import {canPit,requestPit} from './ru-race.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
const turns=n=>Math.round(n).toLocaleString('ru');
const part=(kind,text)=>{
 const el=document.createElement(kind);el.textContent=text;return el;
};
function restriction(heat,car){
 if(heat?.spectator)return 'Наблюдение за участником. Доступен только осмотр.';
 if(heat?.trial)return 'Во время пробной минуты разрешён только осмотр.';
 if(heat?.results)return 'Заезд окончен. Работы с приводом доступны во время следующего заезда.';
 if(heat?.countdown)return 'Обслуживание доступно после старта.';
 if(car.out)return 'Дождись возвращения модели в паз.';
 if(car.clock+1e-8<car.pitTime)return 'Сервис уже идёт. Осталось '+Math.ceil(car.pitTime-car.clock)+' с.';
 return '';
}
export function serviceMenu(car,heat,back,resume){
 const m=car.mechanics,profile=car.car,kit=profile.kit,blocked=restriction(heat,car);
 const jobs=$('driveJobs'),stats=$('driveStats'),notes=$('driveNotes');
 const gap=car.tyres.gearGap;
 $('driveModel').textContent=profile.name+'   /   '+kit.name+'   /   '+gearLabel(profile.setup);
 $('driveBack').onclick=back;
 const title=key=>key==='supports'&&productionFrameClass(profile.id)?'Втулки оси':operations[key].title;
 function draw(message){
  const due=maintenanceDue(m,profile);
  stats.replaceChildren();jobs.replaceChildren();
  const metrics=[['Вал двигателя',turns(m.motorTurns)+' об.'],['Задняя ось',turns(m.axleTurns)+' об.'],
   ['Температура','≈ '+Math.round(car.motorTemp)+' °C'],gap==null?
    ['Ход за оборот',fmt(profile.rollout/car.tyres.ratio,2)+' мм']:['Под шестернёй',fmt(gap,2)+' мм']];
  for(const [label,value] of metrics){
   const cell=part('div',label);cell.append(part('b',value));stats.append(cell);
  }
  for(const [job,op] of Object.entries(operations)){
   if(!applicable(profile,job))continue;
   const value=m[op.keys[0]],row=document.createElement('div');
   const gauge=document.createElement('progress');gauge.max=1;gauge.value=value;
   const name=title(job);
   gauge.setAttribute('aria-label',name);
   const detail=part('span',name);detail.append(gauge);
   const amount=part('b',value>0&&value<.0005?'< 0,1%':fmt(100*value)+'%');
   const action=part('button',(job==='supports'&&productionFrameClass(profile.id)?'Заменить втулки':op.action)+(heat?' · '+op.seconds+' с':''));
   action.id='service-'+job;
   action.disabled=!!blocked||!value||!!heat&&!canPit(heat,car,job);
   if(value>=.8)row.className='due';
   if(!blocked&&value&&action.disabled)action.title='Недостаточно времени до конца заезда';
   action.onclick=()=>{
    if(heat){if(requestPit(heat,car,job))resume();return}
    if(!blocked&&overhaul(m,profile,job))draw('Готово · '+name);
   };
   row.append(detail,amount,action);jobs.append(row);
  }
  const b=kit.brushes;
  const torque=b?meshEfficiency(m)*(1+b.contact-b.bypass)/(1+brushResistance(b,m)):meshEfficiency(m)/(1+contactResistance(m));
  $('driveLoss').textContent='Потеря тяги от износа ≈ '+fmt(100*(1-torque))+'%   ·   Сопротивление опор при 10 м/с ≈ '+fmt(binding(m,10),2)+' м/с²';
  if(b)$('driveLoss').textContent+=' · '+brushLabel(kit,true);
  if(kit.axial?.modified)$('driveLoss').textContent+=' · '+axialLabel(kit);
  notes.textContent=blocked||message||(gap!=null&&gap<=0?'Шестерня задевает полотно. Смените задние шины.':
    due?'Пора обслужить узел «'+title(due)+'».':'');
  notes.hidden=!notes.textContent;
  $('driveHelp').textContent=blocked?'Расчётная оценка. Полосы показывают износ и расход смазки.':
   heat?.lapRace?'Выбери работу, чтобы продолжить гонку. Пока идёт сервис, соперники едут, время круга идёт.':
   heat?'До конца заезда '+heat.remaining+' с. Выбери работу, чтобы продолжить гонку. Отсчёт сервиса пойдёт после снятия паузы.':
   'Износ и расход смазки рассчитаны для этой тренировки. Работы выполняются сразу. Круги, температура и шины сохраняются.';
 }
 draw();
}

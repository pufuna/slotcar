import {callPlan,custodyNote} from './custody.js';
import {assignedLane,freeLanes,pickLane,stageName} from './competition.js';
import {entryNumber,isProduction} from './ru-race.js';
import {stripeColor} from './lanes.js';
import {equipmentLine} from './opponents.js';
import {trayPhoto} from './control-desk.js';
import {controlCard} from './control-card.js';
import {racePaint} from './podium.js';

const $=id=>document.getElementById(id);
const label=(id,value)=>$(id).textContent=value;
const time=seconds=>Math.floor(seconds/60)+' мин '+Math.floor(seconds%60)+' с';
const actions={qual:'Выдача и возврат',practice:'Подготовка и возврат',warmup:'Прогрев',start:'Выдача группе',move:'Смена дорожки',return:'Сдача судье'};

export function custodyPanel(heat){
 const enabled=!!heat?.series.config.russian;
 $('holding').hidden=!enabled;$('holdBook').hidden=true;
 const toggle=$('holdToggle');
 toggle.setAttribute('aria-expanded','false');
 $('holdRows').replaceChildren();
 if(!enabled)return;
 label('holdState',custodyNote(heat));
 const log=heat.series.handover?.filter(r=>r.slots[0])??[];
 toggle.hidden=!log.length;
 toggle.onclick=()=>{
  $('holdBook').hidden=!$('holdBook').hidden;
  toggle.setAttribute('aria-expanded',String(!$('holdBook').hidden));
  if(!$('holdBook').hidden)$('holdBook').scrollTop=0;
 };
 for(const r of log.slice().reverse()){
  const row=$('holdRows').insertRow();
  const stage=stageName(r.phase,0,1)+(r.phase==='qual'&&heat.series.config.model==='g7'?' '+(r.round+1):'');
  const action=actions[r.action]+(r.newPair?.[0]!=null?' · новые шины':'');
  for(const value of [stage,r.slots[0],time(r.seconds),action])row.insertCell().textContent=value;
 }
}

// Each competition is sealed before the first call. The tray is a
// read-only camera shot, using the registered paint and control number.
export function callBoard(renderer,pits){
 const dialog=$('dispatch'),lane=$('callLane');
 dialog.oncancel=e=>{e.preventDefault();$('callBack').click()};
 return (series,course,profile,{back,save,enter,initial})=>{
  const plan=callPlan(series);
  if(!plan)return enter(false);
  const {group,ids,qual,call,number,attempts}=plan;
  const {config,round,groups,phase,pilots}=series;
  const n=course.lanes;
  const title=stageName(phase,group,groups.length);
  label('callTitle',title+(attempts>1?' · Попытка '+(round+1)+' из '+attempts:''));
  label('callHall',course.city+' · '+course.name);
  label('callEntry','№ '+number);
  label('callDriver',pilots[0].name);
  label('callClass',profile.name);
  const set=pilots[0].shells;
  label('callKit',equipmentLine(profile,true)+(set?.other?' · Два кузова':''));
  if(set?.active===2)label('callClass',profile.name+' · запасной кузов');
  trayPhoto($('callCar'),renderer,pits,{car:profile,paint:racePaint(series,0),mark:{entry:number},
   data:controlCard(profile,{pilot:pilots[0]}),second:!!set?.other});
  label('callLead',qual?'Порядок вызова · вы '+call+' из '+ids.length:'Стартовые дорожки');
  const choices=freeLanes(series);
  lane.hidden=choices.length<2;
  lane.replaceChildren(...choices.map(k=>new Option('Дорожка '+k,k)));
  function list(){
   const roster=$('callRoster');
   const compact=qual&&ids.length>10;
   roster.classList.toggle('qual',compact);
   roster.replaceChildren();
   const position=assignedLane(series,0);
   lane.value=String(position);
   label('callSlot',lane.hidden?'Дорожка '+position:'Старт');
   $('callStripe').style.setProperty('--lane',stripeColor(position,n));
   const grid=qual?ids:Array.from({length:n},(_,i)=>ids.find(id=>assignedLane(series,id)===i+1));
   for(const [i,id] of grid.entries()){
    const card=document.createElement('div');
    if(!compact){
     const slot=document.createElement('b');
     slot.textContent=i+1;
     slot.style.borderColor=qual?'transparent':stripeColor(i+1,n);
     card.append(slot);
    }
    const name=document.createElement('span');
    if(id==null)name.textContent='Свободно';
    else{
     const entry=entryNumber(config,id);
     name.textContent=compact?entry:'№ '+entry+' · '+pilots[id].name;
     card.title=(qual?'Вызов '+(i+1):'Дорожка '+(i+1))+' · № '+entry+' · '+pilots[id].name;
     card.setAttribute('aria-label',card.title);
     card.classList.toggle('own',!id);
    }
    card.append(name);roster.append(card);
   }
  }
  lane.onchange=()=>{if(pickLane(series,+lane.value))save();list()};
  list();
  label('callNote',qual?'Судья вызывает по одному пилоту. Номер участника выделен красным. После каждой попытки судья возвращает модель в закрытую зону.':
   plan.practice?'До 30 минут на подготовку перед Техкомом. Тренировка только на первой дорожке. Её можно закончить досрочно или пропустить. Износ учитывается.':
   series.prepared?'Тренировка завершена за '+time(series.prepared.seconds)+'. Первая дорожка закреплена. Можно прогреть шины или сразу стартовать.':
   (isProduction(config.model)?'Production выдают при вызове группы. ':'')+'Перед стартом можно проехать пробную минуту. После серии судья заберёт модель.');
  const leave=callback=>()=>{
   if(!dialog.open)return;
   dialog.close();callback();
  };
  label('callBack',initial?(config.career?'В карьеру':'В меню'):'К итогам');
  $('callBack').onclick=leave(back);
  $('callPractice').hidden=!plan.practice;
  $('callPractice').onclick=plan.practice?leave(()=>enter('practice')):null;
  $('callTrial').hidden=!plan.warmup;
  $('callTrial').onclick=plan.warmup?leave(()=>enter(true)):null;
  $('callStart').onclick=leave(()=>enter(false));
  dialog.showModal();dialog.scrollTop=0;
 };
}

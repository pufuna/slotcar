import {assessment} from './damage.js';
import {classes} from './classes.js';
import {colors,venues} from './track.js';
import {service,rotation,stageName,assignedLane,protocol,saveSurface,readSurface} from './competition.js';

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
  if(!classes.some(c=>c.id===series.config.model)||!venues.some(v=>v.id===course)||![8,16].includes(count)||series.pilots.length!==count)return;
  return {series,banks:roads.map(readSurface)};
 }catch{return null}
}
function exportCSV(series){
 const a=document.createElement('a');
 const file=new Blob([protocol(series)],{type:'text/csv;charset=utf-8'});
 a.href=URL.createObjectURL(file);
 a.download='Slotcar-'+series.config.course+'-'+series.config.model+'.csv';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export function raceLabel(heat){
 const pit=heat.player.pitTime-heat.player.clock;
 if(pit>1e-8&&!heat.countdown)return 'Сервис · До выезда '+Math.ceil(pit)+' с';
 const left=heat.remaining;
 const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
 const rank=heat.rows().findIndex(r=>r.id===0)+1;
 const round=heat.qual?'':' '+(heat.round+1)+'/8';
 return heat.title+round+'　·　'+(heat.countdown?'Старт через '+heat.countdown:
  (heat.results?'Итоги':time)+'　·　'+rank+' из '+heat.carsCount)+'　·　Esc';
}
function route(first){
 const bar=$('tourRoute');bar.replaceChildren();
 if(!first)return;
 for(let j=0;j<8;j++){
  const n=rotation[(rotation.indexOf(first)+j)%8],chip=document.createElement('b');
  chip.textContent=n;chip.style.borderColor=colors[n-1];bar.append(chip);
 }
}
export function cupMenu(heat,options){
 const {show,leave,start,proceed,back,description,saved}=options;
 const series=heat?.series;
 const result=!!heat?.results;
 $('tourConfig').hidden=!!heat;$('tourStandings').hidden=!heat;
 $('tourGo').hidden=!!series?.done;
 set('tourStatus','');set('tourInfo',description);
 set('tourExit',heat?'В тренировку':'Назад');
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
  const rules=()=>{
   const large=+$('tourCount').value===16;
   const time=+$('tourQual').value+(large?16:8)*+$('tourTime').value;
   set('tourRules','Лучший круг определяет стартовую дорожку. '+(large?
    'Два полуфинала по 8 пилотов. Четверо лучших из каждого выходят в финал А, остальные — в Б.':
    'После квалификации все восемь пилотов выходят в финал.')+
    ' Смена после каждого заезда. Выигрывает пилот с наибольшей дистанцией в финале. Время на трассе — '+Math.floor(time/60)+' мин '+time%60+' с.');
  };
  for(const id of ['tourCount','tourTime','tourQual'])$(id).onchange=rules;
  rules();route(1);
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
  const finalRound=result&&heat.round===7;
  set('tourLabel',done?'КУБОК ЗАВЕРШЁН':result?'ИТОГИ ЗАЕЗДА':'ПАУЗА');
  set('tourTitle',heat.title+(heat.qual?'':' · '+(heat.round+1)+' / 8'));
  const render=group=>{
   $('tourRows').replaceChildren();
   heat.rows(group).forEach((r,i)=>{
    const row=$('tourRows').insertRow();
    if(!r.id)row.className='me';
    [i+1,r.name,r.lane,fmt(r.laps+r.part),r.best?fmt(r.best):'—',r.offs,r.impacts].forEach((t,k)=>{
     const cell=row.insertCell();cell.textContent=t;
     if(k===2)cell.style.borderLeft='4px solid '+colors[r.lane-1];
    });
   });
   [...$('tourGroups').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===group));
   $('tourRows').parentNode.parentNode.scrollTop=0;
  };
  $('tourGroups').replaceChildren();
  if(heat.grids.length>1)heat.grids.forEach((g,j)=>{
   const b=document.createElement('button');b.textContent='Группа '+(j?'Б':'А')+(j===heat.active?' · вы':'');
   b.onclick=()=>render(j);$('tourGroups').append(b);
  });
  render(heat.active);
  const next=assignedLane(series,0);
  const nextGroup=groups.findIndex(g=>g.includes(0));
  const place=heat.rows().findIndex(r=>!r.id)+1;
  set('tourNext',done?'Ваше место в кубке — '+(place+8*heat.active)+' из '+series.pilots.length+
   '. Победитель — '+heat.rows(0)[0].name+'.':result?
   'Далее — '+stageName(series.phase,nextGroup,groups.length)+' · Заезд '+(series.round+1)+' · Дорожка '+next+
   (finalRound||heat.qual?'. Счёт начинается с нуля.':'. Незавершённый круг продолжится.') :
   'До конца заезда '+heat.remaining+' с. Пауза останавливает всех пилотов.');
  const p=series.pilots[0],car=heat.player;
  set('tourCondition',result&&p.pit?'Ремонт и замена шин · Выезд через 3 с после старта':
   assessment(car.damage)+'　·　'+fmt(car.tyres.clearance)+' мм');
  $('tourRepair').hidden=!result||done||p.pit;
  $('tourRepair').title='Ремонт и замена шин за 3 секунды следующего заезда';
  $('tourRepair').onclick=()=>{service(p);options.service()};
  route(done||!result&&heat.qual?0:next);
  set('tourStatus',!saved?'Не удалось сохранить кубок. Продолжайте в этом окне.':
   done?'Итоги сохранены.':result?'Переход сохранён.':'При выходе текущий заезд начнётся заново.');
  set('tourGo',result?heat.qual||finalRound?'Начать этап':'На следующую дорожку':'Продолжить');
  $('tourGo').onclick=proceed;
  $('tourCSV').hidden=!series.pilots[0].history.length;
  $('tourCSV').onclick=()=>exportCSV(series);
 }
 show();
}

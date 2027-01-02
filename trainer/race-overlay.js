import {viewLabel,alternate,nextStationLens} from './race-view.js';
import {laneNumber,laneColor} from './track.js';
import {paletteIndex} from './lanes.js';

const $=id=>document.getElementById(id);
const text=(id,s)=>{const o=$(id);if(o.textContent!==s)o.textContent=s};
const lap=s=>(s.carried?.laps??0)+(s.otherLaps??0)+s.laps.length+(s.finish==null?1:0);
const fmt=n=>n.toFixed(3).replace('.',',');

// A non-modal overlay keeps the physical trigger, keyboard and race clock live.
export function raceOverlay(){
 let until=0,timer,last,helpKey;
 const help=$('cameraHelp'),strip=$('viewStrip'),notice=$('viewFeedback');
 function flash(message){
  clearTimeout(timer);
  notice.hidden=!message;
  if(!message)return;
  text('viewFeedback',message);
  timer=setTimeout(()=>notice.hidden=true,2350);
 }
 function close(){
  help.hidden=strip.hidden=true;until=0;last=null;flash('');
  document.body.classList.remove('clearRoad');
 }
 function toggleHelp(){
  help.hidden=!help.hidden;
  if(!help.hidden)helpKey=null;
 }
 function shortcuts({mode,alt,network,quick,group,cup,spectator,lanes,stages,maximum=100,more,running,muted}){
  const state=[mode,alt,network,quick,group,cup,spectator,lanes,stages,maximum,more,running,muted].join('/');
  if(helpKey===state)return;
  helpKey=state;
  text('viewContext',spectator?'Наблюдение':network?'С друзьями':cup?'Соревнования':group?'Тренировка с ботами':quick?'Гонка с ботами':'Тренировка');
  text('viewPlace',viewLabel(mode,alt));
  const rows=$('keyRows');rows.replaceChildren();
  function row(keys,description){
   const line=document.createElement('div'),combo=document.createElement('span');
   for(const key of keys.split(' ')){
    const k=document.createElement('kbd');k.textContent=key;combo.append(k);
   }
   line.append(combo,description);rows.append(line);
  }
  if(!spectator){
   row('Пробел',maximum===100?'Полный газ':'Предел газа · '+maximum+'%');
   row('Z X V',stages.map(x=>Math.min(x,maximum)+'%').join('  /  '));
  }
  if((group||!quick)&&!cup&&!network)row('1–'+lanes+' L','Смена дорожки');
  if((group||!quick)&&!cup&&!network)row('J','Время и разбор кругов');
  row('F2 C',mode==='stations'?'Вернуться на трассу':'Сменить камеру');
  row('F3','Кто в кадре');
  row('F4',(mode==='stations'?viewLabel(mode,nextStationLens(alt)):alt?'Обычный ракурс':alternate[mode])+' · LT + X');
  if(more){
   row('F5','Следующий пилот');
   row('Shift+F5','Предыдущий пилот');
   row('Home',spectator?'Первый пилот':'Своя модель');
  }
  row('F6',muted?'Включить звук':'Убрать звук');
  if(running){
   if(!spectator){
    row('B ↑ ↓','Тормоз ±5% · LT + ↑ ↓');
    row('B ← →','Чок 0–6 · LT + ← →');
   }
   row('T ←',group?'Время группы':quick||cup||network?'Позиции':'Мои круги');
   row('I →','Состояние модели');
   row('N ↑','Имена пилотов');
   row('H','Скрыть или вернуть панели');
  }
  row('F7',mode==='stations'?'На трассу · LT + Y':'Зона пилотов · LT + Y');
  if(window.raceSnapshot)row('F9','Снимок экрана в PNG');
  row('Esc',network?'Комната':running?'Пауза':'Назад или продолжить');
  text('viewNote',(running?'Заезд продолжается. Стрелки — крестовина. ':'')+
   (more?'LB / RB — выбор пилота, R3 — возврат. ':'')+(running?'F1 или X на геймпаде — закрыть':'F1 — закрыть'));
 }
 return {flash,close,toggleHelp,closeHelp:()=>help.hidden=true,
  // A camera command may arrive before the first frame after a stall.
  // Start the label timer only once that frame is actually drawn.
  show(){until=null;last=null},
  draw(own,watch,course,mode,alt,name,options){
   if(!help.hidden)shortcuts({...options,mode,alt,lanes:course.lanes});
   const guest=watch!==own,live=guest||options.spectator;
   const now=performance.now();
   if(until===null)until=now+2800;
   const hidden=!live&&now>=until;
   if(strip.hidden!==hidden)strip.hidden=hidden;
   if(hidden)return;
   if(watch!==last){
    last=watch;
    const n=laneNumber(watch.index,course),chip=$('watchLane');
    chip.textContent=n;chip.style.background=laneColor(watch.index,course);
    chip.style.color=[1,3,5].includes(paletteIndex(n,course.lanes))?'#241d17':'white';
    text('watchPilot',name(watch)+' · '+watch.car.name);
   }
   const note=guest&&!options.spectator?' · Вы на дорожке '+laneNumber(own.index,course):'';
   text('watchTitle',viewLabel(mode,alt)+note);
   if($('watchClock').hidden===live)$('watchClock').hidden=!live;
   if(live){
    text('watchLap','Круг '+lap(watch));
    text('watchTime',watch.out?'Вне паза':fmt(watch.lapTime));
   }
  }
 };
}

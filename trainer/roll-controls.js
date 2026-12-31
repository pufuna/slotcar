import {rollReading} from './bench-roll.js';
import {meshMeter} from './mesh-meter.js';
import {measureControls} from './measure-controls.js';
import {coastControls} from './coast-ui.js';

const $=id=>document.getElementById(id);
const mm=n=>n.toFixed(2).replace('.',',')+' мм';

// No simulation ticks here. Only an explicit motor adjustment changes the car.
export function rollControls(pits,refresh,ui){
 const angle=$('rollAngle'),play=$('rollPlay'),body=$('rollBody');
 let profile,wear,frame,last,gear=false,bare=false,gauge=false,coast=false,measuring=false;
 const tools=measureControls(pits,refresh);
 const test=coastControls(ui);
 const meter=meshMeter(ui,()=>{stop();move(+angle.value)});
 function stop(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
  play.textContent=+angle.value===360?'Повторить':gauge?'Повернуть':'Прокатить';
 }
 function read(){
  const degrees=+angle.value,r=rollReading(profile,wear,degrees);
  if(gauge)r.gauge=meter.read(degrees);
  $('rollPath').textContent=gauge?Math.round(r.gauge.offset*1000)+' мкм':mm(r.mm);
  $('rollDegrees').textContent=degrees+'°';
  angle.setAttribute('aria-valuetext',degrees+'°, '+$('rollPath').textContent);
  return r;
 }
 function move(to){
  angle.value=to;
  pits.moveRoll(read());
  if(+angle.value===360||frame==null)stop();
 }
 function tick(now){
  if(document.hidden||document.querySelector('dialog[open]')){stop();return}
  // Keep the preview readable on slow graphics cards. No time debt
  // accrues while the desk is in the background.
  const next=last.degrees+Math.min(320,Math.max(0,now-last.time))*.09;
  last={degrees:next,time:now};
  frame=requestAnimationFrame(tick);
  if(Math.round(next)!==+angle.value)move(Math.round(next));
 }
 function toggle(){
  if(frame!=null){stop();return}
  if(+angle.value===360)move(0);
  last={time:performance.now(),degrees:+angle.value};
  play.textContent='Пауза';
  frame=requestAnimationFrame(tick);
 }
 function step(degrees){stop();move(+angle.value+degrees)}
 function view(next,measure=false,trial=false,instruments=false){
  gear=next;
  if(gauge!==measure||coast!==trial||measuring!==instruments){
   measuring=instruments;
   gauge=measure;coast=trial;angle.value=0;stop();
  }
  refresh(true);
 }
 function set(entry){
  profile=entry.profile;wear=entry.wear;
  if(gauge)meter.open();else meter.close();
  if(coast)test.open();else test.close();
  $('rollBar').hidden=coast||measuring;
  $('rollMeasure').ariaPressed=String(measuring);
  $('rollCoast').ariaPressed=String(coast);
  const reading=read(),s=profile.setup;
  if(measuring)reading.measurement=tools.open(entry);else tools.close();
  Object.assign(entry,{task:'roll',reading,gearView:gear,coastView:coast,bare:gear||bare||coast||measuring});
  $('rollModel').querySelector('b').textContent=profile.name+' · '+$('homeFrame').querySelector('b').textContent;
  $('rollModel').querySelector('small').textContent='Трибка '+s.pinion+'  /  Шестерня '+s.spur;
  $('rollAngleText').textContent=gauge?'Задняя ось':'Вал мотора';
  $('rollLengthText').textContent=gauge?'Биение оси':'За оборот вала';
  $('rollPathText').textContent=gauge?'Отклонение':'Путь модели';
  play.title=(gauge?'Повернуть заднюю ось':'Прокатить модель')+' · Пробел';
  if(!gauge)$('rollLength').textContent=mm(reading.travel);
  $('rollDiameter').textContent='Ø '+mm(reading.diameter);
  $('rollRear').ariaPressed=String(!gear&&!coast&&!measuring);$('rollGear').ariaPressed=String(gear&&!gauge);
  $('rollGauge').ariaPressed=String(gauge);
  body.hidden=gear||coast||measuring;
  body.textContent=bare?'Поставить кузов':'Снять кузов';
 }
 function reset(measure=false){
  angle.value=0;gear=bare=gauge=coast=false;measuring=measure;tools.close();test.close();meter.close();stop();
  profile=wear=null;
 }
 function handle(action){
  if(action==='rear'){view(false,false,false,!measuring);return}
  if(measuring&&!['chassis','back','camera','view'].includes(action)){tools.handle(action);return}
  if(coast&&!['chassis','back','camera','view'].includes(action)){test.handle(action);return}
  switch(action){
   case 'chassis':view(false,false,!coast);break;
   case 'back':$('rollHead').querySelector('.toDesk').click();break;
   case 'camera':view(!gear);break;
   case 'view':view(true,!gauge);break;
   case 'inspect':if(gauge)$('meshRock').click();else if(!gear)body.click();break;
   case 'up':case 'down':if(gauge)meter.adjust(action==='up'?1:-1);break;
   case 'prev':$('rollHome').click();break;
   case 'next':stop();move(360);break;
   case 'left':step(-5);break;
   case 'right':step(5);break;
   case 'start':if(gauge)$('meshApply').click();else toggle();break;
   case 'accept':toggle();break;
  }
 }
 play.onclick=toggle;
 angle.oninput=()=>{stop();move(+angle.value)};
 $('rollHome').onclick=()=>{stop();move(0)};
 $('rollMeasure').onclick=()=>view(false,false,false,true);
 $('rollCoast').onclick=()=>view(false,false,true);
 $('rollGauge').onclick=()=>view(true,true);
 $('rollGear').onclick=()=>view(true);
 $('rollRear').onclick=()=>view(false);
 body.onclick=()=>{bare=!bare;refresh()};
 window.addEventListener('blur',stop);
 return {reset,set,handle};
}

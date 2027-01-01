import {solderControls} from './solder-controls.js';
import {solderable} from './solder-job.js';
import {gearDimensions,formatModule} from './gearing.js';
import {rollReading,wheelReading,toothStep} from './bench-roll.js';
import {materials} from './wheel-kit.js';
import {meshMeter} from './mesh-meter.js';
import {truerControls} from './truer-controls.js';
import {measureControls} from './measure-controls.js';
import {coastControls} from './coast-ui.js';

const $=id=>document.getElementById(id);
const mm=(n,d=2)=>n.toFixed(d).replace('.',',')+' мм';

// Bench tools never advance a lap. Only an explicit commit services the car.
export function rollControls(pits,refresh,ui){
 const angle=$('rollAngle'),play=$('rollPlay'),body=$('rollBody');
 let profile,wear,frame,last,gear=false,bare=false,gauge=false,isolated=false,mode='rear',side=0;
 const iron=solderControls(pits,ui,()=>view('gauge'));
 let preset;
 const lathe=truerControls(pits,ui,()=>view('measure'));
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
  const label=String(Math.round(degrees*100)/100).replace('.',',')+'°';
  $('rollDegrees').textContent=label;
  angle.setAttribute('aria-valuetext',label+', '+$('rollPath').textContent);
  return r;
 }
 function move(to){
  angle.step=Number.isInteger(to)?'1':'any';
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
 function tooth(sign){
  stop();
  move(toothStep(+angle.value,profile.setup.pinion,sign));
 }
 function wheel(sign){
  if(mode!=='rear')return;
  stop();
  side=side===sign?0:sign;
  refresh(true);
 }
 function view(next){
  side=0;
  if(next==='iron'&&!solderable(ui.session().car))next='gauge';
  if(mode!==next){
   preset=next==='iron'&&gauge?+($('meshSet').value)/100:undefined;
   if(!['rear','gear'].includes(mode)||!['rear','gear'].includes(next)){
    gauge=next==='gauge';angle.value=0;stop();
   }
   isolated=false;
   mode=next;
  }
  refresh(true);
 }
 function set(entry){
  $('rollIron').hidden=!solderable(entry.profile);
  if(mode==='iron'&&$('rollIron').hidden)mode='gauge';
  const welding=mode==='iron',coast=mode==='coast',measuring=mode==='measure',truing=mode==='truer';
  gauge=mode==='gauge';gear=mode==='gear'||gauge;
  profile=entry.profile;wear=entry.wear;
  if(gauge)meter.open();else meter.close();
  if(coast)test.open();else test.close();
  $('rollBar').hidden=coast||measuring||truing||welding;
  $('rollIron').ariaPressed=String(welding);
  $('rollTruer').ariaPressed=String(truing);
  $('rollMeasure').ariaPressed=String(measuring);
  $('rollCoast').ariaPressed=String(coast);
  const reading=read(),s=profile.setup;
  if(measuring)reading.measurement=tools.open(entry);else tools.close();
  if(truing)reading.measurement=lathe.open(entry);else lathe.close();
  if(welding)reading.measurement=iron.open(entry,preset);else iron.close();
  Object.assign(entry,{task:'roll',reading,gearView:gear,pairOnly:isolated,wheelSide:side,coastView:coast,bare:!!side||gear||bare||coast||measuring||truing||welding});
  $('rollModel').querySelector('b').textContent=profile.name+' · '+$('homeFrame').querySelector('b').textContent;
  $('rollModel').querySelector('small').textContent='Трибка '+s.pinion+'  /  Шестерня '+s.spur;
  $('rollAngleText').textContent=gauge?'Задняя ось':'Вал мотора';
  $('rollLengthText').textContent=side?'Слой резины':gauge?'Биение оси':'За оборот вала';
  $('rollPathText').textContent=gauge?'Отклонение':'Путь модели';
  play.title=(gauge?'Повернуть заднюю ось':'Прокатить модель')+' · Пробел';
  $('rollPair').hidden=mode!=='gear';
  if(mode==='gear'){
   const pair=gearDimensions(profile.id,s);
   const desc=pair?'М'+formatModule(pair.module)+' · '+pair.dp+'P'+(pair.slope?' · '+s.cut+'°':''):'Коронная';
   $('rollSpec').textContent=desc+' · '+s.pinion+'/'+s.spur;
   $('rollIsolate').ariaPressed=String(isolated);
   $('rollIsolate').title=(isolated?'Показать на шасси':'Скрыть остальные детали модели')+' · X';
  }
  $('rollWheels').hidden=mode!=='rear';
  $('rollLeft').ariaPressed=String(side===-1);
  $('rollRight').ariaPressed=String(side===1);
  $('rollDiameterText').textContent=side?(side<0?'Левая шина':'Правая шина'):'Задние шины';
  if(side){
   const {rim}=wear.wheels,tyre=wheelReading(wear,side);
   $('rollModel').querySelector('small').textContent=rim.name+' · '+materials[rim.material]+' · приработка '+Math.round(tyre.bed*100)+' %';
   $('rollLength').textContent=mm(tyre.wall,3);
   $('rollDiameter').textContent='Ø '+mm(tyre.diameter,3);
  }else{
   if(!gauge)$('rollLength').textContent=mm(reading.travel);
   $('rollDiameter').textContent='Ø '+mm(reading.diameter);
  }
  $('rollRear').ariaPressed=String(mode==='rear'&&!side);$('rollGear').ariaPressed=String(gear&&!gauge);
  $('rollGauge').ariaPressed=String(gauge);
  body.hidden=mode!=='rear'||!!side;
  body.textContent=bare?'Поставить кузов':'Снять кузов';
 }
 function reset(next='rear'){
  angle.step='1';angle.value=0;gear=bare=gauge=isolated=false;mode=next;side=0;preset=undefined;iron.close();lathe.close();tools.close();test.close();meter.close();stop();
  profile=wear=null;
 }
 function handle(action){
  if(action==='iron'||action==='camera'&&gauge&&solderable(profile)){view('iron');return}
  if(mode==='iron'&&!['chassis','back','view','truer','rear'].includes(action)){iron.handle(action);return}
  if(action==='rear'){view(mode==='measure'?'rear':'measure');return}
  if(action==='truer'||action==='camera'&&mode==='measure'){view(mode==='truer'?'measure':'truer');return}
  if(action==='camera'&&mode==='truer'){view('measure');return}
  const panel={measure:tools,coast:test,truer:lathe}[mode];
  if(panel&&!['chassis','back','camera','view'].includes(action)){panel.handle(action);return}
  switch(action){
   case 'chassis':view(mode==='coast'?'rear':'coast');break;
   case 'back':$('rollHead').querySelector('.toDesk').click();break;
   case 'camera':view(gear?'rear':'gear');break;
   case 'view':view(gauge?'gear':'gauge');break;
   case 'inspect':if(gauge)$('meshRock').click();else if(side)wheel(side);else if(gear)$('rollIsolate').click();else body.click();break;
   case 'up':case 'down':if(gauge)meter.adjust(action==='up'?1:-1);else if(gear)tooth(action==='up'?-1:1);else wheel(action==='up'?-1:1);break;
   case 'prev':$('rollHome').click();break;
   case 'next':stop();move(360);break;
   case 'left':step(-5);break;
   case 'right':step(5);break;
   case 'start':if(gauge)$('meshApply').click();else toggle();break;
   case 'accept':toggle();break;
  }
 }
 play.onclick=toggle;
 angle.oninput=()=>{stop();move(Math.round(+angle.value))};
 $('rollHome').onclick=()=>{stop();move(0)};
 $('rollMeasure').onclick=()=>view('measure');
 $('rollIron').onclick=()=>view('iron');
 $('rollTruer').onclick=()=>view('truer');
 $('rollCoast').onclick=()=>view('coast');
 $('rollGauge').onclick=()=>view('gauge');
 $('rollGear').onclick=()=>view('gear');
 $('rollIsolate').onclick=()=>{isolated=!isolated;refresh(true)};
 $('toothPrev').onclick=()=>tooth(-1);
 $('toothNext').onclick=()=>tooth(1);
 $('rollLeft').onclick=()=>wheel(-1);
 $('rollRight').onclick=()=>wheel(1);
 $('rollRear').onclick=()=>view('rear');
 body.onclick=()=>{bare=!bare;refresh()};
 window.addEventListener('blur',stop);
 return {reset,set,handle,get spindle(){return lathe.spindle}};
}

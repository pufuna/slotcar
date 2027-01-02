import {CornerRun,cornerSettings} from './corner-run.js';
import {showSheet,hideSheet,forecast,moveCell,moveCondition,moveDelay,nextGasMode} from './corner-sheet.js';
import {cornerStarts} from './exit-trial.js';
import {stageCodes} from './stages.js';
import {filmAngles as labels} from './exit-lens.js';
import {driveMeter} from './drive-meter.js';
import {dt} from './simulation.js';
import {clearTrace,showTrace,stepTrace} from './corner-trace.js';
import {cornerHelp} from './corner-help.js';
import {exitReason} from './exit-trace.js';

const $=id=>document.getElementById(id);
const set=(id,v)=>{const el=$(id);if(el.textContent!==v)el.textContent=v};
const stamp=e=>e.isTrusted?e.timeStamp:performance.now();
const fixed=(n,k=2)=>n.toFixed(k).replace('.',',');
let drill;
export const drivingCorner=()=>!!drill;
export const cornerLimit=()=>drill?.controls.keys.maximum;
export function pauseCorner(){
 if(!drill)return;
 drill.run.interrupt();drill.dirty=true;
}
export function closeCorner(back){
 if(!drill)return;
 if(drill.choosing){
  hideSheet();
  if(back){resumeDrill();return}
 }
 const {stage,returnTo,from,layout}=drill;
 layout.disconnect();
 clearTrace();
 drill=null;
 window.removeEventListener('keyup',release);
 const panel=$('cornerRun');
 panel.onpointerdown=panel.onlostpointercapture=panel.onpointerup=panel.onpointercancel=null;
 panel.removeEventListener(motionEvent,pointerGas);
 for(const id of ['cornerBack','cornerRetry','cornerCoast','cornerAngle','cornerRate','cornerStart','cornerTune','cornerManual','cornerHelp']){
  $(id).onclick=$(id).onchange=null;
 }
 panel.hidden=true;
 $('lapBook').classList.remove('screening','practising');
 document.body.classList.remove('screening');
 stage.close();
 if(back)returnTo(from);
}
function release(e){
 if(!drill)return;
 drill.run.release(e.code,stamp(e));
 if(e.code==='Space')e.preventDefault();
}
// Chromium can deliver pointermove with the next paint, after we have
// already stepped past a brief change of level. Read the original samples
// when available. Only pay for the hit test while dragging this control.
const motionEvent='onpointerrawupdate' in globalThis?'pointerrawupdate':'pointermove';
function pointerGas(e){
 if(drill?.pointer!==e.pointerId||!drill.manual)return;
 const {left,width}=$('cornerPower').getBoundingClientRect();
 const {percent,full}=drill.run.trial;
 const samples=e.getCoalescedEvents?.();
 for(const point of samples?.length?samples:[e]){
  drill.run.pointer((point.clientX<left+width/2?percent:full)/100,stamp(point));
 }
}
export function cornerKey(e){
 if(!drill||drill.pending||e.ctrlKey||e.altKey||e.metaKey)return;
 if(drill.choosing){
  const arrow={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.code];
  if(arrow){e.preventDefault();moveCell(arrow)}
  else if(e.key==='Enter'&&e.target.tagName==='BUTTON'&&$('gasSheet').contains(e.target)){
   e.preventDefault();if(!e.repeat)e.target.click();
  }
  else if(['Minus','Equal','NumpadAdd','NumpadSubtract'].includes(e.code)){
   e.preventDefault();if(!e.repeat)moveDelay(e.code==='Equal'||e.code==='NumpadAdd'?1:-1);
  }
  else if(e.code==='KeyQ'||e.code==='KeyE'){
   e.preventDefault();if(!e.repeat)moveCondition(e.code==='KeyE'?1:-1);
  }
  else if(e.code==='KeyD'){e.preventDefault();if(!e.repeat)nextGasMode()}
  else if(e.code==='KeyT'){e.preventDefault();if(!e.repeat)$('gasBack').click()}
  else if(e.code==='Space'||stageCodes.includes(e.code))e.preventDefault();
  return;
 }
 if(e.code==='KeyH'&&!$('cornerHelp').hidden){
  e.preventDefault();if(!e.repeat)$('cornerHelp').click();return;
 }
 if(!$('cornerTrace').hidden){
  if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)$('cornerReview').click();return}
  if((e.code==='KeyB'||e.code==='KeyP')&&!$('cornerSlipPeak').hidden){
   e.preventDefault();if(!e.repeat)$(e.code==='KeyB'?'cornerSlipStart':'cornerSlipPeak').click();return;
  }
  if((e.code==='ArrowLeft'||e.code==='ArrowRight')&&e.target.tagName!=='SELECT'){
   e.preventDefault();stepTrace(e.code==='ArrowRight'?1:-1);return;
  }
 }
 const action={KeyT:'cornerTune',KeyC:'cornerAngle',KeyR:'cornerRetry',KeyG:'cornerCoast',KeyM:'cornerManual'}[e.code];
 if(action){
  e.preventDefault();if(!e.repeat)$(action).click();
 }else if(e.code==='Space'||stageCodes.includes(e.code)){
  e.preventDefault();
  if(!e.repeat)drill.run.press(e.code,stamp(e));
 }
}
function resumeDrill(){
 drill.choosing=false;
 drill.run.gate.reset();
 drill.dirty=true;
 $('cornerRun').focus({preventScroll:true});
}
function chooseGas(){
 if(!drill||drill.choosing||drill.run.active)return;
 const {run,controls,brake,step}=drill;
 drill.choosing=true;
 showSheet(run,controls.keys,brake??controls.brake.fraction(),step??run.car.pilotStep,drill.pending,(cell,condition)=>{
  hideSheet();
  resumeDrill();
  if(cell===undefined)return; // back to the same attempt, including its result
  drill.trial=cell;
  drill.condition=condition;
  reset();
 });
}
function selectTick(tick){
 drill.seek=tick;drill.dirty=true;
}
function helpView(on){
 const {run,solution}=drill;
 if(on)drill.saved=$('cornerTrace').hidden?null:{
  cursor:$('cornerSample').valueAsNumber,reviewing:drill.seek!=null
 };
 clearTrace();
 drill.review=drill.seek=null;
 drill.example=on?solution.example:null;
 drill.dirty=true;
 drill.working=false;
 $('cornerDeck').classList.toggle('example',on);
 $('cornerHelp').ariaPressed=String(on);
 set('cornerHelp',on?'Моя попытка':'Как пройти');
 set('cornerRetry',on?'Заново с меткой':'Заново');
 $('cornerChange').hidden=$('cornerAdvice').hidden=!on;
 $('cornerMark').style.left=100*(on?run.distance:run.start.distance)/run.goal+'%';
 if(on){
  const {example,change,option}=solution;
  const distance=example.reviewFrame(change).progress;
  const place=distance<.005?'На старте':'На отметке '+fixed(distance)+' м';
  const action=option.kind==='rise'?'темп набора 0–100% за '+option.ms+' мс':
   option.kind==='cap'?'предел газа '+option.percent+'%':'отпустите газ до финиша';
  set('cornerAction',place+' · '+action);
  set('cornerDetail','Ваш вылет на '+fixed(run.distance)+' м');
  $('cornerChange').style.left=100*distance/run.goal+'%';
  drill.suggestion={distance,action};
 }
 showTrace(run,selectTick,on?solution:null,on?null:drill.saved);
}
async function requestHelp(){
 const {run}=drill;
 if(drill.choosing||run.status!=='off'||drill.working)return;
 if(drill.solution){helpView(!drill.example);return}
 drill.working=true;
 const button=$('cornerHelp');
 button.disabled=true;
 set('cornerHelp','Расчёт…');
 const active=()=>drill?.run===run;
 const solution=await cornerHelp(run,active);
 // A retry or a change of exercise discards the old calculation.
 if(!active())return;
 drill.working=false;
 button.disabled=false;
 set('cornerHelp','Как пройти');
 if(!solution){
  set('cornerAction','Финиш не найден');
  set('cornerDetail','Попробуйте начать торможение раньше или изменить настройки в «Подборе газа».');
  $('cornerAdvice').hidden=false;
  button.hidden=true;
  return;
 }
 drill.solution=solution;
 if(!drill.choosing)helpView(true);
}
function reset(){
 clearTrace();
 drill.reviewed=false;
 drill.cue=drill.suggestion=null;
 set('cornerRetry','Заново');
 drill.example=drill.solution=drill.saved=null;
 drill.working=false;
 $('cornerDeck').classList.remove('example');
 $('cornerHelp').disabled=false;
 $('cornerHelp').ariaPressed='false';
 set('cornerHelp','Как пройти');
 $('cornerAdvice').hidden=$('cornerChange').hidden=$('cornerHelp').hidden=true;
 $('cornerCoast').hidden=false;
 drill.seek=drill.review=null;
 const start=drill.starts[$('cornerStart').selectedIndex];
 if(drill.run?.start!==start)drill.trial=null;
 const run=drill.run=new CornerRun(start,drill.controls.keys,+$('cornerRate').value,drill.trial,drill.condition,drill.manual);
 drill.manual=run.manual;
 $('cornerPreset').hidden=!run.trial&&run.condition==='recorded';
 forecast(run);
 drill.dirty=true;drill.pointer=null;
 $('cornerMark').style.left=100*start.distance/run.goal+'%';
 const open=$('cornerOpen');
 open.hidden=!(run.trial?.opening>0);
 if(!open.hidden)open.style.left=100*run.trial.opening/run.goal+'%';
 const full=$('cornerFull');
 full.hidden=run.trial?.changeAt==null;
 if(!full.hidden)full.style.left=100*run.trial.changeAt/run.goal+'%';
 const manual=$('cornerManual'),power=$('cornerPower');
 manual.hidden=full.hidden;manual.disabled=false;
 manual.ariaPressed=String(run.manual);
 set('cornerManual',run.manual?'Дожим по расчёту':'Дожать самому');
 $('cornerTiming').hidden=!run.manual;
 $('cornerActual').hidden=true;
 $('cornerDeck').classList.toggle('manual',run.manual);
 power.classList.remove('full');
 if(run.manual){
  const {percent,full,changeAt,delay,hold}=run.trial;
  const key=stageCodes[run.keys.values.indexOf(percent)];
  drill.firstKey=key.slice(-1);
  set('cornerAim','Цель '+(delay+hold)+' мс · '+fixed(changeAt)+' м');
  power.title='Зажмите левую часть и ведите вправо для дожима';
  power.replaceChildren(...[percent,full].map(n=>{
   const span=document.createElement('span');span.textContent=n+'%';return span;
  }));
 }else{
  power.title='Удерживайте левую кнопку мыши или пробел';
  set('cornerPower','Газ');
 }
 $('cornerRate').disabled=$('cornerStart').disabled=$('cornerCoast').disabled=false;
 $('cornerRun').focus({preventScroll:true});
}
export function prepareCorner(stage,course,track,report,film,lane,position,returnTo){
 const button=$('exitDrive');
 button.hidden=true;button.onclick=null;
 if(!stage||!film)return;
 const starts=cornerStarts(report);
 if(!starts.length)return;
 button.hidden=false;
 button.onclick=()=>open();
 function open(pending){
  if(drill||!stage.open(course,film))return;
  const controls=cornerSettings(localStorage,course.id,lane,film.car.id);
  drill={stage,track,returnTo,controls,from:+position.value,angle:0,starts,best:new Map(),pending};
  document.body.classList.add('screening');
  $('lapBook').classList.add('screening','practising');
  const panel=$('cornerRun');
  panel.hidden=false;
  // Measure only on layout changes, not on every physics or render tick.
  // Include wrapped labels and the extra row in manual timing mode.
  const top=panel.querySelector('.filmTop'),deck=$('cornerDeck'),current=drill;
  const layout=drill.layout=new ResizeObserver(()=>{
   if(drill!==current||drill.choosing||!deck.clientHeight||!innerHeight)return;
   drill.band={top:top.getBoundingClientRect().bottom/innerHeight,bottom:deck.getBoundingClientRect().top/innerHeight};
   drill.dirty=true;
  });
  for(const area of [panel,top,deck])layout.observe(area);
  set('cornerTitle',film.car.name+'  /  Дорожка '+lane);
  set('cornerAngle',labels[0]);
  const start=$('cornerStart');
  start.replaceChildren(...starts.map(s=>new Option(s.id==='press'?'С нажатия':'С подхода',s.id)));
  start.hidden=starts.length===1;
  $('cornerTune').onclick=chooseGas;
  $('cornerManual').onclick=()=>{
   if(drill.choosing||drill.example||drill.run.active||drill.trial?.changeAt==null)return;
   drill.manual=!drill.manual;
   reset();
  };
  $('cornerBack').onclick=()=>closeCorner(true);
  $('cornerHelp').onclick=requestHelp;
  $('cornerCoast').onclick=()=>drill.run.go(performance.now());
  $('cornerAngle').onclick=()=>{
   drill.angle=(drill.angle+1)%labels.length;
   set('cornerAngle',labels[drill.angle]);drill.dirty=true;
  };
  start.onchange=$('cornerRate').onchange=reset;
  $('cornerRetry').onclick=()=>{
   // Carry only the position and text into one retry. Do not copy the
   // generated commands, brake, choke or finish into the pilot's run.
   const cue=drill.example&&drill.suggestion;
   reset();
   if(cue){
    drill.cue=cue;
    $('cornerChange').hidden=false;
    $('cornerChange').style.left=100*cue.distance/drill.run.goal+'%';
   }
  };
  panel.onpointerdown=e=>{
   if(drill.choosing||drill.pending||e.button||drill.pointer!=null||drill.run.complete)return;
   if(!e.target.closest('#cornerPower')&&(e.target!==panel||drill.manual))return;
   e.preventDefault();drill.pointer=e.pointerId;
   panel.setPointerCapture(e.pointerId);
   if(drill.manual)pointerGas(e);
   else drill.run.press('Pointer',stamp(e));
  };
  panel.addEventListener(motionEvent,pointerGas);
  panel.onpointerup=panel.onpointercancel=panel.onlostpointercapture=e=>{
   if(drill?.pointer!==e.pointerId)return;
   drill.pointer=null;
   if(drill.manual)drill.run.pointer(0,stamp(e));
   else drill.run.release('Pointer',stamp(e));
  };
  window.addEventListener('keyup',release);
  reset();
 }
 return open;
}

// Read the same calibrated trigger as practice, but with a separate
// release latch and key history. Never unblock the paused live session.
export function updateCorner(now,binding,raw,command,pico,step,blocked,stamp,serial){
 if(!drill)return null;
 const {run,best}=drill,waiting=run.gate.waiting,changed=run.changed;
 if(drill.choosing)return null;
 drill.brake=drill.controls.brake.fraction(pico);
 drill.step=step;
 // A transfer from replay needs the live brake and choke. Read them
 // before drawing the sheet, without arming a held trigger.
 if(drill.pending){
  chooseGas();drill.pending=null;
  return null;
 }
 if(blocked)pauseCorner();
 else run.update(now,binding,raw,command,drill.brake,step,stamp,serial);
 if(changed!==run.changed){forecast(run);drill.dirty=true}
 if(run.active||waiting!==run.gate.waiting||run.status!==drill.last)drill.dirty=true;
 drill.last=run.status;
 if(run.status==='finished'&&run.seconds<(best.get(run.scoreKey)??Infinity))best.set(run.scoreKey,run.seconds);
 return run.active?run:null;
}
function timing(run){
 const {squeeze,status,trial}=run;
 const mark=$('cornerActual');
 mark.hidden=!squeeze;
 if(squeeze){
  const {tick,distance,deltaMs}=squeeze;
  mark.style.left=100*distance/run.goal+'%';
  set('cornerMeasured','Ваш дожим '+Math.round(tick*dt*1000)+' мс · '+fixed(distance)+' м');
  set('cornerOffset',deltaMs?'На '+Math.abs(deltaMs)+' мс '+(deltaMs<0?'раньше':'позже'):'Точно по времени');
 }else{
  set('cornerMeasured','Ваш дожим —');
  set('cornerOffset',status==='interrupted'?'Попытка прервана':run.complete?'Без дожима':
   document.body.classList.contains('gamepad')?'Курок '+trial.percent+'% → '+trial.full+'%':drill.firstKey+' → пробел');
 }
 $('cornerPower').classList.toggle('full',Math.round(run.gas*100)===trial.full&&!run.complete);
}
export function drawCorner(redraw){
 if(!drill)return false;
 if(!$('lapBook').open){closeCorner(false);return false}
 if(!drill.dirty&&!redraw)return true;
 drill.dirty=false;
 const {stage,track,angle,example,best}=drill;
 // Only drawing borrows the calculated run. The controller, retries
 // and best times always belong to the pilot's real attempt.
 const run=example??drill.run;
 // Resolve at most one seek per rendered frame, even when a mouse
 // delivers hundreds of pointer events each second.
 if(drill.seek==null)drill.review=null;
 else if(drill.review?.tick!==drill.seek)drill.review=run.reviewFrame(drill.seek);
 const frame=drill.review,progress=frame?.progress??run.distance;
 const {car:s,goal,status}=run,done=run.complete,passed=progress-run.start.distance;
 const speed=frame?.speed??(s.loose?Math.hypot(s.loose.vx,s.loose.vz):run.speed??s.v);
 const record=best.get(run.scoreKey);
 const distance=Math.abs(passed)<.005?'В том же месте':passed<0?'До места вылета '+fixed(-passed)+' м':'За местом вылета '+fixed(passed)+' м';
 const caption={
  ready:run.gate.waiting?'Отпустите курок':'Дайте газ или начните без газа',
  running:run.waitLeft?'До газа '+Math.ceil(run.waitLeft)+' мс':distance,finished:'Участок пройден',off:'Вылет',timeout:'Время вышло',interrupted:'Попытка прервана'
 };
 const at=frame&&Math.round(frame.tick*dt*1000)+' мс';
 set('cornerState',example?'Расчёт · '+(frame?at:'финиш'):frame?'Разбор · '+at:caption[status]);
 if(run.manual)timing(run);
 set('cornerHint',example?'До финиша '+fixed(Math.max(0,goal-progress))+' м':frame?distance:run.manual&&status==='ready'?
  (document.body.classList.contains('gamepad')?'У ромба дожмите курок до упора.':'Дожмите у ромба. Мышью ведите слева направо.'):
  status==='ready'&&run.trial?.hold?
  (run.trial.changeAt==null?'По расчёту попытка закончится до дожима':'Удерживайте газ. Ромб — дожим на '+fixed(run.trial.changeAt)+' м.'):
  status==='ready'&&run.waitLeft?
  (run.trial.opening>0?'Удерживайте курок. Синяя отметка — подача газа.':'Удерживайте курок до конца паузы.'):
  status==='ready'?'Цель — проехать метр за местом вылета':status==='off'?exitReason(run.departure)+' · '+distance:
  status==='running'&&run.trial?.hold&&!run.squeeze&&run.ticks<run.fullTick?'До дожима '+Math.ceil((run.fullTick-run.ticks)*1000*dt)+' мс':
  status==='running'?'Красная отметка — место вылета':status==='finished'?'Метр за местом вылета пройден':'Начните заново');
 if(drill.cue&&!done){
  const left=drill.cue.distance-progress;
  set('cornerHint',(left>.005?'Через '+fixed(left)+' м':'Сейчас')+' · '+drill.cue.action);
 }
 $('cornerState').dataset.state=example?'example':frame?'review':status;
 set('cornerLengthLabel',frame?'Пройдено':'Участок');
 set('cornerLength',fixed(frame?progress:goal)+' м');
 set('cornerTimeLabel',example?'Расчёт финиша':frame?(status==='off'?'Вылет':status==='timeout'?'Лимит':'Финиш'):'Время');
 set('cornerTime',fixed(run.seconds,3)+' с');
 set('cornerBestLabel',example?'Ваш вылет':'Лучшее');
 set('cornerBest',example?fixed(drill.run.seconds,3)+' с':record==null?'—':fixed(record,3)+' с');
 set('cornerSpeed',fixed(speed*3.6,1)+' км/ч');
 set('cornerGas',frame?$(example?'cornerPlan':'cornerInput').textContent:Math.round(run.gas*100)+'%');
 $('cornerProgress').style.width=Math.min(100,progress/goal*100)+'%';
 $('cornerCoast').disabled=status!=='ready';
 $('cornerRate').disabled=$('cornerStart').disabled=run.active;
 $('cornerTune').disabled=run.active;
 $('cornerManual').disabled=run.active;
 if(done&&!example)forecast(run);
 if(done&&!drill.reviewed){
  drill.reviewed=true;
  $('cornerChange').hidden=true;
  $('cornerCoast').hidden=status==='off';
  $('cornerHelp').hidden=status!=='off';
  showTrace(run,selectTick);
 }
 $('cornerPower').disabled=done;
 $('cornerPower').classList.toggle('pressed',!!run.gas&&!done);
 const view=frame?.view??run.view();
 driveMeter('cornerDrive',angle,speed*3.6,frame?.wheel??run.wheel??s.wheelSpeed,view.loose);
 view.band=drill.band;
 stage.draw(view,track,angle);
 return true;
}

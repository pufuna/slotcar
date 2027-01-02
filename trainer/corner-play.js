import {CornerRun,cornerSettings} from './corner-run.js';
import {showSheet,hideSheet,forecast,moveCell,moveCondition,moveDelay,nextGasMode} from './corner-sheet.js';
import {cornerStarts} from './exit-trial.js';
import {stageCodes} from './stages.js';
import {filmAngles as labels} from './exit-lens.js';
import {driveMeter} from './drive-meter.js';
import {dt} from './simulation.js';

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
 const {stage,returnTo,from}=drill;
 drill=null;
 window.removeEventListener('keyup',release);
 const panel=$('cornerRun');
 panel.onpointerdown=panel.onlostpointercapture=null;
 for(const id of ['cornerBack','cornerRetry','cornerCoast','cornerAngle','cornerRate','cornerStart','cornerTune']){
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
 const action={KeyT:'cornerTune',KeyC:'cornerAngle',KeyR:'cornerRetry',KeyG:'cornerCoast'}[e.code];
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
function reset(){
 const start=drill.starts[$('cornerStart').selectedIndex];
 if(drill.run?.start!==start)drill.trial=null;
 const run=drill.run=new CornerRun(start,drill.controls.keys,+$('cornerRate').value,drill.trial,drill.condition);
 $('cornerPreset').hidden=!run.trial&&run.condition==='recorded';
 forecast(run);
 drill.dirty=true;drill.pointer=null;
 set('cornerLength',fixed(run.goal)+' м');
 $('cornerMark').style.left=100*start.distance/run.goal+'%';
 const open=$('cornerOpen');
 open.hidden=!(run.trial?.opening>0);
 if(!open.hidden)open.style.left=100*run.trial.opening/run.goal+'%';
 const full=$('cornerFull');
 full.hidden=run.trial?.changeAt==null;
 if(!full.hidden)full.style.left=100*run.trial.changeAt/run.goal+'%';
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
  set('cornerTitle',film.car.name+'  /  Дорожка '+lane);
  set('cornerAngle',labels[0]);
  const start=$('cornerStart');
  start.replaceChildren(...starts.map(s=>new Option(s.id==='press'?'С нажатия':'С подхода',s.id)));
  start.hidden=starts.length===1;
  $('cornerTune').onclick=chooseGas;
  $('cornerBack').onclick=()=>closeCorner(true);
  $('cornerCoast').onclick=()=>drill.run.go(performance.now());
  $('cornerAngle').onclick=()=>{
   drill.angle=(drill.angle+1)%labels.length;
   set('cornerAngle',labels[drill.angle]);drill.dirty=true;
  };
  start.onchange=$('cornerRate').onchange=$('cornerRetry').onclick=reset;
  panel.onpointerdown=e=>{
   if(drill.choosing||drill.pending||e.button||drill.pointer!=null||e.target!==panel&&!e.target.closest('#cornerPower'))return;
   e.preventDefault();drill.pointer=e.pointerId;
   panel.setPointerCapture(e.pointerId);
   drill.run.press('Pointer',stamp(e));
  };
  panel.onlostpointercapture=e=>{
   if(drill?.pointer!==e.pointerId)return;
   drill.pointer=null;drill.run.release('Pointer',stamp(e));
  };
  window.addEventListener('keyup',release);
  reset();
 }
 return open;
}

// Read the same calibrated trigger as practice, but with a separate
// release latch and key history. Never unblock the paused live session.
export function updateCorner(now,binding,raw,command,pico,step,blocked){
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
 else run.update(now,binding,raw,command,drill.brake,step);
 if(changed!==run.changed){forecast(run);drill.dirty=true}
 if(run.active||waiting!==run.gate.waiting||run.status!==drill.last)drill.dirty=true;
 drill.last=run.status;
 if(run.status==='finished'&&run.seconds<(best.get(run.scoreKey)??Infinity))best.set(run.scoreKey,run.seconds);
 return run.active?run:null;
}
export function drawCorner(redraw){
 if(!drill)return false;
 if(!$('lapBook').open){closeCorner(false);return false}
 if(!drill.dirty&&!redraw)return true;
 drill.dirty=false;
 const {stage,track,angle,run,best}=drill;
 const {car:s,goal,status}=run,done=run.complete,passed=run.distance-run.start.distance;
 const speed=s.loose?Math.hypot(s.loose.vx,s.loose.vz):run.speed??s.v;
 const record=best.get(run.scoreKey);
 const distance=Math.abs(passed)<.005?'В том же месте':passed<0?'До места вылета '+fixed(-passed)+' м':'За местом вылета '+fixed(passed)+' м';
 const caption={
  ready:run.gate.waiting?'Отпустите курок':'Дайте газ или начните без газа',
  running:run.waitLeft?'До газа '+Math.ceil(run.waitLeft)+' мс':distance,finished:'Участок пройден',off:'Вылет',timeout:'Время вышло',interrupted:'Попытка прервана'
 };
 set('cornerState',caption[status]);
 set('cornerHint',status==='ready'&&run.trial?.hold?
  (run.trial.changeAt==null?'По расчёту попытка закончится до дожима':'Удерживайте газ. Ромб — дожим на '+fixed(run.trial.changeAt)+' м.'):
  status==='ready'&&run.waitLeft?
  (run.trial.opening>0?'Удерживайте курок. Синяя отметка — подача газа.':'Удерживайте курок до конца паузы.'):
  status==='ready'?'Цель — проехать метр за местом вылета':status==='off'?distance:
  status==='running'&&run.trial?.hold&&run.ticks<run.fullTick?'До дожима '+Math.ceil((run.fullTick-run.ticks)*1000*dt)+' мс':
  status==='running'?'Красная отметка — место вылета':status==='finished'?'Метр за местом вылета пройден':'Начните заново');
 $('cornerState').dataset.state=status;
 set('cornerTime',fixed(run.seconds,3)+' с');
 set('cornerBest',record==null?'—':fixed(record,3)+' с');
 set('cornerSpeed',fixed(speed*3.6,1)+' км/ч');
 set('cornerGas',Math.round(run.gas*100)+'%');
 $('cornerProgress').style.width=Math.min(100,run.distance/goal*100)+'%';
 $('cornerCoast').disabled=status!=='ready';
 $('cornerRate').disabled=$('cornerStart').disabled=run.active;
 $('cornerTune').disabled=run.active;
 if(done)forecast(run);
 $('cornerPower').disabled=done;
 $('cornerPower').classList.toggle('pressed',!!run.gas&&!done);
 driveMeter('cornerDrive',angle,speed*3.6,run.wheel??s.wheelSpeed,!!s.loose);
 stage.draw(run.view(),track,angle);
 return true;
}

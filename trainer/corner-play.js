import {CornerRun,cornerSettings} from './corner-run.js';
import {cornerStarts} from './exit-trial.js';
import {stageCodes} from './stages.js';
import {filmAngles as labels} from './exit-lens.js';
import {driveMeter} from './drive-meter.js';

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
 const {stage,returnTo,from}=drill;
 drill=null;
 window.removeEventListener('keyup',release);
 const panel=$('cornerRun');
 panel.onpointerdown=panel.onlostpointercapture=null;
 for(const id of ['cornerBack','cornerRetry','cornerCoast','cornerAngle','cornerRate','cornerStart']){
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
 if(!drill||e.ctrlKey||e.altKey||e.metaKey)return;
 const action={KeyC:'cornerAngle',KeyR:'cornerRetry',KeyG:'cornerCoast'}[e.code];
 if(action){
  e.preventDefault();if(!e.repeat)$(action).click();
 }else if(e.code==='Space'||stageCodes.includes(e.code)){
  e.preventDefault();
  if(!e.repeat)drill.run.press(e.code,stamp(e));
 }
}
function reset(){
 const start=drill.starts[$('cornerStart').selectedIndex];
 const run=drill.run=new CornerRun(start,drill.controls.keys,+$('cornerRate').value);
 drill.dirty=true;drill.pointer=null;
 set('cornerLength',fixed(run.goal)+' м');
 $('cornerMark').style.left=100*start.distance/run.goal+'%';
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
 button.onclick=()=>{
  if(drill||!stage.open(course,film))return;
  const controls=cornerSettings(localStorage,course.id,lane,film.car.id);
  drill={stage,track,returnTo,controls,from:+position.value,angle:0,starts,best:new Map()};
  document.body.classList.add('screening');
  $('lapBook').classList.add('screening','practising');
  const panel=$('cornerRun');
  panel.hidden=false;
  set('cornerTitle',film.car.name+'  /  Дорожка '+lane);
  set('cornerAngle',labels[0]);
  const start=$('cornerStart');
  start.replaceChildren(...starts.map(s=>new Option(s.id==='press'?'С нажатия':'С подхода',s.id)));
  start.hidden=starts.length===1;
  $('cornerBack').onclick=()=>closeCorner(true);
  $('cornerCoast').onclick=()=>drill.run.go(performance.now());
  $('cornerAngle').onclick=()=>{
   drill.angle=(drill.angle+1)%labels.length;
   set('cornerAngle',labels[drill.angle]);drill.dirty=true;
  };
  start.onchange=$('cornerRate').onchange=$('cornerRetry').onclick=reset;
  panel.onpointerdown=e=>{
   if(e.button||drill.pointer!=null||e.target!==panel&&!e.target.closest('#cornerPower'))return;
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
 };
}

// Read the same calibrated trigger as practice, but with a separate
// release latch and key history. Never unblock the paused live session.
export function updateCorner(now,binding,raw,command,pico,step,blocked){
 if(!drill)return null;
 const {run,best}=drill,waiting=run.gate.waiting;
 if(blocked)pauseCorner();
 else run.update(now,binding,raw,command,drill.controls.brake.fraction(pico),step);
 if(run.active||waiting!==run.gate.waiting||run.status!==drill.last)drill.dirty=true;
 drill.last=run.status;
 if(run.status==='finished'&&run.seconds<(best.get(run.start)??Infinity))best.set(run.start,run.seconds);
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
 const record=best.get(run.start);
 const distance=Math.abs(passed)<.005?'В том же месте':passed<0?'До места вылета '+fixed(-passed)+' м':'За местом вылета '+fixed(passed)+' м';
 const caption={
  ready:run.gate.waiting?'Отпустите курок':'Дайте газ или начните без газа',
  running:distance,finished:'Участок пройден',off:'Вылет',timeout:'Время вышло',interrupted:'Попытка прервана'
 };
 set('cornerState',caption[status]);
 set('cornerHint',status==='ready'?'Цель — проехать метр за местом вылета':status==='off'?distance:
  status==='running'?'Красная отметка — место вылета':status==='finished'?'Метр за местом вылета пройден':'Начните заново');
 $('cornerState').dataset.state=status;
 set('cornerTime',fixed(run.seconds,3)+' с');
 set('cornerBest',record==null?'—':fixed(record,3)+' с');
 set('cornerSpeed',fixed(speed*3.6,1)+' км/ч');
 set('cornerGas',Math.round(run.gas*100)+'%');
 $('cornerProgress').style.width=Math.min(100,run.distance/goal*100)+'%';
 $('cornerCoast').disabled=status!=='ready';
 $('cornerRate').disabled=$('cornerStart').disabled=run.active;
 $('cornerPower').disabled=done;
 $('cornerPower').classList.toggle('pressed',!!run.gas&&!done);
 driveMeter('cornerDrive',angle,speed*3.6,run.wheel??s.wheelSpeed,!!s.loose);
 stage.draw(run.view(),track,angle);
 return true;
}

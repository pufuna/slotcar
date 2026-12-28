import {rollReading} from './bench-roll.js';

const $=id=>document.getElementById(id);
const mm=n=>n.toFixed(2).replace('.',',')+' мм';

// Preview only. The session, motor and tyre set never receive a simulation tick.
export function rollControls(pits,refresh){
 const angle=$('rollAngle'),play=$('rollPlay'),body=$('rollBody');
 let profile,wear,frame,last,gear=false,bare=false;
 function stop(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
  play.textContent=+angle.value===360?'Повторить':'Прокатить';
 }
 function read(){
  const degrees=+angle.value,r=rollReading(profile,wear,degrees);
  $('rollPath').textContent=mm(r.mm);
  $('rollDegrees').textContent=degrees+'°';
  angle.setAttribute('aria-valuetext',degrees+'°, '+mm(r.mm));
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
 function view(next){
  gear=next;
  refresh(true);
 }
 function set(entry){
  profile=entry.profile;wear=entry.wear;
  const reading=read(),s=profile.setup;
  Object.assign(entry,{task:'roll',reading,gearView:gear,bare:gear||bare});
  $('rollModel').querySelector('b').textContent=profile.name+' · '+$('homeFrame').querySelector('b').textContent;
  $('rollModel').querySelector('small').textContent='Трибка '+s.pinion+'  /  Шестерня '+s.spur;
  $('rollLength').textContent=mm(reading.travel);
  $('rollDiameter').textContent='Ø '+mm(reading.diameter);
  $('rollRear').ariaPressed=String(!gear);$('rollGear').ariaPressed=String(gear);
  body.hidden=gear;
  body.textContent=bare?'Поставить кузов':'Снять кузов';
 }
 function reset(){
  angle.value=0;gear=bare=false;stop();
  profile=wear=null;
 }
 function handle(action){
  switch(action){
   case 'back':$('rollHead').querySelector('.toDesk').click();break;
   case 'camera':view(!gear);break;
   case 'inspect':if(!gear)body.click();break;
   case 'prev':$('rollHome').click();break;
   case 'next':stop();move(360);break;
   case 'left':step(-5);break;
   case 'right':step(5);break;
   case 'accept':case 'start':toggle();break;
  }
 }
 play.onclick=toggle;
 angle.oninput=()=>{stop();move(+angle.value)};
 $('rollHome').onclick=()=>{stop();move(0)};
 $('rollGear').onclick=()=>view(true);
 $('rollRear').onclick=()=>view(false);
 body.onclick=()=>{bare=!bare;refresh()};
 window.addEventListener('blur',stop);
 return {reset,set,handle};
}

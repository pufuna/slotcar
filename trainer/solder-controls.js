import {SolderJob,solid,bonded,seatBlocked,melt} from './solder-job.js';

const $=id=>document.getElementById(id);
const temp=n=>Math.floor(n)+' °C';
function write(el,text){if(el.textContent!==text)el.textContent=text}
function status(p){
 return p.burn===1?'Перегрев':solid(p)?'Готово':bonded(p)?'Остывает':
  p.tin?p.temp<melt?'Холодный шов':'Плавится':p.temp>=melt?'Прогрета':'Без припоя';
}
function note(job){
 const {pad:p,down,fit,ready,setting,tip}=job;
 if(seatBlocked(fit))return 'Зубья упираются. Сдвиньте мотор от оси.';
 if(ready)return 'Обе лапки припаяны. Закрепите мотор и проверьте зазор.';
 if(p.burn===1)return down?'Перегрев. Уберите жало.':'Очистите лапку и уменьшите нагрев.';
 if(down){
  if(bonded(p))return 'Припой растёкся. Уберите жало.';
  if(p.temp>265&&!p.tin)return 'Уберите жало, лапка перегревается.';
  if(p.temp>=melt)return p.tin?'Дождитесь растекания припоя.':'Лапка прогрета. Подайте припой.';
  if(setting<260)return 'Добавьте нагрев. Лапка не прогреется до 183 °C.';
  return 'Прогревайте лапку до 183 °C. Держите жало на месте.';
 }
 if(bonded(p)){
  if(!bonded(job.pads[1-job.side]))return 'Выберите вторую лапку и припаяйте её.';
  return 'Дайте обоим швам остыть ниже 170 °C.';
 }
 if(p.tin)return 'Припой не растёкся. Подведите жало ещё раз.';
 if(!job.locked&&(fit.tight||fit.slack))return fit.tight?'Тесное зацепление. Отодвиньте мотор от оси.':'Большой люфт. Подвиньте мотор к оси.';
 return setting<260?'Увеличьте нагрев кнопкой «+», чтобы расплавить припой.':tip<250?'Паяльник греется. Выставьте зазор и выберите лапку.':'Подведите жало к выбранной лапке. После подачи припоя сдвиг заблокируется.';
}
export function solderControls(pits,ui,inspect){
 const slider=$('ironSeat'),touch=$('ironTouch'),feed=$('ironFeed');
 const pads=[$('ironLeft'),$('ironRight')];
 let job,frame,last;
 function paint(){
  const {tip,setting,fit,down,pad,side,locked}=job;
  const {seat,low,high}=fit,blocked=seatBlocked(fit);
  write($('ironTip'),temp(tip));write($('ironSetting'),temp(setting));
  $('ironLess').disabled=setting<=230;$('ironMore').disabled=setting>=420;
  const shift=(seat>0?'+':'')+seat.toFixed(2).replace('.',',')+' мм';
  write($('ironShift'),shift);
  if(+slider.value!==Math.round(100*seat))slider.value=Math.round(100*seat);
  slider.setAttribute('aria-valuetext',shift);
  slider.disabled=locked;
  write($('ironGap'),Math.round(low*1000)+' … '+Math.round(high*1000)+' мкм');
  $('ironGap').className=fit.tight||fit.slack?'warn':'ok';
  pads.forEach((button,i)=>{
   const p=job.pads[i],label=button.querySelector('small');
   button.ariaPressed=String(i===side);button.disabled=down;
   write(button.querySelector('b'),temp(p.temp));
   write(label,down&&i===side&&bonded(p)?'Растёкся':status(p));
   label.className=p.burn===1?'warn':solid(p)?'ok':'';
  });
  write(touch,down?'Убрать жало':'Подвести жало');
  touch.ariaPressed=String(down);touch.disabled=blocked||!down&&pad.burn===1;
  feed.disabled=!down||pad.tin||pad.burn===1;
  $('ironClean').disabled=down||!pad.tin&&!pad.burn;
  $('ironFit').disabled=!job.ready;
  $('ironNote').className=blocked||pad.burn===1?'warn':job.ready?'ok':'';
  write($('ironNote'),note(job));
  return job.snapshot();
 }
 function draw(){pits.moveRoll({measurement:paint()})}
 function stop(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
 }
 const phase=p=>Math.round(p.wet*40)+50*Math.round(p.burn*24)+
  (p.temp>=melt?2000:solid(p)?4000:0);
 function tick(now){
  frame=null;
  if(document.hidden||document.querySelector('dialog[open]')){pause();return}
  const [a,b]=job.pads,before=phase(a),other=phase(b);
  job.advance(Math.min(.5,Math.max(0,(now-last)/1000)));last=now;
  // Only a new dose, a change in contact or a phase change needs
  // a 3D update. Let the bench idle while the tip heats.
  const snapshot=paint();
  if(before!==phase(a)||other!==phase(b))pits.moveRoll({measurement:snapshot});
  if(job.down||Math.abs(job.tip-job.setting)>.32||job.pads.some(p=>p.temp>22.35))frame=requestAnimationFrame(tick);
 }
 function pause(){
  stop();
  if(job){job.touch(false);draw()}
 }
 function wake(){
  if(frame==null){last=performance.now();frame=requestAnimationFrame(tick)}
 }
 function handle(action){
  if(!job)return;
  switch(action){
   case 'up':case 'down':job.shift(job.fit.seat+(action==='up'?.01:-.01));break;
   case 'prev':case 'next':job.setHeat(job.setting+(action==='next'?10:-10));break;
   case 'accept':if(!touch.disabled)job.touch(!job.down);break;
   case 'inspect':job.feed();break;
   case 'left':case 'right':job.choose(action==='left'?0:1);break;
   case 'camera':job.clean();break;
   case 'start':
    if(job.ready){
     if(ui.finishSolder(job))inspect();
     else{stop();write($('ironNote'),'Не удалось закрепить мотор. Откройте пайку заново.')}
    }
    return;
   default:return;
  }
  draw();wake();
 }
 for(const [id,action] of Object.entries({Less:'prev',More:'next',Touch:'accept',Feed:'inspect',Clean:'camera',
  Left:'left',Right:'right',Fit:'start'}))$('iron'+id).onclick=()=>handle(action);
 slider.oninput=()=>{job.shift(+slider.value/100);draw()};
 window.addEventListener('blur',pause);
 window.addEventListener('focus',()=>{if(job)wake()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(job)wake()});
 return {
  open(entry,seat){
   const session=ui.session();
   if(session!==job?.source)job=new SolderJob(session,seat);
   $('ironPanel').hidden=$('ironBar').hidden=false;
   entry.turnGauge=handle;wake();
   return paint();
  },
  close(){stop();job=null;$('ironPanel').hidden=$('ironBar').hidden=true},
  handle
 };
}

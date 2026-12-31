import {coastTrial} from './bench.js';
import {runningService} from './mechanics.js';
import {bedGain} from './wear.js';
import {shellDrag} from './shell-fit.js';
import {seating} from './mesh-fit.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toFixed(d).replace('.',',');
const pct=n=>n>0&&n<.0005?'< 0,1%':fmt(100*n,1)+'%';
const mm=n=>fmt(n,3)+' мм';

function trace(trial,limit){
 return trial.curve.map((v,i)=>{
  const t=i===trial.curve.length-1?trial.time:i*.05;
  return (i?'L':'M')+(4+292*t/limit).toFixed(2)+','+(85-16*v).toFixed(2);
 }).join('');
}
function otherLoss(s){
 const t=s.tyres;
 if(t.rub>0)return 'Шестерня задевает полотно. Проверьте диаметр шин.';
 if(t.clearance<.18)return 'Мал клиренс. Проверьте задние шины.';
 if(shellDrag(s,5)>0)return 'Кузов трёт шину. Проверьте арки.';
 if(s.damage.axle>.01)return 'Ось погнута. Проверьте биение в «Промере».';
 if(s.mechanics.motorSeat<0&&seating(s.mechanics)>.07)return 'Мотор близко к оси. Проверьте зазор в «Промере».';
 return '';
}
export function coastControls(ui){
 const buttons=Array.from($('coastJobs').children);
 const panel=$('coastPanel'),apply=$('coastApply'),clear=$('coastClear');
 const selected=new Set();
 let current,cursor=0;
 function draw(completed=false){
  const s=ui.session(),m=s.mechanics;
  const jobs=[...selected],next=runningService(s,jobs);
  const forecast=next?coastTrial(s,next):null;
  const limit=Math.ceil(2*Math.max(current.time,forecast?.time??0))/2;
  const gain=forecast?100*(forecast.distance-current.distance):0;
  $('coastEnd').textContent=fmt(limit,1)+' с';
  $('coastCurrent').setAttribute('d',trace(current,limit));
  $('coastNext').setAttribute('d',forecast?trace(forecast,limit):'');
  $('coastNow').textContent=fmt(current.distance)+' м';
  $('coastTime').textContent=fmt(current.time)+' с';
  $('coastForecast').textContent=forecast?fmt(forecast.distance)+' м':'—';
  $('coastLater').textContent=forecast?fmt(forecast.time)+' с':'';
  $('coastGain').textContent=forecast?(gain>0&&gain<.05?'< 0,1':(gain>0?'+':'')+fmt(gain,1))+' см':'Скорость';
  $('coastPlot').setAttribute('aria-label','Выбег '+$('coastNow').textContent+
   (forecast?', после работ '+$('coastForecast').textContent:''));
  for(const button of buttons){
   const job=button.dataset.service;
   const covered=job==='oil'&&selected.has('supports');
   const value=job==='oil'?m.dry:job==='supports'?m.support:m.bearing;
   button.querySelector('b').textContent=covered?'Включено':pct(value);
   button.ariaPressed=String(covered||selected.has(job));
   button.disabled=!!s.out||!!s.loose||!value||covered;
   button.classList.toggle('worn',value>=.8&&!covered);
   button.title=covered?'Вместе с заменой опор обновится смазка оси':job==='oil'?'Смазать заднюю ось':
    job==='supports'?'Заменить опоры и обновить смазку':'Заменить подшипники мотора';
  }
  clear.disabled=apply.disabled=!next;
  apply.textContent=jobs.length===1&&selected.has('oil')?'Смазать':'Обслужить';
  const warning=otherLoss(s);
  $('coastTip').textContent=completed?'Готово. Выбег измерен заново. '+warning:
   next?jobs.map(job=>job==='oil'?'Смазать ось':job==='bearings'?'Заменить подшипники мотора':
    s.tyres.wheels.bushings?'Заменить втулки со смазкой':'Заменить опоры со смазкой').join('. ')+'.':
   warning||(buttons.every(b=>b.disabled)?'Смазка свежая. Опоры и подшипники без износа.':
   'Выберите узлы для сравнения. Работы начнутся после подтверждения.');
 }
 function open(){
  const s=ui.session(),t=s.tyres;
  panel.hidden=$('coastBar').hidden=false;
  $('checkAxle').querySelector('span').textContent=t.wheels.bushings?'Втулки оси':'Подшипники оси';
  for(const [id,loss,bed] of [['coastLeft',t.leftLoss,t.bedLeft],['coastRight',t.rightLoss,t.bedRight]]){
   $(id).textContent='Ø '+mm(2*(t.freshRadius-loss))+' · '+fmt(100*bed,1)+'%';
  }
  $('coastGrip').textContent='+'+fmt(100*bedGain*t.bedAt())+'%';
  $('coastGap').textContent=mm(t.clearance);
  $('coastSpur').textContent=t.gearGap===null?'—':mm(t.gearGap);
  if(!current)current=coastTrial(s);
  draw();
 }
 for(const button of buttons)button.onclick=()=>{
  cursor=buttons.indexOf(button);
  const job=button.dataset.service;
  if(!selected.delete(job)){
   if(job==='supports')selected.delete('oil');
   selected.add(job);
  }
  draw();
 };
 clear.onclick=()=>{selected.clear();draw()};
 apply.onclick=()=>{
  if(!ui.serviceRoll([...selected]))return;
  selected.clear();
  current=coastTrial(ui.session());
  draw(true);
 };
 function handle(action){
  if(action==='start'){apply.click();return}
  if(action==='prev'){clear.click();return}
  if(action==='accept'){
   if(buttons[cursor].disabled)handle('down');
   buttons[cursor].click();return;
  }
  if(!['up','down','right','left'].includes(action))return;
  const step=action==='up'||action==='left'?-1:1;
  for(let i=0;i<buttons.length;i++){
   cursor=(cursor+buttons.length+step)%buttons.length;
   if(!buttons[cursor].disabled){buttons[cursor].focus();break}
  }
 }
 return {open,handle,close(){
  current=null;selected.clear();cursor=0;
  panel.hidden=$('coastBar').hidden=true;
 }};
}

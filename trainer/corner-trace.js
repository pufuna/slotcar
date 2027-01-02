import {dt} from './simulation.js';
import {cornerTimeline} from './corner-run.js';
import {driveReadings} from './drive-meter.js';
import {helpTimeline} from './corner-help.js';

const $=id=>document.getElementById(id);
const ms=seconds=>Math.round(seconds*1000)+' мс';
const pct=value=>String(value/10).replace('.',',')+'%';
const x=(i,trace)=>Math.min(1,i*dt/trace.seconds);
function path(values,trace,end=trace.seconds){
 if(!values.length)return '';
 // Preserve a one-tick release even when both neighbouring samples match.
 const y=v=>(1000-v)/10;
 let s='M0 '+y(values[0]);
 for(let i=1;i<values.length;i++)if(values[i]!==values[i-1])
  s+='H'+(x(i,trace)*1000).toFixed(2)+'V'+y(values[i]);
 return s+'H'+(1000*end/trace.seconds).toFixed(3);
}
// One filled strip per episode on the same time axis as the two gas
// curves. Keep even a single short sample visible at the end of a run.
export function slipRibbon(trace){
 const {values,peak}=trace.spin;
 const pos=i=>(x(i,trace)*1000).toFixed(3);
 let d='';
 for(let i=0;i<values.length;i++){
  if(values[i]<.1)continue;
  if(!i||values[i-1]<.1)d+='M'+pos(i)+' 100';
  d+='V'+(80-75*values[i]/values[peak]).toFixed(2)+'H'+pos(i+1);
  if(i===values.length-1||values[i+1]<.1)d+='V100Z';
 }
 return d;
}
export function clearTrace(){
 $('cornerTrace').hidden=true;
 for(const id of ['cornerReview','cornerLargest','cornerSlipStart','cornerSlipPeak'])$(id).onclick=null;
 const field=$('cornerSample');
 field.oninput=field.onpointerdown=field.onpointermove=null;
}
export function stepTrace(delta){
 const field=$('cornerSample');
 field.stepUp(delta);
 field.oninput?.();
}
export function showTrace(run,select,help=null,resume=null){
 const trace=help?helpTimeline(run,help):cornerTimeline(run);
 if(!trace)return;
 const {plan,actual,peak,seconds,spin}=trace;
 $('cornerActualGas').setAttribute('d',path(actual,trace,trace.actualSeconds));
 $('cornerPlannedGas').setAttribute('d',path(plan,trace,trace.planSeconds));
 $('cornerTrace').classList.toggle('hasSlip',!!spin);
 $('cornerPlanName').textContent=help?'Расчёт':'Задание';
 $('cornerPlan').parentElement.hidden=!plan.length;
 $('cornerSlip').parentElement.hidden=!spin;
 $('cornerSlipPath').setAttribute('d',spin?slipRibbon(trace):'');
 $('cornerEnd').textContent=ms(seconds);
 const field=$('cornerSample');
 field.max=Math.max(actual.length,plan.length)-1;
 field.value=resume?.cursor??(peak<0?spin.start:peak);
 function mark(id,tick,label){
  const b=$(id);
  b.hidden=tick==null||tick<0;
  if(b.hidden)return;
  b.textContent=label;
  b.onclick=()=>{field.value=tick;field.oninput()};
 }
 $('cornerLargest').title=help?'Первое изменение газа в расчёте':'Первое максимальное расхождение с заданием';
 mark('cornerLargest',peak,(help?'Изменение · ':spin?'Газ · ':'Пик расхождения · ')+ms(peak*dt));
 mark('cornerSlipStart',spin?.start,spin?.start?'Букс с '+ms(spin.start*dt):'С начала');
 mark('cornerSlipPeak',spin?.peak,spin&&'Пик · '+ms(spin.peak*dt));
 // A native range rounds to the nearest stop. These are intervals
 // instead, with a possibly shorter last tick at the finish line.
 const point=e=>{
  const {left,width}=field.getBoundingClientRect();
  field.value=Math.floor((e.clientX-left)/width*seconds/dt);
  field.oninput();
 };
 field.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();
  field.focus({preventScroll:true});
  field.setPointerCapture(e.pointerId);
  point(e);
 };
 field.onpointermove=e=>{if(field.hasPointerCapture(e.pointerId))point(e)};
 const read=()=>{
  const i=field.valueAsNumber;
  $('cornerMoment').textContent=ms(i*dt);
  $('cornerPlan').textContent=i<plan.length?pct(plan[i]):'—';
  $('cornerInput').textContent=i<actual.length?pct(actual[i]):'—';
  $('cornerCursor').style.left=((x(i,trace)+x(i+1,trace))*50)+'%';
  let description=ms(i*dt)+(i<plan.length?(help?', расчёт ':', задание ')+pct(plan[i]):'')+
   (i<actual.length?', ваш газ '+pct(actual[i]):', ваша попытка завершена');
  if(spin){
   const excess=driveReadings(run.speeds[i],run.wheels[i],false)[2];
   const speed=(excess?'+':'')+(excess/10).toFixed(1).replace('.',',')+' км/ч';
   $('cornerSlip').textContent=speed;
   description+=', пробуксовка '+speed;
  }
  field.setAttribute('aria-valuetext',description);
 };
 // Keep the result in view until the pilot asks to inspect the peak or
 // moves the cursor. Returning to the result keeps the cursor in place.
 const button=$('cornerReview');
 function review(on){
  button.ariaPressed=String(on);
  button.textContent=on?(help?'К финишу':'К итогу'):'К точке';
  select(on?field.valueAsNumber:null);
 }
 read();
 review(!!help||!!resume?.reviewing);
 field.oninput=()=>{read();review(true)};
 button.onclick=()=>review(button.ariaPressed!=='true');
 $('cornerTrace').hidden=false;
}

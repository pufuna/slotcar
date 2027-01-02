import {dt} from './simulation.js';
import {compareGas} from './corner-run.js';

const $=id=>document.getElementById(id);
const ms=seconds=>Math.round(seconds*1000)+' мс';
const pct=value=>String(value/10).replace('.',',')+'%';
const x=(i,trace)=>Math.min(1,i*dt/trace.seconds);
function path(values,trace){
 // Preserve a one-tick release even when both neighbouring samples match.
 const y=v=>(1000-v)/10;
 let s='M0 '+y(values[0]);
 for(let i=1;i<values.length;i++)if(values[i]!==values[i-1])
  s+='H'+(x(i,trace)*1000).toFixed(2)+'V'+y(values[i]);
 return s+'H1000';
}
export function clearTrace(){
 $('cornerTrace').hidden=true;
 $('cornerReview').onclick=null;
 const field=$('cornerSample');
 field.oninput=field.onpointerdown=field.onpointermove=null;
}
export function stepTrace(delta){
 const field=$('cornerSample');
 field.stepUp(delta);
 field.oninput?.();
}
export function showTrace(run,select){
 const trace=compareGas(run);
 if(!trace)return;
 const {plan,actual,peak,seconds}=trace;
 $('cornerActualGas').setAttribute('d',path(actual,trace));
 $('cornerPlannedGas').setAttribute('d',path(plan,trace));
 $('cornerLargest').textContent='Пик расхождения · '+ms(peak*dt);
 $('cornerEnd').textContent=ms(seconds);
 const field=$('cornerSample');
 field.max=actual.length-1;
 field.value=peak;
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
  $('cornerPlan').textContent=pct(plan[i]);
  $('cornerInput').textContent=pct(actual[i]);
  $('cornerCursor').style.left=((x(i,trace)+x(i+1,trace))*50)+'%';
  field.setAttribute('aria-valuetext',ms(i*dt)+', задание '+pct(plan[i])+', ваш газ '+pct(actual[i]));
 };
 // Keep the result in view until the pilot asks to inspect the peak or
 // moves the cursor. Returning to the result keeps the cursor in place.
 const button=$('cornerReview');
 function review(on){
  button.ariaPressed=String(on);
  button.textContent=on?'К итогу':'К точке';
  select(on?field.valueAsNumber:null);
 }
 read();
 review(false);
 field.oninput=()=>{read();review(true)};
 button.onclick=()=>review(button.ariaPressed!=='true');
 $('cornerTrace').hidden=false;
}

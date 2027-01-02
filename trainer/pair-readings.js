import {driveReadings} from './drive-meter.js';
import {dt} from './simulation.js';

const $=id=>document.getElementById(id);
function put(id,text){
 const node=$(id);
 if(node.textContent!==text)node.textContent=text;
}
const decimal=x=>x.toFixed(1).replace('.',',');
function row(id,view){
 const [speed,,slip]=driveReadings(view.speed,view.wheel,false);
 put(id+'Gas',Math.round(view.gas)+'%');
 put(id+'Speed',decimal(speed/10)+' км/ч');
 put(id+'Slip',decimal(slip/10)+' км/ч');
 put(id+'State',view.loose?'Вылет':'В пазу');
 $(id+'State').classList.toggle('released',view.loose);
}
export function pairReadings(cursor,trial,frame,view,other){
 row('actual',view);row('trial',other);
 const cm=other.gap,clock=Math.round((frame-trial.press)*dt*1000)+(trial.condition?' мс от начала':' мс от нажатия');
 const gap=Math.abs(cm)<.05?'В одной точке':'Расчёт на '+decimal(Math.abs(cm))+' см '+(cm>0?'впереди':'позади');
 put('pairClock',clock);put('pairGap',gap);
 cursor.setAttribute('aria-valuetext',clock+', '+gap+(trial.condition?', '+trial.title:', газ за '+trial.ms+' мс')+'. Запись '+
  $('actualSpeed').textContent+', '+$('actualState').textContent+'. Расчёт '+
  $('trialSpeed').textContent+', '+$('trialState').textContent);
}

import {readKnots,setKnot,triggerGas} from './trigger.js';

// The probe is for inspection only. It has no path to the simulation,
// the controller calibration, the race start latch or the network.
export function triggerPanel($){
 const key='control-curve-points';
 let points=readKnots(localStorage.getItem(key));
 const inputs=[25,50,75].map(n=>$('knot'+n));
 const probe=$('curveProbe'),knots=$('curveKnots'),caption=$('curveSource');
 const plot=$('curvePath'),line=$('probeRule'),dot=$('probeDot');
 let shape='',marker='',probing=false;
 function updatePoints(){
  inputs.forEach((el,i)=>{
   el.value=points[i];
   el.nextElementSibling.textContent=points[i]+'%';
   el.setAttribute('aria-valuetext',points[i]+'% газа');
   knots.children[i].setAttribute('cy',110-points[i]);
  });
 }
 function save(){
  localStorage.setItem(key,JSON.stringify(points));
  updatePoints();
 }
 updatePoints();
 inputs.forEach((el,i)=>el.oninput=()=>{
  setKnot(points,i,el.valueAsNumber);
  save();
 });
 probe.oninput=()=>{probing=true};
 const percent=x=>Math.round(100*x)+'%';
 function plotCurve(mode,speed,pico,maximum){
  const custom=!pico&&mode==='custom';
  $('shapeRow').hidden=$('curveSettings').hidden=!!pico;
  $('ownCurve').hidden=!custom;
  $('speedDial').hidden=custom;
  $('curvePico').hidden=!pico;
  if(pico)$('curvePico').textContent='Управляет Pico · '+pico.cartridge+' Ом · Скорость '+percent(pico.speed)+
   ' · Тормоз '+percent(pico.brake)+' · Чок '+percent(pico.trim)+' · Ступень '+pico.step+' · Турбо '+(pico.turbo?'вкл.':'выкл.');
  knots.style.display=custom?'':'none';
  let d='M31 110';
  // More samples near zero for the steep root. Include the Pico turbo
  // threshold at exactly 94% of travel and each user-specified point.
  const n=custom&&maximum===100?4:200;
  if(custom)points.forEach((v,i)=>knots.children[i].setAttribute('cy',110-Math.min(maximum,v)));
  for(let i=1;i<=n;i++){
   const t=i/n,x=!pico&&mode==='root'?t*t:t;
   const y=triggerGas(x,mode,speed,points,pico,maximum);
   d+='L'+(31+316*x).toFixed(2)+' '+(110-100*y).toFixed(2);
  }
  plot.setAttribute('d',d);
  $('curveFill').setAttribute('d',d+'V110Z');
 }
 function show(raw,mode,speed,pico,source,maximum){
  const signature=pico?JSON.stringify(pico):mode+'/'+speed+'/'+points.join(',')+'/'+maximum;
  if(signature!==shape){
   plotCurve(mode,speed,pico,maximum);
   shape=signature;
   marker='';
  }
  if(raw>0)probing=false;
  const test=!source||probing;
  const x=test?probe.valueAsNumber/100:raw;
  const y=triggerGas(x,mode,speed,points,pico,maximum);
  const label=test?'Проверка':source;
  const id=label+'/'+Math.round(x*1000)+'/'+percent(x)+'/'+percent(y);
  if(id===marker)return;
  marker=id;
  caption.textContent=label;
  caption.classList.toggle('live',!test);
  $('travelPct').textContent=percent(x);
  $('commandPct').textContent=percent(y);
  probe.setAttribute('aria-valuetext','Ход '+percent(x)+', газ '+percent(y));
  const cx=31+316*x,cy=110-100*y;
  dot.setAttribute('cx',cx);dot.setAttribute('cy',cy);
  line.setAttribute('d','M31 '+cy+'H'+cx+'V110');
 }
 return {
  reset(){
   points=readKnots(null);save();
   probe.value=50;probing=false;
  },
  // Convert intermediate serial readings without moving the live probe.
  serial(raw,mode,speed,maximum){return triggerGas(raw,mode,speed,points,null,maximum)},
  sample(raw,mode,speed,pico,source,maximum=100){
   if($('modal').open&&!$('settings').hidden&&!$('controls').hidden)show(raw,mode,speed,pico,source,maximum);
   else probing=false;
   return triggerGas(raw,mode,speed,points,pico,maximum);
  }
 };
}

import {seriesClearance} from './technical.js';
import {TruingPass} from './truing.js';

const $=id=>document.getElementById(id);
const fmt=x=>x.toFixed(3).replace('.',',');
const mm=x=>fmt(x)+' мм';
const write=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};

export function truerControls(pits,ui,inspect){
 const power=$('truerPower'),feed=$('truerFeed'),auto=$('truerAuto'),fit=$('truerFit');
 let pass,frame,last;
 function stop(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
 }
 function paint(){
  const {radii,original,target,ready,finished,locked,index,stops}=pass;
  const cut=radii.map((r,i)=>2*(original[i]-r));
  const ok=target?.safe&&!finished;
  write('truerLeft',fmt(2*radii[0]));write('truerRight',fmt(2*radii[1]));
  write('truerCutL',fmt(cut[0]));write('truerCutR',fmt(cut[1]));
  write('truerTarget',target?'Ø '+mm(2*target.radius):'—');
  write('truerFloor',target?mm(target.clearance):'—');
  const low=target&&target.clearance<seriesClearance;
  write('truerLimit',low?'· Техком ≥ '+String(seriesClearance).replace('.',','):'');
  $('truerLimit').title=low?'Минимальный клиренс перед российской серией':'';
  $('truerGearRow').hidden=pass.source.gearGap==null;
  write('truerGap',target?.gap==null?'—':mm(target.gap));
  $('truerGap').classList.toggle('warn',!!target&&!target.safe);
  $('truerStock').disabled=locked;
  $('truerLess').disabled=locked||index<=0;
  $('truerMore').disabled=locked||index>=stops.length-1;
  $('truerReset').disabled=!locked&&index===stops.length-1;
  power.disabled=!ok;auto.disabled=!ok;
  power.ariaPressed=String(pass.power);
  write('truerPower',pass.power?'Стоп':'Пуск');
  write('truerAuto',pass.feed?'Отвести':'До упора');
  feed.disabled=!pass.power;
  const set=Math.round(pass.feed*1000);
  if(+feed.value!==set)feed.value=set;
  const percent=(set/10).toFixed(1).replace('.',',')+' %';
  write('truerPercent',percent);feed.setAttribute('aria-valuetext',percent);
  fit.disabled=!ready;
  const note=$('truerNote');
  note.className=ready?'ok':!target?.safe?'warn':'';
  write('truerNote',!target?'Резины для проточки не осталось. Поставьте новую пару.':
   !stops.at(-1).safe?'Шестерня заденет трассу. Нужна другая пара шин или меньшая шестерня.':
   !target.safe?'Шестерня заденет трассу. Увеличьте диаметр или смените передачу.':
   ready?'Пара готова. Установите колёса или сбросьте пробный проход.':
   finished?'Упор достигнут. Останавливаем станок.':
   !pass.power&&pass.spin?'Останавливаем шпиндель.':
   !pass.power&&locked?'Проход прерван. Можно продолжить или сбросить проточку.':
   !pass.power?'Выберите диаметр. «До упора» запустит автоматическую проточку.':
   pass.spin<1?'Разгон шпинделя…':
   !pass.feed?'Подведите абразив ползунком или нажмите «До упора».':
   pass.position>Math.max(...radii)+1e-8?'До касания '+mm(pass.position-Math.max(...radii))+'.':
   pass.travel===pass.stroke*pass.feed?'Подача остановлена. Увеличьте её для продолжения.':
   cut[0]>0&&cut[1]>0?'Обрабатываются обе шины.':cut[0]>0?'Снимается резина слева.':'Снимается резина справа.');
  return pass.snapshot();
 }
 function draw(){pits.moveRoll({measurement:paint()})}
 function pause(){
  stop();
  if(pass){pass.pause();draw()}
 }
 function tick(now){
  frame=null;
  if(document.hidden||document.querySelector('dialog[open]')){pause();return}
  pass.advance(Math.min(.32,Math.max(0,(now-last)/1000)));last=now;
  draw();
  if(pass.power||pass.spin||pass.travel)frame=requestAnimationFrame(tick);
 }
 function move(){
  if(!pass)return;
  draw();
  if(frame==null&&(pass.power||pass.spin||pass.travel)){
   last=performance.now();
   frame=requestAnimationFrame(tick);
  }
 }
 function advance(to){
  if(!pass)return;
  if(to>0)pass.motor(true);
  pass.request(to);move();
 }
 function trigger(value,click){
  if(!pass)return;
  if(click==='motor')power.click();
  else if(click)auto.click();
  else advance(value);
 }
 $('truerStock').onclick=()=>ui.tune('wheels');
 power.onclick=()=>{pass.motor(!pass.power);move()};
 auto.onclick=()=>advance(pass.feed?0:1);
 feed.oninput=()=>advance(+feed.value/1000);
 $('truerReset').onclick=()=>{stop();pass.reset();draw()};
 $('truerLess').onclick=()=>{pass.select(pass.index-1);draw()};
 $('truerMore').onclick=()=>{pass.select(pass.index+1);draw()};
 fit.onclick=()=>{
  if(!pass?.ready)return;
  if(ui.fitTrued(pass))inspect();
  else write('truerNote','Пара изменилась. Откройте станок заново.');
 };
 window.addEventListener('blur',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 return {
  get spindle(){return pass?.spin?pass:null},
  open(entry){
   if(pass?.source!==entry.wear){
    stop();pass=new TruingPass(entry.wear);
   }
   $('truerPanel').hidden=$('truerBar').hidden=false;
   write('truerStock',entry.wear.wheels.rim.name+' · '+(entry.profile.tyres==='colour'?'цветная':'чёрная')+' · мм');
   entry.turnGauge=trigger;
   return paint();
  },
  close(){
   stop();pass=null;
   $('truerPanel').hidden=$('truerBar').hidden=true;
  },
  handle(action){
   if(action==='up'||action==='down'){
    // Take up the free travel in five steps, then allow fine adjustment.
    if(!pass.target?.safe)return;
    const first=(pass.park-Math.max(...pass.radii))/pass.stroke;
    const value=action==='up'?(pass.feed<first?Math.min(first,pass.feed+.2):pass.feed+.005):
     pass.feed-(pass.feed>first?.005:.2);
    advance(Math.max(0,Math.min(1,value)));return;
   }
   const id={left:'truerLess',right:'truerMore',accept:'truerPower',inspect:'truerAuto',
    start:'truerFit',prev:'truerReset',next:'truerStock'}[action];
   if(id)$(id).click();
  }
 };
}

import {diameters,measureAt,opening,leafStep} from './bench-measure.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=3)=>n.toFixed(d).replace('.',',')+' мм';
const um=(n,d=3)=>fmt(n/1000,d);

export function measureControls(pits,refresh){
 const pick=[...$('measurePick').querySelectorAll('button')],range=$('measureRange'),action=$('measureAction');
 let tyres,station='left',selection,frame;
 const isWheel=()=>!!selection.diameter;
 function stop(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
 }
 function show(m,move=true){
  selection=m;
  const wheel=isWheel(),tip=$('measureNote');
  range.min=wheel?m.diameter:leafStep;
  range.max=wheel?opening:5000;
  range.step=wheel?1:leafStep;
  range.value=m.value;
  $('measureLess').disabled=m.value===+range.min;
  $('measureMore').disabled=m.value===+range.max;
  $('measureTitle').textContent=wheel?'Микрометр':'Набор щупов';
  $('measureType').textContent=wheel?'Между пятками':'Толщина щупа';
  $('measureValue').textContent=um(m.value,wheel?3:2);
  range.setAttribute('aria-valuetext',$('measureValue').textContent);
  $('measureFit').hidden=wheel;
  action.textContent=wheel?m.contact?'Развести':'Свести':m.insert?'Вынуть':'Проверить';
  const sign=m.side<0?'слева':'справа';
  const where=station==='gear'?'Под шестернёй':'Под шасси '+sign;
  tip.className=wheel?(m.contact?'ok':''):m.insert?(m.pass?'ok':'warn'):'';
  tip.textContent=wheel?(m.contact?'Касание без сжатия резины.':'До касания ещё '+um(m.value-m.diameter)+'.'):
   !m.insert?where+'. Введите щуп для проверки.':
   m.gap<=1e-9?(station==='gear'?'Шестерня':'Шасси')+' касается полотна.':
   where+' щуп '+um(m.value,2)+(m.pass?' проходит.':' не проходит.');
  if(move)pits.moveRoll({measurement:m});
 }
 function adjust(value){
  stop();show(measureAt(tyres,station,value));
 }
 function toggle(){
  stop();
  if(!isWheel()){
   show(measureAt(tyres,station,selection.value,!selection.insert));return;
  }
  const from=selection.value,to=selection.contact?opening:selection.diameter;
  const start=performance.now();
  function turn(now){
   const f=Math.min(1,Math.max(0,(now-start)/460));
   show(measureAt(tyres,station,from+(to-from)*f*(2-f)));
   frame=f===1?null:requestAnimationFrame(turn);
  }
  frame=requestAnimationFrame(turn);
 }
 function choose(part){
  if(part===station||!measureAt(tyres,part))return;
  stop();station=part;selection=null;refresh(true);
 }
 function open(entry){
  tyres=entry.wear;
  $('measurePanel').hidden=$('measureBar').hidden=false;
  if(station==='gear'&&tyres.gearGap==null)station='frame';
  const pair=diameters(tyres);
  const values={left:um(pair.left),right:um(pair.right),frame:fmt(tyres.clearance),gear:fmt(Math.max(0,tyres.gearGap??0))};
  for(const b of pick){
   const part=b.dataset.station;
   b.hidden=part==='gear'&&tyres.gearGap==null;
   b.ariaPressed=String(part===station);b.querySelector('b').textContent=values[part];
  }
  $('measureDelta').textContent='Разница диаметров  ·  '+um(pair.delta);
  show(measureAt(tyres,station,selection?.value,selection?.insert),false);
  entry.turnGauge=(value,click)=>{
   if(click)toggle();
   else if(isWheel())adjust(value);
   else show(measureAt(tyres,station,selection.value,value>0));
  };
  return selection;
 }
 function close(){
  stop();tyres=selection=null;station='left';
  $('measurePanel').hidden=$('measureBar').hidden=true;
 }
 function handle(key){
  const choices=pick.filter(b=>!b.hidden);
  const n=choices.findIndex(b=>b.dataset.station===station);
  const step=isWheel()?1:leafStep;
  if(key==='up'||key==='down')choices[(n+choices.length+(key==='up'?-1:1))%choices.length].click();
  if(key==='left'||key==='right')adjust(selection.value+(key==='right'?step:-step));
  if(key==='accept'||key==='start')toggle();
  if(key==='next')adjust(+range.max);
  if(key==='prev'||key==='inspect'){
   if(isWheel())adjust(selection.diameter);
   else $('measureFit').click();
  }
 }
 for(const b of pick)b.onclick=()=>choose(b.dataset.station);
 $('measureLess').onclick=()=>handle('left');
 $('measureMore').onclick=()=>handle('right');
 $('measureFit').onclick=()=>show(measureAt(tyres,station,null,true));
 range.oninput=()=>adjust(+range.value);
 action.onclick=toggle;
 return {open,close,handle};
}

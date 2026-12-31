import {meshFit,meshReading} from './mesh-fit.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=0)=>n.toFixed(d).replace('.',',');
const microns=n=>fmt(n*1000)+' мкм';

export function meshMeter(ui,move){
 const slider=$('meshSet'),apply=$('meshApply'),rock=$('meshRock'),panel=$('meshPanel');
 let fit,reverse=false,y;
 function preview(){
  const {car,mechanics,damage,out}=ui.session();
  fit=meshFit(car,mechanics,damage,Number(slider.value)/100);
  const {low,high,tight,slack,seat,loose}=fit;
  const dirty=seat!==mechanics.motorSeat,blocked=low<0&&seat!==0;
  panel.classList.toggle('warn',tight||slack);
  $('meshStatus').textContent=low<0?'Зажато':tight&&slack?'Биение':tight?'Тесно':slack?'Люфт':'В норме';
  $('meshLimit').textContent='15 … '+microns(loose);
  $('meshRange').textContent=fmt(low*1000)+' … '+microns(high);
  $('rollLength').textContent=microns(fit.runout);
  $('meshShift').textContent=(seat>0?'+':'')+fmt(seat,2)+' мм';
  slider.setAttribute('aria-valuetext',$('meshShift').textContent);
  apply.disabled=!dirty||blocked||out;
  apply.textContent=dirty?'Закрепить':'Закреплено';
  $('meshZero').disabled=!seat;
  $('meshNote').textContent=out?'Сначала верните модель в паз.':
   blocked?'Зубья упираются друг в друга. Отодвиньте мотор.':
   high-low>loose-.015?'Разброс слишком велик. Проверьте ось и опоры.':
   tight?'Малый зазор. Отодвиньте мотор от оси.':
   slack?(mechanics.gear>=.8?'Зубья изношены. Проверьте пару.':'Большой свободный ход. Подвиньте мотор к оси.'):
   dirty?'Примерка. Закрепите мотор, чтобы сохранить сдвиг.':
   'При полном обороте оси зазор в допуске.';
  const min=Math.min(-.005,low-.008),max=Math.max(.14,high+.008);
  y=mm=>83-73*(mm-min)/(max-min);
  $('meshSafe').setAttribute('y',y(loose));
  $('meshSafe').setAttribute('height',y(.015)-y(loose));
  const trace=[];
  for(let i=0;i<=72;i++)trace.push((9+282*i/72)+','+y(meshReading(fit,i*5).gap));
  $('meshTrace').setAttribute('d','M'+trace.join('L'));
  $('meshGraph').setAttribute('aria-label','Зазор за оборот оси '+$('meshRange').textContent+
   '. Допуск 15 … '+microns(loose));
 }
 function read(degrees){
  const r=meshReading(fit,degrees,reverse),x=9+282*degrees/360;
  $('meshGap').textContent=fmt(1000*r.gap,1)+' мкм';
  $('meshArc').textContent=fmt(r.free*180/Math.PI,2)+'°';
  $('meshDot').setAttribute('cx',x);
  $('meshDot').setAttribute('cy',y(r.gap));
  $('meshCursor').setAttribute('d','M'+x+' 7V84');
  $('meshDot').setAttribute('fill',r.gap<.015||r.gap>fit.loose?'#cc3927':'#08735f');
  rock.disabled=!r.free;
  rock.ariaPressed=String(reverse);
  rock.textContent=reverse?'Вернуть трибку':'Покачать трибку';
  return r;
 }
 function shift(value){slider.value=value;preview();move()}
 slider.oninput=()=>shift(slider.value);
 rock.onclick=()=>{reverse=!reverse;move()};
 $('meshZero').onclick=()=>shift(0);
 apply.onclick=()=>{
  if(ui.setSeat(fit.seat)){preview();move()}
 };
 return {
  open(){
   if(panel.hidden){slider.value=Math.round(ui.session().mechanics.motorSeat*100);reverse=false}
   panel.hidden=false;preview();
  },
  close(){panel.hidden=true;fit=null},
  adjust:step=>shift(+slider.value+step),
  read
 };
}

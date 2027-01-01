import {TyreSet,bedGain} from './wear.js';
import {diameters} from './bench-measure.js';
import {materials,cuts} from './wheel-kit.js';
const $=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toFixed(d).replace('.',',');
function signed(value){
 const hundredths=Math.round(value*100);
 return (hundredths>0?'+':hundredths<0?'−':'')+fmt(Math.abs(hundredths)/100);
}
export const gripEffect=t=>signed(100*t.treatmentGrip)+' %';
export function gearWarning(t){
 if(t.gearGap===null||t.gearGap>1e-9)return '';
 if(!t.clearsGearWhenNew){
  return 'Шестерня задевает полотно даже на новой паре. Нужен диаметр колёс больше '+fmt(2*t.gearRadius)+' мм или меньшая ведомая шестерня.';
 }
 return 'Шестерня задевает полотно. На новой паре зазор '+fmt(t.freshRadius-t.gearRadius)+' мм.';
}
export function wheelTime(seconds){
 if(seconds<=0)return '0 с';
 if(seconds<1)return '< 1 с';
 const total=Math.round(seconds),minutes=Math.floor(total/60),rest=total%60;
 return [minutes&&minutes+' мин',rest&&rest+' с'].filter(Boolean).join(' ');
}

// The slider is an offset from the present. Before the limit report the
// time left at that offset, afterwards identify the original first contact.
export function forecastNote({seconds,gear},minutes){
 const left=seconds-60*minutes;
 const part=gear?'Шестерня':'Шасси';
 if(seconds<=0)return {critical:true,text:part+' уже задевает полотно.'};
 if(left<=1e-5)return {critical:true,text:part+' коснётся полотна через '+wheelTime(seconds)+' при 8 м/с.'};
 return {critical:false,text:'При 8 м/с до касания '+(gear?'шестернёй':'шасси')+
  (minutes?' останется ':' осталось ')+wheelTime(left)+'.'};
}

// The machine has 0.1 mm diameter steps. Its largest reachable common
// diameter takes the least material off the more worn side.
export function matchCut(t){
 if(Math.abs(t.leftLoss-t.rightLoss)<.0025)return null;
 let best=null;
 for(const cut of cuts){
  if(cut<=t.clearance+1e-9&&cut>(best??0))best=cut;
 }
 return best;
}
// Both the lathe and the repair cutaway start from the fitted pair.
export function forecastPair(profile,installed,minutes){
 const pair=Object.assign(new TyreSet(profile.id,profile.setup),installed);
 pair.advance(minutes*60);
 return pair;
}
export function lathe(profile,installed){
 const {wheels}=profile;
 const {rim,axle}=wheels;
 const minutes=+$('wheelTime').value;
 const warning=gearWarning(installed);
 const note=warning?{critical:true,text:warning}:forecastNote(installed.firstContact,minutes);
 const t=forecastPair(profile,installed,minutes);
 const sizes=diameters(t);
 $('wheelLeft').textContent=fmt(sizes.left/1000,3)+' мм';
 $('wheelRight').textContent=fmt(sizes.right/1000,3)+' мм';
 $('wheelDiff').textContent=fmt(sizes.delta/1000,3)+' мм';
 $('wheelBedL').textContent=fmt(100*t.bedLeft,1)+' %';
 $('wheelBedR').textContent=fmt(100*t.bedRight,1)+' %';
 $('wheelBedGain').textContent=signed(100*bedGain*t.bedAt())+' %';
 $('wheelTimeValue').textContent=minutes?'+'+minutes+' мин':'Сейчас';
 $('wheelSpec').textContent=rim.name+' · '+materials[rim.material]+' · ширина '+fmt(rim.width,1)+
  ' мм · ось '+fmt(axle)+' мм · '+(rim.measured?'':'≈ ')+fmt(rim.grams)+' г за пару дисков';
 const stats=$('wheelForecast');
 stats.replaceChildren();
 for(const [label,value,unit='мм'] of [
  [minutes?'За оборот':'Ø средний',minutes?profile.rollout/t.ratio:t.diameter],['Клиренс',t.clearance],
  ['Слой резины',t.freshRadius-Math.max(t.leftLoss,t.rightLoss)-rim.diameter/2],
  t.gearGap===null?['До касания',t.reserve,'с']:['Под шестернёй',t.gearGap]]){
  const cell=document.createElement('span'),b=document.createElement('b');
  b.textContent=unit==='с'?wheelTime(value):fmt(value,Math.abs(value)<.01?3:2)+' '+unit;
  if(value<=.001)b.className='critical';
  cell.append(label,b);stats.append(cell);
 }
 $('wheelLimit').classList.toggle('critical',note.critical);
 $('wheelLimit').textContent=note.text;
 $('wheelCoatTitle').textContent='Эффект пропитки'+(minutes?' · +'+minutes+' мин':'');
 $('wheelGrip').textContent=gripEffect(t);
 $('wheelGrip').classList.toggle('positive',t.treatmentGrip>=.00005);
 $('wheelDrag').textContent=signed(t.treatmentDrag)+' м/с²';
 const ctx=$('wheelDrawing').getContext('2d');
 ctx.save();ctx.scale(2,2);
 ctx.clearRect(0,0,180,132);
 ctx.translate(89,121);
 const scale=5.8,r=t.diameter*scale/2,d=rim.diameter*scale/2,shaft=axle*scale/2;
 function line(a,b,x,y,color,width=1){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.stroke();
 }
 function circle(size,fill,edge,width=1){
  ctx.beginPath();ctx.arc(0,0,size,0,Math.PI*2);
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
 }
 const steel=ctx.createLinearGradient(-18,-31,17,28);
 for(const [offset,color] of [[0,'#526780'],[.35,'#c7d7e8'],[.53,'#849ab2'],[.75,'#eef5ff'],[1,'#577089']])steel.addColorStop(offset,color);
 ctx.fillStyle='#334155';ctx.fillRect(-82,0,164,5);
 line(-82,0,82,0,'#a1bbd0');
 ctx.translate(0,-r);
 const plastic=rim.material==='plastic'||rim.material==='carbon';
 circle(r,profile.tyres==='colour'?'#ad4928':'#090d14','#8291a6');
 if(t.loss>0){
  ctx.setLineDash([2,4]);circle(wheels.radius*scale,null,'#f99956');ctx.setLineDash([]);
 }
 circle(d,plastic?'#283449':steel,'#b1bfcf');
 circle(d-3,'#151c27',plastic?'#415167':'#a8b7c8');
 circle(d-5,steel);
 circle(shaft+4,'#445069','#f1f5f9');
 circle(shaft,'#131d29','#9db0c8');
 if(t.gearRadius){
  ctx.setLineDash([3,3]);circle(t.gearRadius*scale,null,t.gearGap<=0?'#ff6047':'#ffc17b',1.5);ctx.setLineDash([]);
 }
 const y=r-scale*t.clearance;
 line(-74,y,-r-3,y,'#54dfc9',2);
 line(0,-r,73,-r,'#8596ad');
 line(68,-r,68,r,'#92a9ba');
 for(const k of [-1,1])line(64,k*r-k*4,72,k*r+k*4,'#d7e8ee');
 ctx.restore();return t;
}

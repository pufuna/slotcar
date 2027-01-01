import {archFit} from './shell-fit.js';
import {standings} from './heat.js';
import {lapSetup,setupAtLine,setupBest} from './lap-setup.js';
import {laneNumber} from './track.js';
import {paletteIndex,stripeColor} from './lanes.js';
import {motorTenths} from './run-readings.js';
import {applicable} from './mechanics.js';

const fixed=(x,n=3)=>x.toFixed(n).replace('.',',');
const clock=x=>x==null?'—':fixed(x);
const ms=x=>Math.round(x*1000);
function bestOf(laps){
 let best=null;
 for(const {time} of laps)if(best==null||time<best)best=time;
 return best;
}
function history(own,course){
 const current=lapSetup(own.car),best=setupBest(own.laps,own.car);
 const rows=own.laps.slice(-7).reverse().map((lap,i)=>{
  const place=own.laps.length-i,first=clock(ms(lap.time)/1000);
  if(lap.mixed)return {place,first,second:'Сервис',best:false};
  if(setupAtLine(lap,own.car).key!==current.key)return {place,first,second:'Другая сборка',best:false};
  const diff=ms(lap.time)-ms(best);
  return {place,first,second:diff?'+'+fixed(diff/1000):'Лучший',best:!diff};
 });
 return {title:'Мои круги',note:'Дорожка '+laneNumber(own.index,course),history:true,
  headers:['Круг','Время, с','К лучшему, с'],rows};
}

// The live order must use the very same tiebreaks and credited distance
// as the race office. A qualifying attempt can contain more than 8 pilots.
export function timingRows({own,watch=own,course,opponents=[],heat,name,network,group}){
 if(group){
  const rows=group.rows().map(({s,lane,laps,best})=>({
   lane,name:name(s),place:s===own?'●':'',focus:s===own,watch:watch!==own&&watch===s,first:laps,second:clock(best)
  }));
  return {title:'Тренировка',note:'По дорожкам',headers:['','Пилот','Круги','Лучший, с'],rows};
 }
 if(!heat&&!network&&!opponents.length)return history(own,course);
 const qual=heat?.qual,focus=heat?.spectator?watch:own;
 const entries=heat?heat.rows():standings([own,...opponents.map(o=>o.rival)]).map(s=>({
  s,lane:laneNumber(s.index,course),name:name(s),laps:s.laps.length,best:bestOf(s.laps)
 }));
 const rows=entries.map((r,i)=>{
  const s=heat?heat.sessions[r.id]:r.s;
  const laps=heat&&!qual?fixed(r.laps+r.part):r.laps;
  return {lane:r.lane,name:r.name,place:i+1,focus:s===focus,watch:watch!==focus&&watch===s,
   first:r.dsq?'ДСК':qual?clock(r.best):laps,second:qual?r.laps:clock(r.best)};
 });
 const here=rows.findIndex(r=>r.focus);
 const start=Math.max(1,Math.min(rows.length-7,here-3));
 return {title:heat?.title??'Позиции',note:here<0?'':(here+1)+' / '+rows.length,
  headers:['№','Пилот',qual?'Лучший, с':heat?'Зачёт, кр.':'Круги',qual?'Круги':'Лучший, с'],
  rows:rows.length>8?[rows[0],...rows.slice(start,start+7)]:rows};
}

export function conditionData(s){
 const temp=motorTenths(s);
 const t=s.tyres,m=s.mechanics,d=s.damage;
 const wear=[['Шины',t.initial>0?1-t.clearance/t.initial:1],['Опоры оси',m.support],
  ['Трибка и ведомая',m.gear],['Подшипники мотора',m.bearing]];
 if(applicable(s.car,'brushes'))wear.push(['Щётки мотора',m.carbon],['Коллектор',m.collector]);
 const dims=[['Клиренс',fixed(t.clearance,2)+' мм',t.clearance<.18]];
 if(t.gearGap!=null)dims.push(['Под шестернёй',fixed(t.gearGap,2)+' мм',t.gearGap<=0]);
 const diameter=loss=>fixed(2*(t.freshRadius-loss),2);
 dims.push(['Ø Л / П',diameter(t.leftLoss)+' / '+diameter(t.rightLoss)+' мм'],
  ['Мотор',temp==null?'—':'≈ '+(temp/10).toFixed(1).replace('.',',')+' °C'],['Остаток смазки',Math.round(100*(1-m.dry))+'%',m.dry>=.8]);
 if(d.body&&s.archDrag!==false&&(d.foldL||d.foldR)){
  const l=archFit(s.car.id,d,t,-1,s.roundShoulder).compression;
  const r=archFit(s.car.id,d,t,1,s.roundShoulder).compression;
  if(l||r)dims.push(['Трёт шину',l&&r?'Обе арки':l?'Левая арка':'Правая арка',true]);
 }
 return {dims,wear,damage:[['Кузов',d.body],['Ось',d.axle],['Токосъёмник',d.brush]]};
}

// Sightline from the tag anchor to the camera against the road ribbon.
// Do not tag a car through an upper deck. The near road itself is below
// the anchor. Only used for cars in front of the camera, with names on.
export function covered(point,eye,{road,halfDeck}){
 const dy=eye.y-point.y;
 if(dy<=0)return false;
 const dx=eye.x-point.x,dz=eye.z-point.z,r2=halfDeck*halfDeck;
 for(let i=0;i<road.length;i+=2){
  const p=road[i],h=p.y-point.y;
  if(h<=0||h>=dy)continue;
  if((point.x+dx*h/dy-p.x)**2+(point.z+dz*h/dy-p.z)**2<r2)return true;
 }
 return false;
}

// Place the followed car first, then use the nearest free slot above
// each model. Omit a tag if it cannot fit, never move a model or camera.
export function layoutTags(items,w,h,blocked=[]){
 const result=[],taken=blocked.slice();
 for(const item of items){
  const {x,y,width}=item;
  if(x<0||x>w||y<0||y>h||width>w-10)continue;
  search:for(const rise of [36,63,90,117])for(const dx of [0,width*.6,-width*.6]){
   const top=Math.round(y-rise),left=Math.max(5,Math.min(w-width-5,Math.round(x+dx-width/2)));
   const right=left+width,bottom=top+22;
   if(top<4||x<left-22||x>right+22||taken.some(b=>
    left<b.right+3&&right>b.left-3&&top<b.bottom+3&&bottom>b.top-3))continue;
   taken.push({top,left,right,bottom});result.push({...item,left,top});break search;
  }
 }
 return result;
}

export function laneInk(n,lanes){
 return {background:stripeColor(n,lanes),color:[1,3,5].includes(paletteIndex(n,lanes))?'#241d17':'white'};
}

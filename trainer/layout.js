import {section} from './lanes.js';
import {rounded} from './venues.js';

// Editable dimensions are integer centimetres, positive Y away from the drivers.
// Points 1 and 2 bound the pilot straight. Radius is measured on its centreline.
export const templates=[
 ['Клубная',[[-600,0,110],[600,0,110],[600,510,100],[200,510,95],[200,220,95],[-200,220,95],[-200,510,100],[-600,510,100]]],
 ['Восьмёрка',[[-670,0,110],[670,0,110],[670,230,90],[-670,570,100],[-670,770,90],[670,770,90],[670,570,100],[-670,230,90]]],
 ['Скоростная',[[-700,0,155],[700,0,155],[700,400,165],[-700,400,165]]],
 ['Змейка',[[-775,0,90],[775,0,110],[775,540,100],[450,540,90],[450,210,90],[150,210,90],[150,540,90],[-150,540,90],[-150,210,90],[-450,210,90],[-450,540,90],[-775,540,100]]]
];
export function template(index=0,lanes=8,spacing=120){
 const [name,nodes]=templates[index];
 return {version:2,lanes,spacing,name,nodes:structuredClone(nodes),start:50,reverse:true,upper:0};
}
// §5.1.3. Radius is entered at the centreline. Round up to whole cm.
export const minRadius=p=>p.version===1?65:25+Math.ceil((p.lanes-1)*p.spacing/20);
function requireValue(ok,why){if(!ok)throw Error(why)}
const range=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
export function readLayout(value){
 const current=value?.version===2;
 requireValue(current?range(value.lanes,4,8)&&range(value.spacing,104,130):
  value?.version===1&&value.lanes===undefined&&value.spacing===undefined,
  'Нужен формат 1 или 2. Для версии 2 укажи от 4 до 8 дорожек и шаг от 104 до 130 мм.');
 const minimum=minRadius(value);
 requireValue(Array.isArray(value.nodes)&&range(value.nodes.length,4,28),'Нужны от 4 до 28 точек.');
 const {name,start,reverse,upper}=value;
 requireValue(typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=32&&/^[\p{L}\p{N} .()«»№–—_-]+$/u.test(name),'Название до 32 знаков. Используй буквы, цифры и пробелы.');
 requireValue(range(start,5,95)&&typeof reverse==='boolean'&&range(upper,0,1),'Проверь положение старта и направление.');
 const nodes=value.nodes.map((p,i)=>{
  requireValue(Array.isArray(p)&&p.length===3&&range(p[0],-1000,1000)&&range(p[1],i<2?0:115,i<2?0:800)&&range(p[2],minimum,350),
   'Точка '+(i+1)+'. X от −1000 до 1000, Y от 115 до 800, радиус от '+minimum+' до 350 см. Для первых двух точек Y = 0.');
  return [...p];
 });
 const common={name,nodes,start,reverse,upper};
 return current?{version:2,lanes:value.lanes,spacing:value.spacing,...common}:{version:1,...common};
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function cut(points,i){
 const n=points.length,a=points[(i+n-1)%n],b=points[i],c=points[(i+1)%n];
 const incoming=Math.atan2(b[1]-a[1],b[0]-a[0]),outgoing=Math.atan2(c[1]-b[1],c[0]-b[0]);
 return b[2]*Math.tan(Math.acos(Math.cos(outgoing-incoming))/2);
}
// Find stretches whose decks could touch. Sample by distance, keeping
// a 4 cm safety margin. Adjacent samples along the same bend are excluded.
function clearance(path,total,upper,gap){
 const step=.04,grid=new Map(),samples=[];
 let dist=0,next=0;
 for(let i=0;i<path.length;i++){
  const a=path[i],b=path[(i+1)%path.length],d=length(a,b);
  while(next<dist+d){
   const f=(next-dist)/d;
   samples.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,next]);
   next+=step;
  }
  dist+=d;
 }
 let lo=Infinity,hi=-Infinity,otherLo=Infinity,otherHi=-Infinity,cross=false;
 for(const p of samples){
  const [x,y,t]=p,k=Math.floor(x/gap)+64*Math.floor(y/gap);
  for(let dy=-64;dy<=64;dy+=64)for(let dx=-1;dx<=1;dx++){
   const bucket=grid.get(k+dy+dx);
   if(!bucket)continue;
   for(const [a,b,s] of bucket){
    if(t-s<1.6||total-(t-s)<1.6)continue;
    const d2=(a-x)**2+(b-y)**2;
    if(d2>=gap**2)continue;
    if(d2<.04**2)cross=true;
    const l=upper?t:s,r=upper?s:t;
    lo=Math.min(l,lo);hi=Math.max(l,hi);
    otherLo=Math.min(r,otherLo);otherHi=Math.max(r,otherHi);
   }
  }
  if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(p);
 }
 if(lo===Infinity)return [];
 requireValue(cross,'Полотна сближаются. Оставь между осями не меньше '+Math.round(gap*1000)+' мм.');
 const run=3.2;
 requireValue(hi-lo<6&&otherHi-otherLo<6&&lo>run&&hi+run<total&&(hi+run<otherLo||otherHi<lo-run),
  'Нужен один мост и по 320 см на оба склона. Попробуй поменять верхнюю ветвь.');
 return [[lo-run,lo,hi,hi+run,.235]];
}
function identity(plan){
 // Stable record key. Equality is always checked on the actual plan as well.
 let x=0,y=0;
 for(const c of JSON.stringify(plan)){x=Math.imul(x^c.charCodeAt(0),16777619);y=Math.imul(y,31)+c.charCodeAt(0)|0}
 return 'local-'+(x>>>0).toString(36)+'-'+(y>>>0).toString(36);
}
export function design(data){
 const plan=readLayout(data),p=plan.nodes.map(([x,y,r])=>[x/100,-y/100,r/100]);
 const cuts=p.map((_,i)=>cut(p,i));
 p.forEach((v,i)=>{
  const j=(i+1)%p.length,d=length(v,p[j]);
  requireValue(d>.2&&cuts[i]+cuts[j]<=d+1e-7,'Точки '+(i+1)+' и '+(j+1)+' слишком близко. Уменьши радиус или раздвинь их.');
 });
 const a=p[0][0]+cuts[0],b=p[1][0]-cuts[1];
 const deck=section(plan),staging=deck.lanes*51+12;
 requireValue(b-a>=staging/100,'Для постов пилотов оставь '+staging+' см прямой между дугами точек 1 и 2.');
 const x=a+(b-a)*plan.start/100;
 const points=[[x,0],...p.slice(1),p[0]];
 const path=rounded(points);
 const total=path.reduce((sum,v,i)=>sum+length(v,path[(i+1)%path.length]),0);
 requireValue(total>=14&&total<=70,'Допустимая длина от 14 до 70 метров.');
 const spans=clearance(path,total,plan.upper,2*deck.halfDeck+.04);
 const pilot=(a+b)/2;
 if(spans.length){
  const [s,,,end]=spans[0];
  requireValue(s>b-x&&end<total-(x-a),'Мост заходит на прямую пилотов. Переключи верхнюю ветвь.');
 }
 return {id:identity(plan),plan,points,spans,reverse:plan.reverse,stationX:pilot,
  name:plan.name,city:'Своя',address:spans.length?'Мост':'Один уровень',
  wall:0x345268,railColor:0x163746,surface:'#b7b6ac',floor:'#526579',sign:plan.name,
  // A pair of eased 3.2 m ramps adds about 20 mm to planar length.
  length:Math.round((total+(spans.length ? .020 : 0))*100)/100};
}

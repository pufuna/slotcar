import {jobName,pitSeconds,serviceMs} from './pit-service.js';
import {csvRows,safeName} from './results.js';

// Measurements only. Never feed these rounded values back into the physics.
// µm for chassis / spur gaps and both diameters, tenths for °C and %.
const milli=x=>Math.round(x*1000);
export function measurements(s){
 const t=s.tyres,d=s.damage;
 return {clearance:milli(t.clearance),gear:t.gearGap==null?null:milli(t.gearGap),
  left:milli(2*(t.freshRadius-t.leftLoss)),right:milli(2*(t.freshRadius-t.rightLoss)),
  temp:Math.round(s.motorTemp*10),brush:milli(d.brush),axle:milli(d.axle),body:milli(d.body)};
}

// A club interval job is fitted before the grid and charged on departure.
// A transferred Russian job is fitted on the last tick of paid time.
// interruptPit has already billed its partial visit at the finish.
export function stintCondition(heat,s){
 const visit=s.pitLog?.at(-1),due=Math.max(0,s.pitTime-s.clock);
 let elapsed=s.serviced;
 const record={start:s.startReadings,end:measurements(s),jobs:s.jobs.slice()};
 if(record.jobs.length||due>1e-8){
  record.model=s.car.id;
  if(heat.qual&&heat.series.config.russian)record.qual=true;
 }
 if(s.pitLog?.[0]?.continued)record.continued=s.pitLog[0].job;
 if(s.clubService)record.club=true;
 if(due>1e-8){
  if(!s.servicing)elapsed-=due;
  else if(visit?.billed==null)elapsed+=(visit?s.pitTime-visit.at:pitSeconds(heat,s.servicing))-due;
  record.pending=s.servicing||'repair';
  record.left=serviceMs(due);
 }
 // Compute the first instalment as the difference. Rounding both halves
 // of a split ticket independently can invent a millisecond.
 record.paid=Math.max(0,serviceMs(elapsed+due)-(record.left??0));
 return record;
}

export const dimensions=[
 ['clearance','Клиренс шасси','мм'],['gear','Под шестернёй','мм'],
 ['left','Левое колесо Ø','мм'],['right','Правое колесо Ø','мм'],
 ['temp','Температура мотора','°C'],['brush','Повреждение щёток','%'],
 ['axle','Повреждение оси','%'],['body','Деформация кузова','%']
];
export function reading(n,unit){
 if(n==null)return '—';
 return (unit==='мм'||unit==='с'?(n/1000).toFixed(3):(n/10).toFixed(1)).replace('.',',');
}
export function serviceText(c){
 const names=c.jobs.map(k=>jobName(k,!!c.qual,c.model));
 if(c.club)names[0]='Ремонт и шины перед стартом';
 if(c.pending&&!(c.club&&c.pending==='repair'))names.push(jobName(c.pending,!!c.qual,c.model));
 if(c.continued)names[0]+=' (продолжение)';
 if(c.left)names[names.length-1]+=' · осталось '+reading(c.left,'с')+' с';
 if(c.free)names.push('После финиша · правка щёток и кузова');
 if(c.newPair)names.push('После финиша · новые шины на Техкоме');
 return names.join(' / ');
}

// Separate sheet, one row per stint, including those without a timed lap.
export function conditionCSV(book){
 const header=['Трасса','Класс','Пилот','Режим','Заезд','Дорожка','Статус'];
 for(const [,name,unit] of dimensions)header.push(name+' на старте, '+unit,name+' в конце, '+unit);
 const data=[[...header,'Сервис, с','Осталось, с','Работы']];
 for(const e of book.entries){
  const c=e.condition;
  const row=[safeName(book.course.city+' · '+book.course.name),book.model,safeName(book.name),book.mode,
   e.round??'',e.lane,!c?'Нет замеров':e.live?'Пауза':'Финиш'];
  for(const [key,,unit] of dimensions)for(const state of [c?.start,c?.end]){
   row.push(state?.[key]==null?'':reading(state[key],unit));
  }
  data.push([...row,c?reading(c.paid,'с'):'',c?.left?reading(c.left,'с'):'',c?serviceText(c):'']);
 }
 return csvRows(data);
}

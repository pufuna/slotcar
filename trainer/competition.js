import {safeName,csvRows} from './results.js';
import {pilotNames as names,equipmentLine,abilityName} from './opponents.js';
import {tunedProfile} from './setup.js';
import {newMechanics,operations} from './mechanics.js';
import {compareRU,splitRU,servicing} from './ru-race.js';
import {sequence,centreOut,slots} from './lanes.js';
import {laneIndex,laneNumber,venues} from './track.js';
import {Session,dt,cooled} from './simulation.js';
import {RubberLane} from './rubber.js';
import {driver} from './racing.js';
import {intact,worst} from './damage.js';
import {Contacts} from './collisions.js';

// Public lane numbers, independent of the direction of the centre trace.
export const rotation=sequence(8);
const cycles=new Map([4,5,6,7,8].map(n=>[n,{order:sequence(n),grid:centreOut(n)}]));
export const widthOf=series=>series.config.laneCount??8;
export const serviceSeconds=3;
export function service(pilot){
 pilot.damage=intact();pilot.wear=0;pilot.exposure=0;pilot.pit=true;
}
const empty=()=>({laps:0,part:0,best:null,offs:0,impacts:0,seconds:0,lapOffs:0});
export function createSeries(config){
 const n=slots(venues.find(v=>v.id===config.course));
 if(![n,n*2].includes(config.count)||config.lane!=null&&(!Number.isInteger(config.lane)||config.lane<1||config.lane>n))throw RangeError('Проверь состав заезда и дорожку квалификации.');
 config={...config,laneCount:n};
 if(config.russian){
  const short=config.career?.short;
  const duration=Number.isInteger(config.duration)&&config.duration%60===0&&config.duration>=60&&config.duration<=1200?config.duration:60;
  config={...config,qual:short?30:60,duration:short?15:duration};
 }
 const pilots=Array.from({length:config.count},(_,id)=>({
  id,name:id?names[id-1]:config.name||'Вы',score:empty(),wear:0,damage:intact(),history:[]
 }));
 return {config,pilots,phase:'qual',round:0,groups:[pilots.map(p=>p.id)]};
}
export function assignedLane(series,id){
 if(series.phase==='qual')return series.config.lane;
 const group=series.groups.find(g=>g.includes(id));
 if(!group)return null;
 const {order,grid}=cycles.get(widthOf(series));
 const first=(series.groups[series.choiceGroup]===group?series.grid:grid)[group.indexOf(id)];
 return order[(order.indexOf(first)+series.round)%order.length];
}
export function freeLanes(series){
 if(!series.config.russian||series.tried||series.phase!=='final'||series.round!==0||series.done)return [];
 const group=series.groups.find(g=>g.includes(0));
 return group?cycles.get(widthOf(series)).grid.slice(group.indexOf(0)):[];
}
export function pickLane(series,lane){
 const available=freeLanes(series);
 if(!available.includes(lane))return false;
 const {grid}=cycles.get(widthOf(series));
 const index=grid.length-available.length;
 series.grid=grid.slice();series.grid.splice(grid.indexOf(lane),1);series.grid.splice(index,0,lane);
 series.choiceGroup=series.groups.findIndex(g=>g.includes(0));return true;
}
export const stageName=(phase,group,count)=>phase==='qual'?'Квалификация':
 (phase==='semi'?'Полуфинал':'Финал')+(count===2?(group?' Б':' А'):'');
export function compareRows(a,b,qual){
 const time=(a.best??Infinity)-(b.best??Infinity);
 const distance=b.laps-a.laps||b.part-a.part;
 return (qual?time||distance:distance||time)||a.offs-b.offs||a.id-b.id;
}
function result(p,s){
 const old=p.score;
 let best=old.best;
 for(const lap of s.laps)best=best==null?lap.time:Math.min(best,lap.time);
 return {laps:old.laps+s.laps.length,part:s.started?s.s/s.track.length:0,
  seconds:s.lapTime,lapOffs:s.lapOffs,best,offs:old.offs+s.offs,impacts:old.impacts+s.impacts};
}
function ordered(series,group,sessions){
 return group.map(id=>{
  const p=series.pilots[id],s=sessions?.[id];
  return {id,name:p.name,seed:p.seed,times:series.phase==='qual'&&series.config.russian?s.laps.map(l=>l.time):null,lane:assignedLane(series,id),...(s?result(p,s):p.score)};
 }).sort((a,b)=>(series.config.russian?compareRU:compareRows)(a,b,series.phase==='qual'));
}
function advanceSeries(series,order){
 const n=widthOf(series);
 if(series.round===n-1&&series.phase==='final'){series.done=true;return}
 if(series.phase!=='qual'&&series.round<n-1){series.round++;return}
 if(series.config.russian)splitRU(series,order);
 else if(series.phase==='qual'){
  const ids=order[0].map(r=>r.id);
  if(ids.length===n){series.phase='final';series.groups=[ids]}
  else{
   series.phase='semi';
   // Snake seeding keeps the two groups balanced.
   series.groups=[[],[]];
   ids.forEach((id,i)=>series.groups[[0,1,1,0][i%4]].push(id));
  }
 }else{
  series.phase='final';
  // For odd sizes the two equal quotas leave one spot in final A.
  // Award it to the better of the two remaining semi-finalists.
  const quota=Math.floor(n/2),rank=(a,b)=>compareRows(a,b,false);
  const a=order.flatMap(group=>group.slice(0,quota));
  const b=order.flatMap(group=>group.slice(quota)).sort(rank);
  if(n%2)a.push(b.shift());
  series.groups=[a.sort(rank),b].map(group=>group.map(r=>r.id));
 }
 series.round=0;series.tried=false;
 for(const group of series.groups)for(const id of group)series.pilots[id].score=empty();
}
export const freshLanes=()=>Array.from({length:8},()=>new RubberLane());
export class TimedHeat{
 constructor(series,course,car,surfaces,random=Math.random,trial=false){
  this.series=series;
  const {config,phase,groups}=series;
  this.trial=trial;this.qual=phase==='qual';this.round=series.round;
  this.pitDuration=serviceSeconds;this.pitTicks=Math.round(serviceSeconds/dt);
  this.spectator=!!series.eliminated?.includes(0);
  this.focus=this.spectator?groups[0][0]:0;
  this.active=groups.findIndex(g=>g.includes(this.focus));
  this.title=trial?'Пробная минута':stageName(phase,this.active,groups.length);
  this.tick=-Math.round(3/dt);
  this.limit=Math.round((trial?60:this.qual?config.qual:config.duration)/dt);
  this.sessions=series.pilots.map(p=>{
   const number=assignedLane(series,p.id);
   if(!number)return null;
   const lane=laneIndex(number,course.id);
   // Qualifying attempts are independent even though all pilots run the
   // same physical lane. Each subsequent group has its own racing surface.
   const bank=groups.findIndex(g=>g.includes(p.id));
   const surface=this.qual&&p.id?new RubberLane():surfaces[bank][lane];
   const spec=config.opponents?.[p.id];
   const profile=spec?tunedProfile(config.model,spec.tyres??'black',spec.setup,spec.shell):car;
   const s=new Session(lane,profile,course,surface);
   s.pilotId=p.id;s.tyres.advance(p.wear,p.wear>0?p.exposure:0);s.motorTemp=p.motorTemp??s.motorTemp;
   s.mechanics=newMechanics(p.mechanics);
   s.jobs=p.pit?['repair']:[];
   s.carried=p.score;
   Object.assign(s.damage,p.damage);
   s.pitTime=p.pit?serviceSeconds:0;s.serviced=s.pitTime;
   if(p.score.seconds>0||p.score.part>0||p.score.laps){
    s.s=p.score.part*s.track.length;s.started=true;
    s.lapStart=-p.score.seconds;s.lapOffs=p.score.lapOffs;
   }
   return s;
  });
  this.player=this.sessions[this.focus];
  this.grids=groups.map(ids=>ids.map(id=>this.sessions[id]));
  this.cars=this.qual?[this.player]:this.grids[this.active];
  this.carsCount=this.qual?series.pilots.length:this.cars.length;
  this.drivers=this.sessions.map((s,i)=>s&&i?driver(s,config.opponents?.[i]?.level??config.level,random):null);
  this.contacts=groups.map(()=>new Contacts());
 }
 get countdown(){return Math.max(0,Math.ceil(-this.tick*dt))}
 get remaining(){return Math.max(0,Math.ceil((this.limit-Math.max(0,this.tick))*dt))}
 rows(group=this.active){
  return this.results?.[group]??ordered(this.series,this.series.groups[group],this.sessions);
 }
 step(gas,brake,choke){
  if(this.results)return;
  if(this.tick<0){this.tick++;return}
  for(const [i,s] of this.sessions.entries()){
   if(!s)continue;
   if(servicing(this,s,!!i))continue;
   if(i)s.tick(this.drivers[i](this.tick),.55);
   else s.tick(gas,brake,choke);
  }
  if(!this.qual)this.grids.forEach((grid,i)=>this.contacts[i].resolve(grid));
  if(++this.tick===this.limit)this.complete();
 }
 complete(){
  if(this.results)return;
  const {series}=this;
  this.results=series.groups.map((g,i)=>this.rows(i));
  if(this.trial){
   for(const s of this.sessions)if(s){
    const p=series.pilots[s.pilotId];
    p.mechanics={...s.mechanics};p.motorTemp=s.motorTemp;p.wear=s.tyres.seconds;p.exposure=s.tyres.exposure;p.damage={...s.damage};s.finish=s.clock;
   }
   series.tried=true;
   return;
  }
  for(const [i,s] of this.sessions.entries()){
   if(!s)continue;
   const p=series.pilots[i],score=result(p,s);
   p.history.push({phase:series.phase,round:this.round,group:series.groups.findIndex(g=>g.includes(i)),
    lane:laneNumber(s.index,s.course.id),score,stint:score.laps+score.part-p.score.laps-p.score.part,
    jobs:s.jobs.slice(),mechanics:{...s.mechanics},brushless:!!s.car.kit?.brushless,
    pit:s.serviced,motorTemp:s.motorTemp,damage:{...s.damage},times:s.laps.map(l=>l.time)});
   p.mechanics={...s.mechanics};
   p.motorTemp=cooled(s.motorTemp,series.config.russian?60:0);
   p.score=score;p.wear=s.tyres.seconds;p.exposure=s.tyres.exposure;p.damage={...s.damage};p.pit=false;
   if(series.config.russian){
    // Permitted free work at lane changes (§2.5.11). Never replace the
    // rear axle or tyres in this break. Preserve pre-service results.
    if(!this.qual&&this.round<widthOf(series)-1){p.damage.brush=0;p.damage.body=0}
   }else if(i&&(worst(p.damage)>.38||s.tyres.clearance<.2)&&!(series.phase==='final'&&this.round===widthOf(series)-1))service(p);
   s.finish=s.clock;
  }
  advanceSeries(series,this.results);
 }
}

// Save only at the interval. A reload starts the next stint at rest.
// Keep the full precision road surface in a compact browser-safe string.
export function saveSurface(lanes){
 return lanes.map(l=>{
  const encode=a=>{
   const b=new Uint8Array(a.buffer);let raw='';
   for(let j=0;j<b.length;j+=8192)raw+=String.fromCharCode(...b.subarray(j,j+8192));
   return btoa(raw);
  };
  return [l.time,encode(l.film),encode(l.warmth),encode(l.lastPass)];
 });
}
export function readSurface(data){
 const lanes=freshLanes();
 lanes.forEach((lane,i)=>{
  const [time,...parts]=data[i];lane.time=time;
  [lane.film,lane.warmth,lane.lastPass].forEach((a,j)=>{
   const bytes=new Uint8Array(a.buffer),raw=atob(parts[j]);
   if(bytes.length!==raw.length)throw Error('surface');
   for(let k=0;k<bytes.length;k++)bytes[k]=raw.charCodeAt(k);
  });
  lane.revision++;
 });
 return lanes;
}

export function protocol(series){
 const n=widthOf(series);
 const rows=[['Этап','Заезд','Место в группе','Пилот','Дорожка','За заезд','Всего кругов','Лучший, с','Сходы','Удары','Сервис, с','Щётки токосъёмника, %','Ось, %','Кузов, %','Мотор, °C (оценка)','Время кругов, с',
  'Работы','Обороты оси, всего','Обороты мотора, всего','Расход смазки, %','Износ опор оси, %',
  'Износ передачи, %','Подшипники мотора, %','Щётки двигателя, %','Коллектор, %','Уровень','Модель и передача']];
 const fmt=n=>n.toFixed(3).replace('.',',');
 const count=Math.max(...series.pilots.map(p=>p.history.length));
 for(let i=0;i<count;i++){
  const sorted=series.pilots.filter(p=>p.history[i]).map(p=>({id:p.id,name:p.name,seed:p.seed,...p.history[i],...p.history[i].score}))
   .sort((a,b)=>a.group-b.group||(series.config.russian?compareRU:compareRows)(a,b,a.phase==='qual'));
  for(const [j,p] of sorted.entries()){
   const name=safeName(p.name);
   const m=p.mechanics,spec=series.config.opponents?.[p.id];
   const car=tunedProfile(series.config.model,spec?spec.tyres:series.config.tyres,spec?.setup??series.config.setup,spec?spec.shell:series.config.shell);
   const jobs=(p.jobs??[]).map(job=>job==='repair'?'Ремонт'+(series.config.russian&&p.phase==='qual'?'':' и шины'):operations[job].action);
   rows.push([stageName(p.phase,p.group,sorted.length/n),p.round+1,(p.phase==='qual'?j:j%n)+1,
    name,p.lane,fmt(p.stint),fmt(p.laps+p.part),p.best?fmt(p.best):'',p.offs,p.impacts,p.pit,...['brush','axle','body'].map(k=>fmt(100*p.damage[k])),p.motorTemp==null?'':fmt(p.motorTemp),p.times.map(fmt).join(' '),
    jobs.join(' / '),m?Math.round(m.axleTurns):'',m?Math.round(m.motorTurns):'',
    ...['dry','support','gear','bearing','carbon','collector'].map(key=>
     !m||p.brushless&&['carbon','collector'].includes(key)?'':fmt(m[key]*100)),
    p.id?abilityName(spec?.level??series.config.level):'Пилот',car?equipmentLine(car):'']);
  }
 }
 return csvRows(rows);
}

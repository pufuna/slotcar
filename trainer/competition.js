import {laneIndex,laneNumber} from './track.js';
import {Session,dt} from './simulation.js';
import {RubberLane} from './rubber.js';
import {driver} from './racing.js';
import {intact,worst} from './damage.js';
import {Contacts} from './collisions.js';

// Public lane numbers, independent of the direction of the centre trace.
export const rotation=[1,3,5,7,8,6,4,2];
const grid=[4,5,3,6,2,7,1,8];
const names=['Илья','Ника','Олег','Саша','Кирилл','Рома','Даша','Павел','Анна','Егор','Денис','Лев','Марк','Ирина','Вадим'];
export const serviceSeconds=3;
export function service(pilot){
 pilot.damage=intact();pilot.wear=0;pilot.pit=true;
}
const empty=()=>({laps:0,part:0,best:null,offs:0,impacts:0,seconds:0,lapOffs:0});
export function createSeries(config){
 const pilots=Array.from({length:config.count},(_,id)=>({
  id,name:id?names[id-1]:config.name||'Вы',score:empty(),wear:0,damage:intact(),history:[]
 }));
 return {config,pilots,phase:'qual',round:0,groups:[pilots.map(p=>p.id)]};
}
export function assignedLane(series,id){
 if(series.phase==='qual')return series.config.lane;
 const group=series.groups.find(g=>g.includes(id));
 const first=grid[group.indexOf(id)];
 return rotation[(rotation.indexOf(first)+series.round)%8];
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
  return {id,name:p.name,lane:assignedLane(series,id),...(s?result(p,s):p.score)};
 }).sort((a,b)=>compareRows(a,b,series.phase==='qual'));
}
function advanceSeries(series,order){
 if(series.round===7&&series.phase==='final'){series.done=true;return}
 if(series.phase!=='qual'&&series.round<7){series.round++;return}
 if(series.phase==='qual'){
  const ids=order[0].map(r=>r.id);
  if(ids.length===8){series.phase='final';series.groups=[ids]}
  else{
   series.phase='semi';
   // Snake seeding keeps the two groups balanced.
   series.groups=[[],[]];
   ids.forEach((id,i)=>series.groups[[0,1,1,0][i%4]].push(id));
  }
 }else{
  series.phase='final';
  series.groups=[0,4].map(first=>order.flatMap(group=>group.slice(first,first+4))
   .sort((a,b)=>compareRows(a,b,false)).map(r=>r.id));
 }
 series.round=0;
 for(const p of series.pilots)p.score=empty();
}
export const freshLanes=()=>Array.from({length:8},()=>new RubberLane());
export class TimedHeat{
 constructor(series,course,car,surfaces,random=Math.random){
  this.series=series;
  const {config,phase,groups}=series;
  this.qual=phase==='qual';this.round=series.round;
  this.active=groups.findIndex(g=>g.includes(0));
  this.title=stageName(phase,this.active,groups.length);
  this.tick=-Math.round(3/dt);
  this.limit=Math.round((this.qual?config.qual:config.duration)/dt);
  this.sessions=series.pilots.map(p=>{
   const lane=laneIndex(assignedLane(series,p.id),course.id);
   // Qualifying attempts are independent even though all pilots run the
   // same physical lane. Each subsequent group has its own racing surface.
   const bank=groups.findIndex(g=>g.includes(p.id));
   const surface=this.qual&&p.id?new RubberLane():surfaces[bank][lane];
   const s=new Session(lane,car,course,surface);
   s.pilotId=p.id;s.tyres.advance(p.wear);
   s.carried=p.score;
   Object.assign(s.damage,p.damage);
   s.pitTime=p.pit?serviceSeconds:0;
   if(p.score.seconds>0||p.score.part>0||p.score.laps){
    s.s=p.score.part*s.track.length;s.started=true;
    s.lapStart=-p.score.seconds;s.lapOffs=p.score.lapOffs;
   }
   return s;
  });
  this.player=this.sessions[0];
  this.grids=groups.map(ids=>ids.map(id=>this.sessions[id]));
  this.cars=this.qual?[this.player]:this.grids[this.active];
  this.carsCount=this.qual?series.pilots.length:this.cars.length;
  this.drivers=this.sessions.map((s,i)=>i?driver(s,config.level,random):null);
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
   if(this.tick*dt<s.pitTime){
    // Time on the clock (including an unfinished lap) and on the surface
    // elapses during repairs. No motor current or tyre wear in the pits.
    s.clock+=dt;s.contact.lane.advanceTime(dt);
   }else if(i)s.tick(this.drivers[i](this.tick),.55);
   else s.tick(gas,brake,choke);
  }
  if(!this.qual)this.grids.forEach((grid,i)=>this.contacts[i].resolve(grid));
  if(++this.tick===this.limit)this.complete();
 }
 complete(){
  if(this.results)return;
  const {series}=this;
  this.results=series.groups.map((g,i)=>this.rows(i));
  for(const [i,s] of this.sessions.entries()){
   const p=series.pilots[i],score=result(p,s);
   p.history.push({phase:series.phase,round:this.round,group:series.groups.findIndex(g=>g.includes(i)),
    lane:laneNumber(s.index,s.course.id),score,stint:score.laps+score.part-p.score.laps-p.score.part,
    pit:s.pitTime,damage:{...s.damage},times:s.laps.map(l=>l.time)});
   p.score=score;p.wear=s.tyres.seconds;p.damage={...s.damage};p.pit=false;
   if(i&&(worst(p.damage)>.38||s.tyres.clearance<.2)&&!(series.phase==='final'&&this.round===7))service(p);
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
 const rows=[['Этап','Заезд','Место в группе','Пилот','Дорожка','За заезд','Всего кругов','Лучший, с','Сходы','Удары','Сервис, с','Щётки, %','Ось, %','Кузов, %','Время кругов, с']];
 const fmt=n=>n.toFixed(3).replace('.',',');
 const count=series.pilots[0].history.length;
 for(let i=0;i<count;i++){
  const sorted=series.pilots.map(p=>({id:p.id,name:p.name,...p.history[i],...p.history[i].score}))
   .sort((a,b)=>a.group-b.group||compareRows(a,b,a.phase==='qual'));
  for(const [j,p] of sorted.entries()){
   const name=/^[=+@-]/.test(p.name)?"'"+p.name:p.name;
   rows.push([stageName(p.phase,p.group,series.pilots.length/8),p.round+1,(p.phase==='qual'?j:j%8)+1,
    name,p.lane,fmt(p.stint),fmt(p.laps+p.part),p.best?fmt(p.best):'',p.offs,p.impacts,p.pit,...['brush','axle','body'].map(k=>fmt(100*p.damage[k])),p.times.map(fmt).join(' ')]);
  }
 }
 return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
}

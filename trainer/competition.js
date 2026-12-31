import {bodyCard,inspectBodies,copyBodies,shellName,mountLabel} from './body-entry.js';
import {racePaint} from './paint.js';
import {countedPart,interruptPit,resumePit,jobName,serviceMs} from './pit-service.js';
import {postRace,childEntry} from './post-race.js';
import {callPlan,handover,readmit} from './custody.js';
import {deflateSync,inflateSync,strFromU8,strToU8} from 'fflate';
import {safeName,csvRows} from './results.js';
import {pilotNames as names,equipmentLine,abilityName} from './opponents.js';
import {tunedProfile} from './setup.js';
import {newMechanics} from './mechanics.js';
import {canPrepare,preparationLimit,entryNumber,qualifyingRuns,compareRU,splitRU,servicing,validField,compareQualifying,raceRow} from './ru-race.js';
import {sequence,centreOut,slots} from './lanes.js';
import {laneIndex,laneNumber,venues} from './track.js';
import {Session,dt,cooled} from './simulation.js';
import {measurements,stintCondition} from './stint-condition.js';
import {RubberLane} from './rubber.js';
import {driver} from './racing.js';
import {styleFor} from './pilot-style.js';
import {intact,worst,adjust} from './damage.js';
import {checkMarshal,holdGrid} from './marshal.js';
import {Contacts} from './collisions.js';

// Public lane numbers, independent of the direction of the centre trace.
export const rotation=sequence(8);
const cycles=new Map([4,5,6,7,8].map(n=>[n,{order:sequence(n),grid:centreOut(n)}]));
export const widthOf=series=>series.config.laneCount??8;
export const serviceSeconds=3;
export function service(pilot){
 pilot.damage=intact();pilot.wear=0;pilot.exposure=pilot.split=0;pilot.pit=true;
}
const empty=()=>({laps:0,part:0,best:null,offs:0,impacts:0,seconds:0,lapOffs:0});
export function createSeries(config,random=Math.random){
 const n=slots(venues.find(v=>v.id===config.course));
 if(!validField(n,config.russian,config.count)||config.lane!=null&&(!Number.isInteger(config.lane)||config.lane<1||config.lane>n))throw RangeError('Проверь состав заезда и дорожку квалификации.');
 config={...config,laneCount:n,byDistance:false};
 if(config.russian){
  const short=config.career?.short;
  const duration=Number.isInteger(config.duration)&&config.duration%60===0&&config.duration>=60&&config.duration<=1200?config.duration:60;
  config={...config,qual:short?30:60,duration:short?15:duration};
 }
 const pilots=Array.from({length:config.count},(_,id)=>({
  id,name:id?names[id-1]:config.name||'Вы',score:empty(),wear:0,damage:intact(),history:[]
 }));
 if(config.russian){
  // Draw once, including the player, and preserve the call order on resume.
  const calls=pilots.slice();
  for(let i=calls.length-1;i>0;i--){
   const j=Math.min(i,Math.floor(random()*(i+1)));
   [calls[i],calls[j]]=[calls[j],calls[i]];
  }
  calls.forEach((p,i)=>p.call=i+1);
 }
 return {config,pilots,phase:'qual',round:0,groups:[pilots.map(p=>p.id)]};
}
// Issue the sealed models once, before the first call. Legacy saves and
// club heats cannot acquire a spare by reopening the menu.
export function sealBodies(series,car,second){
 const c=series.config;
 if(!c.russian||series.phase!=='qual'||series.round||series.handover?.length||
   series.pilots.some(p=>p.shells||p.history.length)||car.id!==c.model)return false;
 const own=inspectBodies(car,racePaint(series,0),entryNumber(c,0),second);
 if(!own||own.finish!==racePaint(series,0)||c.setup?.frame&&c.setup.frame!==own.frame)return false;
 series.pilots[0].shells=own;
 for(const p of series.pilots.slice(1)){
  const spec=c.opponents?.[p.id],entry=entryNumber(c,p.id);
  const model=spec?tunedProfile(c.model,spec.tyres??'black',spec.setup,spec.shell):car;
  const paint=racePaint(series,p.id);
  p.shells=inspectBodies(model,paint,entry,bodyCard(model,paint,entry));
 }
 return true;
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
 if(!series.config.russian||series.tried||series.prepared||series.phase!=='final'||series.round!==0||series.done)return [];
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
export const groupName=i=>'АБВГДЕЖЗИК'[i];
const stageTitles={qual:'Квалификация',prelim:'Предварительные',quarter:'Четвертьфинал',semi:'Полуфинал',final:'Финал'};
export const stageName=(phase,group,count)=>stageTitles[phase]+
 (phase!=='qual'&&count>1&&group>=0?' '+groupName(group):'');
export function compareRows(a,b,qual){
 if(qual)return compareQualifying(a,b);
 const time=(a.best??Infinity)-(b.best??Infinity);
 const distance=b.laps-a.laps||b.part-a.part;
 return distance||time||a.offs-b.offs||a.id-b.id;
}
function result(p,s){
 const old=p.score;
 let best=old.best;
 for(const lap of s.laps)best=best==null?lap.time:Math.min(best,lap.time);
 return {laps:old.laps+s.laps.length,part:countedPart(s),...(s.gateOffset?{gateOffset:s.gateOffset}:{}),
  seconds:s.lapTime,lapOffs:s.lapOffs,best,offs:old.offs+s.offs,impacts:old.impacts+s.impacts};
}
// The scoring order uses all completed qualifying laps, while the
// protocol must still list only the laps driven in that particular run.
function qualifyingTimes(pilot,round,current){
 return round===1?(pilot.history[0]?.times??[]).concat(current):current;
}
function ordered(series,group,sessions){
 return group.map(id=>{
  const p=series.pilots[id],s=sessions?.[id];
  const row=raceRow(p,s?result(p,s):p.score,series.phase,series.config.byDistance);
  row.times=series.phase==='qual'?qualifyingTimes(p,series.round,s.laps.map(l=>l.time)):null;
  row.lane=assignedLane(series,id);
  if(p.dsq)row.dsq=true;
  return row;
 }).sort((a,b)=>(series.config.russian?compareRU:compareRows)(a,b,series.phase==='qual'));
}
// Club final B follows all of A, even if its winner ran farther.
// In Russian multi-group finals all groups share one classification.
export function finalRows(series){
 if(!series.done||series.phase!=='final')return [];
 const rows=series.groups.flatMap(group=>ordered(series,group)).filter(row=>!row.dsq);
 return series.config.russian?rows.sort((a,b)=>compareRU(a,b,false)):rows;
}
function advanceSeries(series,order){
 const n=widthOf(series);
 if(series.phase==='qual'&&series.round+1<qualifyingRuns(series.config)){
  // Hold seeding until the second call. Start at the line again.
  // Retain full laps, best lap, tyre wear and the state of the motor.
  for(const p of series.pilots)p.score={...p.score,part:0,seconds:0,lapOffs:0};
  series.round++;
  return;
 }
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
 series.round=0;series.tried=false;delete series.prepared;
 for(const group of series.groups)for(const id of group)series.pilots[id].score=empty();
}
export const freshLanes=()=>Array.from({length:8},()=>new RubberLane());
export class TimedHeat{
 constructor(series,course,car,surfaces,random=Math.random,trial=false){
  this.series=series;
  const {config,phase,groups}=series;
  if(trial&&config.byDistance)throw RangeError('При зачёте дистанции нет пробной минуты.');
  this.phase=phase;
  this.practice=trial==='practice';
  if(this.practice&&!canPrepare(series))throw RangeError('Тренировка перед этой серией недоступна.');
  if(trial&&!this.practice&&!callPlan(series)?.warmup)throw RangeError('Пробная минута сейчас недоступна.');
  this.trial=!!trial;this.qual=phase==='qual';this.round=series.round;
  this.pitDuration=serviceSeconds;this.pitTicks=Math.round(serviceSeconds/dt);
  this.spectator=!!series.eliminated?.includes(0);
  this.focus=this.spectator?groups[0][0]:0;
  this.active=groups.findIndex(g=>g.includes(this.focus));
  this.title=this.practice?'Тренировка перед серией':trial?'Пробная минута':stageName(phase,this.active,groups.length);
  this.attempts=this.qual?qualifyingRuns(config):1;
  if(this.attempts>1)this.title+=' · '+(this.round+1)+'/'+this.attempts;
  this.tick=-Math.round(3/dt);
  this.limit=Math.round((this.practice?preparationLimit:trial?60:this.qual?config.qual:config.duration)/dt);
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
   if(!p.id)s.outfit=config.outfit;
   s.pilotId=p.id;s.entry=entryNumber(config,p.id);s.tyres.split=p.wear>0?p.split??0:0;
   s.tyres.advance(p.wear,p.wear>0?p.exposure:0);s.motorTemp=p.motorTemp??s.motorTemp;
   s.mechanics=newMechanics(p.mechanics);
   s.jobs=p.pit?['repair']:[];
   s.carried=p.score;
   Object.assign(s.damage,p.damage);
   if(p.shells)s.shells=copyBodies(p.shells);
   s.pitTime=p.pit?serviceSeconds:0;s.serviced=s.pitTime;
   if(!this.qual&&(p.score.seconds>0||p.score.part>0||p.score.laps)){
    const distance=p.score.part*s.track.length;
    s.gateOffset=Math.min(p.score.gateOffset??0,Math.max(0,s.track.length-distance-1e-7));
    s.s=distance+s.gateOffset;s.started=true;
    s.lapStart=-p.score.seconds;s.lapOffs=p.score.lapOffs;
   }
   s.startReadings=measurements(s);
   s.clubService=!!p.pit;
   resumePit(this,s,p);
   return s;
  });
  this.player=this.sessions[this.focus];
  this.grids=groups.map(ids=>ids.map(id=>this.sessions[id]));
  this.cars=this.qual?[this.player]:this.grids[this.active];
  this.carsCount=this.qual?series.pilots.length:this.cars.length;
  this.drivers=this.sessions.map((s,i)=>{
   if(!s||!i)return null;
   const opponent=config.opponents?.[i],pilot=series.pilots[i];
   s.pilotStyle=styleFor(i,pilot.name);
   const number=assignedLane(series,i);
   s.knowsLane=pilot.history.some(run=>run.lane===number&&run.times?.length>0)||
    (this.round===0&&!this.practice&&!!(series.prepared||series.tried));
   return driver(s,opponent?.level??config.level,random,this.qual?(opponent?.qualPace??1):opponent?.cornerPace);
  });
  this.judged=!!(config.russian&&config.marshal&&!this.qual&&!trial);
  this.stops=groups.map(()=>[]);
  this.contacts=groups.map(()=>new Contacts());
 }
 get countdown(){return Math.max(0,Math.ceil(-this.tick*dt))}
 get remaining(){return Math.max(0,Math.ceil((this.limit-Math.max(0,this.tick))*dt))}
 rows(group=this.active){
  return this.results?.[group]??ordered(this.series,this.series.groups[group],this.sessions);
 }
 step(gas,brake,choke){
  if(this.results)return;
  if(this.stoppage)return holdGrid(this);
  if(this.tick<0){this.tick++;return}
  for(const [i,s] of this.sessions.entries()){
   if(!s)continue;
   if(servicing(this,s,!!i))continue;
   if(i)s.tick(this.drivers[i](this.tick),.55);
   else s.tick(gas,brake,choke);
  }
  if(!this.qual)this.grids.forEach((grid,i)=>this.contacts[i].resolve(grid));
  if(++this.tick===this.limit)this.complete();
  else if(this.judged)checkMarshal(this);
 }
 complete(){
  if(this.results)return;
  const {series}=this;
  // Include late rail damage before writing the history, making free
  // adjustments or handing the same car to the next lane.
  for(const s of this.sessions)s?.finishSlide();
  if(!this.trial&&series.config.russian)for(const s of this.sessions)if(s){
   const p=series.pilots[s.pilotId];
   if(s.shells)p.shells=copyBodies(s.shells);
   delete p.pendingRepair;
   interruptPit(this,s,p);
  }
  handover(this);
  this.results=series.groups.map((g,i)=>this.rows(i));
  if(this.trial){
   for(const s of this.sessions)if(s){
    const p=series.pilots[s.pilotId];
    p.mechanics={...s.mechanics};p.motorTemp=s.motorTemp;p.wear=s.tyres.seconds;p.exposure=s.tyres.exposure;p.split=s.tyres.split;p.damage={...s.damage};s.finish=s.clock;
   }
   if(this.practice){
    series.prepared={phase:this.phase,lane:assignedLane(series,0),seconds:Math.max(0,this.tick)*dt};
    readmit(this);
   }else series.tried=true;
   return;
  }
  for(const [i,s] of this.sessions.entries()){
   if(!s)continue;
   const p=series.pilots[i],score=result(p,s),group=series.groups.findIndex(g=>g.includes(i));
   const condition=stintCondition(this,s);
   p.history.push({phase:series.phase,round:this.round,group,stops:this.stops[group],condition,
    lane:laneNumber(s.index,s.course.id),score,stint:score.laps+score.part-p.score.laps-p.score.part,
    ...(s.shells?{fitted:s.shells.active}:{}),
    jobs:s.jobs.slice(),...(s.pitLog?{pitLog:s.pitLog}:{}),mechanics:{...s.mechanics},brushless:!!s.car.kit?.brushless,
    pit:s.serviced,motorTemp:s.motorTemp,damage:{...s.damage},times:s.laps.map(l=>l.time)});
   p.mechanics={...s.mechanics};
   p.motorTemp=cooled(s.motorTemp,series.config.russian?60:0);
   p.score=score;p.wear=s.tyres.seconds;p.exposure=s.tyres.exposure;p.split=s.tyres.split;p.damage={...s.damage};p.pit=false;
   if(series.config.russian){
    // Permitted free work at lane changes (§2.5.11). Never replace the
    // rear axle or tyres in this break. Preserve pre-service results.
    if(!p.pendingRepair&&!this.qual&&this.round<widthOf(series)-1){
     if(p.damage.body||p.damage.brush)condition.free=true;
     adjust(p.damage);
    }
   }else if(i&&(worst(p.damage)>.38||s.tyres.clearance<.2)&&!(series.phase==='final'&&this.round===widthOf(series)-1))service(p);
   s.finish=s.clock;
  }
  advanceSeries(series,this.results);
  if(series.done&&series.config.russian&&series.config.model==='prod32'){
   postRace(series,this.sessions,finalRows(series));
   this.results=series.groups.map(group=>ordered(series,group));
  }
  readmit(this);
 }
}

// Save only at the interval. A reload starts the next stint at rest.
// Keep the full precision road surface in a compact browser-safe string.
// Preserve v0.24 arrays on read. Long events can have ten independent
// banks, so compress each fixed-size channel before storing it.
export const packBytes=bytes=>btoa(strFromU8(deflateSync(bytes,{level:1}),true));
export function unpackBytes(text,size){
 const raw=inflateSync(strToU8(atob(text),true),{out:new Uint8Array(size+1)});
 if(raw.length!==size)throw Error('checkpoint size');
 return raw;
}
export function saveSurface(lanes){
 return lanes.map(l=>{
  const encode=a=>'!'+packBytes(new Uint8Array(a.buffer));
  return [l.time,encode(l.film),encode(l.warmth),encode(l.lastPass)];
 });
}
export function readSurface(data){
 const lanes=freshLanes();
 lanes.forEach((lane,i)=>{
  const [time,...parts]=data[i];lane.time=time;
  [lane.film,lane.warmth,lane.lastPass].forEach((a,j)=>{
   const bytes=new Uint8Array(a.buffer),channel=parts[j];
   const raw=channel.startsWith('!')?unpackBytes(channel.slice(1),bytes.length):strToU8(atob(channel),true);
   if(bytes.length!==raw.length)throw Error('surface');
   bytes.set(raw);
  });
  lane.revision++;
 });
 return lanes;
}

export function protocol(series){
 const n=widthOf(series);
 // Club final B follows all of A, even if a driver in B travelled
 // farther. Use the same finishing order as the podium.
 const clubPlaces=!series.config.russian&&series.done?
  new Map(finalRows(series).map((r,i)=>[r.id,i+1])):null;
 const report=series.inspection;
 const readings=new Map(report?.records.map(r=>[r.id,r]));
 const juniors=new Map(report?.children?finalRows(series).filter(r=>childEntry(series.config,r.id)).map((r,i)=>[r.id,i+1]):[]);
 const rows=[['Этап','Заезд','Место в группе','Пилот','Дорожка','За заезд','Всего кругов','Лучший, с','Сервис, с','Щётки токосъёмника, %','Ось, %','Кузов, %','Мотор, °C (оценка)','Время кругов, с',
  'Работы','Обороты оси, всего','Обороты мотора, всего','Расход смазки, %','Износ опор оси, %',
  'Износ передачи, %','Подшипники мотора, %','Щётки двигателя, %','Коллектор, %','Уровень','Модель и передача',
  'Вызов на квалификацию','Место на этапе','Зачёт квалификации, круги','Дистанция серии без квалификации','Судейские остановки группы, с и дорожки',
  ...(report?['Место в детском зачёте','Итоговый Техком','Клиренс на финише, мм','Диаметр колёс на финише, мм',
   'Ø слева на финише, мм','Ø справа на финише, мм']:[]),...(series.pilots[0].shells?['Кузов на финише','Допущено кузовов','Крепления кузова']:[]),...(series.config.russian?['Номер участника']:[]),'Место в соревновании']];
 const fmt=n=>(Math.round(n*1000)/1000).toFixed(3).replace('.',',');
 const count=Math.max(...series.pilots.map(p=>p.history.length));
 for(let i=0;i<count;i++){
  const {russian,byDistance}=series.config;
  const inspected=report&&i===count-1;
  const ranked=series.pilots.filter(p=>p.history[i]).map(p=>{
   const h=p.history[i];
   const row={...h,...raceRow(p,h.score,h.phase,byDistance),stintTimes:h.times};
   if(inspected&&p.dsq)row.dsq=true;
   if(h.phase==='qual')row.times=qualifyingTimes(p,h.round,h.times);
   return row;
  }).sort((a,b)=>(russian?compareRU:compareRows)(a,b,a.phase==='qual'));
  const places=new Map(ranked.map((r,j)=>[r.id,r.dsq?'ДСК':j+1]));
  const sorted=ranked.slice().sort((a,b)=>russian?b.group-a.group:a.group-b.group);
  const counters=new Map();
  for(const p of sorted){
   const position=(counters.get(p.group)??0)+1;
   counters.set(p.group,position);
   const last=series.pilots[p.id].history.length===i+1;
   const overall=!last?'':russian?
    (p.phase==='final'&&series.done||series.eliminated?.includes(p.id)?places.get(p.id):''):
    (p.phase==='final'?clubPlaces?.get(p.id)??'':'');
   const record=inspected&&readings.get(p.id);
   // The original reports only identified the mean. Do not assign it
   // to both wheels and erase an unknown split in an old season.
   const bias=record?record.rightLoss-record.leftLoss:NaN;
   const name=safeName(p.name);
   const m=p.mechanics,spec=series.config.opponents?.[p.id];
   const car=tunedProfile(series.config.model,spec?spec.tyres:series.config.tyres,spec?.setup??series.config.setup,spec?spec.shell:series.config.shell);
   const jobs=p.pitLog?p.pitLog.map(v=>{
    const at=fmt(v.at)+' с · '+jobName(v.job,p.phase==='qual',series.config.model);
    const swap=v.target?' → '+shellName(v.target).toLowerCase():'';
    const origin=v.continued?'продолжение':(v.bench?'стол':'на месте')+' с '+fmt(v.from)+' м';
    const end=v.left?'снята до конца заезда, остаток '+fmt(serviceMs(v.left*dt)/1000)+' с':
     (v.bench||v.continued?'за датчиками':'на месте')+' '+fmt(v.to)+' м';
    return at+swap+' · '+origin+' → '+end;
   }):(p.jobs??[]).map(job=>jobName(job,russian&&p.phase==='qual'));
   rows.push([stageName(p.phase,p.group,Math.ceil(sorted.length/n)),p.round+1,p.dsq?'ДСК':position,
    name,p.lane,fmt(p.stint),fmt(p.laps+p.part),p.best?fmt(p.best):'',p.condition?fmt(p.condition.paid/1000):p.pit,...['brush','axle','body'].map(k=>fmt(100*p.damage[k])),p.motorTemp==null?'':fmt(p.motorTemp),p.stintTimes.map(fmt).join(' '),
    jobs.join(' / '),m?Math.round(m.axleTurns):'',m?Math.round(m.motorTurns):'',
    ...['dry','support','gear','bearing','carbon','collector'].map(key=>
     !m||p.brushless&&['carbon','collector'].includes(key)?'':fmt(m[key]*100)),
    p.id?abilityName(spec?.level??series.config.level):'Пилот',car?equipmentLine(car):'',
    p.phase==='qual'?p.call??'':'',russian?places.get(p.id):'',
    p.credit==null?'':fmt(p.credit/1000),p.raced==null?'':fmt(p.raced/1000),
    (p.stops??[]).map(e=>fmt(e.time)+' '+e.reason+' ('+e.lanes.join(', ')+')').join(' / '),
    ...(report?[
     inspected&&childEntry(series.config,p.id)?juniors.get(p.id)??'ДСК':'',
     !record?'':record.dsq?'ДСК · '+record.checks.filter(c=>c.issue).map(c=>c.issue).join(' '):'Пройден',
     record?fmt(record.clearance):'',record?fmt(record.diameter):'',
     Number.isFinite(bias)?fmt(record.diameter+bias):'',Number.isFinite(bias)?fmt(record.diameter-bias):'']:[]),
    ...(series.pilots[0].shells?(p.fitted?[shellName(p.fitted),series.pilots[p.id].shells.other?2:1,mountLabel(p.damage)]:['','','']):[]),
    ...(russian?[entryNumber(series.config,p.id)]:[]),overall]);
  }
 }
 return csvRows(rows);
}

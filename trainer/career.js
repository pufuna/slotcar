import {youthSeries,youthEvent,youthGrid,youthEntry,youthLevels,youthCornerPace,openCornerPace} from './youth.js';
import {fieldEntries,pilotNames} from './opponents.js';
import {circuit,laneIndex} from './track.js';
import {finalRows,createSeries,TimedHeat,saveSurface,readSurface,freshLanes} from './competition.js';
import {cupPodium} from './podium.js';
import {tunedProfile} from './setup.js';
import {nickname} from './heat.js';

// Rules §1.3.6 table 1 and §§2.1.2, 2.5.2. The two St Petersburg
// schedules follow sections 5.3–5.10 of the respective 2026 bulletins.
// The other four dates are fictional club rounds for this campaign.
export const teamClasses=['prod24','es32','f132','es24'];
export const teams=['Вираж','Вектор','Темп','Спутник'];
const points=[400,300,225,169,127,95,71,53,40,30,22,17,13,9,7,5,4,3,2,1];
export const teamPoints=place=>points[place-1]??0;
function meeting(event,dates,minutes){
 return ['prod24','es32','prod32','f132','es24'].map((model,i)=>({
  event,model,date:dates[i],course:'anaconda',minutes:model==='prod32'?3:minutes
 }));
}
export const schedule=[
 {event:'club',course:'ufa',model:'prod32',minutes:1,date:'Февраль'},
 {event:'club',course:'orsk',model:'prod24',minutes:2,date:'Март'},
 ...meeting('april',['2 апреля','3 апреля','4 апреля','4 апреля','5 апреля'],5),
 {event:'club',course:'kuznetsk',model:'es32',minutes:2,date:'Июнь'},
 {event:'club',course:'umelets',model:'f132',minutes:2,date:'Сентябрь'},
 ...meeting('october',['29 октября','30 октября','31 октября','31 октября','1 ноября'],4)
];
export const titles={u18:'Первенство России · 6–17 лет',u14:'Первенство России',club:'Клубный этап',april:'Чемпионат России',october:'Кубок России'};
export const ranks=[['Дебютант',0],['Любитель',140],['Клубный пилот',340],['Эксперт',630],['Ас',1000]];
export const rankOf=state=>ranks.findLastIndex(([,xp])=>xp<=state.xp);
export const upgrades=[
 {id:'gear',name:'Передача',cost:190,rank:0,fields:['module','cut','pinion','spur'],hint:'Трибки и ведомые шестерни'},
 {id:'tyre',name:'Шины',cost:220,rank:0,fields:['compound','rim','treatment'],hint:'Диски, составы и пропитка шин'},
 {id:'pan',name:'Ходовая',cost:320,rank:1,fields:['flex','torsion','frontBar','rearBar','brace','ballast','position','bias','wing'],hint:'Жёсткость, развесовка и антикрыло'},
 {id:'arm',name:'Коллекторный мотор',cost:420,rank:1,fields:['motor','can','arm12','timing','segments','arm','endbell','spring','carbon','preload','shunts','coverSeat','driveSeat','coverShim','driveShim','shaft','airGap','rotor'],hint:'Обмотки, роторы, магниты и опережение'},
 {id:'frame',name:'Шасси и привод',cost:680,rank:2,fields:['frame','drive','unit','wire9','measuredKv','board','program','escAuto','esc','escBrake'],hint:'Сменные рамы, моторы и регуляторы'}
];
export const junior=state=>youthEvent(state.category);
export const scheduleFor=state=>junior(state)?youthSeries[state.category].calendar:schedule;
export const meetingsFor=state=>junior(state)?[state.category]:['april','october'];
const teamsFor=event=>youthEvent(event)?youthSeries[event].teams:teams;
export function newCareer(category='adult'){
 return {...(youthEvent(category)?{category}:{}),season:1,xp:0,balance:350,parts:[],setups:{},results:[],entries:{},archives:[],
  name:'',short:true,lane:5,tyres:'black'};
}
export const nextEvent=state=>scheduleFor(state)[state.results.length];
export function purchase(state,id){
 const item=upgrades.find(v=>v.id===id);
 if(!item||state.parts.includes(id)||rankOf(state)<item.rank||state.balance<item.cost)return false;
 state.balance-=item.cost;state.parts.push(id);return true;
}
export function lockFor(state,key){
 return upgrades.find(p=>p.fields.includes(key)&&!state.parts.includes(p.id))?.name;
}
export function careerCar(state,model){
 const values=Object.fromEntries(Object.entries(state.setups[model]??{}).filter(([k])=>!lockFor(state,k)));
 return tunedProfile(model,state.tyres,values);
}
export function careerNames(state,model){
 const numbers=junior(state)?youthGrid(state,model).numbers:Array.from({length:16},(_,i)=>i);
 return numbers.map(n=>n?pilotNames[n-1]:state.name||'Вы');
}
export function appointment(state,event,model,team=0){
 if(youthEvent(event))return youthGrid(state,model).ids[team]??null;
 if(event==='club'||!teamClasses.includes(model))return null;
 const roster=[...teamClasses];
 const chosen=team===0?state.entries[event]:teamClasses[(team+(event==='april'?0:2))%4];
 if(!chosen)return null;
 roster.splice(roster.indexOf(chosen),1);
 return team*4+(model===chosen?0:1+roster.indexOf(model));
}
export function teamTable(state,event){
 const calendar=scheduleFor(state),isYouth=youthEvent(event),clubs=teamsFor(event);
 const columns=(isYouth?youthSeries[event].classes:teamClasses).map(model=>{
  const ids=isYouth?youthGrid(state,model).ids:clubs.map((_,i)=>appointment(state,event,model,i));
  const order=state.results.find(r=>calendar[r.index].event===event&&calendar[r.index].model===model)?.order??[];
  const eligible=isYouth?order.filter(id=>ids.includes(id)):order;
  return ids.map(id=>{
   const place=order.indexOf(id)+1,scoringPlace=eligible.indexOf(id)+1;
   return {id,model,place,scoringPlace,pts:teamPoints(scoringPlace)};
  });
 });
 const rows=clubs.map((name,i)=>{
  const cells=columns.map(column=>column[i]);
  let total=0,sum=0;
  for(const c of cells){total+=c.pts;sum+=c.place}
  return {name,cells,total,sum};
 }).sort((a,b)=>b.total-a.total||a.sum-b.sum);
 rows.forEach((row,i)=>{
  const prev=rows[i-1];
  row.rank=prev&&row.total===prev.total&&row.sum===prev.sum?prev.rank:i+1;
 });
 return rows;
}

// The opposition uses legal equipment of its own. This is separate from
// the driver's progression. No changes to tyre friction by AI difficulty.
function entries(model,index){
 const press=index/(schedule.length-1);
 return Array.from({length:16},(_,i)=>{
  if(!i)return null;
  const skill=(i*7%16)/15;
  const level=Math.min(2,Math.max(0,1.52*press+skill*.94-.31));
  const setup={flex:i%3===0?'soft':'stock',ballast:i%2?2:0,
   position:i%3===1?'rear':'middle',compound:i%4===0?'soft':'stock'};
  if(model==='prod32')Object.assign(setup,{frame:['c1','c5','parma'][i%3],arm:['ps','m3','hk','m3'][i%4],endbell:i%4?'m3e':'ps4011',shunts:i%2?'stock':'braid',torsion:[1.2,1.3,1.1,1.4][i%4]});
  else if(i%3===1&&index>=2)Object.assign(setup,{drive:'bldc',esc:i%2?'soft':'normal'});
  else if(model==='prod24')Object.assign(setup,{can:['o','u','ul','ps16'][i%4],frame:['c26','c25','champion','c26t','flexi2'][i%5]});
  else if(model==='f132'&&i%3===2)setup.frame='mack';
  else if(model.startsWith('es'))Object.assign(setup,{segments:[4,6,8,10][i%4],timing:i%2?22:26});
  if(model==='prod24')Object.assign(setup,{frontBar:[1,1.1,.9][i%3],rearBar:[1.2,1.1,1.3][i%3],torsion:[1.1,1.2,1.3,1.4][i%4]});
  return {level,setup};
 });
}
export function defaultOmission(state,entry){
 if(state.category==='u18'&&entry!=='es24')return 'es24';
 return entry==='f132'?'prod32':'f132';
}
export function startCareer(state,entry,omit=defaultOmission(state,entry),random=Math.random){
 const round=nextEvent(state);
 if(!round||state.active)throw Error('round');
 const {model,course,event,minutes}=round;
 const car=careerCar(state,model);
 if(car.kit.issues.length)throw Error('inspection');
 if(event!=='club'&&!state.entries[event]){
  if(junior(state)){
   youthEntry(entry,omit,event);
   state.omit=omit;delete state.draft;
  }else if(!teamClasses.includes(entry))throw Error('entry');
  state.entries[event]=entry;
 }
 const index=state.results.length;
 state.name=nickname(state.name)||'Пилот';
 const count=round.count??16,career={season:state.season,index,short:state.short};
 if(junior(state))career.category=state.category;
 const opponents=junior(state)?fieldEntries(car,count,1,'field',true,circuit(course),laneIndex(state.lane,course)):entries(model,index);
 const series=createSeries({russian:true,career,course,model,tyres:car.tyres,setup:car.setup,
  lane:state.lane,name:state.name,count,level:1,qual:60,duration:minutes*60,opponents},random);
 if(junior(state)){
  const names=careerNames(state,model);
  const levels=youthLevels(state,model);
  const fastest=levels.indexOf(Math.max(...levels));
  for(const p of series.pilots){
   p.name=names[p.id];
   if(!p.id)continue;
   Object.assign(opponents[p.id],{level:levels[p.id],cornerPace:(event==='u18'?openCornerPace:youthCornerPace)[model]});
   // Model the gap from the fastest ES-24 lap to the rest of the
   // field as a higher qualifying target. Only change the AI target in the bend.
   if(event==='u18'&&model==='es24'&&p.id===fastest)opponents[p.id].qualPace=1.105;
  }
 }
 return {series,banks:[freshLanes()]};
}
export function classification(series){
 if(!series.done)throw Error('incomplete');
 return [...finalRows(series).map(p=>p.id),...(series.eliminated??[])];
}
function currentRound(state,series){
 const {career,model,course}=series.config,round=nextEvent(state);
 return !!career&&career.category===state.category&&career.season===state.season&&
  career.index===state.results.length&&round?.model===model&&round?.course===course;
}
// Keep only the local driver's timing data once a championship round
// ends. Session clocks, opponents' histories, and the surface banks can
// then be discarded. Round at the same resolution as the timing board.
export function personalRuns(series){
 const groups=new Map();
 for(const pilot of series.pilots)for(const h of pilot.history)
  groups.set(h.phase,Math.max(groups.get(h.phase)??1,h.group+1));
 return series.pilots[0].history.map(h=>({
  phase:h.phase,group:h.group,groups:groups.get(h.phase),round:h.round,lane:h.lane,
  ...(h.condition?{condition:h.condition}:{}),times:h.times.map(t=>Math.round(t*1000)/1000),
  score:{laps:h.score.laps,part:h.score.part}
 }));
}
export function eventTimes(runs){
 let qualifying=null,racing=null,laps=0;
 for(const run of runs){
  const qual=run.phase==='qual';
  if(!qual)laps+=run.times.length;
  for(const time of run.times){
   if(qual)qualifying=Math.min(qualifying??Infinity,time);
   else racing=Math.min(racing??Infinity,time);
  }
 }
 return {qualifying,racing,laps};
}
export function conclude(state,series){
 if(!series.done||!currentRound(state,series))return;
 const {career}=series.config;
 const order=classification(series);
 const p=series.pilots[0],place=order.indexOf(0)+1;
 const runs=personalRuns(series),{laps}=eventTimes(runs);
 if(!laps)return;
 const merit=order.length>1?Math.round(15*(order.length-place)/(order.length-1)):15;
 const xp=place?65+3*merit+(place<=3?15:0):0;
 const prize=place?135+12*merit+(place===1?80:0):0;
 const result={index:career.index,order,place,xp,prize,short:career.short,laps,runs,podium:cupPodium(series),
  best:Math.min(...p.history.filter(h=>h.score.best!=null).map(h=>h.score.best))};
 if(series.inspection)result.inspection=series.inspection;
 result.offs=p.history.filter((h,i,list)=>h.phase!==list[i+1]?.phase).reduce((n,h)=>n+h.score.offs,0);
 state.balance+=prize;state.xp+=xp;state.results.push(result);
 return result;
}
export function nextSeason(state){
 if(nextEvent(state)||state.active)return false;
 const teamPlaces=meetingsFor(state).map(e=>teamTable(state,e).find(t=>t.name===teams[0]).rank);
 state.archives.push({season:state.season,wins:state.results.filter(r=>r.place===1).length,teamPlaces});
 // Keep one detailed season. Earlier seasons retain the compact summary.
 // Store the original identity and nominations for later team exports.
 const {season,name,category,entries,omit,results}=state;
 state.previous={season,name,category,entries,omit,results};
 state.season++;state.results=[];state.entries={};delete state.omit;return true;
}

// One atomic localStorage entry contains the economy and the current heat.
// An interrupted write cannot grant a duplicate prize on reload.
const key=category=>youthEvent(category)?'slotcar-career-'+category+'-v1':'slotcar-career-v1';
export function saveCareer(state,storage=localStorage){
 storage.setItem(key(state.category),JSON.stringify(state));
}
export function loadCareer(storage=localStorage,category='adult'){
 const data=storage.getItem(key(category));
 if(!data)return newCareer(category);
 const state=JSON.parse(data);
 if((state.category??'adult')!==category||!Array.isArray(state.results)||state.results.length>scheduleFor(state).length||
    !Array.isArray(state.parts)||!state.entries||state.active&&!currentRound(state,state.active.series))throw Error('career');
 if(junior(state)&&(state.entries[state.category]||state.results.length||state.active))youthEntry(state.entries[state.category],state.omit,state.category);
 return state;
}
export function checkpointCareer(state,series,banks){
 if(!currentRound(state,series))return;
 if(series.done){
  state.active=null;
  return conclude(state,series);
 }
 state.active={series:structuredClone(series),roads:banks.map(saveSurface)};
}
export function resumeCareer(state){
 const {series,roads}=state.active;
 return {series:structuredClone(series),banks:roads.map(readSurface)};
}

// Every opponent still takes all eight turns in a spectator-only final.
// Yield often, and keep the last checkpoint untouched until completion.
export async function finishFinal(state,course,progress,random=Math.random){
 const {series,banks}=resumeCareer(state);
 if(series.phase!=='final'||!series.eliminated?.includes(0))throw Error('spectator');
 const profile=careerCar(state,series.config.model);
 while(!series.done){
  const heat=new TimedHeat(series,course,profile,banks,random);
  while(!heat.results){
   if(!await progress(heat.round,Math.max(0,heat.tick)/heat.limit))return;
   for(let i=0;i<2400&&!heat.results;i++)heat.step(0,.55,0);
  }
 }
 return series;
}

export function careerProtocol(state){
 const isYouth=junior(state);
 const rows=[['Сезон','Дата','Событие','Трасса','Класс','Секунд на дорожке','Место','Пилот','Команда в классе',
  ...(isYouth?['Место среди заявленных']:[]),'Очки команды',
  'Моя квалификация, с','Мой лучший в гонке, с','Мои круги в гонке','Мой лучший за этап, с','Опыт за этап','Приз за этап, кр.']];
 const fmt=n=>Number.isFinite(n)?(Math.round(n*1000)/1000).toFixed(3).replace('.',','):'';
 for(const r of state.results){
  const {date,event,course,model,minutes}=scheduleFor(state)[r.index];
  const names=careerNames(state,model);
  const scores=new Map();
  if(event!=='club')for(const team of teamTable(state,event)){
   const cell=team.cells.find(c=>c.model===model);
   if(cell?.id!=null)scores.set(cell.id,{...cell,name:team.name});
  }
  function add(id,place){
   const c=scores.get(id);
   const timing=id===0&&r.runs?eventTimes(r.runs):null;
   const personal=id===0?[fmt(timing?.qualifying),fmt(timing?.racing),r.laps??'',fmt(r.best),r.xp??'',r.prize??'']:['','','','','',''];
   rows.push([state.season,date,titles[event],circuit(course).name,model,r.short?15:minutes*60,place,
    names[id],c?.name??'',...(isYouth?[c?.scoringPlace||'']:[]),c?.pts??'',...personal]);
  }
  r.order.forEach((id,j)=>add(id,j+1));
  for(const r0 of r.inspection?.records??[])if(r0.dsq)add(r0.id,'ДСК');
 }
 for(const event of meetingsFor(state)){
  if(!state.entries[event])continue;
  rows.push([], [titles[event],'Команда','Сумма мест','Очки','Место']);
  for(const t of teamTable(state,event))rows.push(['',t.name,t.sum,t.total,t.total?t.rank:'']);
 }
 const field=v=>'"'+(/^[=+@-]/.test(String(v))?"'":'')+String(v).replaceAll('"','""')+'"';
 return '\uFEFF'+rows.map(line=>line.map(field).join(';')).join('\r\n');
}

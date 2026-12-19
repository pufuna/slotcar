import {circuit} from './track.js';
import {createSeries,TimedHeat,saveSurface,readSurface,freshLanes} from './competition.js';
import {compareRU,raceRow} from './ru-race.js';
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
export const titles={club:'Клубный этап',april:'Чемпионат России',october:'Кубок России'};
export const ranks=[['Дебютант',0],['Любитель',140],['Клубный пилот',340],['Эксперт',630],['Ас',1000]];
export const rankOf=state=>ranks.findLastIndex(([,xp])=>xp<=state.xp);
export const upgrades=[
 {id:'gear',name:'Передача',cost:190,rank:0,fields:['module','cut','pinion','spur'],hint:'Трибки и ведомые шестерни'},
 {id:'tyre',name:'Шины',cost:220,rank:0,fields:['compound','rim','treatment'],hint:'Диски, составы и пропитка шин'},
 {id:'pan',name:'Ходовая',cost:320,rank:1,fields:['flex','torsion','frontBar','rearBar','brace','ballast','position','bias','wing'],hint:'Жёсткость, развесовка и антикрыло'},
 {id:'arm',name:'Коллекторный мотор',cost:420,rank:1,fields:['motor','can','arm12','timing','segments','arm','endbell','spring','carbon','preload','shunts','coverSeat','driveSeat','coverShim','driveShim','shaft','airGap','rotor'],hint:'Обмотки, роторы, магниты и опережение'},
 {id:'frame',name:'Шасси и привод',cost:680,rank:2,fields:['frame','drive','unit','wire9','measuredKv','board','program','escAuto','esc','escBrake'],hint:'Сменные рамы, моторы и регуляторы'}
];
export function newCareer(){
 return {season:1,xp:0,balance:350,parts:[],setups:{},results:[],entries:{},archives:[],
  name:'',short:true,lane:5,tyres:'black'};
}
export const nextEvent=state=>schedule[state.results.length];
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
export function appointment(state,event,model,team=0){
 if(event==='club'||!teamClasses.includes(model))return null;
 const roster=[...teamClasses];
 const chosen=team===0?state.entries[event]:teamClasses[(team+(event==='april'?0:2))%4];
 if(!chosen)return null;
 roster.splice(roster.indexOf(chosen),1);
 return team*4+(model===chosen?0:1+roster.indexOf(model));
}
export function teamTable(state,event){
 const rows=teams.map((name,i)=>{
  let total=0,sum=0;
  const cells=teamClasses.map(model=>{
   const id=appointment(state,event,model,i);
   const round=state.results.find(r=>schedule[r.index].event===event&&schedule[r.index].model===model);
   const place=round?round.order.indexOf(id)+1:0;
   const pts=teamPoints(place);
   total+=pts;sum+=place;
   return {id,model,place,pts};
  });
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
  else if(model==='prod24')Object.assign(setup,{can:['o','u','ul','ps16'][i%4],frame:['c26','c25','champion','c26t'][i%4]});
  else if(model==='f132'&&i%3===2)setup.frame='mack';
  else if(model.startsWith('es'))Object.assign(setup,{segments:[4,6,8,10][i%4],timing:i%2?22:26});
  if(model==='prod24')Object.assign(setup,{frontBar:[1,1.1,.9][i%3],rearBar:[1.2,1.1,1.3][i%3],torsion:[1.1,1.2,1.3,1.4][i%4]});
  return {level,setup};
 });
}
export function startCareer(state,entry){
 const round=nextEvent(state);
 if(!round||state.active)throw Error('round');
 const {model,course,event,minutes}=round;
 const car=careerCar(state,model);
 if(car.kit.issues.length)throw Error('inspection');
 if(event!=='club'&&!state.entries[event]){
  if(!teamClasses.includes(entry))throw Error('entry');
  state.entries[event]=entry;
 }
 const index=state.results.length;
 state.name=nickname(state.name)||'Пилот';
 const series=createSeries({russian:true,career:{season:state.season,index,short:state.short},
  course,model,tyres:car.tyres,setup:car.setup,lane:state.lane,name:state.name,count:16,
  level:1,qual:60,duration:minutes*60,opponents:entries(model,index)});
 return {series,banks:[freshLanes()]};
}
export function classification(series){
 if(!series.done)throw Error('incomplete');
 const finalists=series.groups.flat().map(id=>{
  const p=series.pilots[id];return raceRow(p,p.score,'final',series.config.byDistance);
 });
 return [...finalists.sort((a,b)=>compareRU(a,b,false)).map(p=>p.id),...(series.eliminated??[])];
}
export function conclude(state,series){
 const {career}=series.config;
 if(!career||career.season!==state.season||career.index!==state.results.length||!series.done)return;
 const order=classification(series);
 const p=series.pilots[0],place=order.indexOf(0)+1;
 const laps=p.history.filter(h=>h.phase!=='qual').reduce((n,h)=>n+h.times.length,0);
 if(!laps)return;
 const xp=65+3*(16-place)+(place<=3?15:0);
 const prize=135+12*(16-place)+(place===1?80:0);
 const result={index:career.index,order,place,xp,prize,short:career.short,laps,
  best:Math.min(...p.history.filter(h=>h.score.best!=null).map(h=>h.score.best))};
 result.offs=p.history.filter((h,i,list)=>h.phase!==list[i+1]?.phase).reduce((n,h)=>n+h.score.offs,0);
 state.balance+=prize;state.xp+=xp;state.results.push(result);
 return result;
}
export function nextSeason(state){
 if(nextEvent(state)||state.active)return false;
 const teamPlaces=['april','october'].map(e=>teamTable(state,e).find(t=>t.name===teams[0]).rank);
 state.archives.push({season:state.season,wins:state.results.filter(r=>r.place===1).length,teamPlaces});
 state.season++;state.results=[];state.entries={};return true;
}

// One atomic localStorage entry contains the economy and the current heat.
// An interrupted write cannot grant a duplicate prize on reload.
const key='slotcar-career-v1';
export function saveCareer(state,storage=localStorage){
 storage.setItem(key,JSON.stringify(state));
}
export function loadCareer(storage=localStorage){
 const data=storage.getItem(key);
 if(!data)return newCareer();
 const state=JSON.parse(data);
 if(!Array.isArray(state.results)||state.results.length>schedule.length||!Array.isArray(state.parts))throw Error('career');
 return state;
}
export function checkpointCareer(state,series,banks){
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
 const names=createSeries({count:16,name:state.name}).pilots.map(p=>p.name);
 const rows=[['Сезон','Дата','Событие','Трасса','Класс','Секунд на дорожке','Место','Пилот','Команда в классе','Очки команды']];
 for(const r of state.results){
  const {date,event,course,model,minutes}=schedule[r.index];
  r.order.forEach((id,j)=>{
   const team=teams.findIndex((_,i)=>appointment(state,event,model,i)===id);
   rows.push([state.season,date,titles[event],circuit(course).name,model,r.short?15:minutes*60,j+1,
    names[id],teams[team]??'',team<0?'':teamPoints(j+1)]);
  });
 }
 for(const event of ['april','october']){
  if(!state.entries[event])continue;
  rows.push([], [titles[event],'Команда','Сумма мест','Очки','Место']);
  for(const t of teamTable(state,event))rows.push(['',t.name,t.sum,t.total,t.total?t.rank:'']);
 }
 const field=v=>'"'+(/^[=+@-]/.test(String(v))?"'":'')+String(v).replaceAll('"','""')+'"';
 return '\uFEFF'+rows.map(line=>line.map(field).join(';')).join('\r\n');
}

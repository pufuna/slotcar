import {youthEvent} from './youth.js';
import {dt} from './simulation.js';
import {worst,intact} from './damage.js';
import {applicable,operations,maintenanceDue,overhaul} from './mechanics.js';
// Adapted from rules.slotracing.ru §§ 2.4, 2.5. Time is compared at the
// resolution of the scoring system. Group order never awards a podium.
export const maxField=40;
// Stable registration number. Older saves and career events use roster
// order. Swap with the selected entry, never with the qualification draw.
export function entryNumber(config,id){
 if(!config.russian||!Number.isInteger(id)||id<0||id>=config.count)return;
 const no=config.entry;
 if(Number.isInteger(no)&&no>=1&&no<=config.count){
  if(!id)return no;
  if(id===no-1)return 1;
 }
 return id+1;
}
export const validField=(n,ru,count)=>ru?Number.isInteger(count)&&count>=2&&count<=maxField:count===n||count===n*2;
// §2.4.1 and §2.4.5: G-7 has two separate starts on the same lane.
// Keep the club timer independent, including its single 120 s option.
export const qualifyingRuns=({russian,model})=>russian&&model==='g7'?2:1;
export const isProduction=model=>model==='prod24'||model==='prod32';
// §§ 2.2.8, 2.3.11. The preparation window precedes the ordinary
// one-minute warm-up. Its lane is fixed once a car goes out on track.
export const preparationLimit=30*60;
export function canPrepare(series){
 const {config,phase,round,done,tried,prepared}=series;
 return !!config.russian&&!config.byDistance&&!done&&!tried&&!prepared&&!round&&
  (phase==='semi'||phase==='final')&&['es24','es32','f132'].includes(config.model)&&
  series.groups.some(group=>group.includes(0));
}
export function stagesRU({model,count,laneCount:n=8,cut,career}){
 if(youthEvent(career?.category)||isProduction(model)||count<=n)return ['final'];
 const stages=['final'];
 if(cut!=='direct'){
  stages.unshift('semi');
  if(count>2*n&&cut!=='short')stages.unshift('quarter');
 }
 if(count>n*2**(stages.length-1))stages.unshift('prelim');
 return stages;
}
export function placesRU(series,phase){
 const stages=stagesRU(series.config),i=stages.indexOf(phase);
 if(i<0||phase==='final')return 0;
 return (series.config.laneCount??8)*2**(stages.length-i-2);
}
const distance=r=>Math.round((r.laps+r.part)*1000);
const ms=t=>Math.round(t*1000);
// A full lap is required. Resolve a tie at the precision shown in the UI
// using subsequent fastest laps, never the unfinished part of the track.
export function compareQualifying(a,b){
 const draw=(a.call??a.id)-(b.call??b.id);
 const times=r=>r.times?.length?r.times:r.best!=null?[r.best]:[];
 const first=times(a),second=times(b);
 if(!first.length||!second.length)return second.length-first.length||draw;
 const best=ms(a.best??Math.min(...first))-ms(b.best??Math.min(...second));
 if(best)return best;
 const sorted=list=>list.map(ms).sort((x,y)=>x-y);
 const left=sorted(first),right=sorted(second);
 for(let i=1;i<Math.max(left.length,right.length);i++){
  const d=(left[i]??Infinity)-(right[i]??Infinity);
  if(d)return d;
 }
 return draw;
}
export function compareRU(a,b,qual){
 if(qual)return compareQualifying(a,b);
 if(!!a.dsq!==!!b.dsq)return a.dsq?1:-1;
 const draw=(a.call??a.id)-(b.call??b.id);
 return distance(b)-distance(a)||(b.raced??0)-(a.raced??0)||a.seed-b.seed||draw;
}
// §2.5.6. Scoring credit never changes a car's position, unfinished lap,
// tyre condition or lap counter. §2.5.22 compares race-only distances next.
export function raceRow(p,score,phase,byDistance){
 const row={...score,id:p.id,name:p.name,seed:p.seed,call:p.call};
 // A final already saved under the former rules keeps its awarded credit.
 if(!byDistance||phase==='qual')return row;
 const credit=p.credit??0,raced=distance(score),total=credit+raced;
 return {...row,credit,raced,laps:Math.floor(total/1000),part:total%1000/1000};
}
export function splitRU(series,order){
 const n=series.config.laneCount??8,qual=series.phase==='qual';
 let ids;
 if(qual){
  ids=order[0].map((r,i)=>{
   const p=series.pilots[r.id];p.seed=i+1;
   return r.id;
  });
 }else{
  const ranked=ruTable(order).map(r=>r.id),limit=placesRU(series,series.phase);
  series.eliminated=ranked.slice(limit).concat(series.eliminated??[]);
  ids=ranked.slice(0,limit);
 }
 const stages=stagesRU(series.config);
 series.phase=stages[stages.indexOf(series.phase)+1];
 // A contains the leaders. The weakest (possibly incomplete) group
 // is called first. Groups run concurrently on independent copies.
 series.groups=[];
 for(let i=0;i<ids.length;i+=n)series.groups.push(ids.slice(i,i+n));
}
export function ruTable(rows){
 return rows.flat().sort((a,b)=>compareRU(a,b,false));
}
// The menu books work. The clock only advances after the restart.
// Legacy club crash repairs are booked separately at a lane change.
export function pitSeconds(heat,job){
 return job==='repair'?heat.pitDuration:operations[job]?.seconds;
}
export function canPit(heat,s,job='repair'){
 if(heat.stoppage||s.finish!=null||heat.player?.finish!=null||heat.results||heat.trial||heat.tick<0||s.out||s.servicing||s.clock+1e-8<s.pitTime)return false;
 if(job==='repair'){
  if(!heat.lapRace&&!heat.series.config.russian)return false;
 }else if(!applicable(s.car,job)||!s.mechanics[operations[job].keys[0]])return false;
 return heat.lapRace||heat.limit-heat.tick>=Math.round(pitSeconds(heat,job)*heat.pitTicks/heat.pitDuration);
}
export function requestPit(heat,s,job='repair'){
 if(!canPit(heat,s,job))return false;
 s.servicing=job;s.pitTime=s.clock+pitSeconds(heat,job);
 s.volts=s.v=s.wheelSpeed=s.command=s.spin=s.overload=s.drift=s.slide=s.turn=s.settledDrive=0;
 return true;
}

// A stopped car is removed from the deck. Both the race clock and
// unfinished lap run while the motor cools and the other pilots race.
export function servicing(heat,s,bot){
 if(bot&&heat.tick%24===0&&!heat.trial&&!s.out&&!s.servicing){
  const repair=(heat.lapRace||heat.series.config.russian)&&
   (worst(s.damage)>.38||!heat.qual&&(s.tyres.clearance<.2||s.tyres.rub>0));
  const job=repair?'repair':maintenanceDue(s.mechanics,s.car);
  // Don't park for a routine job within sight of the finish line.
  const finalSector=heat.lapRace&&s.laps.length===heat.laps-1&&s.s>.55*s.track.length;
  if(job&&!finalSector)requestPit(heat,s,job);
 }
 if(!(s.clock+1e-8<s.pitTime))return false;
 s.clock+=dt;s.contact.lane.advanceTime(dt);s.thermal();
 if(s.servicing&&s.clock+1e-8>=s.pitTime){
  const job=s.servicing;
  if(job==='repair'){
   if(!heat.qual)s.replaceTyres();
   s.damage=intact();
  }else overhaul(s.mechanics,s.car,job);
  s.jobs.push(job);s.servicing=false;s.serviced+=pitSeconds(heat,job);
 }
 return true;
}

import {applicable,operations} from './mechanics.js';
// Adapted from rules.slotracing.ru §§ 2.4, 2.5. Time is compared at the
// resolution of the scoring system. Group order never awards a podium.
export function compareRU(a,b,qual){
 if(qual){
  const first=(a.times??[]).map(t=>Math.round(t*1000)).sort((x,y)=>x-y);
  const second=(b.times??[]).map(t=>Math.round(t*1000)).sort((x,y)=>x-y);
  for(let i=0;i<Math.max(first.length,second.length);i++){
   const d=(first[i]??Infinity)-(second[i]??Infinity);
   if(d)return d;
  }
  return a.id-b.id;
 }
 return b.laps-a.laps||Math.round(b.part*1000)-Math.round(a.part*1000)||a.seed-b.seed||a.id-b.id;
}
export function splitRU(series,order){
 if(series.phase==='qual'){
  const ids=order[0].map((r,i)=>{
   series.pilots[r.id].seed=i+1;return r.id;
  });
  const production=series.config.model.startsWith('prod');
  series.phase=ids.length===8||production?'final':'semi';
  series.groups=ids.length===8?[ids]:[ids.slice(0,8),ids.slice(8)];
 }else{
  const ids=order.flat().sort((a,b)=>compareRU(a,b,false)).map(r=>r.id);
  series.eliminated=ids.slice(8);
  series.groups=[ids.slice(0,8)];
  series.phase='final';
  // A new series after the semis includes scrutineering on fresh tyres.
  for(const id of series.groups[0])series.pilots[id].wear=0;
 }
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
 if(heat.results||heat.trial||heat.tick<0||s.out||s.servicing||s.clock+1e-8<s.pitTime)return false;
 if(job==='repair'){
  if(!heat.series.config.russian)return false;
 }else if(!applicable(s.car,job)||!s.mechanics[operations[job].keys[0]])return false;
 return heat.limit-heat.tick>=Math.round(pitSeconds(heat,job)*heat.pitTicks/heat.pitDuration);
}
export function requestPit(heat,s,job='repair'){
 if(!canPit(heat,s,job))return false;
 s.servicing=job;s.pitTime=s.clock+pitSeconds(heat,job);
 s.v=s.wheelSpeed=s.command=s.spin=s.overload=s.drift=s.slide=s.turn=s.settledDrive=0;
 return true;
}

import {dt} from './simulation.js';
import {worst,intact} from './damage.js';
import {applicable,operations,maintenanceDue,overhaul} from './mechanics.js';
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
 const n=series.config.laneCount??8;
 if(series.phase==='qual'){
  const ids=order[0].map((r,i)=>{
   series.pilots[r.id].seed=i+1;return r.id;
  });
  const production=series.config.model.startsWith('prod');
  series.phase=ids.length===n||production?'final':'semi';
  series.groups=ids.length===n?[ids]:[ids.slice(0,n),ids.slice(n)];
 }else{
  const ids=order.flat().sort((a,b)=>compareRU(a,b,false)).map(r=>r.id);
  series.eliminated=ids.slice(n);
  series.groups=[ids.slice(0,n)];
  series.phase='final';
  // A new series after the semis includes scrutineering on fresh tyres.
  for(const id of series.groups[0])Object.assign(series.pilots[id],{wear:0,exposure:0});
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
 if(s.finish!=null||heat.player?.finish!=null||heat.results||heat.trial||heat.tick<0||s.out||s.servicing||s.clock+1e-8<s.pitTime)return false;
 if(job==='repair'){
  if(!heat.lapRace&&!heat.series.config.russian)return false;
 }else if(!applicable(s.car,job)||!s.mechanics[operations[job].keys[0]])return false;
 return heat.lapRace||heat.limit-heat.tick>=Math.round(pitSeconds(heat,job)*heat.pitTicks/heat.pitDuration);
}
export function requestPit(heat,s,job='repair'){
 if(!canPit(heat,s,job))return false;
 s.servicing=job;s.pitTime=s.clock+pitSeconds(heat,job);
 s.v=s.wheelSpeed=s.command=s.spin=s.overload=s.drift=s.slide=s.turn=s.settledDrive=0;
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

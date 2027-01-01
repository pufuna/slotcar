import {BotHeat,driver} from './racing.js';
import {Contacts} from './collisions.js';
import {dt} from './simulation.js';
import {startRun,visit} from './run-readings.js';
import {sequence} from './lanes.js';
import {laneIndex,laneNumber} from './track.js';
import {changePracticeLane,practiceTick} from './practice.js';

export const practiceTime=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export const lapsDriven=s=>(s.otherLaps??0)+s.laps.length;

// Practice has no finishing order. Each car keeps its full setup and wear,
// while the rubber film belongs to the physical slot, even on a revisit.
export class GroupPractice extends BotHeat{
 constructor(player,rivals,seconds,level,surfaces,random=Math.random){
  super(player,rivals,0,level,random);
  this.groupPractice=true;this.lapRace=false;
  this.limit=seconds>0?Math.round(seconds/dt):Infinity;
  this.surfaces=surfaces;this.random=random;
  this.order=sequence(player.course.lanes).map(n=>laneIndex(n,player.course));
  this.visited=new Set([player.index]);
  this.ended=false;
 }
 get timed(){return this.limit!==Infinity}
 get seconds(){
  const ticks=Math.max(0,this.tick);
  return this.timed?Math.ceil((this.limit-ticks)*dt):Math.floor(this.player.clock+1e-8);
 }
 get next(){
  const i=this.order.indexOf(this.player.index);
  for(let j=1;j<this.order.length;j++){
   const index=this.order[(i+j)%this.order.length];
   if(!this.timed||!this.visited.has(index))return index;
  }
  return null;
 }
 move(car,gas,brake,choke){practiceTick(car,gas,brake,choke,false,false)}
 step(gas,brake,choke){
  if(this.player.finish!=null)return;
  super.step(gas,brake,choke);
  if(this.tick>=this.limit)this.stop(this.next===null);
 }
 stop(end=true){
  for(const s of this.cars){s.finishSlide();s.finish=s.clock}
  this.ended=end;
 }
 // Rotate in physical number order 1,3,...,8,6,...,2 even where the track
 // normal points toward the pilots. An arbitrary jump moves the entire field.
 rotate(index){
  if(this.ended||index===this.player.index||!this.order.includes(index))return false;
  const n=this.order.length;
  const shift=this.order.indexOf(index)-this.order.indexOf(this.player.index);
  this.cars=this.cars.map(s=>{
   const target=this.order[(this.order.indexOf(s.index)+shift+n)%n];
   const next=changePracticeLane(s,target,this.surfaces,true);
   for(const k of ['level','pilotStyle','testMotor','partSummary','servicing','serviced','pitTime','jobs','workSeconds'])next[k]=s[k];
   next.visits=s.visits??[];
   next.visits.push(visit(s));
   next.knowsLane=next.visits.some(v=>v.index===target&&v.last>v.first);
   startRun(next);
   next.restart=true;
   return next;
  });
  this.player=this.cars[0];this.visited.add(index);
  this.drivers=this.cars.slice(1).map(s=>driver(s,s.level,this.random));
  this.contacts=new Contacts();
  this.tick=-Math.round(3/dt);
  return true;
 }
 rows(){
  return this.cars.map(s=>{
   let best=null;
   for(const lap of s.laps)if(best===null||lap.time<best)best=lap.time;
   return {s,lane:laneNumber(s.index,s.course),total:lapsDriven(s),laps:s.laps.length,best};
  }).sort((a,b)=>a.lane-b.lane);
 }
}

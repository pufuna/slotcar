import {classes} from './classes.js';
import {coast,rearSlip,releaseGuide,traction} from './motion.js';
import {circuit,lane} from './track.js';
export const dt=1/240;
// Initial drive model. SI units, effective forces referred to the drive wheels.
// These coefficients are provisional until measured on a car.
export class Session{
 constructor(index=3,car=classes[0],course=circuit()){
  this.car=car;
  this.index=index;
  this.course=course;
  this.track=lane(index,course);
  this.loose=null;
  this.s=-.24;
  this.clock=this.v=this.overload=this.drift=this.turn=this.slide=this.out=this.lapStart=this.offs=0;
  this.laps=[];this.started=false;
  this.valid=true;
 }
 tick(throttle,brake=.55,choke=0){
  this.clock+=dt;
  if(this.out>0){
   this.out=Math.max(0,this.out-dt);
   if(this.out)coast(this,dt);else this.loose=null;
   return;
  }
  const pose=this.track.pose(this.s),{k,slope}=pose;
  const {power,emf,braking}=this.car;
  const drive=throttle>0?(power*throttle-emf*this.v)/(1+.085*choke):-this.v*(.35+brake*braking);
  this.v=Math.max(0,this.v+(drive-.027*this.v*this.v-.6-9.81*slope)*dt);
  const load=this.v*this.v*k/traction(this.car,this.v);
  // Brief overload is recoverable. A lifted trigger unloads the rear quickly.
  const rate=Math.abs(load)>Math.abs(this.slide)?25:38;
  this.slide+=(load-this.slide)*(1-Math.exp(-dt*rate));
  this.drift=rearSlip(this,drive,dt);
  // A brief peak can settle before the guide pulls out. Sustained
  // excess load builds instability and a tight, fast turn still deslots.
  const excess=Math.abs(this.slide)-1;
  this.overload=Math.max(0,this.overload+dt*excess*(excess>0?1:2));
  if(this.overload>(this.car.releaseLimit??.006)){
   this.loose=releaseGuide(this,pose);
   this.out=1.5;this.offs++;this.valid=false;this.v=this.slide=this.drift=this.turn=this.overload=0;return;
  }
  this.s+=this.v*dt;
  if(!this.started&&this.s>=0){
   this.started=true;this.lapStart=this.clock-this.s/this.v;this.valid=true;
  }
  if(this.s>=this.track.length){
   this.s-=this.track.length;
   const t=this.clock-this.s/this.v;
   this.laps.push({time:t-this.lapStart,valid:this.valid});
   this.lapStart=t;this.valid=true;
  }
 }
 get lapTime(){return this.started?this.clock-this.lapStart:0}
}
export function decode(line){
 const m=/^pult\/(\d{1,3})\/([01])$/.exec(line.trim());
 if(!m||Number(m[1])>178)return null;
 return {level:Number(m[1]),button:m[2]==='1'};
}

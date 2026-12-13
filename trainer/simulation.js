import {RubberLane,TyreContact} from './rubber.js';
import {classes} from './classes.js';
import {coast,rearSlip,releaseGuide,traction} from './motion.js';
import {circuit,lane} from './track.js';
export const dt=1/240;
// Initial drive model. SI units, effective forces referred to the drive wheels.
// These coefficients are provisional until measured on a car.
export class Session{
 constructor(index=3,car=classes[0],course=circuit(),surface=new RubberLane()){
  this.car=car;
  this.index=index;
  this.course=course;
  this.track=lane(index,course);
  this.contact=new TyreContact(this.track,car,surface);
  this.gripFactor=1;
  this.loose=null;
  this.rollTravel=this.wheelTravel=this.wheelSpeed=0;
  this.s=-.24;
  this.clock=this.v=this.overload=this.drift=this.turn=this.slide=this.out=this.lapStart=this.offs=0;
  this.laps=[];this.started=false;
  this.valid=true;
 }
 tick(throttle,brake=.55,choke=0){
  this.clock+=dt;
  if(this.out>0){
   this.out=Math.max(0,this.out-dt);
   if(this.out){
    coast(this,dt);
    // Loss of power and chassis drag spin down the rear axle, even though
    // race distance is frozen until the car is put back in its slot.
    const {vx,vz,yaw}=this.loose;
    const rolling=Math.abs(vx*Math.cos(yaw)+vz*Math.sin(yaw));
    this.rollTravel+=rolling*dt;
    this.wheelSpeed=Math.min(rolling,this.wheelSpeed*Math.exp(-dt*5));
    this.wheelTravel+=this.wheelSpeed*dt;
   }else{this.loose=null;this.wheelSpeed=0}
   return;
  }
  const pose=this.track.pose(this.s),{k,slope}=pose;
  const {power,emf,braking,topEnd}=this.car;
  // Blend the extra motor pull into the last part of the trigger travel.
  // Never gate it on track geometry or change the lateral grip limit.
  let pull=power*throttle-emf*this.v;
  if(topEnd&&throttle>topEnd.from){
   const t=(throttle-topEnd.from)/(1-topEnd.from);
   pull+=t*t*(3-2*t)*((topEnd.power-power)*throttle-(topEnd.emf-emf)*this.v);
  }
  const demand=throttle>0?pull/(1+.085*choke):-this.v*(.35+brake*braking);
  // Share the contact patch between lateral force and axle torque.
  // The slot guide carries part of the lateral load. At low speed the
  // launch is limited by the sponge tyres before motor back EMF takes over.
  this.gripFactor=this.contact.sample(this.s,this.slide,this.drift,k);
  const available=traction(this.car,this.v)*this.gripFactor;
  const corner=Math.min(.92,Math.abs(this.slide)*.84);
  const limit=available*(.51+.29*Math.min(1,this.v/6))*Math.sqrt(1-corner*corner);
  const drive=Math.max(-limit,Math.min(limit,demand));
  const spin=Math.min(1.8,Math.max(0,demand-drive)*.092);
  const previous=this.v,previousWheel=this.wheelSpeed;
  this.v=Math.max(0,this.v+(drive-.027*this.v*this.v-.6-9.81*slope)*dt);
  this.wheelSpeed=this.v+spin*(1-Math.exp(-this.v*3));
  this.wheelTravel+=(this.wheelSpeed+previousWheel)*.5*dt;
  const longitudinal=drive/available;
  const load=this.v*this.v*k/(traction(this.car,this.v)*this.gripFactor*Math.sqrt(1-.48*longitudinal**2));
  // Brief overload is recoverable. A lifted trigger unloads the rear quickly.
  const rate=Math.abs(load)>Math.abs(this.slide)?25:38;
  this.slide+=(load-this.slide)*(1-Math.exp(-dt*rate));
  this.drift=rearSlip(this,drive,dt,this.gripFactor);
  // A brief peak can settle before the guide pulls out. Sustained
  // excess load builds instability and a tight, fast turn still deslots.
  const excess=Math.abs(this.slide)-1;
  this.overload=Math.max(0,this.overload+dt*excess*(excess>0?1:2));
  if(this.overload>(this.car.releaseLimit??.006)){
   this.loose=releaseGuide(this,pose);
   this.out=1.5;this.offs++;this.valid=false;this.v=this.slide=this.drift=this.turn=this.overload=0;return;
  }
  const advance=(previous+this.v)*.5*dt;
  this.contact.deposit(advance,this.slide,spin);
  this.rollTravel+=advance;this.s+=advance;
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

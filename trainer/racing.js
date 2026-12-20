import {bearingDrag} from './axial.js';
import {dynamicBrake,overrun} from './brake.js';
import {dt} from './simulation.js';
import {servicing} from './ru-race.js';
import {Contacts} from './collisions.js';
import {validInput} from './heat.js';

function advance(car,gas,brake,choke,laps){
 car.tick(gas,brake,choke);
 if(laps&&car.laps.length>=laps)car.finish=car.lapStart;
}

// Keep one ordered stream per lane. Resolve a tick only once all its inputs
// are present, irrespective of how WebRTC split them into messages.
const leadLimit=8/dt;
const receiveLimit=2*(leadLimit+60);
export class HeatQueue{
 constructor(cars,laps){
  this.cars=cars;this.laps=laps;this.contacts=new Contacts();
  this.streams=new Map(cars.map(car=>[car.index,{sent:0,received:0,packets:[],car}]));
  this.tick=0;
 }
 sent(lane){return this.streams.get(lane).sent}
 enqueue(lane,data,elapsed){
  const stream=this.streams.get(lane);
  if(!stream||!validInput(data))return false;
  if(stream.car.finish!=null)return true;
  // A one-way stall can burst two windows together. The sender may
  // have consumed our entire pending window, then queued its own.
  // Each window can overrun by at most one 60-tick packet.
  const end=stream.sent+data[0];
  if(end*dt>elapsed+4||end-this.tick>receiveLimit)return false;
  stream.received=Math.max(stream.received,elapsed);
  stream.sent+=data[0];stream.packets.push([...data]);return true;
 }
 // A slow frame is not evidence that a peer stopped sending. Only
 // time out a missing, unfinished lane, starting after the first frame.
 missing(local,elapsed){
  this.firstFrame??=elapsed;
  this.waiting=null;
  for(const [lane,s] of this.streams){
   if(lane===local||s.car.finish!=null||s.packets.length)continue;
   const seconds=elapsed-Math.max(this.firstFrame,s.received);
   if(seconds>1&&seconds>(this.waiting?.seconds??0))this.waiting={lane,seconds};
  }
  return (this.waiting?.seconds??0)>9;
 }
 // A GPU stall can stop animation callbacks while the data channel is
 // still open. Only service old ticks here. Leave 250 ms of recent
 // input for the next frame and never re-use a held trigger in a timer.
 exchange(local,elapsed,gas,brake,choke,send,late=0,background=false){
  if(background){
   if(elapsed-(this.lastFrame??0)<1)return true;
   gas=0;
  }else this.lastFrame=elapsed;
  if(this.missing(local,elapsed)&&this.waiting.seconds>25)return false;
  this.submit(local,background?elapsed-.25:elapsed,gas,brake,choke,send,late);
  this.drain();
  return true;
 }
 submit(local,elapsed,gas,brake,choke,send,late=0){
  const s=this.streams.get(local);
  if(s.car.finish!=null)return;
  // Bound catch-up to four seconds. Keep room in every receiver's queue
  // until the slowest pilot catches up. Older samples never repeat gas.
  let due=Math.floor(elapsed/dt)-s.sent;
  for(let j=0;j<16&&due>0&&s.sent-this.tick<leadLimit;j++){
   // During a keyboard ramp take at most four ticks per sample (60 Hz
   // or faster). Stale frames still send zero and consume no trigger travel.
   // Do not apply a newly pressed trigger to time before the local
   // client received the green signal, even at a packet boundary.
   const missed=Math.floor(late/dt)-s.sent;
   const silent=missed>0||due>60;
   const ramp=!silent&&typeof gas==='function';
   const n=Math.min(missed>0?missed:Infinity,ramp?4:60,due);
   const data=[n,silent?0:ramp?gas(n):gas,brake,choke];
   if(!this.enqueue(local,data,elapsed))break;
   if(send(data)===false)break;
   due-=n;
  }
 }
 drain(){
  for(let i=0;i<4/dt;i++){
   let active=false;
   for(const {car,packets} of this.streams.values())if(car.finish==null){
    if(!packets.length)return;
    active=true;
   }
   if(!active)return;
   for(const {car,packets} of this.streams.values())if(car.finish==null){
    const p=packets[0];
    advance(car,p[1],p[2],p[3],this.laps);
    if(!--p[0])packets.shift();
   }
   this.contacts.resolve(this.cars);
   this.tick++;
  }
 }
}

// Build a braking envelope from the actual lane, including the downhill
// run off the bridge. The driver can only move the trigger, at 60 Hz.
export function driver(session,level,random=Math.random,cornerPace=1){
 const {car,track,index}=session,n=1800,dx=track.length/n,brake=.55;
 const seed=(index*5+3)%8;
 // Career entrants interpolate the three reference driver behaviours.
 const blend=(a,b,c)=>level<=1?a+(b-a)*level:b+(c-b)*(level-1);
 const margin=blend(.64,.79,.915)-.007*seed;
 const speed=[],grade=[];
 for(let i=0;i<n;i++){
  const p=track.pose(i*dx);
  // A cautious finalist lifts earlier. Keep the same full-throttle
  // command on a long straight and the same physics as the qualifier.
  speed.push(cornerPace*Math.sqrt(car.grip/Math.max(.01,Math.abs(p.k)/(margin*margin)-car.aero)));
  grade.push(p.slope);
 }
 for(let j=2*n-1;j>=0;j--){
  const i=j%n,v=speed[(i+1)%n];
  const decel=overrun(car,v)+bearingDrag(car,v,session.motorTemp)+dynamicBrake(car,v)*brake+(car.wind?.drag??car.drag??.027)*v*v+.6+9.81*grade[i];
  speed[i]=Math.min(speed[i],Math.sqrt(v*v+2*(.76+.06*level)*dx*decel));
 }
 const step=dt*4,reaction=.11+(2-level)*.12+seed*.016;
 // Sample once per manoeuvre, not once per frame. A driver can hold the
 // trigger too long on entry or squeeze it early as the turn opens up.
 const chance=blend(.075,.034,.011),delaySteps=blend(17,12,6);
 let gas=0,holdUntil=0,ready=0,braking=false,opening=false,start=0;
 return tick=>{
  const {s,v,clock,out,slide}=session;
  if(out){
   holdUntil=0;ready=tick+Math.round(.8/dt);
   braking=opening=false;
   return gas=0;
  }
  if(session.restart){
   start=clock;session.restart=false;
   holdUntil=0;ready=tick;opening=braking=false;
  }
  if(clock-start<reaction)return gas=0;
  if(tick%4!==0||tick<holdUntil)return gas;
  const i=Math.round((s+v*step+.5*car.power*step*step)/dx);
  const target=speed[(i+n)%n];
  const {slope,k}=track.pose(s);
  const loss=car.emf*v+(car.wind?.drag??car.drag??.027)*v*v+.6+9.81*slope;
  let command=Math.min(.76+.12*level,Math.max(0,((target-v)/step+loss)/car.power));
  // At wing-car torque a full trigger step on a tight exit can unload
  // the guide long before the steady cornering limit is reached. Solve
  // the pitch-transfer / kick relation for a safe requested thrust.
  // This is a driver input only. Late braking and early gas below can
  // still exceed the budget, with the same consequences as for a player.
  if(car.id==='g7'&&command>0){
   const angle=Math.min(1,session.wheelbase*Math.max(Math.abs(k),Math.abs(track.pose(s+v*step).k)));
   const lever=.13*angle,transfer=(car.pitchHeight??4)*.001/session.wheelbase;
   const safe=margin*9.81*session.guideShare+lever*session.settledDrive;
   const thrust=safe/(lever+margin*transfer);
   command=Math.min(command,(thrust+car.emf*v)/car.power);
  }
  const slowing=target<v-.06;
  const exit=Math.abs(slide)>.24&&Math.abs(k)>.35&&command<.75&&
   speed[(i+n+Math.ceil(.23/dx))%n]>target+.45;
  const late=slowing&&!braking&&gas>.32;
  const early=exit&&!opening&&!slowing;
  braking=slowing;opening=exit;
  if(tick>=ready&&v>3&&(late||early)){
   ready=tick+Math.round(.19/dt);
   if(random()<chance){
    // Miss by a few 60 Hz trigger samples, then correct from the actual
    // speed. Only tyre forces and guide load decide whether the car stays in.
    holdUntil=tick+4*(2+Math.floor(random()*delaySteps));
    ready=tick+Math.round(1.3/dt);
    if(early)gas=Math.min(1,command+.5+.55*random());
    return gas;
   }
  }
  return gas=command;
 };
}
export class BotHeat{
 constructor(player,rivals,laps,level,random=Math.random){
  this.player=player;this.cars=[player,...rivals];this.laps=laps;
  this.lapRace=true;this.pitDuration=3;
  for(const s of this.cars){s.jobs=[];s.serviced=s.pitTime=0;s.servicing=false}
  this.drivers=rivals.map((rival,i)=>{
   rival.level=Array.isArray(level)?level[i]:level;
   return driver(rival,rival.level,random);
  });
  this.contacts=new Contacts();this.tick=-Math.round(3/dt);
 }
 get countdown(){return Math.max(0,Math.ceil(-this.tick*dt))}
 move(car,gas,brake,choke){advance(car,gas,brake,choke,this.laps)}
 step(gas,brake,choke){
  if(this.player.finish!=null)return;
  if(this.tick<0){this.tick++;return}
  if(!servicing(this,this.player,false))this.move(this.player,gas,brake,choke);
  this.drivers.forEach((drive,i)=>{
   const rival=this.cars[i+1];
   if(rival.finish==null&&!servicing(this,rival,true))this.move(rival,drive(this.tick),.55,0);
  });
  this.contacts.resolve(this.cars);this.tick++;
 }
}

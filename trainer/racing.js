import {bearingDrag} from './axial.js';
import {conductance,dynamicBrake,overrun,pickupEfficiency} from './brake.js';
import {meshEfficiency} from './mechanics.js';
import {dt} from './simulation.js';
import {damageGrip} from './damage.js';
import {servicing} from './ru-race.js';
import {Contacts} from './collisions.js';
import {motorTenths,startRun} from './run-readings.js';
import {tunedProfile} from './setup.js';
import {traceTick} from './practice-trace.js';
import {validInput} from './heat.js';
import {styleFor} from './pilot-style.js';

function advance(car,gas,brake,choke,laps){
 // Lap races start 24 cm before the timing line. A held trigger counts
 // from green, even when an ESC takes longer to move the car.
 const approaching=laps&&!car.started;
 if(approaching&&gas>0&&car.firstGas==null)car.firstGas=car.clock;
 const before=car.laps.length,{s:from,v,started,lapStart}=car;
 car.tick(gas,brake,choke);
 if(laps)traceTick(car,from,v,started,lapStart,gas,car.laps[before],brake);
 if(car.laps.length>before){
  const lap=car.laps[before];
  const temp=motorTenths(car);
  lap.temperature=temp==null?null:temp/10;
  lap.clearance=Math.round(car.tyres.clearance*1000)/1000;
 }
 if(approaching&&car.started)car.firstLine=car.lapStart;
 if(laps&&car.laps.length>=laps)car.finish=car.lapStart;
}

// Keep one ordered stream per lane. Resolve a tick only once all its inputs
// are present, irrespective of how WebRTC split them into messages.
const leadLimit=8/dt;
const receiveLimit=2*(leadLimit+60);
export class HeatQueue{
 constructor(cars,laps){
  this.cars=cars;this.laps=laps;this.contacts=new Contacts();
  for(const s of cars)startRun(s);
  this.streams=new Map(cars.map(car=>[car.index,{sent:0,received:0,packets:[],car}]));
  this.tick=0;
 }
 // Apply the host's decision before any inputs are consumed. Stock grids
 // keep their original chassis, grip and drive curves. Never mutate the
 // shared car catalogue or read a pilot's saved workshop preferences.
 configure(start){
  if(this.configured||this.tick||!start.green)throw Error('Invalid race start');
  this.configured=true;
  this.contacts.orderedHits=start.orderedHits;
  this.triggerSteps=start.triggerSteps===true;
  const motors=new Map();
  for(const s of this.cars){
   s.archDrag=start.archDrag;
   s.roundShoulder=start.roundShoulder===true;
   s.splitHeat=start.splitHeat;
   s.splitBed=start.splitBed;
   s.axleScrub=start.axleScrub;
   s.preciseGate=start.preciseGate;
   s.dynamicLift=start.dynamicLift;
   if(!s.car.kit&&start.stockHeat){
    const {id}=s.car;
    if(!motors.has(id))motors.set(id,tunedProfile(id).kit);
    s.stockMotor=motors.get(id);
    startRun(s);
   }
  }
 }
 sent(lane){return this.streams.get(lane).sent}
 enqueue(lane,data,elapsed){
  const stream=this.streams.get(lane);
  if(!stream||!validInput(data,this.triggerSteps))return false;
  if(stream.car.finish!=null)return true;
  // A one-way stall can burst two windows together. The sender may
  // have consumed our entire pending window, then queued its own.
  // Each window can overrun by at most one 60-tick packet.
  const end=stream.sent+data[0];
  if(end*dt>elapsed+4||end-this.tick>receiveLimit)return false;
  stream.received=Math.max(stream.received,elapsed);
  const packet=[...data];
  if(Array.isArray(packet[1]))packet[1]=packet[1].slice();
  stream.sent+=data[0];stream.packets.push(packet);return true;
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
 // Sample timestamped key/pointer events while the foreground render
 // is slow but the event loop still responds. Do not advance the grid
 // or reset the render watchdog. Never use a cached analogue reading.
 sampleKeys(local,elapsed,now,keys,brake,choke,send,late=0){
  if(this.lastFrame==null)return;
  const gap=elapsed-this.lastFrame;
  if(gap<.08||gap>.25||elapsed-this.sent(local)*dt>.25)return;
  const target=keys.gas,dials=keys.dials;
  const pending=keys.changes.length||dials.changes.length;
  if(!target&&!pending)return;
  const gas=pending||keys.level!==target?
   (limit,age,steps)=>keys.packet(now-age*1000,limit,dt,0,steps):target;
  // A prior timer may already have consumed the last keyboard adjustment
  // while the render loop still remembers the preceding frame's settings.
  this.submit(local,elapsed,gas,dials.current?.brake??brake,dials.current?.step??choke,send,late);
 }
 // A GPU stall can stop animation callbacks while the data channel is
 // still open. Only service old ticks here. Leave 250 ms of recent
 // input for the next frame and never re-use a held trigger in a timer.
 exchange(local,elapsed,gas,brake,choke,send,late=0,background=false,keys=null){
  if(background&&elapsed-(this.lastFrame??0)<1)return true;
  const gap=elapsed-this.lastFrame,start=this.sent(local);
  const continuous=keys&&keys.changes===this.keyHistory&&gap>.25&&
   brake===this.keyBrake&&choke===this.keyChoke&&start>=Math.floor(this.lastFrame/dt);
  // Only actual foreground frames can extend the keyboard/pointer
  // window. Background timers may count cuts, but never send gas.
  let recent=60;
  if(background){
   gas=0;
  }else{
   if(continuous&&gap<=.75+1e-9){
    recent=Math.min(180,Math.floor(elapsed/dt)-Math.floor(this.lastFrame/dt));
   }
   this.keyHistory=keys?.changes;
   this.keyBrake=brake;this.keyChoke=choke;
   this.lastFrame=elapsed;
  }
  if(this.missing(local,elapsed)&&this.waiting.seconds>25)return false;
  // A tap, deliberate lift, menu or late green is not a dropped hold.
  const held=continuous&&keys.current>0&&!keys.changes.length&&start>=Math.floor(late/dt);
  const neutral=this.submit(local,background?elapsed-.25:elapsed,gas,brake,choke,send,late,recent);
  const sent=this.sent(local)-start;
  if(held&&sent&&(background||Math.floor(elapsed/dt)-start>60)){
   const report=this.inputDelay??={peak:0,neutral:0};
   report.peak=Math.max(report.peak,gap);
   report.neutral+=background?sent:neutral;
  }
  this.drain();
  return true;
 }
 submit(local,elapsed,gas,brake,choke,send,late=0,recent=60){
  const s=this.streams.get(local);
  if(s.car.finish!=null)return 0;
  let neutral=0;
  // Bound catch-up by simulated time even when taps split packets.
  // Leave room for a full ramp (45 four-tick packets) and key edges.
  const stop=s.sent+4/dt;
  let due=Math.floor(elapsed/dt)-s.sent;
  for(let j=0;j<60&&due>0&&s.sent<stop&&s.sent-this.tick<leadLimit;j++){
   // During a keyboard ramp take at most four ticks per sample (60 Hz
   // or faster). Stale frames still send zero and consume no trigger travel.
   // Do not apply a newly pressed trigger to time before the local
   // client received the green signal, even at a packet boundary.
   const missed=Math.floor(late/dt)-s.sent;
   // Only the expired prefix is neutral. The recorded interval can
   // still contain a recent tap, even if both edges were between frames.
   const expired=Math.max(missed,due-recent);
   const silent=expired>0;
   const ramp=!silent&&typeof gas==='function';
   const limit=Math.min(silent?expired:Infinity,ramp?4:60,due,stop-s.sent);
   // Time from the midpoint of the first due tick to this frame. A
   // timestamped input may request fewer ticks to end at a key edge.
   const sample=silent?0:ramp?gas(limit,elapsed-(s.sent+.5)*dt,this.triggerSteps):gas;
   const [n,value,pedal=brake,step=choke]=ramp&&Array.isArray(sample)?sample:[limit,sample];
   if(n>limit)break;
   const data=[n,value,pedal,step];
   if(!this.enqueue(local,data,elapsed))break;
   if(silent)neutral+=n;
   if(send(data)===false)break;
   due-=n;
  }
  return neutral;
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
    const gas=Array.isArray(p[1])?p[1][p[1].length-p[0]]:p[1];
    advance(car,gas,p[2],p[3],this.laps);
    if(!--p[0])packets.shift();
   }
   this.contacts.resolve(this.cars);
   this.tick++;
  }
 }
}

// Keep the surveyed curvature and grade. Recompute the braking envelope
// at the timing line and after service without re-sampling the whole lane.
function brakePlan(session,{n,brake,level,margin,cornerPace,confidence,drag,approach}){
 const {track,car}=session,dx=track.length/n;
 const speed=new Float64Array(n),turn=new Float64Array(n),grade=new Float64Array(n);
 for(let i=0;i<n;i++){
  const p=track.pose(i*dx);
  turn[i]=Math.abs(p.k)/(margin*margin);
  grade[i]=p.slope;
 }
 // A pilot learns the local surface from rear contact on previous passes.
 // Interpolate between short sections to avoid a step in the trigger at
 // each boundary. No inspection of the rubber ahead of the car.
 const sections=60,span=n/sections;
 const known=new Float64Array(sections),sum=new Float64Array(sections),count=new Uint16Array(sections);
 const learn=()=>{
  for(let i=0;i<sections;i++)if(count[i]){
   known[i]+=(sum[i]/count[i]-known[i])*.6;
   sum[i]=count[i]=0;
  }
 };
 let lap=session.laps.length,age=session.tyres.seconds;
 // Keep a quarter of the driver's lateral reserve after damage.
 // A cautious pilot already enters slower and has more to spare.
 const reserve=(1-margin*margin)*.75;
 const allowed=v=>Math.min(1,damageGrip(session,v)/(1-reserve));
 // Transient contact pressure limits are still resolved by Session.tick.
 // Plan only the sustained electrical braking available at the wheels.
 const transmission=()=>conductance(car,session.motorTemp,session.mechanics)*meshEfficiency(session.mechanics);
 let limit,delivery,pickup,jobs;
 const plan=()=>{
  limit=allowed(Infinity);
  delivery=transmission();
  pickup=pickupEfficiency(session.damage.brush);
  jobs=session.jobs?.length;
  const effectiveBrake=brake*pickup*delivery;
  const t=session.tyres;
  const pairGrip=session.splitBed?t.contactGrip():t.grip;
  // v² |k| / margin² = (base grip + aero v²) × tyre and track factor.
  for(let i=0;i<n;i++){
   const x=(i+n-span/2)%n/span,j=Math.floor(x);
   const patch=known[j]+(x-j)*(known[(j+1)%sections]-known[j]);
   const change=pairGrip*(1+patch)-1;
   // Back off for lost grip. Leave some reserve when grip improves.
   const grip=1+(change>0?change*confidence:change);
   const target=cornerPace*Math.sqrt(car.grip/Math.max(.01,turn[i]/grip-car.aero));
   // Shell distortion costs little grip in slow turns. Use the undamaged
   // turn speed for a conservative estimate before the braking pass.
   const factor=limit<1?allowed(target):1;
   speed[i]=factor===1?target:cornerPace*Math.sqrt(car.grip/Math.max(.01,turn[i]/(grip*factor)-car.aero));
  }
  for(let j=2*n-1;j>=0;j--){
   const i=j%n,v=speed[(i+1)%n];
   const decel=overrun(car,v)+bearingDrag(car,v,session.motorTemp)+dynamicBrake(car,v,t.ratio)*effectiveBrake+drag*v*v+.6+t.drag+9.81*grade[i];
   speed[i]=Math.min(speed[i],Math.sqrt(v*v+2*(.76+.06*level+approach)*dx*decel));
  }
 };
 plan();
 return ()=>{
  const t=session.tyres;
  const crossed=session.laps.length!==lap;
  if(crossed)learn();
  // Refresh within a lap on an impact or service. For gradual temperature
  // and wear changes let a 1.5 percentage point drift trigger an early
  // refresh, rather than rebuilding 1800 points at every trigger sample.
  if(crossed||age>t.seconds||limit!==allowed(Infinity)||jobs!==session.jobs?.length||
   pickup!==pickupEfficiency(session.damage.brush)||Math.abs(transmission()-delivery)>=.015){
   lap=session.laps.length;
   plan();
  }
  age=t.seconds;
  const {axle,lastGrip}=session.contact;
  if(session.v>1&&lastGrip!==undefined){
   const part=(Math.floor(axle*sections/track.length)+sections)%sections;
   sum[part]+=lastGrip-1;count[part]++;
  }
  return speed;
 };
}

// The driver can only move the trigger, at 60 Hz.
export function driver(session,level,random=Math.random,cornerPace=1){
 const {car,track,index}=session,n=1800,dx=track.length/n,brake=.55;
 // Unnamed reference laps still use the same calibration as the gear
 // and motor trials. Every named opponent brings a personal trigger style.
 const style=session.pilotStyle;
 const seed=style?0:(index*5+3)%8;
 // Use ground travel. A spinning driven axle must not count towards
 // the distance spent adapting to the slot.
 const startTravel=session.rollTravel;
 const settle=style&&!session.knowsLane?style.settling:0;
 const bias=style?.lateBias??0;
 // Career entrants interpolate the three reference driver behaviours.
 const blend=(a,b,c)=>level<=1?a+(b-a)*level:b+(c-b)*(level-1);
 const margin=blend(.64,.79,.915)-(style?.reserve??.007*seed);
 const drag=car.wind?.drag??car.drag??.027;
 const observe=brakePlan(session,{n,brake,level,margin,cornerPace,confidence:blend(.45,.65,.82),drag,approach:style?.approach??0});
 const step=dt*4,reaction=.11+(2-level)*.12+(style?.startDelay??seed*.016);
 // Sample once per manoeuvre, not once per frame. A driver can hold the
 // trigger too long on entry or squeeze it early as the turn opens up.
 const chance=blend(.075,.034,.011),delaySteps=blend(17,12,6);
 let gas=0,holdUntil=0,ready=0,braking=false,opening=false,start=0,rejoin=-Infinity;
 return tick=>{
  const {s,v,clock,out,slide}=session;
  if(out){
   holdUntil=0;ready=tick+Math.round(.8/dt);
   if(style)rejoin=session.rollTravel;
   braking=opening=false;
   return gas=0;
  }
  if(session.restart){
   start=clock;session.restart=false;
   holdUntil=0;ready=tick;opening=braking=false;
  }
  if(clock-start<reaction)return gas=0;
  if(tick%4!==0||tick<holdUntil)return gas;
  const t=session.tyres,speed=observe();
  const i=Math.round((s+v*step+.5*car.power*step*step)/dx);
  // A new lane calls for a small reserve over the first half lap. After
  // a deslot build confidence back over the next five metres. Only the
  // trigger target changes. Neither pauses nor waiting for a marshal
  // count as time spent learning the lane.
  const travel=session.rollTravel;
  const learning=settle*Math.max(0,1-2*(travel-startTravel)/track.length);
  const recovering=.035*Math.max(0,1-(travel-rejoin)/5);
  const target=speed[(i+n)%n]*(1-Math.max(learning,recovering));
  const {slope,k}=track.pose(s);
  const loss=car.emf*v*t.ratio**2+drag*v*v+.6+t.drag+9.81*slope;
  let command=Math.min(.76+.12*level,Math.max(0,((target-v)/step+loss)/(car.power*t.ratio)));
  // A full trigger step on a tight exit can unload the guide, especially
  // on small worn tyres with more thrust at the contact patch. Solve
  // the pitch-transfer / kick relation for a safe requested thrust.
  // This is a driver input only. Late braking and early gas below can
  // still exceed the budget, with the same consequences as for a player.
  if(command>0){
   const angle=Math.min(1,session.wheelbase*Math.max(Math.abs(k),Math.abs(track.pose(s+v*step).k)));
   const lever=.13*angle,transfer=(car.pitchHeight??4*car.scale)*.001/session.wheelbase;
   const safe=margin*9.81*session.guideShare+lever*session.settledDrive;
   const thrust=safe/(lever+margin*transfer);
   if(angle>0)command=Math.min(command,(thrust/t.ratio+car.emf*v*t.ratio)/car.power);
  }
  const slowing=target<v-.06;
  const exit=Math.abs(slide)>.24&&Math.abs(k)>.35&&command<.75&&
   speed[(i+n+Math.ceil(.23/dx))%n]>speed[(i+n)%n]+.45;
  const late=slowing&&!braking&&gas>.32;
  const early=exit&&!opening&&!slowing;
  braking=slowing;opening=exit;
  if(tick>=ready&&v>3&&(late||early)){
   ready=tick+Math.round(.19/dt);
   if(random()<chance*(late?1+bias:1-bias)){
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
  for(const s of this.cars){s.jobs=[];s.serviced=s.pitTime=0;s.servicing=false;startRun(s)}
  this.drivers=rivals.map((rival,i)=>{
   rival.level=Array.isArray(level)?level[i]:level;
   rival.pilotStyle=styleFor(i+1);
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

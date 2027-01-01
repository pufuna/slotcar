import {straighten} from './damage.js';
import {Session,dt} from './simulation.js';

// Replay the race integrator against a clean, flat virtual straight.
// No bank, corners, previous rubber or hand throttle affect this comparison.
function straight(profile,course,wear=0){
 const s=new Session(3,profile,course);
 if(profile.kit?.brushes)s.mechanics.carbon=Math.max(0,Math.min(1,wear));
 s.s=0;s.started=true;s.contact.sample=()=>1;s.contact.deposit=()=>{};
 s.track={...s.track,length:1e4,pose:()=>({k:0,slope:0})};
 return s;
}
function startTemperature(profile,course,warm,wear){
 if(warm){
  const cycle=straight(profile,course,wear);
  const hz=Math.round(1/dt);
  // Only transfer motor temperature. Keep the tyres and pickup fresh.
  for(let i=0;i<60*hz;i++)cycle.tick(i%hz<hz*.6?1:0,1);
  return cycle.motorTemp;
 }
 return 22;
}

// Match the existing repair trial exactly. Keep the clock, contact
// patches, tyres, motor and axle of the measured car completely idle.
export function coastTrial(game,mechanics=game.mechanics,{profile=game.car,damage=game.damage,tyres=game.tyres,trace=true,fitted=tyres===game.tyres}={}){
 const s=straight(profile,game.course);
 Object.assign(s.tyres,tyres);
 if(fitted){
  Object.assign(s.mechanics,mechanics);
  s.motorTemp=game.motorTemp;
 }
 s.damage={...damage};
 s.v=s.wheelSpeed=5;
 const curve=trace?[s.v]:null;
 let ticks=0;
 while(ticks<12/dt&&s.v>=.01){
  s.tick(0,0);ticks++;
  if(trace&&(ticks%12===0||s.v<.01))curve.push(s.v);
 }
 return {distance:s.s,time:ticks*dt,curve};
}
export function shellCoast(profile,game,damage,tyres,preview,fitted=tyres===game.tyres){
 const roll=damage=>coastTrial(game,game.mechanics,{profile,damage,tyres,trace:false,fitted}).distance;
 if(!preview){preview={...damage};straighten(preview)}
 return {before:roll(damage),after:roll(preview)};
}

// A virtual flat deck lets the loose car roll to rest without a barrier
// or a turn. Stop measuring before the marshal starts lifting the model.
const deck=Array.from({length:120},(_,i)=>({x:i/10-1,z:0,y:0,nx:0,nz:1}));
function stopTrial(profile,course,temperature,speed,brake,loose=false,wear=0){
 const s=straight(profile,course,wear);
 s.motorTemp=temperature;s.v=s.wheelSpeed=speed;
 const curve=[speed];
 if(loose){
  s.course={road:deck,rail:2};
  s.track.roadUV=()=>10/deck.length;
  s.track.groove=null;
  s.deslot({p:[0,0,0],yaw:0,k:0,slope:0});
 }
 for(let i=1;i<=16/dt;i++){
  s.tick(0,brake);
  const v=loose?Math.hypot(s.loose.vx,s.loose.vz):s.v;
  curve.push(v);
  if(v<.01)return {curve,time:i*dt,distance:loose?s.loose.x:s.s};
 }
 throw Error('braking trial failed to settle');
}
// Hold this command over five metres of level track. The terminal speed
// uses the same constant-acceleration interpolation as the timing gate.
// Isolate the installed pair from further use, including surface treatment.
export function throttleTrial(profile,course,percent,choke=0,tyres){
 const s=straight(profile,course);
 if(tyres)Object.assign(s.tyres,tyres);
 s.v=s.wheelSpeed=4;
 const gas=percent/100;
 while(s.clock<5){
  const before=s.s,v=s.v;
  s.tick(gas,.55,choke);
  if(s.s>=5)return 3.6*Math.sqrt(v*v+(s.v*s.v-v*v)*(5-before)/(s.s-before));
 }
 return null;
}

// Same in-slot trial as the workbench. Only compute the requested
// setting, without simulating a separate deslot or a warm-up cycle.
export function laneBrakeTrial(profile,course,percent){
 const {time,distance}=stopTrial(profile,course,22,8,percent/100);
 return {time,distance};
}
export function stopBench(profile,course,warm=false,speed=8,brake=1,wear=0){
 const temperature=startTemperature(profile,course,warm,wear);
 const on=stopTrial(profile,course,temperature,speed,brake,false,wear);
 const off=stopTrial(profile,course,temperature,speed,0,true,wear);
 const free=brake===0?on:stopTrial(profile,course,temperature,speed,0,false,wear);
 return {on,off,free,braking:on.distance,coasting:free.distance,detached:off.distance,
  brakeTime:on.time,looseTime:off.time,temperature};
}
export function bench(profile,course,warm=false,wear=0){
 const s=straight(profile,course,wear);
 const temperature=s.motorTemp=startTemperature(profile,course,warm,wear);
 const curve=[0];
 let sprint,peak=0,braking,rpm=0,launch;
 for(let i=1;i<=1.5/dt;i++){
  const before=s.s;
  s.tick(1);
  if(before<3&&s.s>=3)sprint=s.clock-dt*(s.s-3)/(s.s-before);
  if(i===Math.round(.1/dt))launch=s.v;
  if(i%6===0)curve.push(s.v);
  peak=Math.max(peak,s.v);
  rpm=Math.max(rpm,60000*s.wheelSpeed*s.tyres.ratio/profile.rollout);
 }
 braking=stopTrial(profile,course,temperature,8,1,false,wear).distance;
 return {sprint,peak,braking,curve,temperature,rpm,launch};
}

// Compare pairs on the selected lane. Cache only the geometry. A fresh
// session keeps the active lap, the tyre set and the live rubber untouched.
const straights=new WeakMap();
export function straightForecast(profile,course,index){
 const s=new Session(index,profile,course),track=s.track;
 if(!straights.has(course))straights.set(course,[]);
 const lanes=straights.get(course);
 if(!lanes[index]){
  let from=0,to=0,start=-track.length;
  for(let x=start;x<track.length;x+=.02){
   if(Math.abs(track.pose(x).k)>.01){
    if(x-start>to-from){from=start;to=x}
    start=x+.02;
   }
  }
  lanes[index]=[from+.05,to-.05];
 }
 const [from,to]=lanes[index];
 if(to-from<.5)return null;
 s.s=from;s.v=s.wheelSpeed=7;s.command=1;
 while(s.clock<6&&!s.out){
  const x=s.s,v=s.v;
  s.tick(1,1,0);
  if(s.s>=to)return {length:to-from,speed:3.6*(v+(s.v-v)*(to-x)/(s.s-x))};
 }
 return null;
}

// A full trigger pulse and dynamic braking, with a sample on every
// simulation step. Numbers in gf are equivalent support loads, scaled to
// vehicle weight. The aero model influences the split, not the sum.
export function loadBench(profile,course,warm=false,wear=0){
 const s=straight(profile,course,wear);
 s.motorTemp=startTemperature(profile,course,warm,wear);
 const sample=()=>{
  // On a straight the non-rotating L-R split is just static bias
  // divided by aerodynamic loading, limited to the supported rear.
  const rear=1-s.guideLoad+s.pitchDelta;
  const bias=Math.max(-rear,Math.min(rear,s.staticDifference/s.normalScale));
  return {left:s.leftLoad*profile.weight,guide:s.guideLoad*profile.weight,right:s.rightLoad*profile.weight,
   speed:s.v*3.6,pitch:s.pitchDelta*profile.weight,roll:(s.leftLoad-s.rightLoad-bias)*profile.weight};
 };
 const points=[sample()],pulse=Math.round(.3/dt);
 for(let i=0;i<2*pulse;i++){
  s.tick(i<pulse?1:0,1);
  points.push(sample());
 }
 return {points,pulse};
}

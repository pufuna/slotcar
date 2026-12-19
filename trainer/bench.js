import {Session,dt} from './simulation.js';

// Replay the race integrator against a clean, flat virtual straight.
// No bank, corners, previous rubber or hand throttle affect this comparison.
function straight(profile,course){
 const s=new Session(3,profile,course);
 s.s=0;s.started=true;s.contact.sample=()=>1;s.contact.deposit=()=>{};
 s.track={...s.track,length:1e4,pose:()=>({k:0,slope:0})};
 return s;
}
export function bench(profile,course,warm=false){
 const s=straight(profile,course);
 if(warm){
  const cycle=straight(profile,course);
  const hz=Math.round(1/dt);
  // Only transfer motor temperature. Keep the tyres and pickup fresh.
  for(let i=0;i<60*hz;i++)cycle.tick(i%hz<hz*.6?1:0,1);
  s.motorTemp=cycle.motorTemp;
 }
 const temperature=s.motorTemp;
 const curve=[0];
 let sprint,peak=0,braking,rpm=0;
 for(let i=1;i<=1.5/dt;i++){
  const before=s.s;
  s.tick(1);
  if(before<3&&s.s>=3)sprint=s.clock-dt*(s.s-3)/(s.s-before);
  if(i%6===0)curve.push(s.v);
  peak=Math.max(peak,s.v);
  rpm=Math.max(rpm,60000*s.wheelSpeed*s.tyres.ratio/profile.rollout);
 }
 const stop=straight(profile,course);
 stop.motorTemp=temperature;
 stop.v=stop.wheelSpeed=8;
 for(let i=0;i<8/dt;i++){
  stop.tick(0,1);
  if(stop.v<.01){braking=stop.s;break}
 }
 return {sprint,peak,braking,curve,temperature,rpm};
}

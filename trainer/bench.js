import {Session,dt} from './simulation.js';

// Replay the race integrator against a clean, flat virtual straight.
// No bank, corners, previous rubber or hand throttle affect this comparison.
export function bench(profile,course){
 const s=new Session(3,profile,course);
 s.s=0;s.started=true;s.contact.sample=()=>1;s.contact.deposit=()=>{};
 s.track={...s.track,length:1e4,pose:()=>({k:0,slope:0})};
 const curve=[0];
 let sprint,peak=0,braking;
 for(let i=1;i<=1.5/dt;i++){
  const before=s.s;
  s.tick(1);
  if(before<3&&s.s>=3)sprint=s.clock-dt*(s.s-3)/(s.s-before);
  if(i%6===0)curve.push(s.v);
  peak=Math.max(peak,s.v);
 }
 s.v=8;s.s=0;s.command=s.spin=s.settledDrive=0;
 for(let i=0;i<3/dt;i++){
  s.tick(0,1);
  if(s.v<.01){braking=s.s;break}
 }
 return {sprint,peak,braking,curve};
}

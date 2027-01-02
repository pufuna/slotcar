import {dt} from './simulation.js';
import {CornerRun,gasUnits,sectorSeconds} from './corner-run.js';

// Test one change at a time. Smooth the last powered stretch, try an
// earlier lift, then try the pilot's lower stages. A coasting car that
// already entered the exercise too fast might not have a solution.
function* options(run){
 let last=run.ticks-1;
 while(last>=0&&!run.commands[last])last--;
 if(last<0)return;
 let first=last;
 while(first&&run.commands[first-1]>0)first--;
 for(const ms of [100,200])yield {kind:'rise',at:first,ms};
 // Search back half a second on a 25 ms grid. Don't assume safe lift
 // points are contiguous across successive changes of curvature.
 const bound=Math.max(0,last-120);
 for(let i=last;i>=bound;i-=6)if(run.commands[i])yield {kind:'lift',at:i};
 if((last-bound)%6&&run.commands[bound])yield {kind:'lift',at:bound};
 for(const percent of [...new Set(run.keys.values)].sort((a,b)=>b-a))
  yield {kind:'cap',at:first,percent};
}

function target(option,raw,previous){
 if(option.kind==='lift')return 0;
 if(option.kind==='rise')return Math.min(raw,previous+dt*1000/option.ms);
 return Math.min(raw,option.percent/100);
}

// After the departure there are no recorded commands. Hold the final
// request, brake and choke. Verify the whole finish, not just survival
// to the recorded timestamp, and reject a stopped or timed-out car.
function test(run,option){
 const {at}=option,last=run.ticks-1;
 const s=run.stateAt(at);
 let previous=s.triggerInput,change=-1;
 for(let i=at;i<sectorSeconds/dt;i++){
  const j=Math.min(last,i),raw=run.commands[j];
  const gas=target(option,raw,previous);
  if(change<0&&gasUnits(raw)!==gasUnits(gas))change=i;
  previous=gas;
  s.tick(gas,run.brakes[j],run.steps[j]);
  if(s.out)return -1;
  if(s.rollTravel-run.origin>=run.goal)return change;
  if(!s.v&&!gas&&(i>=last||option.kind==='lift'))return -1;
 }
 return -1;
}

// Only the first successful alternative needs a reviewable replay.
// It never enters the live attempt's timing, controller or record book.
export async function cornerHelp(run,active=()=>true){
 if(run.status!=='off'||!run.commands)return null;
 let since=performance.now();
 for(const option of options(run)){
  if(performance.now()-since>=6){
   await new Promise(resolve=>setTimeout(resolve,0));
   since=performance.now();
  }
  if(!active())return null;
  const change=test(run,option);
  if(change<0||change>=run.ticks)continue;
  const example=new CornerRun(run.start,run.keys,1,null,run.condition);
  example.go(0);
  while(example.active){
   const i=example.ticks,j=Math.min(i,run.ticks-1);
   const raw=run.commands[j];
   const gas=i<option.at?raw:target(option,raw,example.car.triggerInput);
   example.tick(gas,run.brakes[j],run.steps[j]);
  }
  if(example.status==='finished'&&active())
   return {option,change,example};
 }
 return null;
}

export function helpTimeline(run,{example,change}){
 const count=Math.min(run.ticks,example.ticks);
 return {peak:change,seconds:example.seconds,
  actual:Uint16Array.from(run.commands.subarray(0,count),gasUnits),
  actualSeconds:Math.min(run.seconds,example.seconds),
  plan:Uint16Array.from(example.commands.subarray(0,example.ticks),gasUnits),
  planSeconds:example.seconds};
}

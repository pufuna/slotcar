import {dt} from './simulation.js';
import {cornerStarts,pressSnapshot} from './exit-trial.js';

// Compare positions on the groove. Staying seated until the time of the
// recorded exit isn't enough if a slower car hasn't reached that bend yet.
export const runout=.10;
const limit=Math.round(2/dt);
const surveys=new WeakMap();

function coast(r,from,index){
 const s=pressSnapshot(from),finish=r.rolling.at(-1),distance=finish-s.rollTravel;
 // Replay any changes to the pilot's brake and choke. Hold the final
 // settings beyond the end of the trace, with the trigger fully released.
 for(let n=0;n<limit;n++){
  const i=Math.min(index+n,r.gas.length-1);
  s.tick(0,r.brake[i]/100,r.choke[i]);
  const past=s.rollTravel-finish;
  if(s.out)return {status:'off',distance,past};
  if(past>=runout)return {status:'clear',distance,past};
  if(!s.v)return {status:'stopped',distance,past};
 }
 return {status:'timeout',distance,past:s.rollTravel-finish};
}

// Run on demand only. cornerStarts has verified that a replay from this
// checkpoint reproduces the observed motion and both release flags.
// A change of curvature or a second squeeze can split the viable interval.
export function canTestBrake(r){
 const start=cornerStarts(r).at(-1);
 return !!start&&r.gas.findLastIndex(g=>g>0)>=start.at;
}

export async function brakeMap(r,active=()=>true){
 if(surveys.has(r))return surveys.get(r);
 const start=cornerStarts(r).at(-1);
 if(!start)return null;
 const s=start.create(),cells=Array(r.gas.length).fill(null);
 let latest=-1,last=-1,since=performance.now();
 for(let i=start.at;i<cells.length;i++){
  // Yield between attempts. Never keep a closed film alive or attach
  // a half-filled timeline to the next replay.
  if(performance.now()-since>=7){
   await new Promise(resolve=>setTimeout(resolve,0));
   since=performance.now();
  }
  if(!active())return null;
  if(r.gas[i]>0){
   const cell=cells[i]=coast(r,s,i);
   if(cell.status==='clear')latest=i;
   last=i;
  }
  if(i<cells.length-1)s.tick(r.gas[i]/100,r.brake[i]/100,r.choke[i]);
 }
 const result=last<0?null:{cells,latest,last,first:start.at};
 surveys.set(r,result);
 return result;
}

// A band covers the same time interval as the held input, up to the
// recorded release. Leave gaps for coasting and the entire loose slide.
export function brakeBands({cells},end){
 const x=k=>1000*k/Math.max(1,end);
 const paths={clear:'',off:'',short:''};
 for(let i=0;i<cells.length;){
  const first=i,kind=cells[i]?.status;
  do i++;while(i<cells.length&&cells[i]?.status===kind);
  if(!kind)continue;
  // Centre each band on its selectable samples. Keep even a solitary
  // final tick visible at the boundary without colouring the loose slide.
  const a=x(Math.max(0,first-.5)),b=x(Math.min(i-.5,cells.length-1));
  const key=kind==='clear'||kind==='off'?kind:'short';
  paths[key]+='M'+a+' 15H'+Math.max(a+.01,b);
 }
 return paths;
}

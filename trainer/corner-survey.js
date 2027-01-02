import {CornerRun,sectorSeconds} from './corner-run.js';
import {stageCodes} from './stages.js';

export const openingDelays=[0,25,50,75,100,125,150,175,200];

// A prospective exercise has an explicit input all the way to its own
// finish. Never append simulated ticks to the original deslot or replay.
export function cornerSurvey(start,keys,brake,step,condition='recorded',delay=0){
 const levels=new Map();
 for(const [index,value] of [...keys.values,keys.maximum].entries()){
  const percent=Math.min(value,keys.maximum);
  const names=levels.get(percent)??[];
  names.push(stageCodes[index]?.slice(-1)??'Пробел');
  levels.set(percent,names);
 }
 const rows=[];
 let best=null;
 for(const [percent,names] of levels){
  const cells=[0,100,200].map(ms=>{
   const run=new CornerRun(start,keys,1,{percent,ms,condition,delay});
   run.press('Space',0);
   run.update(sectorSeconds*1000,null,0,0,brake,step);
   const {status,seconds,goal,distance}=run;
   const cell={percent,ms,status,brake,step,condition,delay,opening:run.opening};
   if(status==='finished'){
    cell.seconds=seconds;
    cell.speed=run.speed*3.6;
    if(!best||seconds<best.seconds)best=cell;
   }else cell.remaining=goal-distance;
   return cell;
  });
  rows.push({percent,names,cells});
 }
 return {rows,best};
}

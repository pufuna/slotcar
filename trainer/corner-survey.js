import {CornerRun,sectorSeconds} from './corner-run.js';
import {stageCodes} from './stages.js';

export const openingDelays=[0,25,50,75,100,125,150,175,200];
export const gasTimes={
 rise:[0,100,200],early:[50,100,150,200,250,300],late:[350,400,450,500,550,600]
};
export const chokeSteps=[0,1,2,3,4,5,6];
export const gasMode=cell=>cell?.fixedChoke?'choke':!cell?.hold?'rise':cell.hold>gasTimes.early.at(-1)?'late':'early';
export const isSqueeze=mode=>mode==='early'||mode==='late';

// A prospective exercise has an explicit input all the way to its own
// finish. Never append simulated ticks to the original deslot or replay.
export function cornerSurvey(start,keys,brake,step,condition='recorded',delay=0,mode='rise'){
 const twoStep=isSqueeze(mode),choke=mode==='choke';
 const columns=choke?chokeSteps:gasTimes[mode];
 const levels=new Map();
 for(const [index,value] of [...keys.values,keys.maximum].entries()){
  const percent=Math.min(value,keys.maximum);
  if(twoStep&&percent===keys.maximum)continue;
  const names=levels.get(percent)??[];
  names.push(stageCodes[index]?.slice(-1)??'Пробел');
  levels.set(percent,names);
 }
 const rows=[];
 let best=null;
 for(const [percent,names] of levels){
  const cells=columns.map(value=>{
   const shape=choke?{ms:0,fixedChoke:true,step:value}:
    twoStep?{ms:0,hold:value,full:keys.maximum}:{ms:value};
   const trial={percent,condition,delay,brake,step,...shape};
   const run=new CornerRun(start,keys,1,trial);
   run.press('Space',0);
   run.update(sectorSeconds*1000,null,0,0,brake,step);
   const {status,seconds,goal,distance}=run;
   const cell={...trial,status,opening:run.opening,ticks:run.ticks};
   if(twoStep)cell.changeAt=run.changeAt;
   if(status==='finished'){
    cell.seconds=seconds;
    cell.speed=run.speed*3.6;
    // A finish before the second opening is a valid result for the
    // lower key, but it doesn't demonstrate a successful second step.
    if((!twoStep||cell.changeAt!=null)&&(!best||seconds<best.seconds))best=cell;
   }else cell.remaining=goal-distance;
   return cell;
  });
  rows.push({percent,names,cells});
 }
 return {rows,best};
}

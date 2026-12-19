import {Session} from './simulation.js';

// Transfer the same car by hand to a standing start before the new gate.
// No old velocity, slide, deslot timer, lap origin or interpolated pose
// may carry over. The car keeps its tyres, temperature and service history.
export function changePracticeLane(current,index,surfaces){
 if(index===current.index)return current;
 if(!surfaces[index])throw RangeError('Нет такой дорожки');
 const next=new Session(index,current.car,current.course,surfaces[index]);
 for(const key of ['clock','tyres','mechanics','damage','motorTemp','offs','impacts',
  'wheelTravel','driveTravel','rollTravel'])next[key]=current[key];
 const history=new Map(current.otherLanes);
 history.set(current.index,current.laps);
 next.laps=history.get(index)??[];
 history.delete(index);
 next.otherLanes=history;
 next.otherLaps=Array.from(history.values()).reduce((n,laps)=>n+laps.length,0);
 return next;
}

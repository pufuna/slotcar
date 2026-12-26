import {Session} from './simulation.js';

// Store a sample on the fixed tick crossing the gate. Rendering may
// run several simulation steps later, especially on slower machines.
export function practiceTick(s,gas,stop,step,mixed){
 const before=s.laps.length;
 s.tick(gas,stop,step);
 if(before===s.laps.length)return;
 const lap=s.laps[before];
 lap.temperature=s.motorTemp;
 lap.clearance=s.tyres.clearance;
 if(mixed)lap.mixed=true;
}

// The desk pauses solo practice, including the marshal countdown. Finish
// only the remaining off-slot ticks so a pending rail strike, damage and
// lost lap time match a normal return with the trigger released.
export function finishPracticeDeslot(s){
 while(s.out>0)s.tick(0);
}

// Transfer the same car by hand to a standing start before the new gate.
// No old velocity, slide, deslot timer, lap origin or interpolated pose
// may carry over. The car keeps its tyres, temperature and service history.
export function changePracticeLane(current,index,surfaces){
 if(index===current.index)return current;
 if(!surfaces[index])throw RangeError('Нет такой дорожки');
 const next=new Session(index,current.car,current.course,surfaces[index]);
 for(const key of ['clock','tyres','mechanics','damage','motorTemp','offs','impacts',
  'wheelTravel','driveTravel','rollTravel','axleScrub'])next[key]=current[key];
 const history=new Map(current.otherLanes);
 history.set(current.index,current.laps);
 next.laps=history.get(index)??[];
 history.delete(index);
 next.otherLanes=history;
 next.otherLaps=Array.from(history.values()).reduce((n,laps)=>n+laps.length,0);
 return next;
}

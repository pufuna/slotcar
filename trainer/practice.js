import {Session,cooled} from './simulation.js';
import {traceTick} from './practice-trace.js';
import {slideFrame} from './exit-film.js';
import {recordExit,breakExitTrace,prepareExitTick} from './exit-trace.js';
import {recordSetup} from './lap-setup.js';
import {remember} from './playback.js';
import {meshFit} from './mesh-fit.js';

// Never force a new offset into interference. Allow removal of the
// adjustment even when damage leaves no room at the original position.
export function setMotorSeat(s,mm){
 if(s.out||s.loose||!Number.isFinite(mm))return false;
 const {seat,low}=meshFit(s.car,s.mechanics,s.damage,mm);
 if(seat===s.mechanics.motorSeat||seat!==0&&low<0)return false;
 s.mechanics.motorSeat=seat;
 return true;
}

// An inspection is just a pause. After hands-on work, put the guide back
// on its mark at rest. Do not fast-forward wear, heat or the lap clock.
export function afterService(s){
 breakExitTrace(s);
 s.meshFace=s.meshFree=0;
 s.v=s.wheelSpeed=s.volts=s.throttle=s.command=s.spin=s.settledDrive=0;
 s.turn=s.drift=s.slide=s.overload=s.rollDelta=s.pitchDelta=0;
 s.guideRise=s.guideVelocity=0;s.guideLoad=s.guideShare;
 s.updateLoad(0);
 remember(s);
}

// Store a sample on the fixed tick crossing the gate. Rendering may
// run several simulation steps later, especially on slower machines.
export function practiceTick(s,gas,stop,step,mixed,solo=true,paint){
 const before=s.laps.length,{s:from,v,wheelSpeed,started,lapStart}=s;
 if(solo&&!s.out)prepareExitTick(s,gas);
 s.tick(gas,stop,step,solo?recordExit:undefined);
 if(solo&&s.loose)slideFrame(s,paint);
 const lap=s.laps[before];
 if(lap&&mixed)lap.mixed=true;
 traceTick(s,from,v,started,lapStart,gas,lap,stop,solo,wheelSpeed);
 if(!lap)return;
 recordSetup(lap,s.car);
 lap.temperature=s.motorTemp;
 lap.clearance=s.tyres.clearance;
}

// The desk pauses solo practice, including the marshal countdown. Finish
// only the remaining off-slot ticks so a pending rail strike, damage and
// lost lap time match a normal return with the trigger released.
export function finishPracticeDeslot(s){
 while(s.out>0){s.tick(0);slideFrame(s)}
}

// Transfer the same car by hand to a standing start before the new gate.
// No old velocity, slide, deslot timer, lap origin or interpolated pose
// may carry over. The car keeps its tyres, temperature and service history.
export function changePracticeLane(current,index,surfaces,shared=false){
 if(index===current.index)return current;
 if(!surfaces[index])throw RangeError('Нет такой дорожки');
 // A solo transfer includes the normal marshal return, just like going
 // to the desk. A shared stint ends for everyone at the same instant.
 if(shared)current.finishSlide();
 else finishPracticeDeslot(current);
 const next=new Session(index,current.car,current.course,surfaces[index]);
 for(const key of ['clock','outfit','tyres','mechanics','damage','motorTemp','offs','impacts',
  'wheelTravel','driveTravel','rollTravel','axleScrub','preciseGate','splitBed','dynamicLift','roundShoulder'])next[key]=current[key];
 if(current.sparePair){
  next.sparePair=current.sparePair;
  next.olderPairs=current.olderPairs;
  next.pairNumber=current.pairNumber;
 }
 const history=new Map(current.otherLanes);
 history.set(current.index,current.laps);
 next.laps=history.get(index)??[];
 history.delete(index);
 next.otherLanes=history;
 next.otherLaps=Array.from(history.values()).reduce((n,laps)=>n+laps.length,0);
 return next;
}

// One physical car per class in the solo drawer. The selected model
// lives outside this map, so restarting it cannot resurrect an old copy.
// Time in a settings dialog or another race does not age parked cars.
export class PracticeCase{
 constructor(){this.clear()}
 clear(){this.cars=new Map();this.seconds=0}
 advance(dt){this.seconds+=dt}
 stored(id){return this.cars.get(id)?.session}
 // Browsing, changing the preview lane and cancelling must be reversible.
 preview(current,profile,surfaces){
  const parked=this.stored(profile.id);
  if(!parked)return new Session(current.index,profile,current.course,surfaces[current.index]);
  return changePracticeLane(parked,current.index,surfaces);
 }
 // Commit only after the driver presses “На стапель”. The same lap
 // arrays own both the telemetry and the pilot's counted-lap cursor.
 exchange(current,next){
  if(current.car.id===next.car.id)throw Error('Модель уже на стапеле');
  finishPracticeDeslot(current);
  afterService(current);
  this.cars.set(current.car.id,{session:current,at:this.seconds});
  const parked=this.cars.get(next.car.id);
  if(parked){
   next.motorTemp=cooled(next.motorTemp,this.seconds-parked.at);
   this.cars.delete(next.car.id);
  }
  return next;
 }
}

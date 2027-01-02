// Private reference heat, also built against a second trainer directory
// by audio-load.cjs. No graphics, live device, settings or network needed.
import {SoundRun} from './sound-audition.js';
import {audioGraph} from './motor.js';
import {prefs} from './settings.js';
import {circuit,laneIndex} from './track.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';

window.measureGrid=async rate=>{
 const course=circuit('ufa'),seat=laneIndex(1,course);
 const run=new SoundRun(new Session(seat,tunedProfile('es24'),course),'field');
 const seconds=5,fps=75;
 run.duration=seconds;
 const c=new OfflineAudioContext(2,rate*seconds,rate);
 let seed=5,targets=0;
 const update=audioGraph(c,null,()=> (seed=seed*16807%2147483647)/2147483647);
 // Count scheduled controls separately. Only the subsequent offline
 // audio render is timed, excluding physics and the instrumentation.
 const original=AudioParam.prototype.setTargetAtTime;
 AudioParam.prototype.setTargetAtTime=function(...args){
  targets++;
  return original.apply(this,args);
 };
 try{
  for(let i=0;i<seconds*fps;i++){
   const t=i/fps;
   if(!run.advance(t))throw Error('Short heat');
   update(run.pilot,t<seconds-.2,run.pilot.throttle,.65,t,prefs,run.field);
  }
 }finally{AudioParam.prototype.setTargetAtTime=original}
 const start=performance.now();
 const result=await c.startRendering();
 const ms=performance.now()-start;
 let energy=0,peak=0;
 for(let i=0;i<2;i++){
  const data=result.getChannelData(i);
  for(let j=0;j<data.length;j++){
   energy+=data[j]**2;
   peak=Math.max(peak,Math.abs(data[j]));
  }
 }
 return {targets,ms,peak,rms:Math.sqrt(energy/(2*result.length)),
  lap:run.pilot.laps[0]?.time,offs:run.pilot.offs};
};

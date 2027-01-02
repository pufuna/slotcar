import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {audioGraph} from './motor.js';
import {microphone,speechMix} from './referee.js';

// Private practice runs. Share only the course and selected car spec.
// Never call the real heat, its clock, its tyres or its judge's sequence.
export class SoundRun{
 constructor(game,mode,key){
  const {course,car,index}=game;
  this.cars=Array.from({length:course.lanes},(_,i)=>new Session(i,car,course));
  this.pilot=this.cars[index];
  this.field=this.cars.filter(s=>s!==this.pilot).map(rival=>({rival}));
  this.drivers=this.cars.map(s=>driver(s,2,()=>.999));
  this.focus=mode==='own'||mode==='grid'?mode:null;
  this.start=mode==='start';
  this.key=key;
  this.heat={countdown:this.start?3:0};
  this.duration=this.focus?10:this.start?5.5:3.5;
  this.elapsed=this.tick=0;
 }
 advance(now){
  // Bound catch-up work after a suspended audio device or a slow frame.
  // Time spent building the graph is excluded from the three seconds.
  this.elapsed+=Math.min(.25,Math.max(0,now-(this.last??now)));
  this.last=now;
  const time=this.elapsed;
  if(time>=this.duration)return false;
  const run=time-(this.start?3:0);
  this.heat.countdown=Math.max(0,Math.ceil(-run-1e-8));
  this.cue=null;
  if(this.start&&!this.opened){
   this.cue='ready';this.opened=true;
  }
  if(!this.focus&&!this.called&&run+1e-8>=(this.start?0:.65)){
   this.cue=this.start?'start':this.key;this.called=true;
  }
  while((this.tick+1)*dt<=run+1e-8){
   for(let i=0;i<this.cars.length;i++)this.cars[i].tick(this.drivers[i](this.tick),.55);
   this.tick++;
  }
  return true;
 }
}

export function listenToGrid(c,samples,game,mode,key,choose){
 const run=new SoundRun(game,mode,key);
 // Repeat the same room reflections and brush noise for an A/B test.
 // The demo must not advance any random choices in a paused race.
 let desk,seed=5;
 const noise=()=> (seed=seed*16807%2147483647)/2147483647;
 const update=audioGraph(c,run.focus?null:(ctx,out,cars,green)=>desk=microphone(ctx,out,samples,cars,green,choose),noise);
 return {
  get status(){return run},
  frame(volume,prefs,t=c.currentTime){
   if(!run.advance(t))return false;
   // Keep the entire field moving during a solo check. Switching
   // the mix never rewinds the pilot, the motors or the room tail.
   if(run.focus){
    const mix=run.focus==='own'?{...prefs,rivalGain:0}:prefs;
    update(run.pilot,true,run.pilot.throttle,volume,t,mix,run.field);
    return true;
   }
   const level=volume*prefs.judgeGain/100;
   desk.level(level,prefs.reverb/100,t,run.pilot,prefs.widthStereo/100);
   if(run.cue&&level){
    const {depth,soft}=speechMix(prefs);
    desk.play(run.cue,t,depth,soft);
   }else if(desk.active){
    if(level)desk.balance(prefs,t);
    else desk.stop(t);
   }
   update(run.pilot,true,run.pilot.throttle,volume,t,prefs,run.field,run.heat);
   return true;
  },
  stop(t=c.currentTime){desk?.stop(t);update.dispose(t)}
 };
}

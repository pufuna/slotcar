import {assignedLane} from './competition.js';
import {dt} from './simulation.js';
import {laneNumber} from './track.js';
import {paletteIndex} from './lanes.js';
import {onTrack} from './race-view.js';
import {traceFor,intervals} from './practice-trace.js';

const reasons=new Map([['Завал','pile'],['На мосту','over'],['Под мостом','under'],
 ['Датчики','sensors'],['У пилотов','pilots']]);

// Allow a whole colour call, including the room reflection, before
// the last-lap or finish announcement. Only the local timing line matters.
// Give the line estimate another 50 ms for variations in lap pace.
const callSeconds=1,lineWindow=callSeconds+.05;
function approachingCall(heat,player){
 if(!heat.laps||player.laps.length<heat.laps-2||!player.started||player.out||!onTrack(player))return false;
 const distance=player.track.length-player.s;
 if(distance<=player.v*lineWindow)return true;
 const last=player.laps.at(-1),trace=!last?.offs&&traceFor(last);
 if(trace){
  const i=Math.ceil(player.s*intervals/trace.length);
  return last.time-trace.time[i]<=lineWindow;
 }
 // No clean lap yet. Estimate a full-power approach over the actual
 // bends. No braking distance or drag, so a clear line gets priority.
 const {car,track,tyres}=player,{power,emf}=car.topEnd??car;
 const steps=Math.ceil(distance/.2),ds=distance/steps;
 let v=player.v,seconds=0;
 for(let i=0;i<steps;i++){
  const k=Math.abs(track.pose(player.s+ds*(i+.5)).k);
  const a=Math.max(0,(power-emf*tyres.ratio*v)*tyres.ratio);
  const limit=k>car.aero?car.grip/(k-car.aero):Infinity;
  const next=Math.sqrt(Math.min(v*v+2*a*ds,limit));
  seconds+=2*ds/(v+next);
  if(seconds>lineWindow)return false;
  v=next;
 }
 return true;
}

function marshalCall(heat,player){
 let single,count=0;
 for(const s of heat.cars){
  if(!s.out||s.out<callSeconds||!onTrack(s))continue;
  // Wait for the impact and initial slide on every affected lane. A
  // collision can still turn into a cut, which takes precedence.
  if(s.out>1.28)return;
  count++;single=s;
 }
 if(!count||approachingCall(heat,player))return;
 if(count>1)return 'marshals';
 return 'marshal'+(1+paletteIndex(laneNumber(single.index,single.course),single.course.lanes));
}

function finishCall(heat){
 if(heat.groupPractice){
  if(heat.ended)return 'practiceEnd';
  return heat.next==null?'change':'lane'+laneNumber(heat.next,heat.player.course);
 }
 if(heat.practice)return 'practiceEnd';
 if(heat.trial)return 'trialEnd';
 if(heat.qual)return heat.round+1<heat.attempts?'runEnd':'qualEnd';
 // complete() advances the series before presenting the result sheet.
 // Only call a new number within the same group, never guess a grid
 // for the next stage or read another driver's lane to a spectator.
 const s=heat.series;
 if(s&&!s.done&&s.phase===heat.phase&&s.round>heat.round){
  if(heat.spectator)return 'change';
  const lane=assignedLane(s,0);
  return lane?'lane'+lane:'session';
 }
 return 'finish';
}
function opening(heat){
 if(heat.practice||heat.groupPractice||heat.networkPractice)return 'practice';
 if(heat.trial)return 'trial';
 if(heat.qual)return 'quali';
 return 'ready';
}

// Observe only the local driver's heat. The director can change the
// camera and engine listener without changing the race being announced.
// No speech event or wall-clock timestamp is exchanged with another peer.
export class RaceCalls{
 clear(){
  this.player=this.heat=this.cut=null;
  this.remaining=this.left=null;
  this.finished=false;this.laps=0;this.quietUntil=0;
 }
 next(heat,player,running,mode){
  if(!heat||!player){this.clear();return}
  if(heat!==this.heat||player!==this.player){
   this.clear();this.player=player;this.heat=heat;
  }
  if(this.finished)return;
  // The result dialog already has the game paused on the finish frame.
  if(player.finish!=null){
   this.finished=true;
   return finishCall(heat);
  }
  if(!running)return;
  const left=heat.countdown,before=this.left;
  this.left=left;
  if(left==null)return; // still waiting for the host
  if(left>0){
   if(before==null&&left>=2)return opening(heat);
   return;
  }
  if(heat.stoppage){
   const event=heat.stoppage;
   if(event!==this.cut){
    this.cut=event;this.warned=false;
    // A cut may first reach the renderer partway through the hold.
    // Leave room for "ready" at 1.05 s, including the room reflection.
    const left=event.left*dt,place=reasons.get(event.reason)??'stop';
    if(left>=(place==='pile'?2.97:2.70))return place;
    if(left>=1.74)return 'stop';
   }
   if(!this.warned&&event.left*dt<=1.05){
    this.warned=true;
    if(event.left*dt>=.78)return 'ready';
   }
   return;
  }
  const go=this.cut||before>0;
  this.cut=null;
  const previous=this.laps,remaining=this.remaining;
  this.laps=player.laps.length;
  this.remaining=heat.groupPractice?(heat.timed?heat.seconds:null):heat.remaining;
  const now=player.clock;
  if(go){
   this.quietUntil=now+1;
   return 'start';
  }
  if(mode==='basic')return;
  if(remaining>10&&this.remaining<=10&&this.remaining>=9){
   this.quietUntil=now+1.4;
   return 'ten';
  }
  if(heat.laps>1&&this.laps>previous&&this.laps===heat.laps-1){
   this.quietUntil=now+1.4;
   return 'last';
  }
  if(mode!=='marshal'||heat.qual||now<this.quietUntil||!heat.cars)return;
  // The timer is rounded up. Do not start a colour call just
  // before the ten-second warning or the end of a timed round.
  const sec=this.remaining;
  if(sec!=null&&(sec<=2||sec>10&&sec<=12))return;
  const cue=marshalCall(heat,player);
  if(cue)this.quietUntil=now+4;
  return cue;
 }
}

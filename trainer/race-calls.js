import {assignedLane} from './competition.js';
import {dt} from './simulation.js';
import {laneNumber} from './track.js';
import {paletteIndex} from './lanes.js';

const reasons=new Map([['Завал','pile'],['На мосту','over'],['Под мостом','under'],
 ['Датчики','sensors'],['У пилотов','pilots']]);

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
  // Let the judge detect an actual track cut first. Call a single
  // accessible car by paint stripe while the marshal can still act.
  for(const s of heat.cars){
   if(s.out<=1.28&&s.out>.88&&s.finish==null){
    this.quietUntil=now+4;
    return 'marshal'+(1+paletteIndex(laneNumber(s.index,s.course),s.course.lanes));
   }
  }
 }
}

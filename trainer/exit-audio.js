import {audioGraph,shaftPitch} from './motor.js';
import {releaseFrame,endFrame,filmFor} from './exit-film.js';
import {dt} from './simulation.js';

// Shaft speed before Doppler. The display is in real revolutions per
// minute even when the audio and video run at a fraction of that rate.
export function filmRPM(r,frame){
 const {car,tail}=filmFor(r),exit=releaseFrame(r);
 const hz=i=>i<exit?r.wheel[i]*r.ratio[i]:tail[i-exit].wheel*r.ratio[exit];
 const i=Math.floor(frame),a=hz(i),b=hz(Math.min(i+1,endFrame(r)));
 return Math.round(60*shaftPitch(car.id,car.setup)*(a+(b-a)*(frame-i)));
}
export function railFrames(r){
 const {tail}=filmFor(r),exit=releaseFrame(r),frames=[];
 for(let i=1;i<tail.length;i++)if(tail[i].hits>tail[i-1].hits)frames.push(exit+i);
 return frames;
}

// Retain a single identity for the mixer to detect the loss of contact,
// panel joints and each new impact. No input, timing or live car involved.
export function filmVoice(r,course,track){
 const {car,tail,damage,mechanics,index,wheelbase}=filmFor(r),exit=releaseFrame(r);
 const s={car,course,track,index,wheelbase,mechanics,tyres:{},impacts:0,clock:0,pitTime:0};
 return frame=>{
  const i=Math.min(exit,Math.max(0,frame)),b=frame>=exit?tail[frame-exit]:null;
  s.s=r.distance[i];s.v=b?0:r.speed[i]/3.6;
  s.tyres.ratio=r.ratio[i];s.tyres.clearance=r.gap[i];s.tyres.rub=r.rub[i];
  s.wheelSpeed=b?b.wheel:r.wheel[i];
  s.throttle=b?0:r.power[i];s.slide=b?0:r.slide[i];s.drift=b?0:r.drift[i];
  s.loose=b;s.out=b?1:0;s.damage=b?b.damage:damage;
  return s;
 };
}

// Render once at normal speed. The player can then stop or seek in the
// middle of a click without triggering another one. The lead-in settles
// the filters, and compensates Web Audio's fixed 6 ms compressor delay.
export const filmLead=.08+.006;
export async function filmBuffer(r,course,track,mix,volume){
 const end=endFrame(r),rate=48000;
 const c=new OfflineAudioContext(2,Math.ceil((filmLead+end*dt)*rate)+1,rate);
 const update=audioGraph(c),sample=filmVoice(r,course,track);
 update(sample(-1),true,0,volume,0,mix);
 for(let i=0;i<=end;i++)update(sample(i),true,0,volume,.08+i*dt,mix);
 return c.startRendering();
}

// The live audio context is shared, but its drive and judge channels
// are never fed replay events. Seek and rate changes start in the same
// stereo buffer. Short fades keep pauses and camera stalls click-free.
export function filmPlayer(context,buffer){
 let current;
 function pause(){
  if(!current)return;
  const {source,gain}=current,t=context.currentTime;
  current=null;
  gain.gain.cancelAndHoldAtTime(t);
  gain.gain.linearRampToValueAtTime(0,t+.004);
  source.stop(t+.005);
 }
 function sync(position,rate){
  if(context.state!=='running'){pause();return}
  const t=context.currentTime;
  if(current&&rate===current.rate&&Math.abs(position-current.offset-(t-current.time)*rate)<.055*rate)return;
  pause();
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=buffer;source.playbackRate.value=rate;
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(1,t+.004);
  source.connect(gain).connect(context.destination);
  source.onended=()=>{
   source.disconnect();gain.disconnect();
   if(current?.source===source)current=null;
  };
  current={source,gain,rate,offset:position,time:t};
  source.start(t,filmLead+position);
 }
 return {sync,pause};
}

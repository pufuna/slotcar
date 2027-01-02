import bank from './referee-ru.json' with {type:'json'};
import low from './referee-low.json' with {type:'json'};
import baritone from './referee-baritone.json' with {type:'json'};
import {RaceCalls} from './race-calls.js';
import {judgeImpulse} from './judge-room.js';

export const phrases=bank.cues;
export const takes=Object.fromEntries(Object.entries(phrases).map(([key,[offset,length]])=>
 [key,[[offset,length],...bank.takes[key]]]));

// Previews step through takes in order for comparisons. On the track
// shuffle each group of three, excluding the previous take at the join.
// A cold start has only the first clip. Count it in the first group.
export function voiceSequence(random){
 const history=new Map();
 return (key,openingOnly=false)=>{
  const clips=takes[key];
  let group=history.get(key);
  if(!group||!group.left.length||openingOnly){
   const last=group?.last;
   const left=clips.slice();
   if(random){
    const first=openingOnly?clips[0]:pick(left.filter(c=>c!==last),random);
    left.splice(left.indexOf(first),1);
    if(random()<.5)left.reverse();
    left.unshift(first);
   }
   history.set(key,group={left});
  }
  return group.last=group.left.shift();
 };
}
function pick(items,random){return items[Math.floor(random()*items.length)]}
// Keep speech independent from the pseudo-random stream of the race.
const variation=()=>crypto.getRandomValues(new Uint16Array(1))[0]/65536;
// Load the first five calls before decoding the longer variations.
// Offsets are measured in seconds on the continuous recording.
export function clipTime(offset){
 return offset<bank.split?offset:offset-bank.split;
}
export async function speechBuffer(context,opened,tone='baritone'){
 // All three recordings share the same cue sheet and start signal.
 // Decode only the selected voice, including on a cold start.
 const audioBank=tone==='original'?bank:tone==='low'?low:baritone;
 // The mono master is 24 kHz. Resample only the playing clip at
 // output, not the entire two-minute library on a 96 kHz device.
 const decoder=context.sampleRate>24000?new OfflineAudioContext(1,1,24000):context;
 function decode(data){
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  return decoder.decodeAudioData(bytes.buffer);
 }
 const audio={first:await decode(audioBank.open)};
 if(opened?.(audio)===false)return audio; // superseded before decoding the long bank
 audio.rest=await decode(audioBank.opus);
 return audio;
}

export function microphone(c,destination,buffer,cars,green,next=voiceSequence()){
 const gain=c.createGain(),filter=c.createBiquadFilter();
 filter.type='lowpass';filter.frequency.value=8200;filter.Q.value=-2;
 gain.gain.value=0;
 filter.connect(gain).connect(destination);
 const damp=c.createBiquadFilter(),wide=c.createGain(),mono=c.createGain();
 damp.type='lowpass';damp.frequency.value=4600;damp.Q.value=-3;
 mono.channelCountMode='explicit';mono.channelCount=1;
 wide.gain.value=mono.gain.value=0;
 damp.connect(wide).connect(gain);
 damp.connect(mono).connect(gain);
 let clip,room,course,index;
 function place(listener){
  if(!listener?.course)return false;
  if(course===listener.course&&index===listener.index)return true;
  const [left,right]=judgeImpulse(listener.course,listener.index,c.sampleRate);
  const ir=c.createBuffer(2,left.length,c.sampleRate);
  ir.copyToChannel(left,0);ir.copyToChannel(right,1);
  // One short stereo return per microphone. Replace the node only
  // on a change of seat. Reusing the buffer setter is not portable.
  if(room){filter.disconnect(room);room.disconnect()}
  room=c.createConvolver();room.normalize=false;room.buffer=ir;
  filter.connect(room).connect(damp);
  course=listener.course;index=listener.index;
  return true;
 }
 // Automate on the audio clock. A slow video frame cannot keep the
 // motors quiet, and an interrupted line cannot release a newer one.
 function envelope(t,depth=0,end){
  if(!cars)return;
  cars.cancelScheduledValues(t);
  cars.setTargetAtTime(1-depth,t,depth?.012:.06);
  if(depth)cars.setTargetAtTime(1,end,.08);
 }
 // Retain full attack. Reduce only the part of the 1320 Hz tone
 // coincident with the vowel, and only if a clip actually starts.
 function soften(t,amount,at=t){
  if(!green)return;
  green.cancelScheduledValues(t);
  if(!amount||t<at+.105)green.setTargetAtTime(1,t,.006);
  if(amount){
   green.setTargetAtTime(1-.76*amount,Math.max(t,at+.105),.035);
   green.setTargetAtTime(1,at+.36,.012);
  }
 }
 // The controls can move while a line is playing. Reschedule only
 // the changed fader. Keep both releases on the original audio clock.
 function balance(prefs,t=c.currentTime){
  if(!clip||t>=clip.end)return;
  const {depth,soft}=speechMix(prefs);
  if(clip.depth!==depth){
   envelope(t,depth,clip.end);
   clip.depth=depth;
  }
  if(clip.key==='start'&&t<clip.at+.36&&clip.soft!==soft){
   soften(t,soft,clip.at);
   clip.soft=soft;
  }
 }
 function stop(t=c.currentTime){
  if(!clip)return;
  const {amp,source}=clip;
  amp.gain.cancelScheduledValues(t);
  amp.gain.setTargetAtTime(0,t,.002);
  source.stop(t+.014);
  if(clip.depth)envelope(t);
  if(clip.soft)soften(t,0);
  clip=null;
 }
 function play(key,t=c.currentTime,depth=0,soft=0,choose=next){
  stop(t);
  const [offset,length]=choose(key,!buffer.rest);
  if(depth)envelope(t,depth,t+length);
  const amp=c.createGain(),source=c.createBufferSource();
  source.buffer=offset<bank.split?buffer.first:buffer.rest;
  source.connect(amp).connect(filter);
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(1,t+.005);
  amp.gain.setValueAtTime(1,t+length-.014);
  amp.gain.linearRampToValueAtTime(0,t+length);
  if(key!=='start')soft=0;
  if(soft)soften(t,soft);
  clip={source,amp,depth,soft,key,at:t,end:t+length};
  source.onended=()=>{
   source.disconnect();amp.disconnect();
   if(clip?.source===source)clip=null;
  };
  source.start(t,clipTime(offset),length);
 }
 function level(value,echo,t=c.currentTime,listener,width=1){
  const wet=value&&echo&&place(listener)?echo*.13:0;
  gain.gain.setTargetAtTime(value*.89,t,.008);
  wide.gain.setTargetAtTime(wet*width,t,.012);
  mono.gain.setTargetAtTime(wet*(1-width),t,.012);
 }
 const ready=(key,take=0)=>!!buffer.rest||!!buffer.first&&take<=1&&phrases[key][0]<bank.split;
 return {play,stop,level,balance,ready,get active(){return !!clip}};
}

export function speechMix(prefs){
 // A nearly muted judge should not make the track audibly pump.
 const scale=Math.min(1,prefs.judgeGain/72);
 return {depth:(prefs.judgeDuck??0)/100*scale,soft:prefs.softStart?scale:0};
}

export function referee(){
 const calls=new RaceCalls();
 const samples={};
 let mic,failed=false,preview,queued,now=0,audition,context;
 let tone='baritone',generation=0,examples={};
 const example=mode=>examples[mode]??=voiceSequence();
 function cancel(){
  audition?.stop?.();audition=null;
  mic?.stop();queued=preview=null;
 }
 function connect(c,output,cars,green){
  context=c;
  mic=microphone(c,output,samples,cars,green,voiceSequence(variation));
  decode();
 }
 function setTone(value){
  if(tone===value&&!failed)return;
  cancel();
  tone=value;examples={};failed=false;
  if(context)decode();
 }
 function decode(){
  // Retain one decoded bank and one mixer. A late decoder from an
  // earlier selection cannot overwrite the current sound or its queue.
  const ticket=++generation;
  samples.first=samples.rest=null;
  function load(buffer){
   if(ticket!==generation)return false;
   Object.assign(samples,buffer);
   if(!queued||!mic.ready(queued.key,queued.take))return;
   // Only the opening announcement may tolerate a slow cold start.
   // Green, restarts and incident calls must never be replayed late.
   const beforeStart=calls.left>=2&&phrases[queued.key][0]<phrases.start[0];
   if(preview||performance.now()-now<(beforeStart?550:225)){
    mic.level(queued.gain,queued.echo,undefined,queued.listener,queued.width);
    mic.play(queued.key,undefined,queued.depth,queued.soft,queued.choose);
   }
   queued=null;
  }
  speechBuffer(context,load,tone).then(load).catch(()=>{
   if(ticket===generation){failed=true;if(!audition?.status?.focus)cancel()}
  });
 }
 function play(key,gain,echo,listener,width,{depth,soft}={}){
  if(!gain||failed)return;
  const {choose,take}=preview??{};
  if(mic?.ready(key,take)){queued=null;mic.level(gain,echo,undefined,listener,width);mic.play(key,undefined,depth,soft,choose)}
  else{queued={key,gain,echo,listener,width,depth,soft,choose,take};now=performance.now()}
 }
 // Motor checks share the audition clock and cancellation rules but
 // can start immediately, even when speech samples are unavailable.
 function motors(focus,build){
  const run=audition?.status;
  if(run?.focus&&run.focus!==focus){run.focus=focus;return}
  cancel();
  if(!run?.focus)audition=build(context);
 }
 function demo(key,volume,prefs,build,player,take=0){
  if(audition?.status?.focus)cancel();
  if(preview||audition){cancel();return}
  // Use the same take for both "ready" and "start" and across A/B
  // comparisons. A pinned take never advances a shuffle or a preview.
  const pick=take?()=>cue=>takes[cue][take-1]:example;
  if(build&&volume&&!failed){
   cancel();
   audition={build,pick};
   return;
  }
  const gain=volume*prefs.judgeGain/100;
  if(!gain||failed)return;
  preview={choose:pick('voice'),take};
  play(key,gain,prefs.reverb/100,player,(prefs.widthStereo??100)/100);
 }
 // A preview can continue on the audio clock between slow video frames.
 // This path must never consult RaceCalls or consume a real announcement.
 function auditionFrame(volume,prefs){
  if(!audition)return;
  if(!volume)return cancel();
  if(audition.build&&samples.rest)audition=audition.build(context,samples,audition.pick);
  if(audition.frame&&!audition.frame(volume,prefs))cancel();
 }
 function frame(heat,player,running,volume,prefs,testing){
  const gain=volume*prefs.judgeGain/100,echo=prefs.reverb/100;
  const changed=heat!==calls.heat||player!==calls.player;
  const cue=calls.next(heat,player,running,prefs.judgeMode);
  if(audition){
   if(!testing||!volume||running||cue)cancel();
   else return auditionFrame(volume,prefs);
  }
  if(preview&&(!testing||!gain||!queued&&!mic?.active))cancel();
  if(!preview&&(changed||!gain||!running&&!calls.finished)){
   if(mic?.active||queued)cancel();
  }
  if(!gain)return;
  const width=(prefs.widthStereo??100)/100;
  if(cue){
   preview=null;
   play(cue,gain,echo,player,width,speechMix(prefs));
  }else if(mic?.active){
   mic.level(gain,echo,undefined,player,width);
   if(!preview)mic.balance(prefs);
  }
 }
 return {connect,setTone,frame,cancel,demo,motors,auditionFrame,get testing(){return !!(preview||audition)},
  get checking(){return !!audition},get status(){return audition?.status},get failed(){return failed}};
}

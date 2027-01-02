import bank from './referee-ru.json' with {type:'json'};
import low from './referee-low.json' with {type:'json'};
import {RaceCalls} from './race-calls.js';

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
export async function speechBuffer(context,opened,tone='low'){
 const audioBank=tone==='original'?bank:low;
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
 const gain=c.createGain(),filter=c.createBiquadFilter(),delay=c.createDelay(.2),room=c.createGain();
 filter.type='lowpass';filter.frequency.value=8200;filter.Q.value=-2;
 gain.gain.value=room.gain.value=0;
 delay.delayTime.value=.039;
 filter.connect(gain);filter.connect(delay).connect(room).connect(gain);
 gain.connect(destination);
 let clip;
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
 function soften(t,amount){
  if(!green)return;
  green.cancelScheduledValues(t);
  green.setTargetAtTime(1,t,.006);
  if(amount){
   green.setTargetAtTime(1-.76*amount,t+.105,.035);
   green.setTargetAtTime(1,t+.36,.012);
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
  clip={source,amp,depth,soft};
  source.onended=()=>{
   source.disconnect();amp.disconnect();
   if(clip?.source===source)clip=null;
  };
  source.start(t,clipTime(offset),length);
 }
 function level(value,echo,t=c.currentTime){
  gain.gain.setTargetAtTime(value*.89,t,.008);
  room.gain.setTargetAtTime(echo*.08,t,.012);
 }
 const ready=key=>!!buffer.rest||!!buffer.first&&phrases[key][0]<bank.split;
 return {play,stop,level,ready,get active(){return !!clip}};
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
 let tone='low',generation=0,examples={};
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
   if(!queued||!mic.ready(queued.key))return;
   // Only the opening announcement may tolerate a slow cold start.
   // Green, restarts and incident calls must never be replayed late.
   const beforeStart=calls.left>=2&&phrases[queued.key][0]<phrases.start[0];
   if(preview||performance.now()-now<(beforeStart?550:225)){
    mic.level(queued.gain,queued.echo);
    mic.play(queued.key,undefined,queued.depth,queued.soft,queued.choose);
   }
   queued=null;
  }
  speechBuffer(context,load,tone).then(load).catch(()=>{
   if(ticket===generation){failed=true;cancel()}
  });
 }
 function play(key,gain,echo,{depth,soft}={}){
  if(!gain||failed)return;
  const choose=preview?example('voice'):undefined;
  if(mic?.ready(key)){queued=null;mic.level(gain,echo);mic.play(key,undefined,depth,soft,choose)}
  else{queued={key,gain,echo,depth,soft,choose};now=performance.now()}
 }
 function demo(key,volume,prefs,build){
  if(preview||audition){cancel();return}
  if(build&&volume&&!failed){
   cancel();
   audition={build};
   return;
  }
  const gain=volume*prefs.judgeGain/100;
  if(!gain||failed)return;
  preview=key;play(key,gain,prefs.reverb/100);
 }
 // A preview can continue on the audio clock between slow video frames.
 // This path must never consult RaceCalls or consume a real announcement.
 function auditionFrame(volume,prefs){
  if(!audition)return;
  if(!volume)return cancel();
  if(audition.build&&samples.rest)audition=audition.build(context,samples,example);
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
  if(cue){
   preview=null;
   play(cue,gain,echo,speechMix(prefs));
  }else if(mic?.active)mic.level(gain,echo);
 }
 return {connect,setTone,frame,cancel,demo,auditionFrame,get testing(){return !!(preview||audition)},
  get checking(){return !!audition},get status(){return audition?.status},get failed(){return failed}};
}

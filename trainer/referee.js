import bank from './referee-ru.json' with {type:'json'};
import {RaceCalls} from './race-calls.js';

export const phrases=bank.cues;
export async function speechBuffer(context){
 const bytes=Uint8Array.from(atob(bank.opus),c=>c.charCodeAt(0));
 return context.decodeAudioData(bytes.buffer);
}

// All phrases share one local Opus stream. Slice in seconds so the
// decoder can resample it to the audio device's own rate.
export function microphone(c,destination,buffer){
 const gain=c.createGain(),filter=c.createBiquadFilter(),delay=c.createDelay(.2),room=c.createGain();
 filter.type='lowpass';filter.frequency.value=6400;filter.Q.value=-2;
 gain.gain.value=room.gain.value=0;
 delay.delayTime.value=.057;
 filter.connect(gain);filter.connect(delay).connect(room).connect(gain);
 gain.connect(destination);
 let clip;
 function stop(t=c.currentTime){
  if(!clip)return;
  const {amp,source}=clip;
  amp.gain.cancelScheduledValues(t);
  amp.gain.setTargetAtTime(0,t,.002);
  source.stop(t+.014);
  clip=null;
 }
 function play(key,t=c.currentTime){
  stop(t);
  const [offset,length]=phrases[key];
  const amp=c.createGain(),source=c.createBufferSource();
  source.buffer=buffer;
  source.connect(amp).connect(filter);
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(1,t+.005);
  amp.gain.setValueAtTime(1,t+length-.014);
  amp.gain.linearRampToValueAtTime(0,t+length);
  clip={source,amp};
  source.onended=()=>{
   source.disconnect();amp.disconnect();
   if(clip?.source===source)clip=null;
  };
  source.start(t,offset,length);
 }
 function level(value,echo,t=c.currentTime){
  gain.gain.setTargetAtTime(value*.89,t,.008);
  room.gain.setTargetAtTime(echo*.13,t,.012);
 }
 return {play,stop,level,get active(){return !!clip}};
}

export function referee(){
 const calls=new RaceCalls();
 let mic,failed=false,preview,queued,now=0;
 function cancel(){
  mic?.stop();queued=preview=null;
 }
 function connect(c,output){
  speechBuffer(c).then(buffer=>{
   mic=microphone(c,output,buffer);
   if(queued&&(preview||performance.now()-now<225)){
    mic.level(queued.gain,queued.echo);
    mic.play(queued.key);
   }
   queued=null;
  }).catch(()=>{failed=true;cancel()});
 }
 function play(key,gain,echo){
  if(!gain||failed)return;
  if(mic){mic.level(gain,echo);mic.play(key)}
  else{queued={key,gain,echo};now=performance.now()}
 }
 function demo(key,volume,prefs){
  if(preview){cancel();return}
  const gain=volume*prefs.judgeGain/100;
  if(!gain||failed)return;
  preview=key;play(key,gain,prefs.reverb/100);
 }
 function frame(heat,player,running,volume,prefs,testing){
  const gain=volume*prefs.judgeGain/100,echo=prefs.reverb/100;
  const changed=heat!==calls.heat||player!==calls.player;
  const cue=calls.next(heat,player,running,prefs.judgeMode);
  if(preview&&(!testing||!gain||!queued&&!mic?.active))cancel();
  if(!preview&&(changed||!gain||!running&&!calls.finished)){
   if(mic?.active||queued)cancel();
  }
  if(!gain)return;
  if(cue){
   preview=null;
   play(cue,gain,echo);
  }else if(mic?.active)mic.level(gain,echo);
 }
 return {connect,frame,cancel,demo,get testing(){return !!preview},get failed(){return failed}};
}

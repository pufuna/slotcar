import {microphone,phrases,speechBuffer} from './referee.js';
import {audioGraph} from './motor.js';
import {BotHeat,driver} from './racing.js';
import {RaceCalls} from './race-calls.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {circuit} from './track.js';

// Render the same clips and mixer used in the installed application.
function levels(samples){
 let sum=0,peak=0;
 for(const x of samples){
  peak=Math.max(peak,Math.abs(x));sum+=x*x;
 }
 return {peak,rms:Math.sqrt(sum/samples.length)};
}
window.probeVoice=async rate=>{
 const c=new OfflineAudioContext(1,rate*10,rate);
 const buffer=await speechBuffer(c);
 const rows=Object.entries(phrases).map(([key,[start,length]])=>{
  const sample=buffer.getChannelData(0).subarray(Math.round(start*rate),Math.round((start+length)*rate));
  return {key,...levels(sample),length:sample.length/rate};
 });
 const mic=microphone(c,c.destination,buffer);
 mic.level(.72,1,0);
 mic.play('ready',.1);
 mic.play('lane8',1.2);
 mic.play('stop',1.46);
 mic.play('quali',3.3);
 mic.stop(3.43);
 mic.level(0,.5,5);mic.play('start',5.3);
 mic.level(.36,1,7);mic.play('ready',7.1);
 const a=(await c.startRendering()).getChannelData(0);
 const at=(s,t)=>levels(a.subarray(s*rate,t*rate));
 return {rate,rows,ready:at(.1,.98),half:at(7.1,7.98),stop:at(1.48,1.93),tail:at(2.2,3.2),
  pause:at(3.62,4.7),mute:at(5.25,6.42),peak:at(0,10).peak};
};

// Short demonstration. Script the judge's power cut and use the game
// driver to run two laps on the Orsk course between actual light ticks.
window.mixVoice=async()=>{
 const rate=48000,seconds=25,context=new OfflineAudioContext(2,rate*seconds,rate);
 const buffer=await speechBuffer(context);
 let desk;
 const update=audioGraph(context,(c,output)=>desk=microphone(c,output,buffer));
 desk.level(.72,1);
 const course=circuit('orsk');
 const player=new Session(3,tunedProfile('es32'),course);
 const heat=new BotHeat(player,[],2,2);
 const pilot=driver(player,2,()=>.999);
 const calls=new RaceCalls(),events=[];
 let cut=false;
 for(let tick=0;tick<seconds/dt;tick++){
  const t=tick*dt;
  const trigger=pilot(heat.tick);
  if(!cut&&t>=5.2){
   heat.stoppage={left:720,reason:'Под мостом'};cut=true;
   player.v=player.wheelSpeed=player.volts=player.command=player.spin=0;
  }
  if(!(tick%4)){
   const active=player.finish==null;
   const call=calls.next(heat,player,active,'race');
   if(call){events.push({t,call});desk.play(call,t)}
   update(player,active&&!heat.stoppage,trigger,.87,t,{},[],heat);
  }
  if(heat.stoppage){
   if(!--heat.stoppage.left)heat.stoppage=null;
  }else heat.step(trigger,.55,0);
 }
 const b=await context.startRendering();
 const length=Math.min(seconds,Math.ceil(events.at(-1).t+1.3))*rate;
 const l=b.getChannelData(0).subarray(0,length),r=b.getChannelData(1).subarray(0,length);
 const pcm=new Int16Array(length*2);
 for(let i=0;i<length;i++){
  pcm[2*i]=l[i]*32767;pcm[2*i+1]=r[i]*32767;
 }
 window.pcm=pcm;
 return {events,length:pcm.length,laps:player.laps.length,peak:Math.max(levels(l).peak,levels(r).peak)};
};

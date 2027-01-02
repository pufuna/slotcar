import {prefs} from './settings.js';
import {microphone,takes,clipTime,speechBuffer,speechMix} from './referee.js';
import {audioGraph} from './motor.js';
import {BotHeat,driver} from './racing.js';
import {RaceCalls} from './race-calls.js';
import {tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {circuit,laneIndex,venues} from './track.js';

// Render the same clips and mixer used in the installed application.
function levels(samples){
 let sum=0,peak=0;
 for(const x of samples){
  peak=Math.max(peak,Math.abs(x));sum+=x*x;
 }
 return {peak,rms:Math.sqrt(sum/samples.length)};
}
// Render a single channel to compare the voices in the same room.
// Leave the start and motors for the separate grid test.
window.compareTones=async()=>{
 const rate=48000,tones=['original','low','baritone'];
 const c=new OfflineAudioContext(1,rate*8*tones.length,rate);
 const lines=[['ready',.08],['start',1],['under',1.9],['marshals',3.8],['last',4.98],['finish',6.58]];
 for(const [i,tone] of tones.entries()){
  const samples=await speechBuffer(c,null,tone);
  const mic=microphone(c,c.destination,samples);
  mic.level(.72,1,0,{course:circuit('orsk'),index:3});
  for(const [key,t] of lines)mic.play(key,i*8+t);
 }
 const y=(await c.startRendering()).getChannelData(0);
 window.pcm=Int16Array.from(y,v=>v*32767);
 return lines.map(([key,t])=>{
  const part=n=>y.subarray(Math.round((n+t)*rate),Math.round((n+t+takes[key][0][1])*rate));
  const a=part(0),b=part(8),d=part(16);
  const delta=(m,n)=>levels(m.map((x,i)=>x-n[i])).rms;
  return {key,original:levels(a),low:levels(b),baritone:levels(d),
   difference:Math.min(delta(a,b),delta(a,d),delta(b,d))};
 });
};
window.probeVoice=async (rate,tone)=>{
 const c=new OfflineAudioContext(1,rate*10,rate);
 let opening;
 const before=performance.now(),buffer=await speechBuffer(c,()=>opening=Math.round(performance.now()-before),tone);
 const decoded=Math.round(performance.now()-before);
 const rows=Object.entries(takes).flatMap(([key,clips])=>clips.map(([start,length])=>{
  const offset=clipTime(start),b=offset===start?buffer.first:buffer.rest;
  const hz=b.sampleRate;
  const sample=b.getChannelData(0).subarray(Math.round(offset*hz),Math.round((offset+length)*hz));
  const row={key,...levels(sample),length:sample.length/hz};
  if(tone!=='original'&&key.startsWith('lane')){
   // Look for a distinct, short pause after "Смена" on the decoded
   // recording, not just zeros in the PCM master. Keep the ordinal.
   let quiet=0,longest=0;
   const step=Math.round(.005*hz);
   for(let i=Math.round(.25*hz);i+step<=.55*hz;i+=step){
    quiet=levels(sample.subarray(i,i+step)).rms<.001?quiet+step:0;
    longest=Math.max(longest,quiet);
   }
   row.gap=longest/hz;
   // The stressed vowel of «седьмая» lands after 0.92 s in
   // the baritone recording. Include the whole ordinal.
   const end=tone==='baritone'?1.05:.92;
   row.number=levels(sample.subarray(Math.round(.56*hz),Math.round(end*hz))).rms;
  }
  return row;
 }));
 const mic=microphone(c,c.destination,buffer);
 const listener={course:circuit('ufa'),index:5};
 mic.level(.72,1,0,listener);
 mic.play('ready',.1);
 mic.play('lane8',1.2);
 mic.play('stop',1.46);
 mic.play('quali',3.3);
 mic.stop(3.43);
 mic.level(0,.5,5);mic.play('start',5.3);
 // Use a separate sequence to compare identical takes at two volumes.
 const half=microphone(c,c.destination,buffer);
 half.level(.36,1,7,listener);half.play('ready',7.1);
 const a=(await c.startRendering()).getChannelData(0);
 const at=(s,t)=>levels(a.subarray(s*rate,t*rate));
 const bytes=(buffer.first.length+buffer.rest.length)*4;
 return {rate,rows,opening,decoded,bytes,ready:at(.1,.98),half:at(7.1,7.98),stop:at(1.48,1.93),tail:at(2.2,3.2),
  pause:at(3.62,4.7),mute:at(5.25,6.42),peak:at(0,10).peak};
};

// Short demonstration. Script the judge's power cut and use the game
// driver to run two laps on the Orsk course between actual light ticks.
window.mixVoice=async(grid=false,incidents=false)=>{
 const rate=48000,seconds=25,context=new OfflineAudioContext(2,rate*seconds,rate);
 const buffer=await speechBuffer(context);
 let desk;
 const update=audioGraph(context,(c,output,cars,green)=>desk=microphone(c,output,buffer,cars,green));
 const volume=.65,{depth,soft}=speechMix(prefs);
 const course=circuit('orsk');
 const player=new Session(3,tunedProfile('es32'),course);
 desk.level(volume*prefs.judgeGain/100,prefs.reverb/100,0,player,prefs.widthStereo/100);
 const field=grid?Array.from({length:course.lanes},(_,i)=>i).filter(i=>i!==player.index)
  .map(i=>({rival:new Session(i,player.car,course)})):[];
 const heat=new BotHeat(player,field.map(e=>e.rival),incidents?3:2,2,()=>.999);
 const pilot=driver(player,2,()=>.999);
 const calls=new RaceCalls(),events=[];
 let cut=false,finalSlide=false;
 for(let tick=0;tick<seconds/dt;tick++){
  const t=tick*dt;
  const trigger=pilot(heat.tick);
  // Script only the guide releases. The contacts, return to the slot,
  // decision to speak and the final line crossing run through game code.
  if(incidents){
   if(tick===Math.round(4.3/dt))field[6].rival.deslot();
   if(tick===Math.round(8.7/dt)){
    field[2].rival.deslot();field[0].rival.deslot();
   }
   if(!finalSlide&&player.laps.length===2&&player.track.length-player.s<6){
    finalSlide=t;field[6].rival.deslot();
   }
  }
  if(!cut&&t>=(incidents?10.4:5.2)){
   heat.stoppage={left:720,reason:incidents?'Завал':'Под мостом'};cut=true;
   for(const s of heat.cars)s.v=s.wheelSpeed=s.volts=s.command=s.spin=0;
  }
  if(!(tick%4)){
   const active=player.finish==null;
   const call=calls.next(heat,player,active,incidents?'marshal':'race');
   if(call){events.push({t,call});desk.play(call,t,depth,soft)}
   update(player,active&&!heat.stoppage,trigger,volume,t,prefs,field,heat);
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
 for(const e of events){
  const at=Math.round(e.t*rate),end=at+Math.round(.5*rate);
  e.rms=Math.hypot(levels(l.subarray(at,end)).rms,levels(r.subarray(at,end)).rms)/Math.SQRT2;
 }
 return {events,finalSlide,length:pcm.length,cars:heat.cars.length,laps:player.laps.length,peak:Math.max(levels(l).peak,levels(r).peak)};
};

// Compare the same eight cars with and without speech automation. Keep
// the microphone itself on a separate, unconnected output while metering
// so its level is not included in the motors or in the start tone.
window.probeField=async()=>{
 const rate=48000,course=circuit('orsk');
 const voices=await speechBuffer(new OfflineAudioContext(1,1,rate));
 async function render(duck,mode){
  const c=new OfflineAudioContext(2,rate*3,rate);
  const old=Math.random;
  let seed=5,desk,update;
  try{
   Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
   update=audioGraph(c,(c,output,cars)=>desk=microphone(c,c.createGain(),voices,cars));
  }finally{Math.random=old}
  const grid=Array.from({length:8},(_,lane)=>new Session(lane,tunedProfile('es24'),course));
  const field=grid.slice(1).map(rival=>({rival}));
  const heat={countdown:1};
  for(let i=0;i<180;i++){
   const t=i/60;
   const bench=mode==='bench',signal=mode==='signal';
   for(const [j,s] of grid.entries()){
    s.v=s.wheelSpeed=signal?0:15+j/10;s.throttle=1;s.s=.4+j/20;
   }
   if(i===12)desk.play('lane8',t,duck?.30:0);
   if(i===36)heat.countdown=0;
   // Replace the previous announcement before it has finished.
   if(i===66)desk.play('under',t,duck?.60:0);
   if(i===132)desk.stop(t);
   update(grid[0],!bench,signal?0:1,.16,t,{},field,signal?heat:null,bench?{spin:.9,touching:2}:null);
  }
  const b=await c.startRendering();
  function rms(a,z){
   const v=b.getChannelData(0).subarray(a*rate,z*rate);
   return levels(v).rms;
  }
  return [rms(.04,.1),rms(.65,.90),rms(2,2.1),rms(2.8,2.95)];
 }
 const result={};
 for(const mode of ['grid','bench','signal']){
  const a=await render(false,mode),b=await render(true,mode);
  result[mode]=a.map((v,i)=>v>1e-8?b[i]/v:null);
 }
 return result;
};

// Compare the same take at the pilot consoles. Capture a dry reference
// and lane 1 in each of the five rooms for a level-matched listening test.
window.probeRooms=async rate=>{
 const samples=await speechBuffer(new OfflineAudioContext(1,1,rate));
 async function render(listener,width){
  const c=new OfflineAudioContext(2,rate*2,rate);
  const mic=microphone(c,c.destination,samples);
  mic.level(.72,listener?1:0,0,listener,width);
  mic.play('under',.10);
  const b=await c.startRendering();
  return [b.getChannelData(0),b.getChannelData(1)];
 }
 const dry=await render(null,1),base=levels(dry[0]).rms,rows=[];
 const clips=[dry];
 const dB=x=>20*Math.log10(x/base);
 for(const {id} of venues){
  const course=circuit(id);
  for(let n=1;n<=course.lanes;n++){
   if(rate!==48000&&n!==1&&n!==course.lanes)continue;
   const listener={course,index:laneIndex(n,course)};
   const [l,r]=await render(listener,1),[a,b]=await render(listener,0);
   if(n===1)clips.push([l,r]);
   let mono=0,attack=0,tail=0;
   for(let i=0;i<l.length;i++){
    mono=Math.max(mono,Math.abs(a[i]-b[i]),Math.abs(a[i]-(l[i]+r[i])/2));
    if(i<rate*.1004)attack=Math.max(attack,Math.abs(l[i]-dry[0][i]),Math.abs(r[i]-dry[1][i]));
    if(i>rate*1.80)tail=Math.max(tail,Math.abs(l[i]),Math.abs(r[i]));
   }
   const rms=x=>levels(x).rms;
   const wet=dB(rms(a.map((x,i)=>x-dry[0][i])));
   const side=dB(rms(l.map((x,i)=>(x-r[i])/2)));
   rows.push({id,n,mono,attack,tail,wet,side,gain:dB(rms(a)),peak:Math.max(levels(l).peak,levels(r).peak)});
  }
 }
 if(rate===48000){
  const pcm=new Int16Array(rate*4*clips.length);
  for(const [j,[l,r]] of clips.entries())for(let i=0;i<l.length;i++){
   const k=j*rate*4+i*2;
   pcm[k]=32767*l[i];pcm[k+1]=32767*r[i];
  }
  window.pcm=pcm;
 }
 return rows;
};

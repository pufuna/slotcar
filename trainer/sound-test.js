import {listenToGrid} from './sound-audition.js';
import {microphone,speechBuffer,speechMix} from './referee.js';
import {startSignals} from './motor.js';
import {prefs} from './settings.js';
import {Session} from './simulation.js';
import {tunedProfile} from './setup.js';
import {circuit} from './track.js';

function rms(b,i,t,length){
 const hz=b.sampleRate;
 const a=b.getChannelData(i).subarray(Math.round(t*hz),Math.round((t+length)*hz));
 let sum=0;
 for(const x of a)sum+=x*x;
 return Math.sqrt(sum/a.length);
}
// Meter speech and the green tone independently, before the shared limiter.
// Match all three restarts and include a silent judge and an interruption.
window.signalTest=async rate=>{
 const c=new OfflineAudioContext(2,rate*12,rate),out=c.createChannelMerger(2);
 const a=c.createGain(),b=c.createGain(),green=c.createGain();
 green.connect(b);
 a.connect(out,0,0);b.connect(out,0,1);out.connect(c.destination);
 const mic=microphone(c,a,await speechBuffer(c),null,green.gain);
 mic.level(.72,1,0);const note=startSignals(c,b,green);
 for(let i=0;i<6;i++){
  const h={countdown:1};
  note(h,true,.8,i*2);h.countdown=0;note(h,true,.8,1+i*2);
  if(i===4)continue;
  const {soft}=speechMix({...prefs,softStart:i!==0});
  mic.play('start',1+i*2,0,soft);
  if(i===5)mic.stop(1+i*2+.09);
 }
 const audio=await c.startRendering();
 return Array.from({length:6},(_,i)=>{
  const t=2*i+1;
  return {count:rms(audio,1,t-1,.12),attack:rms(audio,1,t,.105),body:rms(audio,1,t+.2,.13),
   voice:rms(audio,0,t,.36),tone:rms(audio,1,t,.36),end:rms(audio,1,t+.361,.45)};
 });
};

// Give both trials identical compressor history and sample offsets.
window.listenTest=async()=>{
 const rate=48000;
 const samples=await speechBuffer(new OfflineAudioContext(1,1,rate));
 const game=new Session(3,tunedProfile('es24'),circuit('orsk'));
 const events=[];
 let loops=0,stops=0,tail=0;
 async function render(mode,key,options,edit){
  const seconds=mode==='start'?6:4,c=new OfflineAudioContext(2,rate*seconds,rate);
  for(const factory of ['createBufferSource','createOscillator']){
   const make=c[factory].bind(c);
   c[factory]=()=>{
    const node=make(),start=node.start.bind(node),stop=node.stop.bind(node);
    const continuous=()=>node.loop||node instanceof OscillatorNode;
    node.start=(...args)=>{if(continuous())loops++;start(...args)};
    node.stop=(...args)=>{if(continuous())stops++;stop(...args)};
    return node;
   };
  }
  const listen=listenToGrid(c,samples,game,mode,key);
  const look={...prefs,...options};
  for(let i=0;i<seconds*60;i++){
   const t=i/60;
   edit?.(look,i,listen.status);
   if(!listen.frame(.65,look,t)){listen.stop(t);break}
   const run=listen.status;
   if(run.cue)events.push([t,run.cue]);
  }
  if(listen.status.focus)listen.stop(seconds-.3);
  const b=await c.startRendering();
  for(let k=0;k<2;k++)tail=Math.max(tail,rms(b,k,seconds-.1,.1));
  return b;
 }
 const full=await render('start','',{softStart:false});
 const soft=await render('start','',{softStart:true});
 const mix=await render('field','last',{});
 const motors=await render('field','last',{judgeGain:0,judgeDuck:0});
 const speech=await render('field','last',{motorGain:0,gearGain:0,impacts:0,roadGain:0});
 // Edit the sliders after the cue, not on the frame that starts it.
 // Both references share their noise and have the same decoded take.
 const live=await render('field','last',{},(look,i)=>{
  if(i===60)look.judgeDuck=60;
  if(i===84)look.judgeDuck=0;
 });
 const liveGreen=await render('start','',{softStart:false},(look,i)=>{
  if(i===192)look.softStart=true;
 });
 function difference(reference,edited,start,end){
  let peak=0;
  for(let k=0;k<2;k++){
   const a=reference.getChannelData(k),b=edited.getChannelData(k);
   for(let j=Math.round(start*rate);j<Math.round(end*rate);j++)peak=Math.max(peak,Math.abs(a[j]-b[j]));
  }
  return peak;
 }
 const own=await render('own',null,{});
 const field=await render('grid',null,{});
 const switched=await render('own',null,{},(_,i,run)=>{
  if(i===60)run.focus='grid';
  if(i===135)run.focus='own';
 });
 const comparison={
  solo:difference(own,switched,0,1),
  all:difference(field,switched,1.8,2.2),
  back:difference(own,switched,3,3.55),
  rivals:difference(own,field,1.8,2.2)
 };
 const sliders={
  before:difference(mix,live,0,1),during:difference(mix,live,1.08,1.37),
  released:difference(mix,live,1.55,1.73),after:difference(mix,live,3,3.4),
  attack:difference(full,liveGreen,0,3.2),green:difference(full,liveGreen,3.24,3.35)
 };
 const pcm=new Int16Array(rate*16*2);
 let peak=0,diff=0,offset=0;
 for(const b of [full,soft,mix]){
  for(let k=0;k<2;k++){
   const y=b.getChannelData(k),x=full.getChannelData(k);
   for(let i=0;i<y.length;i++){
    peak=Math.max(peak,Math.abs(y[i]));
    pcm[2*(offset+i)+k]=y[i]*32767;
    if(b===soft&&i<3.105*rate)diff=Math.max(diff,Math.abs(y[i]-x[i]));
   }
  }
  offset+=b.length;
 }
 window.pcm=pcm;
 const stereo=(b,t=.65)=>Math.hypot(rms(b,0,t,1),rms(b,1,t,1))/Math.SQRT2;
 return {comparison,sliders,loops,stops,events,peak,length:pcm.length,diff,tail,drive:stereo(soft,4),
  mix:stereo(mix),motor:stereo(motors),speech:stereo(speech),game:[game.clock,game.s,game.laps.length]};
};

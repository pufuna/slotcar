// Offline Web Audio regression for audio-check.cjs. No speakers required.
import {audioGraph} from './motor.js';
import {Session} from './simulation.js';
import {classes} from './classes.js';
import {circuit,venues} from './track.js';
import {tunedProfile} from './setup.js';

async function render(venue,id,rate,{solo,muted,mix,profile}={}){
 const context=new OfflineAudioContext(2,rate*2,rate);
 // Match the room and motor noise between A/B runs at the same rate.
 const random=Math.random;
 let seed=5,update;
 try{
  Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
  update=audioGraph(context);
 }finally{Math.random=random}
 const road=circuit(venue),car=tunedProfile(id,null,profile);
 if(profile&&car.setup.drive!==profile.drive)throw Error('Missing motor setup');
 const players=Array.from({length:road.lanes},(_,i)=>new Session(i,car,road));
 const [pilot,...rivals]=players;
 const opponents=solo?[]:rivals.map(rival=>({rival}));
 // Compress the starting clock for the sound test. Feed an identical
 // speed ramp to each class, then an impact and a pause at 1.2 seconds.
 const heat={countdown:3};
 for(let n=0;n<100;n++){
  const t=n/60;
  heat.countdown=Math.max(0,3-Math.floor(n/5));
  for(const [i,s] of players.entries()){
   s.v=s.wheelSpeed=n<=16?0:Math.min(16,(n-16)*(.5+i/100));
   s.s+=s.v/60;
   s.throttle=n<=16?0:1;
   if(n===56)s.impacts++;
   s.clock=t;
  }
  update(pilot,n<72,pilot.throttle,muted?0:1,t,mix,opponents,heat);
 }
 const b=await context.startRendering(),l=b.getChannelData(0),r=b.getChannelData(1);
 let peak=0,loud=0,count=0,tail=0,diff=0,signal=0;
 for(let i=0;i<l.length;i++){
  const a=Math.max(Math.abs(l[i]),Math.abs(r[i]));
  peak=Math.max(peak,a);
  if(i<rate*.25)signal=Math.max(signal,a);
  if(i>rate*.65&&i<rate*1.1){loud+=a*a;count++;diff+=Math.abs(l[i]-r[i])}
  if(i>rate*1.83)tail=Math.max(tail,a);
 }
 return {venue,id,rate,peak,signal,rms:Math.sqrt(loud/count),stereo:diff/count,tail};
}

window.checkSound=async()=>{
 const rows=[];
 for(const v of venues)for(const {id} of classes){
  rows.push({key:'grid',...await render(v.id,id,48000)});
 }
 const isolated={impacts:0,startGain:0,roadGain:0};
 const mixOff={...isolated,motorGain:0,rivalGain:0};
 const checks={
  muted:{muted:true},mixOff:{mix:mixOff},
  mono:{mix:{widthStereo:0,reverb:0}},dry:{mix:{reverb:0}},
  signal:{mix:{...mixOff,startGain:100}},
  road:{mix:{...mixOff,roadGain:100}},
  rivals:{mix:{...isolated,rivalGain:100},solo:false},
  brushed:{solo:true,mix:isolated},
  brushless:{solo:true,profile:{frame:'dubick',drive:'bldc'},mix:isolated}
 };
 for(const rate of [44100,48000,96000]){
  for(const [key,options] of Object.entries(checks)){
   rows.push({key,...await render('orsk','es32',rate,options)});
  }
 }
 return rows;
};

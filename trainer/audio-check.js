// Offline Web Audio regression for audio-check.cjs. No speakers required.
import {raceAudioContext} from './audio-route.js';
import {motorRoom,motorImages,motorReturn} from './motor-room.js';
import {audioGraph,carSound} from './motor.js';
import {Session,dt} from './simulation.js';
import {driver,BotHeat} from './racing.js';
import {classes} from './classes.js';
import {circuit,venues,laneNumber} from './track.js';
import {tunedProfile} from './setup.js';

function testGraph(context){
 // Match the room and motor noise between A/B runs at the same rate.
 const random=Math.random;
 let seed=5;
 try{
  Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
  return audioGraph(context);
 }finally{Math.random=random}
}
async function render(venue,id,rate,{solo,muted,mix,profile,field=7,frame,bench}={}){
 const context=new OfflineAudioContext(2,rate*2,rate),update=testGraph(context);
 const road=circuit(venue),car=tunedProfile(id,null,profile);
 if(profile&&car.setup.drive!==profile.drive)throw Error('Missing motor setup');
 const players=Array.from({length:road.lanes},(_,i)=>new Session(i,car,road));
 const [pilot,...rivals]=players;
 const opponents=solo?[]:rivals.slice(0,field).map(rival=>({rival}));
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
  const trigger=pilot.throttle;
  frame?.(pilot,rivals,n);
  if(bench!==undefined){
   const pass=n<72?{spin:Math.min(1,n/18),touching:bench}:null;
   update(pilot,false,0,muted?0:1,t,mix,[],null,pass);
  }else update(pilot,n<72,trigger,muted?0:1,t,mix,opponents,heat);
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

// Run actual 240 Hz heats in Orsk. Hold the trigger on one entry to
// induce a real deslot, then allow the driver to recover normally.
function driveSample(kind,play){
 const road=circuit('orsk');
 const profile=drive=>tunedProfile('es32',null,{frame:drive==='dc'?'horky':'dubick',drive});
 const player=new Session(3,profile(kind==='bldc'?'bldc':'dc'),road);
 const rivals=[];
 if(kind==='grid')for(let i=0;i<8;i++){
  if(i!==player.index)rivals.push(new Session(i,profile(i%2?'dc':'bldc'),road));
 }
 const field=rivals.map(rival=>({rival}));
 const heat=new BotHeat(player,rivals,5,2,()=>.9);
 heat.tick=0;
 const command=driver(player,2,()=>.9);
 let last=false,first=0,max=0,peakRpm=0,coast=0;
 for(let tick=0;tick<7/dt;tick++){
  const t=tick*dt;
  const trigger=kind==='off'&&t>.6&&first===0?1:command(tick);
  heat.step(trigger,.55,0);
  if(!last&&player.out&&!first)first=t;
  last=!!player.out;
  if(player.loose&&player.wheelSpeed>0)coast++;
  max=Math.max(max,player.v);
  peakRpm=Math.max(peakRpm,60*carSound(player,player).shaftHz);
  if(tick%4===0)play?.(player,true,trigger,1,t,{},field,heat);
 }
 play?.(player,false,0,1,7,{},field,heat);
 return {kind,lane:laneNumber(3,road),drive:player.car.setup.drive,max,first,coast,peakRpm,offs:player.offs,laps:player.laps.length,opponents:rivals.length};
}

window.checkDrive=async(kind,capture)=>{
 const rate=48000,context=new OfflineAudioContext(2,rate*8,rate);
 const update=testGraph(context);
 // Replay the very same healthy drive twice, routing only its mesh to
 // the speakers. Override wear on a separate audio snapshot so neither
 // pitch nor the 240 Hz driver's inputs change in the comparison.
 const pair=kind==='gear'||kind==='worn';
 const stats=driveSample(kind,pair?(s,running,gas,volume,t)=>{
  const voice=Object.create(s);
  voice.mechanics={...s.mechanics,gear:kind==='worn'?.9:0};
  update(voice,running,gas,volume,t,{motorGain:0,gearGain:100,roadGain:0,impacts:0});
 }:update);
 const buffer=await context.startRendering();
 const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
 const pcm=capture?new Int16Array(buffer.length*2):null;
 let peak=0,quiet=0,back=0,tail=0;
 for(let i=0;i<buffer.length;i++){
  const a=Math.max(Math.abs(l[i]),Math.abs(r[i]));
  peak=Math.max(peak,a);
  if(i>=rate*1.6&&i<rate*2)quiet=Math.max(quiet,a);
  if(i>=rate*3&&i<rate*6)back=Math.max(back,a);
  if(i>=rate*7.8)tail=Math.max(tail,a);
  if(pcm){pcm[2*i]=Math.round(32767*l[i]);pcm[2*i+1]=Math.round(32767*r[i])}
 }
 let data='';
 if(pcm){
  const bytes=new Uint8Array(pcm.buffer);
  for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
 }
 return {...stats,peak,quiet,back,tail,pcm:btoa(data)};
};

window.checkSound=async()=>{
 const rows=[];
 for(const v of venues)for(const {id} of classes){
  rows.push({key:'grid',...await render(v.id,id,48000)});
 }
 const isolated={impacts:0,startGain:0,roadGain:0};
 const mixOff={...isolated,motorGain:0,rivalGain:0};
 // Keep the listener fixed. There must be no sound from its own car
 // when measuring one opponent, with and without six inactive entries.
 const park=s=>{s.v=s.wheelSpeed=s.throttle=0};
 const rivalOnly={mix:{...isolated,rivalGain:100},frame:park};
 const withOthers=hold=>({...rivalOnly,frame:(p,rivals)=>{
  park(p);
  for(let i=1;i<rivals.length;i++)hold(rivals[i]);
 }});
 const pit=s=>{s.pitTime=5};
 const finish=s=>{s.finish=.75};
 const slide=p=>{
  if(p.v){p.out=1;p.loose={x:1,y:0,z:0,vx:p.v,vz:0,yaw:0}}
 };
 const onlyGear={...mixOff,gearGain:100},onlyMotor={...mixOff,motorGain:100,gearGain:0};
 const steady=p=>{
  if(p.v){p.v=p.wheelSpeed=5;p.s=1.7;p.throttle=.85}
 };
 const scuff=p=>{steady(p);p.tyres.advance(4200)};
 const checks={
  pair:{solo:true,mix:onlyGear,frame:steady},
  wornPair:{solo:true,mix:onlyGear,frame:p=>{steady(p);p.mechanics.gear=.9}},
  motor:{solo:true,mix:onlyMotor,frame:steady},
  motorOnlyWornPair:{solo:true,mix:onlyMotor,frame:p=>{steady(p);p.mechanics.gear=.9}},
  wornCommutator:{solo:true,mix:onlyMotor,frame:p=>{steady(p);p.mechanics.collector=.95}},
  lowCar:{solo:true,mix:{...mixOff,roadGain:100},frame:scuff},
  highCar:{solo:true,mix:{...mixOff,roadGain:100},frame:steady},
  rivalPair:{field:1,mix:{...onlyGear,rivalGain:100},frame:(p,r)=>{park(p);steady(r[0])}},
  rivalWornPair:{field:1,mix:{...onlyGear,rivalGain:100},frame:(p,r)=>{park(p);steady(r[0]);r[0].mechanics.gear=.9}},
  muted:{muted:true},mixOff:{mix:mixOff},
  spindle:{bench:0},oneTyre:{bench:1},twoTyres:{bench:2},
  truerMuted:{bench:2,muted:true},truerOff:{bench:2,mix:mixOff},
  mono:{mix:{widthStereo:0}},monoDry:{mix:{widthStereo:0,reverb:0}},
  half:{mix:{widthStereo:50}},wide:{mix:{widthStereo:100}},dry:{mix:{reverb:0}},
  signal:{mix:{...mixOff,startGain:100}},
  road:{mix:{...mixOff,roadGain:100}},
  rivals:rivalOnly,one:{...rivalOnly,field:1},
  parked:withOthers(park),service:withOthers(pit),finished:withOthers(finish),
  ownPit:{solo:true,mix:isolated,frame:pit},ownFinish:{solo:true,mix:isolated,frame:finish},
  noRivals:{...rivalOnly,mix:{...isolated,rivalGain:0}},
  lostContact:{solo:true,mix:isolated,frame:p=>{p.throttle*=.68}},
  loose:{solo:true,mix:isolated,frame:slide},
  locked:{solo:true,mix:isolated,frame:p=>{slide(p);p.wheelSpeed=0}},
  slide:{solo:true,mix:{...mixOff,roadGain:100},frame:slide},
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


// Probe just the reflections with the same impulse at each seat. A
// single graph should also survive a session changing venue or lane.
window.probeWalls=async rate=>{
 const c=new OfflineAudioContext(2,rate*6,rate);
 let seed=5;
 const room=motorRoom(c,c.destination,()=> (seed=seed*16807%2147483647)/2147483647);
 const bus=c.createGain(),send=room.send(bus);
 const pulse=c.createBuffer(1,1,rate);
 pulse.getChannelData(0)[0]=1;
 const shots=[];
 for(const {id} of venues)for(const index of [0,7]){
  const car=new Session(index,undefined,circuit(id));car.s=0;
  const t=shots.length*.6,a=carSound(car,car);
  const paths=motorImages(car.course,index).map(image=>motorReturn(image,a));
  const first=Math.min(...paths.map(p=>p.delay));
  const src=c.createBufferSource();
  room.update(car,{},1,t);send(a,t);
  src.buffer=pulse;src.connect(bus);src.start(t+.2);
  shots.push({id,index,first,at:Math.round((t+.2)*rate)});
 }
 const buffer=await c.startRendering();
 const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
 return shots.map(({id,index,first,at})=>{
  const arrival=left.subarray(at).findIndex((v,i)=>Math.abs(v)+Math.abs(right[i+at])>1e-8);
  let side=0;
  for(let i=at;i<at+.09*rate;i++)side=Math.max(side,Math.abs(left[i]-right[i]));
  return {id,index,first,arrival,side};
 });
};

// Use the actual live routing rules with a silent device. Check the
// rendered signal and the input connections, including a fast resume.
window.checkRoutes=async()=>{
 const context=raceAudioContext(class extends AudioContext{
  constructor(options){super({...options,sinkId:{type:'none'}})}
 });
 const connected=new Set(),filters=[],delays=[],oscillators=[];
 const count=(name,list)=>{
  const create=context[name].bind(context);
  context[name]=()=>{const node=create();list.push(node);return node};
 };
 count('createBiquadFilter',filters);
 count('createDelay',delays);
 count('createOscillator',oscillators);
 const create=context.createGain.bind(context);
 context.createGain=()=>{
  const gain=create();
  for(const key of ['connect','disconnect']){
   const action=gain[key].bind(gain);
   gain[key]=(to,...args)=>{
    const result=action(to,...args);
    if(to instanceof BiquadFilterNode&&to.type==='lowpass'&&to.frequency.automationRate==='k-rate'){
     if(key==='connect')connected.add(to);
     else connected.delete(to);
    }
    return result;
   };
  }
  return gain;
 };
 const meter=context.createAnalyser();
 meter.fftSize=2048;
 const signal=new Float32Array(meter.fftSize);
 const update=audioGraph(context,(_,limiter)=>limiter.connect(meter));
 const road=circuit('orsk'),cars=Array.from({length:8},(_,i)=>new Session(i,tunedProfile('es32'),road));
 for(const car of cars){car.v=car.wheelSpeed=6;car.throttle=.76}
 const [pilot,...rivals]=cars,field=rivals.map(rival=>({rival}));
 const report=[];
 const play=(on,opponents=field,mix={})=>update(pilot,on,.76,.65,undefined,mix,opponents);
 async function read(key){
  await new Promise(resolve=>setTimeout(resolve,390));
  meter.getFloatTimeDomainData(signal);
  let peak=0;
  for(const v of signal)peak=Math.max(peak,Math.abs(v));
  report.push({key,peak,channels:connected.size});
 }
 try{
  await context.resume();
  play(true);await read('grid');
  play(false);play(true);await read('resume');
  play(true,[]);await read('practice');
  play(true,field,{rivalGain:0,reverb:0});await read('solo');
  play(false);await read('pause');
  play(true);await read('return');
  return {report,rate:context.sampleRate,delays:delays.length,tones:oscillators.length,
   smooth:delays.every(n=>n.delayTime.automationRate==='a-rate')&&oscillators.every(n=>n.frequency.automationRate==='a-rate'),
   bands:filters.filter(n=>n.type==='bandpass').length};
 }finally{update.dispose();await context.close()}
};

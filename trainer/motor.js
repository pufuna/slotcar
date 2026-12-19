import {bldc} from './equipment.js';
import {drives} from './drive.js';
// Motor harmonics, brush/gear noise and wheel contact synthesized locally.
// Brush noise and high frequency gain. Motor and mesh frequencies follow the gearing.
// These are listening presets. The reports contain several cars and narration.
const voices={
 es24:[.70,1.05],es32:[.63,.94],prod24:[.89,.73],
 prod32:[.8,.69],f132:[.82,.83]
};
export function soundState(id,speed,gas,slide,pose,index,station=2.745,stationX=0,wheelSpeed=speed,setup){
 const [brush,brightness]=voices[id];
 const d=drives[id],tooth=setup?.pinion??d.pinion;
 const pitch=d.hzPerMetre*(setup?setup.spur/tooth/d.ratio:1);
 const {p,yaw}=pose;
 const dx=p[0]-stationX-(index-3.5)*.51,dz=p[2]-station-.485;
 const distance=Math.hypot(dx,dz,p[1]-1.02);
 const radial=speed*(dx*Math.cos(yaw)+dz*Math.sin(yaw))/distance;
 const base=Math.max(24,pitch*wheelSpeed*343/(343+radial));
 const poles=setup?.drive==='bldc'?bldc[id].find(u=>u[0]===setup.unit)?.[3]:0;
 return {base,tooth,brush:poles?.09:brush,events:poles?poles/2:3,brightness,distance,pan:.84*dx/distance,
  level:Math.min(1,speed/2.5)**.65*2.35/(distance+1.25),
  hiss:Math.min(1,speed/8)*(.65+.4*Math.abs(slide)),load:.22+.78*gas};
}
export function audioGraph(c){
 const bus=c.createGain(),pan=c.createStereoPanner(),master=c.createGain();
 bus.gain.value=master.gain.value=0;
 const damp=c.createBiquadFilter();damp.type='lowpass';damp.Q.value=-3;
 bus.connect(damp).connect(pan).connect(master);
 // Short irregular stereo reflections in a club room.
 const room=c.createConvolver(),wet=c.createGain();wet.gain.value=.29;
 const ir=c.createBuffer(2,Math.floor(c.sampleRate*.36),c.sampleRate);
 for(let i=0;i<2;i++){
  const a=ir.getChannelData(i);
  for(let n=Math.floor(c.sampleRate*.011);n<a.length;n++)
   a[n]=(Math.random()*2-1)*Math.exp(-n/(.067*c.sampleRate));
 }
 room.buffer=ir;damp.connect(room).connect(wet).connect(master);
 const limiter=c.createDynamicsCompressor();limiter.threshold.value=-12;limiter.ratio.value=5;
 master.connect(limiter).connect(c.destination);
 const noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate),a=noise.getChannelData(0);
 for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
 const brush=c.createBufferSource();brush.buffer=noise;brush.loop=true;brush.start();
 function voice(kind,q){
  const node=kind==='bandpass'?c.createBiquadFilter():c.createOscillator(),amp=c.createGain();
  amp.gain.value=0;node.type=kind;
  if(node.Q){node.Q.value=q;brush.connect(node)}
  else node.start();
  node.connect(amp).connect(bus);
  return (f,g,t)=>{
   node.frequency.setTargetAtTime(Math.min(f,11000,c.sampleRate*.45),t,.014);
   amp.gain.setTargetAtTime(g,t,.012);
  };
 }
 const shaft=voice('triangle'),whine=voice('sine'),pair=voice('sine'),gear=voice('sine');
 const scrub=voice('bandpass',2.4),caseRing=voice('bandpass',6);
 const air=voice('bandpass',1.25),mesh=voice('bandpass',4),rail=voice('bandpass',1.65);
 let mixEffects;
 let contacts=0,hits=0,wasOut=false,joint=null,lastClick=-1;
 function click(t,strength,pitch){
  strength*=((mixEffects??100)/100);if(!strength)return;
  const burst=c.createBufferSource(),amp=c.createGain(),filter=c.createBiquadFilter();
  burst.buffer=noise;filter.type='bandpass';filter.frequency.value=pitch;filter.Q.value=1.5;
  amp.gain.setValueAtTime(strength,t);amp.gain.exponentialRampToValueAtTime(.0001,t+.065);
  burst.connect(filter).connect(amp).connect(pan);
  burst.start(t,.1,.07);
 }
 // Lower-level individual motor notes in the same listener frame. Reuse
 // at most seven channels even across repeated restarts and room changes.
 const field=[];
 function rivalChannel(){
  const source=c.createOscillator(),gain=c.createGain(),stereo=c.createStereoPanner();
  source.type='triangle';gain.gain.value=0;
  source.connect(gain).connect(stereo).connect(master);source.start();
  return {source,gain,stereo};
 }
 return function update(game,running,gas,volume,t=c.currentTime,mix={},opponents=[]){
  const motor=(mix.motorGain??100)/100,road=(mix.roadGain??100)/100;
  wet.gain.setTargetAtTime(.29*(mix.reverb??100)/100,t,.022);
  mixEffects=mix.impacts;
  master.gain.setTargetAtTime(volume,t,.015);
  for(let i=0;i<Math.max(opponents.length,field.length);i++){
   const {source,gain,stereo}=field[i]??=rivalChannel();
   const r=opponents[i]?.rival;
   if(!running||!r||r.finish!=null||r.loose||!r.v){
    gain.gain.setTargetAtTime(0,t,.012);continue;
   }
   const tone=soundState(r.car.id,r.v,0,r.slide,r.track.pose(r.s),game.index,
    game.course.station,game.course.stationX,r.wheelSpeed*r.tyres.ratio,r.car.setup);
   source.frequency.setTargetAtTime(tone.events*tone.base,t,.015);
   gain.gain.setTargetAtTime(.014*motor*tone.level,t,.015);
   stereo.pan.setTargetAtTime(tone.pan*(mix.widthStereo??100)/100,t,.022);
  }
  if(!running){
   bus.gain.setTargetAtTime(0,t,.009);joint=null;wasOut=!!game.out;return;
  }
  const v=game.loose?Math.hypot(game.loose.vx,game.loose.vz):game.v;
  const roll=game.wheelSpeed??v;
  const pose=game.loose?{p:[game.loose.x,game.loose.y,game.loose.z],yaw:game.loose.yaw}:game.track.pose(game.s);
  const {base,tooth,brush,events,brightness,distance,pan:balance,level,hiss,load}=
    soundState(game.car.id,v,game.out?0:gas,game.slide,pose,game.index,game.course.station,game.course.stationX,roll*game.tyres.ratio,game.car.setup);
  if(game.out&&!wasOut)click(t,.26,2150);
  const impacts=game.loose?.hits??0;
  if(impacts>hits)click(t,.45,1150);
  if(game.impacts>contacts)click(t,.42,1620);
  contacts=game.impacts??0;
  hits=impacts;
  wasOut=!!game.out;
  const nextJoint=game.out?null:Math.floor(game.s/1.82);
  if(nextJoint!==null&&joint!==null&&nextJoint!==joint&&v>1&&t-lastClick>.065){
   click(t,.065*level*hiss,2300);lastClick=t;
  }
  joint=nextJoint;
  const f=base*(1+.004*Math.sin(91*t)+.002*Math.sin(159*t));
  // Tooth contact, three commutations per rotor turn and broad chassis
  // resonance. The sliding tyre continues to scrub after loss of power.
  const slip=Math.min(1,Math.abs(game.drift)*6+Math.abs(roll-v)*.5+(game.out?.6:0));
  scrub(1050+90*v,.31*hiss*slip*road,t);
  caseRing(2850+Math.min(2600,1.5*f),.22*hiss*brightness*(.42+.58*load)*motor,t);
  shaft(f,.034*load*motor,t);whine(1.998*f,.03*load*motor,t);
  pair(Math.min(16500,events*f),.047*load*brightness*motor,t);
  gear(tooth*f,.017*load*brightness*motor*Math.min(1,10500/(tooth*f)),t);
  mesh(3.1*f+310,.29*load*brush*motor,t);
  air(1750+v*310,.26*hiss*brush*road,t);
  rail(370+v*80,.27*hiss*road,t);
  damp.frequency.setTargetAtTime(11600/(1+distance*.21),t,.02);
  bus.gain.setTargetAtTime(level,t,.014);
  pan.pan.setTargetAtTime(balance*(mix.widthStereo??100)/100,t,.022);
 };
}
export function motor(){
 let context,update,active=false;
 function unlock(){
  if(!context){
   context=new AudioContext({latencyHint:'interactive'});
   update=audioGraph(context);
  }
  if(context.state==='suspended')context.resume().catch(()=>{});
 }
 for(const event of ['pointerdown','keydown'])window.addEventListener(event,unlock);
 return (game,running,gas,volume,mix,opponents)=>{
  if(running&&!active)unlock();
  if(update&&(running||active))update(game,running,gas,volume,undefined,mix,opponents);
  active=running;
 };
}

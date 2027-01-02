import {audioRoute,raceAudioContext} from './audio-route.js';
import {motorEarHeight,motorRoom} from './motor-room.js';
import {seating} from './mesh-fit.js';
import {panelAt} from './shell-motion.js';
import {pilotStation} from './lanes.js';
import {onTrack} from './race-view.js';
import {bldc,usesFalcon} from './equipment.js';
import {factoryRadius,outerRadius} from './wheel-kit.js';
import {standardModule} from './gearing.js';
import {drives} from './drive.js';
// Motor harmonics, brush/gear noise and wheel contact synthesized locally.
// Broadband level and high frequency gain. Motor and mesh frequencies follow the gearing.
// These are listening presets. The reports contain several cars and narration.
const voices={
 g7:[.62,1.17],es24:[.70,1.05],es32:[.63,.94],junior24:[.93,.77],prod24:[.89,.73],
 prod32:[.8,.69],junior32:[.77,.72],f132:[.82,.83]
};
const motion=speed=>Math.min(1,speed/2.5)**.65;
const carSpeed=r=>r.loose?Math.hypot(r.loose.vx,r.loose.vz):r.v;
export function shaftPitch(id,setup){
 const d=drives[id],tooth=setup?.pinion??d.pinion;
 return d.hzPerMetre*(factoryRadius(id)/outerRadius(id,setup?.clearance))*(setup?setup.spur/tooth/d.ratio:1);
}
export function soundState(id,speed,gas,slide,pose,index,station=2.745,stationX=0,wheelSpeed=speed,setup,mid=3.5){
 const [texture,brightness]=usesFalcon(id,setup?.frame)?[.63,.65]:voices[id];
 const d=drives[id],tooth=setup?.pinion??d.pinion;
 const pitch=shaftPitch(id,setup);
 const {p,yaw}=pose;
 const ear=pilotStation({stationX,station,mid},index);
 const dx=p[0]-ear.x,dz=p[2]-ear.eyeZ;
 const distance=Math.hypot(dx,dz,p[1]-motorEarHeight);
 const radial=speed*(dx*Math.cos(yaw)+dz*Math.sin(yaw))/distance;
 const base=Math.max(24,pitch*wheelSpeed*343/(343+radial));
 const brushless=setup?.drive==='bldc';
 const poles=brushless?(bldc[id].find(u=>u[0]===setup.unit)??bldc[id][0])[3]:0;
 return {position:p,base,shaftHz:pitch*wheelSpeed,tooth,spur:setup?.spur??d.spur,cut:setup?.cut??0,module:setup?.module??standardModule(id),brushless,texture,events:brushless?poles/2:3,brightness,distance,pan:.84*dx/distance,
  level:motion(speed)*2.35/(distance+1.25),
  hiss:Math.min(1,speed/8)*(.65+.4*Math.abs(slide)),load:.22+.78*gas};
}
// Use the voltage command that actually reached the motor, after the
// controller ramp and pickup losses, on both the player's car and rivals.
export function carSound(r,listener,trigger=0){
 const speed=carSpeed(r),roll=r.wheelSpeed??speed;
 const detached=!!(r.out||r.loose);
 const powered=!detached&&speed>0&&roll>0;
 const pose=r.loose?{p:[r.loose.x,r.loose.y,r.loose.z],yaw:Math.atan2(r.loose.vz,r.loose.vx)}:r.track.pose(r.s);
 const tone=soundState(r.car.id,speed,powered?(r.throttle??trigger):0,r.slide,pose,listener.index,
  listener.course.station,listener.course.stationX,roll*r.tyres.ratio,r.car.setup,listener.course.mid);
 // BLDC electrical frequency = pole pairs × shaft revolutions per
 // second. Three pulses per revolution approximate the brushed commutator.
 const electrical=tone.base*tone.events;
 // Match the mechanical drag terms used by the tyre solver. A gear touching
 // the road rasps higher than the chassis. Neither surface scrapes in flight.
 const clearance=Math.max(0,1-r.tyres.clearance/.18);
 const m=r.mechanics;
 return {...tone,speed,electrical,meshHz:tone.base*tone.tooth,
  gearWear:m.motorSeat?Math.min(1,Math.hypot(m.gear,.72*seating(m))):m.gear,bent:r.damage.axle,supportWear:m.support,bearingWear:m.bearing,dry:m.dry,
  contactWear:tone.brushless?0:Math.max(m.collector,m.carbon),
  floor:detached?0:clearance**2,spurRub:detached?0:r.tyres.rub,
  powered,detached,slip:Math.min(1,Math.abs(r.drift)*6+.5*Math.abs(roll-speed)+(detached?.6:0))};
}
export {carSound as rivalSound};

// A car in service or already stopped contributes no energy to the mix.
// Ease into the full-grid attenuation as each opponent starts moving.
export function fieldGain(opponents){
 let weight=0;
 for(const {rival} of opponents){
  if(rival&&onTrack(rival))weight+=motion(carSpeed(rival))**2;
 }
 return 1/Math.sqrt(1+.26*Math.max(0,weight-1));
}
// Listening profiles selected from the 0.27 A/B comparison. Use the
// smoother voice for brushed motors and the textured voice for BLDC.
// Electrical rate still follows the physical drive, regardless of timbre.
export function spectrum(a,rate=44100,whine=65){
 const f=a.base,e=f*a.events,g=f*a.tooth,smooth=!a.brushless;
 const rolloff=(hz,knee)=>Math.min(1,Math.max(0,(Math.min(11000,.45*rate)-hz)/1900))/(1+(hz/knee)**2);
 const load=a.load*a.brightness;
 // Six brush/segment edge passages per revolution, with a weaker third
 // order for unequal brush contact. Gate on shaft speed before Doppler.
 // Reuse the two phase-continuous oscillators, including for opponents.
 const x=Math.min(1,Math.max(0,((a.shaftHz??f)-435)/425));
 const high=smooth?x*x*(3-2*x)*load*a.load*whine/100:0;
 // Approximate spectral levels, not calibrated dB. More gradual overlap
 // softens the mesh note of a tapered pair. Eccentricity and damaged
 // teeth add a neighbouring line one axle revolution below the mesh.
 const wear=(a.gearWear??0)**2,brush=(a.contactWear??0)**2;
 const rough=Math.min(1,wear+.64*(a.bent??0)+.36*(a.supportWear??0)**2);
 const axle=g/a.spur;
 const pitch=Math.sqrt(a.module/.4);
 const gear=load*pitch*rolloff(g,6800);
 const note=gear*(1-.26*Math.min(1,a.cut/16));
 const bearings=.5*(a.bearingWear??0)**2+.32*(a.dry??0)**2;
 return {
  shaft:(smooth?.021:.029)*a.load*rolloff(f,2600),
  rasp:smooth?0:.218*a.texture*(.32+.68*a.load),
  pulse:(smooth?.032:.019)*load*rolloff(e,smooth?4650:3500)+.025*high*rolloff(e,7000),
  harmonic:(smooth?.007:.014)*load*rolloff(2*e,3900)+.052*high*rolloff(2*e,7800),
  casing:(smooth?.243:.19)*load*(1+bearings),
  ring:smooth?(.14+.24*brush)*load*rolloff(e,7000):0,
  resonance:smooth?650+1.25*f:1780+1.6*f,
  mesh:.225*gear*(1+.82*wear+.31*rough),
  toothTone:note*(.012+.022*wear),
  sideband:note*.029*rough,
  sideHz:g-axle
 };
}
// Read the actual starting clock once per frame. A pause freezes the
// count. A slow frame or a late network join must never replay old tones.
export function startSignals(c,master,greenBus=master){
 let previous,last=null,voice,cut=false;
 return (heat,running,level,t)=>{
  const left=heat?.countdown??null;
  const restart=cut&&!heat?.stoppage&&previous===heat;
  const changed=heat!==previous||last!==left||restart;
  const green=left===0&&previous===heat&&(last>0||restart);
  cut=!!heat?.stoppage;
  if(voice&&(changed||!running||!level)){
   voice.gain.cancelScheduledValues(t);
   voice.gain.setTargetAtTime(0,t,.003);
   voice=null;
  }
  previous=heat;last=left;
  if(!changed||!running||!level||(!green&&!(left>=1&&left<=3)))return;
  const tone=c.createOscillator(),amp=c.createGain(),end=t+(green?.36:.12);
  tone.frequency.value=green?1320:660;
  const peak=.16*level;
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(peak,t+.006);
  amp.gain.setValueAtTime(peak,end-.03);
  amp.gain.linearRampToValueAtTime(0,end);
  tone.connect(amp).connect(green?greenBus:master);
  voice=amp;
  tone.onended=()=>{amp.disconnect();if(voice===amp)voice=null};
  tone.start(t);tone.stop(end);
 };
}
export function audioGraph(c,connect,random=Math.random){
 const bus=c.createGain(),pan=c.createStereoPanner(),master=c.createGain();
 bus.gain.value=master.gain.value=0;
 const damp=c.createBiquadFilter();damp.type='lowpass';damp.Q.value=-3;
 damp.frequency.automationRate='k-rate';
 // Only the cars and their reflections share this fader. The starting
 // clock and workshop must remain independent of race announcements.
 const cars=c.createGain(),raceRoute=audioRoute(c,cars,master);
 // Only a spoken green light can soften the corresponding long tone.
 const green=c.createGain();green.connect(master);
 const room=motorRoom(c,cars,random);
 const local=c.createGain(),reflect=room.send(local);
 const localRoute=audioRoute(c,bus,damp);
 damp.connect(local).connect(pan).connect(cars);
 const limiter=c.createDynamicsCompressor();limiter.threshold.value=-12;limiter.ratio.value=5;
 master.connect(limiter).connect(c.destination);
 connect?.(c,limiter,cars.gain,green.gain);
 const noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate),a=noise.getChannelData(0);
 for(let i=0;i<a.length;i++)a[i]=random()*2-1;
 const brush=c.createBufferSource();brush.buffer=noise;brush.loop=true;brush.start();
 const continuous=[brush];
 function voice(kind,q,target=bus,source=brush){
  // Unused textures (e.g. brushes on a BLDC or a chassis clear
  // of the deck) need no live filter. Keep tonal oscillators running
  // even when muted, so changing the mix never resets their phase.
  const band=kind==='bandpass';
  let node,amp,lastHz,lastGain;
  function open(){
   node=band?c.createBiquadFilter():c.createOscillator();
   amp=c.createGain();
   amp.gain.value=0;node.type=kind;
   if(band){
    // One filter coefficient set per render block. Pitch oscillators
    // and moving delays still interpolate at the full audio rate.
    node.frequency.automationRate='k-rate';
    node.Q.value=q;
    source.connect(node);
   }else{node.start();continuous.push(node)}
   node.connect(amp).connect(target);
  }
  if(!band)open();
  return (f,g,t)=>{
   if(!node&&!g)return;
   const hz=Math.min(f,11000,c.sampleRate*.45);
   if(!node){
    open();
    node.frequency.value=hz;
   }else if(lastHz!==hz)node.frequency.setTargetAtTime(hz,t,.014);
   if(lastGain!==g)amp.gain.setTargetAtTime(g,t,.012);
   lastHz=hz;lastGain=g;
  };
 }
 function driveVoices(target,texture,rival=false){
  const rotor=voice('triangle',0,target),pulse=voice('sine',0,target),harmonic=voice('sine',0,target);
  const contacts=voice('bandpass',2.1,target,texture),caseNoise=voice('bandpass',3.3,target,texture);
  const bell=voice('bandpass',10,target,texture);
  const gearNoise=voice('bandpass',4,target,texture);
  const tooth=voice('sine',0,target),side=voice('sine',0,target);
  const scrape=voice('bandpass',1.8,target,texture);
  return (a,gain,gears,road,t,phase,whine)=>{
   const s=spectrum(a,c.sampleRate,whine);
   const flutter=a.brushless?.0042:.0009;
   const f=a.base*(1+flutter*(Math.sin(91*t+phase)+.53*Math.sin(159*t+phase)));
   // The unpowered rear axle can still turn briefly during a slide.
   // Only the shaft and meshing gears follow this mechanical coast.
   const coast=a.detached?Math.min(1,a.shaftHz/90):0;
   const electric=a.powered?gain:0,mechanical=electric+gain*coast;
   const tone=electric*(rival?.34:1),body=electric*(rival?.62:1);
   rotor(f,mechanical*(rival?.34:1)*s.shaft,t);
   pulse(f*a.events,tone*s.pulse,t);
   harmonic(2*f*a.events,tone*s.harmonic,t);
   // Keep the motor texture separate from noise at the tyres.
   contacts(960+2.35*f,body*s.rasp,t);
   caseNoise(s.resonance,body*s.casing,t);
   bell(125+f*a.events,body*s.ring,t);
   const mesh=gears*(a.powered?1:coast)*(rival?.62:1);
   // Both lines share the same shaft fluctuation, without a new phase
   // at a frame boundary or an artificially fixed beat at high RPM.
   gearNoise(a.tooth*f,mesh*s.mesh,t);
   tooth(a.tooth*f,mesh*s.toothTone,t);
   side(s.sideHz*f/a.base,mesh*s.sideband,t);
   scrape(780+Math.min(1900,89*a.speed)+1460*a.spurRub,
    road*(rival?.56:1)*a.hiss*(.29*a.floor+.35*a.spurRub),t);
  };
 }
 const playerDrive=driveVoices(bus,brush);
 const scrub=voice('bandpass',2.4),rail=voice('bandpass',1.65);
 let mixEffects;
 let previousGame,contacts=0,hits=0,wasOut=false,joint=null,lastClick=-1;
 function click(t,strength,pitch,target=local){
  strength*=((mixEffects??100)/100);if(!strength)return;
  const burst=c.createBufferSource(),amp=c.createGain(),filter=c.createBiquadFilter();
  burst.buffer=noise;filter.type='bandpass';filter.frequency.value=pitch;filter.Q.value=1.5;
  amp.gain.setValueAtTime(strength,t);amp.gain.exponentialRampToValueAtTime(.0001,t+.065);
  burst.connect(filter).connect(amp).connect(target);
  burst.start(t,.1,.07);
 }
 // Each competitor gets a motor, a noisy gear mesh and tyre contact at
 // its own stereo position. The room and limiter are shared by all cars.
 const signal=startSignals(c,master,green);
 const field=[];
 function rivalChannel(index){
  const bus=c.createGain(),stereo=c.createStereoPanner(),filter=c.createBiquadFilter();
  filter.type='lowpass';filter.Q.value=-3;bus.gain.value=0;
  filter.frequency.automationRate='k-rate';
  const local=c.createGain(),reflect=room.send(local);
  const route=audioRoute(c,bus,filter);
  filter.connect(local).connect(stereo).connect(cars);
  const texture=c.createBufferSource();
  texture.buffer=noise;texture.loop=true;texture.start(0,(index*.271+.13)%2);
  continuous.push(texture);
  const drive=driveVoices(bus,texture,true);
  const tyre=voice('bandpass',1.45,bus,texture);
  let previous,hit=0,off=0,wall=0;
  return (car,listener,t,mix,level)=>{
   if(!car||!onTrack(car)){
    if(previous){
     previous=null;route(false);
     bus.gain.setTargetAtTime(0,t,.01);
    }
    return;
   }
   if(!route(level>0)){previous=null;return}
   const a=carSound(car,listener);
   reflect(a,t);
   const m=level*(mix.motorGain??100)/100,r=level*(mix.roadGain??100)/100;
   const gears=level*(mix.gearGain??mix.motorGain??100)/100;
   drive(a,m,gears,r,t,index*3.7,mix.brushWhine);
   tyre(460+a.speed*97,.105*r*a.hiss*(1+.9*a.slip),t);
   filter.frequency.setTargetAtTime(7800/(1+.24*a.distance),t,.022);
   bus.gain.setTargetAtTime(a.level,t,.015);
   stereo.pan.setTargetAtTime(a.pan*(mix.widthStereo??100)/100,t,.022);
   const hits=car.loose?.hits??0;
   if(previous===car&&(car.impacts>hit||car.offs>off||hits>wall)){
    const hard=car.impacts>hit||hits>wall;
    click(t,level*(hard?.22:.11)*2.35/(a.distance+1.25),hard?1300:2110,local);
   }
   previous=car;hit=car.impacts;off=car.offs;wall=hits;
  };
 }
 // Dedicated bench channels. Feed noise starts only when sponge meets
 // the abrasive. A slow visual rotation represents a powered spindle.
 let workshop;
 function makeTruer(){
  const motor=voice('triangle',0,master),caseNoise=voice('bandpass',4,master);
  const rasp=voice('bandpass',1.25,master);
  return (pass,motorGain,roadGain,t)=>{
   const speed=pass?.spin??0,n=pass?.touching??0;
   const rpm=speed*(1-.023*n)*(1+.003*Math.sin(29*t));
   motor(52+167*rpm,.032*speed*motorGain,t);
   caseNoise(180+1080*rpm,.19*speed*motorGain,t);
   rasp(1900+1650*rpm,.25*speed*roadGain*Math.sqrt(n/2),t);
  };
 }
 function update(game,running,gas,volume,t=c.currentTime,mix={},opponents=[],heat,pass){
  const motor=(mix.motorGain??100)/100,road=(mix.roadGain??100)/100;
  const audible=raceRoute(running&&volume>0)&&running;
  const localOn=audible&&onTrack(game);
  localRoute(localOn);
  if(pass&&!workshop)workshop=makeTruer();
  if(workshop)workshop(running?null:pass,motor,road,t);
  const width=(mix.widthStereo??100)/100;
  room.update(game,mix,width,t);
  mixEffects=mix.impacts;
  master.gain.setTargetAtTime(volume,t,.015);
  signal(heat,running,volume?(mix.startGain??80)/100:0,t);
  const count=opponents.length,rivals=(mix.rivalGain??70)/100*fieldGain(opponents);
  for(let i=0;i<Math.max(count,field.length);i++){
   const play=field[i]??=rivalChannel(i);
   play(audible&&opponents[i]?.rival,game,t,mix,rivals);
  }
  if(!localOn){
   bus.gain.setTargetAtTime(0,t,.009);joint=null;previousGame=null;return;
  }
  const tone=carSound(game,game,gas);
  reflect(tone,t);
  const {distance,pan:balance,level,hiss,speed:v,slip}=tone;
  const impacts=game.loose?.hits??0;
  if(previousGame===game){
   if(game.out&&!wasOut)click(t,.26,2150);
   if(impacts>hits)click(t,.45,1150);
   if(game.impacts>contacts)click(t,.42,1620);
  }else joint=null;
  previousGame=game;
  contacts=game.impacts??0;
  hits=impacts;
  wasOut=!!game.out;
  const nextJoint=game.out?null:Math.floor(panelAt(game,game.s));
  if(nextJoint!==null&&joint!==null&&nextJoint!==joint&&v>1&&t-lastClick>.065){
   click(t,.065*level*hiss,2300);lastClick=t;
  }
  joint=nextJoint;
  playerDrive(tone,motor,(mix.gearGain??mix.motorGain??100)/100,road,t,0,mix.brushWhine);
  scrub(1050+90*v,.31*hiss*slip*road,t);
  rail(370+v*80,tone.detached?0:.27*hiss*road,t);
  damp.frequency.setTargetAtTime(11600/(1+distance*.21),t,.02);
  bus.gain.setTargetAtTime(level,t,.014);
  pan.pan.setTargetAtTime(balance*width,t,.022);
 }
 // The settings audition owns a short-lived mixer in the same context.
 // Fade first, then stop every loop, including all rival oscillators.
 update.dispose=(t=c.currentTime)=>{
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(0,t,.006);
  signal(null,false,0,t);
  for(const node of continuous)node.stop(t+.06);
  continuous.length=0;
 };
 return update;
}
export function motor(connect){
 let context,update,active=false;
 function unlock(){
  if(!context){
   context=raceAudioContext();
   update=audioGraph(context,connect);
  }
  if(context.state==='suspended')context.resume().catch(()=>{});
  return context;
 }
 for(const event of ['pointerdown','keydown'])window.addEventListener(event,unlock);
 function play(game,running,gas,volume,mix,opponents,heat,pass){
  const audible=running||!!pass;
  if(audible&&!active)unlock();
  if(update&&(audible||active))update(game,running,gas,volume,undefined,mix,opponents,heat,pass);
  active=audible;
 }
 play.unlock=unlock;
 return play;
}

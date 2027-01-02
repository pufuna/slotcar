import {hallScale,roomSide,wallPlane} from './hall-plan.js';
import {pilotStation} from './lanes.js';

export const motorEarHeight=1.02;
const limit=.096; // Fade the last returns on very large custom tracks.

// Mirror the listening station once per wall, in race coordinates. The
// extra distance is the same as for a moving image of the car. Only
// left/right walls reverse the horizontal direction at the listener.
export function motorImages(course,index){
 const {sx,sz}=hallScale(course),side=roomSide(course);
 const {x,eyeZ:z}=pilotStation(course,index),y=motorEarHeight;
 return [
  {x:2*wallPlane.left*sx*side-x,y,z,sign:-1,level:.20},
  {x:2*wallPlane.right*sx*side-x,y,z,sign:-1,level:.20},
  {x,y,z:2*wallPlane.front*sz*side-z,sign:1,level:.20},
  {x,y,z:2*wallPlane.back*sz*side-z,sign:1,level:.20},
  {x,y:2*2.78-y,z,sign:1,level:.15}
 ];
}

// The dry path already has Doppler and distance loss. Delay only the
// excess path, and apply only the remaining loss. Reflection strengths
// are listening estimates. The deck screens the floor under the cars.
export function motorReturn(image,{position,distance}){
 const dx=position[0]-image.x,dy=position[1]-image.y,dz=position[2]-image.z;
 const path=Math.sqrt(dx*dx+dy*dy+dz*dz);
 const delay=Math.max(0,Math.min(limit,(path-distance)/343));
 const fade=Math.min(1,delay/.002,(limit-delay)/.016);
 return {delay,pan:.84*image.sign*dx/(path||1),
  gain:image.level*fade*(distance+1.25)/(path+1.25)};
}

export function motorRoom(c,cars,random){
 const wet=c.createGain(),center=c.createGain();
 center.channelCountMode='explicit';center.channelCount=1;
 wet.gain.value=center.gain.value=0;
 wet.connect(cars);center.connect(cars);
 const damp=c.createBiquadFilter();
 damp.type='lowpass';damp.frequency.value=5600;damp.Q.value=-3;
 damp.connect(wet);damp.connect(center);
 // Keep one diffuse tail for the entire grid. Feed it before the dry
 // panners so a passing car excites both sides of the room equally.
 const room=c.createConvolver(),late=c.createGain();
 const ir=c.createBuffer(2,Math.floor(c.sampleRate*.36),c.sampleRate);
 for(let i=0;i<2;i++){
  const a=ir.getChannelData(i);
  for(let n=Math.floor(c.sampleRate*.011);n<a.length;n++)
   a[n]=(random()*2-1)*Math.exp(-n/(.067*c.sampleRate));
 }
 room.buffer=ir;late.gain.value=.29;
 room.connect(late).connect(damp);

 const early=c.createChannelMerger(2);
 early.connect(damp);
 let course,index,images,enabled;
 function send(source){
  // One stereo sum for the room. Compute constant-power weights at
  // frame rate, leaving the sample-accurate processing to the delays.
  function tap(){
   const line=c.createDelay(limit),left=c.createGain(),right=c.createGain();
   left.gain.value=right.gain.value=0;
   left.gain.automationRate=right.gain.automationRate='k-rate';
   source.connect(line);
   line.connect(left).connect(early,0,0);
   line.connect(right).connect(early,0,1);
   return {line,left,right};
  }
  let taps,seat,last=-1;
  return (tone,t)=>{
   if(!enabled)return;
   if(!taps){
    source.connect(room);
    taps=images.map(tap);
   }
   const reset=seat!==images||t-last>.15;
   seat=images;last=t;
   for(let i=0;i<taps.length;i++){
    const {line,left,right}=taps[i],{delay,gain,pan}=motorReturn(images[i],tone);
    // Start at the correct delay on entry. Sweeping up from zero
    // produces a short pitch dive after a pause or a lane change.
    if(reset)line.delayTime.setValueAtTime(delay,t);
    else line.delayTime.setTargetAtTime(delay,t,.025);
    const angle=(pan+1)*Math.PI/4;
    left.gain.setTargetAtTime(gain*Math.cos(angle),t,.022);
    right.gain.setTargetAtTime(gain*Math.sin(angle),t,.022);
   }
  };
 }
 function update(listener,mix,width,t){
  if(listener&&(course!==listener.course||index!==listener.index)){
   course=listener.course;index=listener.index;
   images=motorImages(course,index);
  }
  const depth=(mix.reverb??100)/100;
  enabled=depth>0;
  wet.gain.setTargetAtTime(depth*width,t,.022);
  center.gain.setTargetAtTime(depth*(1-width),t,.022);
 }
 return {send,update};
}

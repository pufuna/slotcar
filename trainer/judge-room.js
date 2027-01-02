import {hallScale,roomSide,timingDesk,wallPlane} from './hall-plan.js';
import {pilotStation} from './lanes.js';

// Image sources for a seated judge, using the same walls, ceiling and
// timing desk as the hall. Heights are relative to the racing surface.
// The direct voice stays centred and punctual. Only the excess path of
// the room return reaches the delay line, never the starting signal.
export function judgePaths(course,index){
 const scale=hallScale(course),{sx,sz}=scale,side=roomSide(course);
 const desk=timingDesk(scale),seat=pilotStation(course,index);
 const earX=seat.x*side,earZ=seat.eyeZ*side;
 const x=desk.x-.6,y=.49,z=desk.z;
 const distance=(x,y,z)=>Math.hypot(x-earX,y-.79,z-earZ);
 const direct=distance(x,y,z),paths=[];
 // The two second-order images on parallel planes are translations.
 // Each pair of perpendicular walls contributes just one corner image.
 const image=(s,lo,hi,k)=>k===0?s:Math.abs(k)===2?s+k*(hi-lo):2*(k<0?lo:hi)-s;
 for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let d=-2;d<=2;d++){
  const order=Math.abs(a)+Math.abs(b)+Math.abs(d);
  if(!order||order>2)continue;
  const ix=image(x,wallPlane.left*sx,wallPlane.right*sx,a);
  const iy=image(y,-.76,2.78,b);
  const iz=image(z,wallPlane.back*sz,wallPlane.front*sz,d);
  const total=distance(ix,iy,iz),delay=(total-direct)/343;
  if(delay<=0||delay>=.086)continue;
  // Temper close floor reflections and fade distant paths before the
  // next call. The absorption coefficients are listening estimates.
  const pan=side*(ix-earX)/total;
  const gain=(order===1?1:.42)*(b?.64:1)*Math.min(1,delay/.004)*
   Math.min(1,(.086-delay)/.022)*direct/total;
  paths.push({delay,pan,gain});
 }
 return paths;
}

export function judgeImpulse(course,index,rate){
 const paths=judgePaths(course,index);
 const length=Math.ceil(.13*rate);
 const response=[new Float32Array(length),new Float32Array(length)];
 const energy=Math.sqrt(paths.reduce((sum,p)=>sum+p.gain*p.gain,0));
 if(!energy)return response;
 // Scatter each return across a short cluster rather than repeating
 // a word. The same seat gets the same response on every playback.
 let seed=41;
 const noise=()=>2*(seed=seed*16807%2147483647)/2147483647-1;
 for(const {delay,pan,gain} of paths){
  for(const [channel,sign] of [[0,-1],[1,1]]){
   const impulse=response[channel],near=sign*pan;
   const start=(delay-.085*near/343)*rate;
   const level=gain/energy*(1+.28*near);
   // Subsample placement for the two ears. No extra sample of latency
   // is added to the dry path, including on a 96 kHz device.
   const i=Math.floor(start),frac=start-i;
   if(i<0)continue;
   impulse[i]+=level*(1-frac);
   impulse[i+1]+=level*frac;
   const diffuse=level*Math.sqrt(330/rate);
   const end=Math.min(length,i+Math.round(.044*rate));
   for(let j=i+1;j<end;j++){
    impulse[j]+=noise()*diffuse*Math.exp(-(j-i)/(.009*rate));
   }
  }
 }
 return response;
}

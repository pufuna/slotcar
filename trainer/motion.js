import {deckThickness} from './lanes.js';
import {wings} from './aero.js';
import {bearingDrag} from './axial.js';
import {detachedBrake,overrun} from './brake.js';
import {impact} from './damage.js';
import {bodyBox,guideArm,drives} from './drive.js';
// Trigger sensitivity. Midpoint passes a calibrated hardware input unchanged.
export function response(raw,sensitivity=.5){
 const x=Math.min(1,Math.max(0,raw));
 return x+(sensitivity-.5)*1.8*x*(1-x);
}
export function traction(car,v){
 return car.grip+car.aero*v*v;
}
// A driven rear axle can slide while the guide is still seated. Lateral
// load subsides over a short distance at the exit. Drive consumes the
// remaining rear grip, and lifting the trigger lets the tyres hook up.
export function rearSlip(session,drive,dt,gripFactor=1){
 const {slide,turn,car,v,drift}=session;
 const rate=Math.abs(slide)>Math.abs(turn)||turn*slide<0?35:9;
 session.turn+=(slide-turn)*(1-Math.exp(-rate*dt));
 const driveUse=Math.max(0,drive)/(traction(car,v)*gripFactor);
 const target=session.turn*Math.min(.27,.58*driveUse)*Math.min(1,v/3);
 return drift+(target-drift)*(1-Math.exp(-(drive>0?24:35)*dt));
}
export function slipAngle(slide,drift){
 return Math.max(-.42,Math.min(.42,drift+.034*slide+.235*slide**3*Math.abs(slide)));
}
// Full blade travel in metres, shared by the solver and visible pitch.
// This includes the small running allowance below the bevel on the nose.
export const bladeTravel=car=>.0049*drives[car.id].scale*1000;

// The guide stays in the slot while the rear rotates outwards.
export function guided(pose,slide,car,drift=0,track,s,load=0,rise=0){
 const {p,yaw,slope}=pose;
 const arm=guideArm(car.id,car.setup?.frame),theta=yaw+slipAngle(slide,drift);
 const station=s+arm;
 const pivot=track?.groove?track.groove(station):
  [p[0]+arm*Math.cos(yaw),p[1]+arm*slope,p[2]+arm*Math.sin(yaw)];
 let heading=yaw,grade=Math.atan(slope);
 if(track?.groove){
  const a=track.groove(station-.003),b=track.groove(station+.011);
  heading=Math.atan2(b[2]-a[2],b[0]-a[0]);
  grade=Math.atan2(b[1]-a[1],Math.hypot(b[2]-a[2],b[0]-a[0]));
 }
 // Tilt around the axle while the flag climbs the wall of the slot.
 const lift=Math.max(rise,bladeTravel(car)*Math.min(1,load/(car.releaseLimit??.006))**2);
 const pitch=Math.atan(slope)+lift/(arm+.051*car.scale);
 const reach=arm*Math.cos(pitch);
 return {x:pivot[0]-reach*Math.cos(theta),y:pivot[1]+lift-arm*Math.sin(pitch),
  z:pivot[2]-reach*Math.sin(theta),yaw:theta,pitch,heading,grade};
}
export function releaseGuide(session,pose){
 const {v,slide,car,s,track,drift}=session;
 const body=guided(pose,slide,car,drift,track,s);
 const slip=slipAngle(slide,drift);
 // The axle continues tangentially while yaw depends on existing slip.
 return {...body,section:Math.floor(track.roadUV(s)*session.course.road.length),roll:0,
  vx:v*Math.cos(pose.yaw),vz:v*Math.sin(pose.yaw),lift:bladeTravel(car),
  omega:Math.max(-18,Math.min(18,pose.k*v+slip*v*1.35)),hits:0};
}
// A released blade rides over the deck until the marshal reseats it.
export function unseated(b,car){
 const tilt=b.lift/(guideArm(car.id,car.setup?.frame)+.051*car.scale);
 return {...b,y:b.y+.051*car.scale*tilt,pitch:b.pitch+tilt};
}
// Follow the cross sections used to draw the deck, starting at the previous
// section. A global nearest-point search could switch decks at a crossover.
// Projecting back onto the original lane instead is unstable when sliding
// from a tight inside lane to the outside of a hairpin.
function deck(road,b){
 const n=road.length;
 const along=p=>(b.x-p.x)*p.nz-(b.z-p.z)*p.nx;
 let i=b.section;
 for(let j=0;j<n;j++){
  const a=road[i],c=road[(i+1)%n];
  const u=along(a),v=along(c);
  if(u<0){i=(i+n-1)%n;continue}
  if(v>0){i=(i+1)%n;continue}
  b.section=i;
  const t=u===v?0:u/(u-v);
  const x=a.x+t*(c.x-a.x),z=a.z+t*(c.z-a.z);
  const nx=a.nx+t*(c.nx-a.nx),nz=a.nz+t*(c.nz-a.nz);
  const len=Math.hypot(nx,nz);
  const offset=((b.x-x)*nx+(b.z-z)*nz)/len;
  // Measure grade at the car's actual lateral position, not at its slot.
  const before=road[(i+n-2)%n],after=road[(i+3)%n];
  const dx=after.x-before.x+offset*(after.nx-before.nx);
  const dz=after.z-before.z+offset*(after.nz-before.nz);
  const slope=(after.y-before.y)/Math.hypot(dx,dz);
  return {nx:nx/len,nz:nz/len,offset,y:a.y+t*(c.y-a.y),slope};
 }
 throw Error('Detached car outside local track span');
}

// Test the whole pickup path once, when the marshal takes the car.
// The resting shell can be outside the tunnel even when its slot is
// underneath. Keep one smooth arc instead of clipping it at the portal.
function pickupHeight({car,course,loose:b},[x,y,z]){
 const dx=x-b.x,dz=z-b.z,d2=dx*dx+dz*dz;
 const [length,width,shift=0]=bodyBox(car);
 const reach=course.halfDeck+Math.hypot(length+Math.abs(shift),width)+.012;
 const floor=Math.max(y,b.y);
 // Allow for blade tilt, shell movement and the grade across the car.
 const headroom=wings[car.id].max*.001+.015;
 let lift=.082;
 for(const p of course.road){
  const gap=p.y-floor-deckThickness;
  if(gap<=0||gap>=headroom+lift)continue;
  const a=p.x-b.x,c=p.z-b.z;
  const t=d2?Math.max(0,Math.min(1,(a*dx+c*dz)/d2)):0;
  if((a-t*dx)**2+(c-t*dz)**2<=reach*reach)lift=Math.max(.008,gap-headroom);
 }
 return lift;
}
export function coast(session,dt){
 const b=session.loose;
 const speed=Math.hypot(b.vx,b.vz);
 if(!speed){
  // Once settled, keep the exact world pose, including at the barrier.
  // Ease longer recoveries over more of the existing 1.5 s penalty.
  if(!b.rest){
   const target=guided(session.track.pose(session.s),0,session.car,0,session.track,session.s);
   const slot={p:[target.x,target.y,target.z],yaw:target.yaw,slope:Math.tan(target.pitch)};
   const distance=Math.hypot(slot.p[0]-b.x,slot.p[2]-b.z);
   // Smoothstep peaks at 1.5 times the mean speed. Start the return
   // earlier after a long slide so the model travels at most 8 m/s.
   const normal=Math.min(.52,.19+.15*distance);
   const duration=Math.min(session.out,Math.max(normal,1.5*distance/8));
   b.rest={...b,slot,duration,height:pickupHeight(session,slot.p)};
  }
  const rest=b.rest,{p,yaw,slope}=rest.slot;
  if(session.out>=rest.duration)return 0;
  const u=1-session.out/rest.duration,t=u*u*(3-2*u);
  b.x=rest.x+(p[0]-rest.x)*t;b.z=rest.z+(p[2]-rest.z)*t;
  b.y=rest.y+(p[1]-rest.y)*t+rest.height*Math.sin(Math.PI*t);
  b.lift=rest.lift*(1-t);
  b.roll=rest.roll*(1-t);
  b.pitch=rest.pitch+(Math.atan(slope)-rest.pitch)*t;
  b.yaw=rest.yaw+t*Math.atan2(Math.sin(yaw-rest.yaw),Math.cos(yaw-rest.yaw));
  return 0;
 }
 // Outside the slot the guide and chassis drag on the surface.
 // A sliding axle scrubs speed faster broadside than rolling straight.
 const x=Math.cos(b.yaw),z=Math.sin(b.yaw);
 const sideways=Math.abs(b.vz*x-b.vx*z),along=b.vx*x+b.vz*z;
 const longitudinal=Math.abs(along);
 // Guide and pan drag remain during a broadside skid. The absence
 // of brush friction matters most when rolling parallel to the wheels.
 const decel=16+2.6*speed+4.8*sideways+overrun(session.car,longitudinal)+bearingDrag(session.car,longitudinal,session.motorTemp)-.35*longitudinal;
 const loss=Math.max(0,1-decel*dt/Math.max(.001,speed));
 const auto=Math.min(longitudinal*loss/dt,detachedBrake(session,longitudinal));
 const step=Math.sign(along)*auto*dt;
 b.vx=b.vx*loss-step*x;b.vz=b.vz*loss-step*z;
 // Resolve fast grazes in short increments. On the inside of a tight
 // curve the rail normal can turn significantly within one physics tick.
 const steps=Math.max(1,Math.ceil(speed*dt/.01));
 for(let step=0;step<steps;step++)slideStep(session,b,dt/steps);
 b.omega*=Math.exp(-8*dt)*loss;
 return auto;
}
function slideStep(session,b,dt){
 b.x+=b.vx*dt;b.z+=b.vz*dt;b.yaw+=b.omega*dt;
 const {nx,nz,y,offset,slope}=deck(session.course.road,b);
 const angle=b.yaw-Math.atan2(-nx,nz);
 const [length,width,shift=0]=bodyBox(session.car);
 const radius=width*Math.abs(Math.cos(angle))+length*Math.abs(Math.sin(angle));
 const centre=offset+shift*Math.sin(angle);
 const excess=Math.abs(centre)+radius-session.course.rail;
 if(excess>0){
  const side=Math.sign(centre);
  b.x-=side*excess*nx;b.z-=side*excess*nz;
  const normal=b.vx*nx+b.vz*nz;
  if(normal*side>0){
   // A hard barrier strike dissipates much more energy than a graze.
   const speed=Math.hypot(b.vx,b.vz);
   const retain=.76-.36*Math.min(1,Math.abs(normal)/Math.max(speed,.001));
   b.vx=(b.vx-normal*nx)*retain-.08*normal*nx;
   b.vz=(b.vz-normal*nz)*retain-.08*normal*nz;
   // Torque changes sign when the tail, rather than nose, clips a rail.
   const lever=(Math.sign(Math.sin(angle))*length+side*shift)*Math.cos(angle)-
    Math.sign(Math.cos(angle))*Math.sin(angle)*width;
   b.omega=.4*b.omega-side*lever*Math.min(98,Math.abs(normal)*22);
   if(Math.abs(normal)>.7)b.hits++;
   impact(session,Math.abs(normal),side*Math.sin(angle)*length/radius,-side*Math.cos(angle));
  }
 }
 // YXZ orientation: as the car turns across a ramp, part of its incline
 // becomes roll. Limit the angular step when straddling a change of grade.
 const roll=Math.atan(slope*Math.sin(angle));
 const pitch=Math.atan(slope*Math.cos(angle)*Math.cos(roll));
 const limit=10*dt;
 b.y=y;
 b.roll+=Math.max(-limit,Math.min(limit,roll-b.roll));
 b.pitch+=Math.max(-limit,Math.min(limit,pitch-b.pitch));
 return excess>0;
}

// Apply a car-to-car correction on the same road section as the slide.
// Reuse the rail constraint, including on the bridge. Do not integrate time.
export function displace(session,x,z){
 const b=session.loose;
 if(b.rest)delete b.rest;
 b.x+=x;b.z+=z;
 return slideStep(session,b,0);
}

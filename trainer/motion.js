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
// The guide stays in the slot while the rear rotates outwards.
export function guided(pose,slide,car,drift=0){
 const {p,yaw,slope}=pose;
 const slip=slipAngle(slide,drift);
 const arm=.056*car.scale;
 return {x:p[0]+arm*(Math.cos(yaw)-Math.cos(yaw+slip)),y:p[1],
  z:p[2]+arm*(Math.sin(yaw)-Math.sin(yaw+slip)),yaw:yaw+slip,pitch:Math.atan(slope)};
}
export function releaseGuide(session,pose){
 const {v,slide,car,s}=session;
 return {...guided(pose,slide,car,session.drift),distance:s,
  vx:v*Math.cos(pose.yaw),vz:v*Math.sin(pose.yaw),
  omega:Math.max(-18,Math.min(18,pose.k*v+Math.sign(slide)*2)),hits:0};
}
// Integrate the detached car in world space. Project onto the local span
// only, so a car on the bridge cannot snap to the road underneath it.
export function coast(session,dt){
 const b=session.loose;
 if(session.out<.19){
  const u=1-session.out/.19,t=u*u*(3-2*u);
  const {p,yaw,slope}=session.track.pose(session.s);
  const rest=b.rest??={...b};
  b.x=rest.x+(p[0]-rest.x)*t;b.z=rest.z+(p[2]-rest.z)*t;
  b.y=rest.y+(p[1]-rest.y)*t+.012*Math.sin(Math.PI*t);
  b.pitch=rest.pitch+(Math.atan(slope)-rest.pitch)*t;
  b.yaw=rest.yaw+t*Math.atan2(Math.sin(yaw-rest.yaw),Math.cos(yaw-rest.yaw));
  return;
 }
 const speed=Math.hypot(b.vx,b.vz);
 // Outside the slot the guide and chassis drag on the surface.
 // A sliding axle scrubs speed faster broadside than rolling straight.
 const sideways=Math.abs(b.vz*Math.cos(b.yaw)-b.vx*Math.sin(b.yaw));
 const decel=16+2.6*speed+4.8*sideways;
 const loss=Math.max(0,1-decel*dt/Math.max(.001,speed));
 b.vx*=loss;b.vz*=loss;
 b.x+=b.vx*dt;b.z+=b.vz*dt;b.yaw+=b.omega*dt;b.omega*=Math.exp(-8*dt)*loss;
 let frame;
 for(let j=0;j<3;j++){
  frame=session.track.pose(b.distance);
  const {yaw,p}=frame;
  const along=(b.x-p[0])*Math.cos(yaw)+(b.z-p[2])*Math.sin(yaw);
  if(Math.abs(along)<.0001)break;
  b.distance+=Math.max(-.12,Math.min(.12,along));
 }
 const {yaw,p,slope}=frame,nx=-Math.sin(yaw),nz=Math.cos(yaw);
 const offset=(b.x-p[0])*nx+(b.z-p[2])*nz+(session.index-3.5)*.12*session.track.direction;
 const angle=b.yaw-yaw;
 const radius=(.041*Math.abs(Math.cos(angle))+.085*Math.abs(Math.sin(angle)))*session.car.scale;
 const excess=Math.abs(offset)+radius-.53;
 if(excess>0){
  const side=Math.sign(offset);
  b.x-=side*excess*nx;b.z-=side*excess*nz;
  const normal=b.vx*nx+b.vz*nz;
  if(normal*side>0){
   // A hard barrier strike dissipates much more energy than a graze.
   const retain=.76-.36*Math.min(1,Math.abs(normal)/Math.max(speed,.001));
   b.vx=(b.vx-normal*nx)*retain-.08*normal*nx;
   b.vz=(b.vz-normal*nz)*retain-.08*normal*nz;
   b.omega=.32*b.omega+side*Math.min(6,Math.abs(normal)*.95);
   if(Math.abs(normal)>.7)b.hits++;
  }
 }
 b.y=p[1];b.pitch=Math.atan(slope)*Math.cos(angle);
}

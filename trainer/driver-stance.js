import {MathUtils} from 'three';
const {sin,cos,hypot,sqrt,exp,atan2}=Math;
const {clamp,smoothstep}=MathUtils;

// Each pilot keeps the same position of both feet throughout a heat.
// The shoe and the contact patches share the same ankle frame, in metres.
// Local +X is on the viewer's right when facing the row of pilots.
export const ankleHeight=.077;
const stances=Array.from({length:48},(_,id)=>{
 const lead=id%2?1:-1;
 const width=.137+.019*cos(2.17*id+1.6);
 const stride=.079+.032*sin(1.43*id+.71);
 const turn=.167+.047*sin(2.72*id-.41);
 function foot(s){
  const front=s===lead;
  const yaw=s*(turn+(front?-.038:.059));
  return {x:s*width,z:s*lead*stride-.048,yaw};
 }
 return {
  lead,feet:{[-1]:foot(-1),1:foot(1)},flex:.00335+.00081*cos(id*1.72),
  response:1+.084*cos(1.71*id),rest:.34*sin(.73+2.17*id)-.12*lead,
  tilt:.12+.026*sin(id*2.35-.32),travel:.034+.005*sin(id*2.07)
 };
});
export const footing=id=>stances[id];
const sides=[-1,1];

// Exact critically damped step for a stationary target between ticks.
// The filtered turn starts at the shoulders. The hips settle more slowly.
// Never integrate the same clock tick twice, even if the camera changes.
function follow(state,key,speed,goal,rate,dt){
 if(dt===0)return;
 if(dt<0||dt>1){
  state[key]=goal;state[speed]=0;
  return;
 }
 const delta=state[key]-goal,k=state[speed]+rate*delta;
 const decay=exp(-rate*dt);
 state[key]=goal+(delta+k*dt)*decay;
 state[speed]=(state[speed]-rate*k*dt)*decay;
}

export function balance(rig,s,target,cut,dt,breath,length){
 const {id,joints:j,mesh}=rig;
 const {pelvis,torso}=j;
 const profile=footing(id);
 const {lead,rest,response}=profile;
 // The rig faces the negative world Z axis at every station.
 const direction=clamp(atan2(mesh.position.x-target.x,Math.max(.24,mesh.position.z-target.z)),-1,1);
 const racing=!cut&&!s.servicing&&!(s.clock<s.pitTime)&&s.finish==null&&!(s.out>0);
 const pace=racing?smoothstep(s.v??0,.15,4):0;
 follow(rig,'turn','turnSpeed',direction*(.43+.57*pace),8.6*response,dt);
 follow(rig,'load','loadSpeed',rest*(1-.82*pace)+.92*pace*direction,5.3*response,dt);
 follow(rig,'lean','leanSpeed',pace-(s.out>0?.68:0),6.1*response,dt);

 const {turn,load,lean}=rig;
 const x=profile.travel*load;
 // Follow the line between staggered ankles as weight moves across.
 // Compensate for unequal horizontal reaches first. Otherwise a wide
 // stride can make the supporting leg bend more than the unloaded one.
 const right=profile.feet[1],left=profile.feet[-1];
 const stride=(right.z-left.z)*.5;
 const depth=.007+.012*lean+.31*stride*load;
 const z=(right.z+left.z)*.5+depth;
 const yawHip=.078*turn-.083*lead;
 const radius=.084;
 const lateral=right.x-radius*cos(yawHip),longitudinal=stride+radius*sin(yawHip);
 // Equal hip-to-ankle lengths require h * hipRise = dot(offset, span).
 // Add a small pelvic tilt over the loaded leg after that correction.
 const level=(x*lateral+depth*longitudinal)/(radius*(length-.014));
 pelvis.rotation.set(0,yawHip,level+.072*load,'YXZ');
 // Knees soften while watching the car, then extend on a deslot. Use
 // the lower of both height limits, rounded through the support change.
 const pressure=load*load;
 const reach=length-profile.flex-.0026*lean*(1-.66*pressure)+.00046*breath;
 let height;
 for(const side of sides){
  const foot=profile.feet[side];
  const shoe=j['shoe'+side];
  shoe.position.set(foot.x,0,foot.z);
  shoe.rotation.y=foot.yaw;
  const hip=j['leg'+side].position;
  hip.set(side*radius,0,0).applyQuaternion(pelvis.quaternion);
  hip.x+=x;hip.z+=z;
  const limit=ankleHeight+sqrt(reach*reach-(hip.x-foot.x)**2-(hip.z-foot.z)**2)-hip.y;
  height=side<0?limit:.5*(height+limit-hypot(height-limit,.0046));
 }
 pelvis.position.set(x,height,z);
 j['leg-1'].position.y+=height;
 j.leg1.position.y+=height;

 // Counterbalance the hips around the shoulder line. Each post has a
 // half-width of 255 mm including the cuffs, even on a tall driver.
 const yaw=.151*turn-.019*lead;
 const pitch=profile.tilt+.036*lean+.006*breath;
 const roll=(x+sin(yaw)*(.47*sin(pitch)+.005)-.002*load)/(.47*cos(yaw));
 torso.position.copy(pelvis.position);
 torso.rotation.set(pitch,yaw,roll,'YXZ');
 return profile;
}

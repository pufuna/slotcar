import {MathUtils} from 'three';
const {sin,cos,hypot,sqrt,exp,atan2}=Math;
const {clamp,smoothstep}=MathUtils;

// Each pilot keeps the same position of both feet throughout a heat.
// The shoe and the contact patches share the same ankle frame, in metres.
// Local +X is on the viewer's right when facing the row of pilots.
export const ankleHeight=.077;
const stances=Array.from({length:48},(_,id)=>{
 const lead=id%2?1:-1;
 const width=.134+.017*cos(2.17*id+1.6);
 const stride=.062+.023*sin(1.43*id+.71);
 const turn=.167+.047*sin(2.72*id-.41);
 function foot(s){
  const front=s===lead;
  const yaw=s*(turn+(front?-.038:.059));
  return {x:s*width,z:s*lead*stride-.048,yaw,knee:Math.tan(yaw+.042*s)};
 }
 return {
  lead,feet:{[-1]:foot(-1),1:foot(1)},flex:.004+.0013*cos(id*1.72),
  response:1+.084*cos(1.71*id),rest:.34*sin(.73+2.17*id)-.12*lead,
  tilt:.12+.026*sin(id*2.35-.32),travel:.023+.005*sin(id*2.07)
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
 const z=-.036+.012*lead*load+.006*lean;
 // Lift the hip over the supporting shoe, freeing the opposite knee.
 // Respect the smaller of the two maximum hip heights and round the
 // transition so neither leg snaps straight as the load crosses centre.
 pelvis.rotation.set(0,.055*turn-.052*lead,.053*load,'YXZ');
 const reach=length-profile.flex-.0013*lean+.00065*breath;
 let height;
 for(const side of sides){
  const foot=profile.feet[side];
  const shoe=j['shoe'+side];
  shoe.position.set(foot.x,0,foot.z);
  shoe.rotation.y=foot.yaw;
  const hip=j['leg'+side].position;
  hip.set(side*.084,0,0).applyQuaternion(pelvis.quaternion);
  hip.x+=x;hip.z+=z;
  const limit=ankleHeight+sqrt(reach*reach-(hip.x-foot.x)**2-(hip.z-foot.z)**2)-hip.y;
  height=side<0?limit:.5*(height+limit-hypot(height-limit,.003));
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

import {MathUtils} from 'three';
const {sin,cos,hypot,sqrt,exp,atan2}=Math;
const {clamp,smoothstep}=MathUtils;

// Each pilot keeps the same position of both feet throughout a heat.
// The shoe and the contact patches share the same ankle frame, in metres.
// Local +X is on the viewer's right when facing the row of pilots.
export const ankleHeight=.077;
const stances=Array.from({length:48},(_,id)=>{
 const lead=id%2?1:-1;
 const width=.131+.023*cos(2.17*id+1.6);
 const stride=.076+.039*sin(1.43*id+.71);
 const turn=.161+.064*sin(2.72*id-.41);
 function foot(s){
  const front=s===lead;
  const yaw=s*(turn+(front?-.038:.059));
  return {x:s*width,z:s*lead*stride-.048,yaw};
 }
 return {
  lead,feet:{[-1]:foot(-1),1:foot(1)},flex:.0031+.00124*cos(id*1.72),
  response:1+.165*cos(1.71*id),rest:.22*sin(.73+2.17*id)-.10*lead,
  tilt:.105+.032*sin(id*2.35-.32),travel:.039+.007*sin(id*2.07),
  settle:.706+.163*sin(id*1.06),
  reach:.86+.24*cos(id*2.24-.67),brace:.72+.25*cos(id*1.87)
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
 // Take up a little more slack as the car loads up in a corner. Smooth
 // the input separately so a brief change of direction cannot snap the
 // knees straight. No influence on the car, controller or session clock.
 const corner=pace*smoothstep(Math.abs(s.skew??0),.09,.46);
 follow(rig,'brace','braceSpeed',corner*profile.brace,7.2*response,dt);
 follow(rig,'turn','turnSpeed',direction*(.43+.57*pace),8.6*response,dt);
 follow(rig,'bias','biasSpeed',rest*(1-.82*pace)+.92*pace*direction,5.3*response,dt);
 follow(rig,'lean','leanSpeed',pace-(s.out>0?.68:0),6.1*response,dt);

 const {turn,bias,lean,brace}=rig;
 // Settle on one foot, then ease onto the other. The unfiltered motion
 // is a function of race time: changing lenses or redrawing on pause
 // never accumulates a second weight shift. Dwell longer on one side.
 const phase=rig.time*profile.settle+id*2.39;
 const stance=sin(phase+.38*sin(.47*phase));
 const settle=2*smoothstep(stance,-.69,.75)-1;
 const ready=smoothstep(lean,0,1);
 const load=rig.load=bias+(.46-.43*ready)*settle;

 const x=profile.travel*load;
 // Follow the line between staggered ankles as weight moves across.
 // Compensate for unequal horizontal reaches first. Otherwise a wide
 // stride can make the supporting leg bend more than the unloaded one.
 const right=profile.feet[1],left=profile.feet[-1];
 const stride=(right.z-left.z)*.5;
 const depth=.003+.014*lean+.007*brace+.24*stride*load;
 const z=(right.z+left.z)*.5+depth;
 const yawHip=.083*turn-.96*stride;
 const radius=.084;
 const lateral=right.x-radius*cos(yawHip),longitudinal=stride+radius*sin(yawHip);
 // Equal hip-to-ankle lengths require h * hipRise = dot(offset, span).
 // Add a small pelvic tilt over the loaded leg after that correction.
 const level=(x*lateral+depth*longitudinal)/(radius*(length-.014));
 pelvis.rotation.set(0,yawHip,level+.078*load,'YXZ');
 // Knees soften while watching the car, then extend on a deslot. Use
 // the lower of both height limits, rounded through the support change.
 const pressure=load*load;
 const flex=profile.flex+.0032*lean*(1-.66*pressure)+.0027*brace;
 const reach=length-Math.max(.00155,flex-.00075*breath);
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
 const yaw=.16*turn-.019*lead;
 const pitch=profile.tilt+profile.reach*(.049*lean+.018*brace)+.008*breath;
 // The rib cage follows part of the transfer instead of staying pinned
 // over the middle of the post. Shoulders lead, hips catch up.
 // Allow 240 mm from shoulder midpoint to the outer sleeve and
 // leave a small margin between neighbouring 510 mm stations.
 const room=Math.max(.002,.253/mesh.scale.x-.24);
 const across=room*Math.tanh(profile.reach*(.009*turn+.007*load)/room);
 const roll=(x+sin(yaw)*(.47*sin(pitch)+.005)-across)/(.47*cos(yaw));
 torso.position.copy(pelvis.position);
 torso.rotation.set(pitch,yaw,roll,'YXZ');
 return profile;
}

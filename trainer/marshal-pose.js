import {Vector3,Quaternion,Euler,MathUtils} from 'three';
import {bodyBox} from './drive.js';
import {unseated} from './motion.js';
import {upper,lower,thigh,shin,shoulders,statures,floor} from './marshal-model.js';
import {wings} from './aero.js';

const V=Vector3,Q=Quaternion;
const {clamp,smoothstep}=MathUtils;
const up=new V(0,1,0),ridge=new V(),sideways=new V();
const down=new V(0,-1,0),rot=new Euler();
const left=new V(),right=new V(),tip=new V(),hand=new V(),delta=new V(),pole=new V();
const q=new Q(),wristRotation=new Q();
export {floor};
const sides=[-1,1];

export function station(post,i){
 const scale=statures[i];
 const x=post.x+.11*post.nx,z=post.z+.11*post.nz;
 const yaw=Math.atan2(-post.nx,-post.nz);
 return {post,i,x,z,yaw,scale,cs:Math.cos(yaw),sn:Math.sin(yaw)};
}
function local(p,b,out){
 const x=b.x-p.x,z=b.z-p.z;
 return out.set(x*p.cs-z*p.sn,b.y-floor,x*p.sn+z*p.cs).multiplyScalar(1/p.scale);
}
function orient(out,pitch,yaw,roll=0){
 return out.setFromEuler(rot.set(pitch,yaw,roll,'YXZ'));
}

// Intersect two spheres. The pole chooses the forward knee or backward
// elbow, even when the hand turns around the guide. Never stretch a limb.
export function bend(a,b,end,dir,l,r,minimum=-Infinity,arm=0){
 const origin=a.position;
 delta.subVectors(end,origin);
 const dist=delta.length();
 const d=clamp(dist,Math.abs(l-r)+.00001,l+r-.00001);
 delta.divideScalar(dist||1);
 const along=(l*l-r*r+d*d)/(2*d);
 dir.addScaledVector(delta,-dir.dot(delta)).normalize();
 // In a cross-body reach the elbow must stay on the same side of
 // the axis as the arm. A nearest-pole solution alone can reflect it
 // across the torso as the car rotates, even on adjacent ticks.
 if(arm){
  ridge.copy(up).addScaledVector(delta,-delta.y).normalize();
  sideways.crossVectors(ridge,delta).multiplyScalar(Math.sign(arm));
  const amount=smoothstep(Math.abs(arm),.08,.62);
  dir.lerp(sideways.multiplyScalar(.94).addScaledVector(ridge,-.341),amount).normalize();
 }
 const radius=Math.sqrt(Math.max(0,l*l-along*along));
 b.position.copy(origin).addScaledVector(delta,along);
 // Of the possible elbow positions around the shoulder-wrist axis,
 // use the nearest one which still clears the raised outside wall.
 if(b.position.y+radius*dir.y<minimum&&radius>1e-5){
  ridge.copy(up).addScaledVector(delta,-delta.y).normalize();
  sideways.crossVectors(ridge,delta);
  const rise=clamp((minimum-b.position.y)/(radius*ridge.y),-1,1);
  const sign=sideways.dot(dir)<0?-1:1;
  dir.copy(ridge).multiplyScalar(rise).addScaledVector(sideways,sign*Math.sqrt(1-rise*rise));
 }
 b.position.addScaledVector(dir,radius);
 a.quaternion.setFromUnitVectors(down,dir.subVectors(b.position,origin).normalize());
 b.quaternion.setFromUnitVectors(down,dir.subVectors(end,b.position).normalize());
 return dist-d;
}
function palm(p,job,pose){
 const center=local(p,pose,hand);
 center.y+=job.high;
 const angle=job.turn-p.yaw-pose.yaw;
 orient(wristRotation,0,angle);
 return tip.set(0,0,-.049).applyQuaternion(wristRotation).add(center);
}
function stance(target,arm,out,hips){
 const yaw=clamp(Math.atan2(target.x-arm*.18,target.z)*.8,-.78,.78);
 const forward=Math.hypot(target.x,target.z);
 const lean=clamp(.56+.79*(forward-.38)+(1-target.y)*.84,.39,1.26);
 orient(out,lean,yaw,-arm*.065);
 // Shift weight back at the near rail instead of driving the
 // shoulder past the wrist and inverting the elbow.
 const extent=shoulder(arm,out,hips.set(0,0,0),right).z;
 hips.set(.035*arm,.89-.055*lean,Math.max(-.125,Math.min(.045*lean,target.z-extent-.145)));
}
function shoulder(side,body,hips,out){
 return out.set(side*shoulders,.47,-.002).applyQuaternion(body).add(hips);
}
// Decide reachability once the model stops sliding. Test the whole move,
// including rotation and the apex. Avoid grasping through an upper deck.
export function assignment(p,s){
 const rest=s.loose?.rest;
 if(!rest||rest.height<.081||s.out-rest.duration<.26)return null;
 const start=unseated(rest,s.car),[x,y,z]=rest.slot.p;
 const to={x,y,z,yaw:rest.slot.yaw};
 const turn=Math.cos(start.yaw+p.yaw)<0?Math.PI:0;
 const width=bodyBox(s.car)[1]/p.scale;
 const high=Math.max(.077,(wings[s.car.id].max*.001+.029)/p.scale);
 const job={s,rest,to,turn,width,high};
 const yaw=Math.atan2(Math.sin(to.yaw-start.yaw),Math.cos(to.yaw-start.yaw));
 const mid=local(p,start,tip).x;
 let best=Infinity;
 for(const side of [mid<0?-1:1,mid<0?1:-1]){
  let reach=0;
  for(const u of [0,.25,.5,.75,1]){
   const b={x:start.x+(to.x-start.x)*u,z:start.z+(to.z-start.z)*u,
    y:start.y+(to.y-start.y)*u+rest.height*Math.sin(Math.PI*u),yaw:start.yaw+u*yaw};
   const t=palm(p,job,b);
   if(t.z<.18||Math.abs(t.x)>.77){reach=Infinity;break}
   stance(t,side,q,left);
   const dist=t.distanceTo(shoulder(side,q,left,right));
   if(t.z-right.z<.097||dist<.18){reach=Infinity;break}
   reach=Math.max(reach,dist);
  }
  if(reach<best){job.side=side;best=reach}
 }
 if(best>upper+lower-.008)return null;
 job.reach=best;
 job.approach=Math.min(.69,s.out-rest.duration);
 return job;
}

// Target and reaction clock come from the simulation. Dropping or pausing
// a render frame cannot shorten the marshal's response or move a car.
export function animate(j,p,clock,job,pose,signal=0){
 const t=clock+.89*p.i,wave=Math.sin(t*1.83),breathe=Math.sin(t*2.21);
 const pelvis=j.pelvis,spine=j.torso,head=j.head;
 const soon=job?job.end-clock:Infinity;
 const reach=job?smoothstep(job.rest.duration+job.approach-soon,0,job.approach)*
  (1-smoothstep(-soon,.03,.62)):0;
 const close=job?smoothstep(job.rest.duration+.14-soon,0,.14)*(1-smoothstep(-soon,0,.12)):0;
 const follow=job?smoothstep(job.rest.duration+job.approach+.22-soon,0,.43)*
  (1-smoothstep(-soon,.18,.76)):0;
 const lift=job?Math.sin(Math.PI*reach):0;
 const idle=.14+.048*(p.i%3)+.012*breathe-.08*signal;
 const glance=.16*Math.sin(1.35*t)+.20*Math.sin(t*.72+p.i);
 pelvis.position.set(.019*wave,.915+.002*breathe,-.021);
 orient(spine.quaternion,idle,.35*glance,.025*wave);
 if(job){
  palm(p,job,pose);
  stance(tip,job.side,q,left);
  spine.quaternion.slerp(q,reach);
  pelvis.position.lerp(left,reach);
 }
 spine.position.copy(pelvis.position);
 head.position.set(0,.572,.012).applyQuaternion(spine.quaternion).add(pelvis.position);
 const tilt=job?Math.atan2(head.position.y-hand.y,Math.hypot(hand.x-head.position.x,hand.z-head.position.z)):0;
 const turn=job?Math.atan2(hand.x-head.position.x,Math.max(.18,hand.z-head.position.z)):0;
 orient(head.quaternion,.39+.046*wave+.03*(p.i%4)-.34*signal,glance,.025*wave);
 head.quaternion.slerp(orient(q,clamp(tilt-.14,.48,1.36),clamp(turn,-.98,.98)),follow);
 for(const side of sides){
  const leg=j['leg'+side],shoe=j['shoe'+side];
  leg.position.copy(pelvis.position);leg.position.x+=side*.084;
  shoe.position.set(side*(.155+.013*(p.i%3)),0,side*(p.i%2?.075:-.06)-.048);
  shoe.rotation.y=side*.17;
  // The shoe mesh starts at the sole. The tibia ends at the ankle.
  right.copy(shoe.position);right.y=.089;
  bend(leg,j['calf'+side],right,pole.set(.25*side,0,1),thigh,shin);
  const arm=j['arm'+side],fore=j['fore'+side],glove=j['hand'+side];
  shoulder(side,spine.quaternion,pelvis.position,arm.position);
  const active=job?.side===side;
  const brace=(p.post.y-floor)/p.scale+.105;
  // Stand ready just behind the rim. The opposite arm braces the torso
  // while the working hand comes in from above, then opens and clears.
  const rest=p.i%3!==2&&side===(p.i%2?-1:1);
  glove.position.set(side*(rest?.24:.152+.018*wave),rest?.816:.97+.028*side+.009*breathe,rest?.088:.247);
  orient(glove.quaternion,rest?1.17:.63,-side*(rest?.24:.49),side*.19);
  let gap=.039,open=.25;
  const raised=side===1?signal:0;
  if(active){
   glove.position.lerp(hand,reach);
   glove.position.y+=.143*lift+.044*smoothstep(-soon,0,.13)*reach;
   glove.quaternion.slerp(wristRotation,reach);
   gap+=(job.width-gap)*reach;open+=.38*reach-.63*close;
  }else if(raised){
   right.set(.36,1.746,.18);
   glove.position.lerp(right,raised);glove.position.x+=.19*Math.sin(Math.PI*raised);
   glove.quaternion.slerp(orient(q,-1.51,-.4,-.1),raised);
   open+=1.16*raised;
  }else if(reach){
   right.set(side*.229,Math.max(.85,brace),.258);
   glove.position.lerp(right,reach);
   glove.quaternion.slerp(orient(q,.18,-side*.1),reach);
  }
  const fingers=j['fingers'+side],thumb=j['thumb'+side];
  for(const digit of [fingers,thumb]){
   const sign=digit===fingers?1:-1;
   digit.position.set(sign===1?0:-.023*side,-.002,sign*gap).applyQuaternion(glove.quaternion).add(glove.position);
   digit.quaternion.copy(glove.quaternion).multiply(orient(q,-sign*open*(sign===1?1:1-.87*raised),0));
  }
  right.set(0,0,-.049).applyQuaternion(glove.quaternion).add(glove.position);
  const rim=(p.post.y-floor+.085)/p.scale;
  const excess=bend(arm,fore,right,pole.set(side*(.55+.75*reach+.43*raised),-.58+.8*reach,-.94+.62*reach),
   upper,lower,rim-.35*(1-smoothstep(reach,0,.78)),active?side*reach:0);
  // A fast blend between poses can put the wrist just past full
  // extension. Keep the glove attached to the cuff during that blend.
  if(Math.abs(excess)>.000001){
   delta.subVectors(right,fore.position).setLength(-excess);
   for(const part of [fingers,thumb,glove])part.position.add(delta);
  }
 }
 return close;
}

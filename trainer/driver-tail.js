import {MathUtils,Vector3} from 'three';
const {sin,cos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);
const pivot=new Vector3(-.003,.095,-.124);

// The cloth band stays on the skull. The next section turns at the
// elastic and the lower end curves about the centre of the loose hair.
// Only two bones are needed per vertex, including the fine edge strands.
const bend=new Vector3(.003,.045,-.146);
export function weightTail(g,slots){
 const {position,finish,skinWeight,skinIndex}=g.attributes;
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)!==-3||finish.getY(i)!==2)continue;
  const y=position.getY(i);
  if(y<bend.y){
   const w=1-smoothstep(y,-.012,bend.y);
   // The ribbons name their tip joint as they are created. The solid
   // centre of the tail follows the mean of the two outer motions.
   const tip=skinIndex.getY(i)||slots.tailCentre;
   skinIndex.setXY(i,slots.tail,tip);
   skinWeight.setXY(i,1-w,w);
   continue;
  }
  // The inner slope of the band reaches below 86 mm. Keep the
  // adjacent roots attached to the skull even in a fast turn.
  const inside=clamp(position.getZ(i)+.124,0,.012);
  const w=1-smoothstep(y,.054,.086-inside);
  skinIndex.setY(i,slots.tail);
  skinWeight.setXY(i,1-w,w);
 }
}

const offset=new Vector3();
function anchor(joint,parent,point){
 joint.position.copy(point).applyQuaternion(parent.quaternion).add(parent.position);
 joint.position.sub(offset.copy(point).applyQuaternion(joint.quaternion));
}
function curl(joint,tail,angle){
 joint.quaternion.copy(tail.quaternion);
 joint.rotateZ(angle);
 anchor(joint,tail,bend);
}
export function hangTail({head,tail,tailCentre,tailShort,tailLong},motion){
 // Counter some of the head pitch, allowing room for the nape.
 const pitch=clamp(.65*(head.rotation.x-.05),-.12,.17);
 tail.quaternion.copy(head.quaternion);
 tail.rotateX(-pitch);tail.rotateZ(motion?.swing??0);
 anchor(tail,head,pivot);
 const short=motion?.shortBend??0,long=motion?.longBend??0;
 curl(tailCentre,tail,.5*(short+long));
 curl(tailShort,tail,short);
 curl(tailLong,tail,long);
}

// Exact damped response to a linear change in head angle over a tick.
// Each length follows the same input. Cascading one sampled spring into
// the next would make the lag of the tips dependent on the frame rate.
function advance(state,start,yaw,dt,damping,frequency){
 const decay=Math.exp(-damping*dt),c=cos(frequency*dt),s=sin(frequency*dt)/frequency;
 const omega2=frequency**2+damping**2;
 const rate=(yaw-start)/dt,lag=2*damping*rate/omega2;
 const delta=state.yaw-start+lag,v=state.rate-rate;
 state.yaw=yaw-lag+decay*(delta*c+(v+damping*delta)*s);
 state.rate=rate+decay*(v*c-(damping*v+omega2*delta)*s);
}
export function followTail(rig,dt){
 const yaw=rig.yaw;
 if(!rig.tailMotion||dt<0||dt>.5){
  return rig.tailMotion={
   aim:yaw,root:{yaw,rate:0},short:{yaw,rate:0},long:{yaw,rate:0},
   swing:0,shortBend:0,longBend:0
  };
 }
 const m=rig.tailMotion;
 if(dt===0)return m;
 advance(m.root,m.aim,yaw,dt,5.4,9);
 advance(m.short,m.aim,yaw,dt,5.1,7.5);
 advance(m.long,m.aim,yaw,dt,3.98,5.84);
 m.aim=yaw;
 m.swing=.32*Math.tanh((yaw-m.root.yaw)*1.6);
 // Use only the additional lag relative to the parent joint. Limit
 // curvature on rapid reversals to keep the wisps close to the core.
 m.shortBend=.19*Math.tanh((m.root.yaw-m.short.yaw)*2.1);
 m.longBend=.225*Math.tanh((m.root.yaw-m.long.yaw)*1.74);
 return m;
}

// The elastic lies across the sloping ponytail, normal to its centre
// line. Heights are relative to the head joint, distances in mm. The
// three rows on the head disappear into the crown, so there is no
// separate knob between the scalp and the band.
const tiedRows=[
 // height, radius, centre Z, angle towards the scalp
 [-23,1.3,-146,-.15],[-10,7.6,-148,-.08],[7,12.3,-149,.02],
 [26,16.3,-148,.09],[44,18.3,-146,.16],[61,18.9,-143,.24],
 [75,17.4,-138,.41],[85,14.4,-132,.63],[91,12.5,-127.6,.716],
 [95,12,-124,.74],[99,12.6,-120.2,.79],[108.6,13.35,-119,.69],
 [112.9,18,-104.8,.55],[116,23,-91,.51],[125,19,-80,.68]
];

function tailPoint(p,k,a,lift,seed){
 const [y,r,z,angle]=tiedRows[k];
 const fall=Math.max(0,93-y);
 const wave=(1.97*sin(5*a-.025*fall+seed)+1.16*cos(8*a+.036*fall)+.97*cos(3*a+.031*fall))
  *((.72+.28*smoothstep(y,59,86))*(1-.8*smoothstep(y,99,115)));
 const radius=r+lift+wave*smoothstep(r,1,13)*smoothstep(Math.abs(y-95),4,24);
 const depth=cos(a)*radius*(.89+.11*smoothstep(y,64,92));
 const bend=5.1*sin(fall*.038)+1.85*sin(seed+fall*.049)*smoothstep(fall,0,66);
 // The inside clears the nape while the exposed side rounds off
 // between the tight band and the wider attachment to the scalp.
 const round=k===11?smoothstep(-cos(a),-.4,.94):0;
 p.set(-3+bend+sin(a)*radius,y-depth*sin(angle)-3.4*round,z+depth*cos(angle)+4.8*round);
 return .88+.092*wave-.39*hump((y-95)/9)+.054*smoothstep(y,99,112);
}

// In the bun, pull the twist in towards the nape, wrapping a second
// layer around it. Vary both the axis and the thickness along the coil.
const coil=[[-29,11],[-20,21],[-12,29],[-4,33],[5,35],[12,33],
 [17,29],[21,24],[23,19],[22,14],[19,10],[14,7],[9,4]];
function bunPoint(p,k,a,lift,seed){
 const [depth,r]=coil[k];
 const theta=a-.176*k,roll=cos(3*a+.74+seed);
 const wave=(1.22*sin(5*theta+seed)+.38*cos(9*theta)+.73*roll)*smoothstep(r,3,14);
 const h=depth+1.32*roll+.98*sin(a*2+seed);
 const v=(r+wave+lift)*cos(a);
 p.set((r+wave+lift)*sin(a)+.11*h,158+.46*h+.888*v,-108-.888*h+.46*v);
 return (.91+.082*wave)*(1-.69*smoothstep(k,8,12));
}

export function gatheredHair({loft,finish,count,vertex,triangles,reduced},hair,accent,bun,photo,id){
 const seed=id*1.93;
 const p=new Vector3();
 const layer=bun?3:2;
 const place=bun?bunPoint:tailPoint;
 const rows=bun?coil:tiedRows;
 const before=new Vector3(),after=new Vector3(),tangent=[0,0,0];
 // Use the surface's spare per-vertex channels, just as on the
 // fingers. XYZ stores a signed unit tangent. The roughness slot holds
 // the row and a wrapped angle, unpacked BEFORE interpolation. The
 // shader restores the common hair roughness for both materials.
 function fibre(row,angle){
  after.sub(before).normalize();
  for(let i=0;i<3;i++)tangent[i]=128+Math.round(127*after.getComponent(i));
  const phase=Math.atan2(sin(angle),cos(angle));
  finish(row+.5+phase/8,layer,-3,0,tangent);
 }
 // The main volume and the ribbons have the same lay at the tie.
 // On the bun a fibre winds around the rim, then tucks in at the centre.
 const twistRate=bun?.187:0;
 loft(hair,rows.map(([y,r])=>[y,r,r]),bun?26:18,(p,a,k)=>{
  const left=Math.max(0,k-1),right=Math.min(rows.length-1,k+1);
  place(before,left,a+twistRate*(left-k),0,seed);
  place(after,right,a+twistRate*(right-k),0,seed);
  fibre(k,a-twistRate*k);
  return [hair,place(p,k,a,0,seed)];
 });
 // Each ribbon follows one joint along both edges. Choose by actual
 // length, keeping the shortest strands closest to the main motion.
 const total=bun?23:27;
 const length=bun?10:8;
 const prev=new Vector3(),next=new Vector3();
 for(let n=0;n<total;n++){
  const phase=2*PI*n/total+seed;
  const u=sin(n*8.15+seed),v=cos(n*1.517+seed);
  const fine=n%3===0;
  const trim=12.4*u+4*v-1.6;
  const tip=bun?undefined:trim>3?'tailShort':trim< -6?'tailLong':'tailCentre';
  const width=(fine?.009:bun?.068:.125)*(.88+.21*v);
  // Narrow the blades that separate from the bundle at the tips.
  function halfWidth(t,s){
   const taper=bun?1:.21+.79*smoothstep(t,.04,.62);
   return width*(.044+.956*s)*taper;
  }
  function sample(target,k,side){
   const t=k/length,s=sin(PI*t);
   const spread=halfWidth(t,s);
   const twist=bun?twistRate*k+.23*u*s:.35*u*(1-t)+.23*sin(5*t+v);
   const shape=bun?Math.min(1,2.4*s):1-t**3;
   const lift=bun?(.63+.35*u+(fine?.89:0))*s-4.1*(1-shape):
    (1.05+.43*v+(fine?1.23:0))*s+(6.4+5.25*u)*(1-t)**2*(fine?1:.73)-3*t**5;
   const value=place(target,bun?k+1:k,phase+twist+side*spread,lift,seed);
   if(bun){
    target.y+=.67*s*v;target.z-=.89*v*s;
   }else{
    target.y+=trim*(1-t)**3;
    target.x+=4*v*(1-t)**2;
   }
   return value;
  }
  // A short spline filter softens kinks where a free lock crosses
  // a ridge. Filter both edges equally, leaving roots and ends fixed.
  function path(target,k,side){
   const value=sample(target,k,side);
   if(!bun&&k>0&&k<length){
    sample(prev,k-1,side);
    sample(next,k+1,side);
    target.multiplyScalar(.5).addScaledVector(prev,.25).addScaledVector(next,.25);
   }
   return value;
  }
  for(let k=0;k<=length;k++){
   const j=count(),s=sin(PI*k/length);
   const spread=halfWidth(k/length,s);
   for(const side of [-1,1]){
    path(before,Math.max(0,k-1),side);
    path(after,Math.min(length,k+1),side);
    fibre(bun?k+1:k,phase-twistRate+side*spread);
    const value=path(p,k,side);
    vertex(p.x,p.y,p.z,hair,value*(.94+.23*cos(n*2.15)+.085*side),0,tip);
   }
   if(k){
    triangles.push(j-2,j-1,j,j,j-1,j+1);
    if(!photo)reduced.push(j-2,j-1,j,j,j-1,j+1);
   }
  }
 }
 if(!bun){
  // Two overlapping turns of a cloth elastic seated on the narrowest
  // cross section. Preserve the pivot and keep the band on the head.
  finish(.94);
  loft(accent,[[-5.7,12.4],[-5,14.1],[-3,14.7],[-.84,14.08],[0,13.2],
   [.85,14.1],[2.6,14.6],[4.4,14],[5,12.2]].map(([h,r])=>[h,r,r]),16,(p,a,k)=>{
    const d=p.z,h=p.y+.74*cos(3*a+.42*k)+.64*sin(a);
    p.set(p.x-3,95+.739*h-.674*d,-124+.674*h+.739*d);
    return [accent,(.63+.1*cos(4*a+.12*k))*(k===4?.46:1)];
   });
 }
 finish();
}

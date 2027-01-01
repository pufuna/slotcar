import {MathUtils,Vector3} from 'three';
const {sin,cos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);
const pivot=new Vector3(-.003,.095,-.124);

// The cloth band stays on the skull. The next section turns at the
// elastic and the lower end curves about the centre of the loose hair.
// Only two bones are needed per vertex, including the fine edge strands.
const bend=new Vector3(.003,.045,-.146);
// The same falloff applies to the solid hair, the fine guides and
// the extra samples on the curves between them.
export function tailWeight(y,z,slots,tip){
 if(y<bend.y){
  const w=1-smoothstep(y,-.012,bend.y);
  return [slots.tail,tip||slots.tailCentre,1-w,w];
 }
 // The inner slope of the band reaches below 86 mm. Keep the
 // adjacent roots attached to the skull even in a fast turn.
 const inside=clamp(z+.124,0,.012);
 const w=1-smoothstep(y,.054,.086-inside);
 return [slots.head,slots.tail,1-w,w];
}
export function weightTail(g,slots){
 const {position,finish,skinWeight,skinIndex}=g.attributes;
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)!==-3||finish.getY(i)!==2)continue;
  const [a,b,x,y]=tailWeight(position.getY(i),position.getZ(i),slots,skinIndex.getY(i));
  skinIndex.setXY(i,a,b);skinWeight.setXY(i,x,y);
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
// line. Heights are relative to the head joint, distances in mm. Row
// eleven is under the band. Row twelve sets the slope of the roots.
const tiedRows=[
 // height, radius, centre Z, angle towards the scalp
 // The compact body ends inside the outer locks. Reserve the lowest
 // part of the silhouette for the separate lengths of hair.
 [-15.6,1.49,-147.8,-.13],[-5,7.18,-148.8,-.08],[6.3,11.9,-149,.01],
 [19,15.2,-148.8,.06],[31,17.1,-147.6,.105],[43,18.3,-146,.15],
 [55,18.95,-144.3,.21],[65,18.55,-141.9,.285],
 [75,17.4,-138,.41],[85,14.4,-132,.63],[91,12.5,-127.6,.716],
 [95,12,-124,.74],[99,12.6,-120.2,.79]
];

function tailPoint(p,k,a,lift,seed){
 const [y,r,z,angle]=tiedRows[k];
 const fall=Math.max(0,93-y);
 const wave=(1.8*sin(5*a-.018*fall+seed)+.78*cos(7*a+.021*fall)+1.12*cos(3*a+.023*fall))
  *((.64+.36*smoothstep(y,59,86))*(1-.8*smoothstep(y,99,115)));
 const radius=r+lift+wave*smoothstep(r,1,13)*smoothstep(Math.abs(y-95),4,24);
 const depth=cos(a)*radius*(.89+.11*smoothstep(y,64,92));
 const bend=5.1*sin(fall*.038)+1.85*sin(seed+fall*.049)*smoothstep(fall,0,66);
 // The inside clears the nape while the exposed side rounds off
 // between the tight band and the wider attachment to the scalp.
 const bevel=(1-smoothstep(y,-18,8))*(1.71*sin(a+.64*seed)+.73*sin(5*a+seed));
 p.set(-3+bend+sin(a)*radius,y-depth*sin(angle)+bevel,z+depth*cos(angle));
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

// Widen the roots from the hidden centre of the elastic to the nape.
// The last control point follows the outgoing edge of this pilot's scalp.
// Its slope and its vertex normals therefore continue onto the crown.
function binding({positions,finish,vertex,count,triangles,reduced},rim,hair,photo,seed){
 const base=count(),points=positions();
 const start=new Vector3(),knot=new Vector3(),end=new Vector3(),outside=new Vector3();
 const p=new Vector3(),a=new Vector3(),b=new Vector3();
 for(let i=0;i<16;i++){
  const {edge,outer}=rim[i],angle=i*PI/8;
  tailPoint(knot,11,angle,0,seed);
  tailPoint(start,12,angle,0,seed);
  end.fromArray(points,3*edge).multiplyScalar(1000);
  outside.fromArray(points,3*outer).multiplyScalar(1000);
  const span=start.distanceTo(end);
  a.subVectors(start,knot).setLength(.31*span).add(start);
  b.subVectors(end,outside).setLength(.34*span).add(end);
  for(let k=0;k<5;k++){
   const u=(k-1)/4,v=1-u;
   if(!k)p.copy(knot);
   else p.copy(start).multiplyScalar(v**3).addScaledVector(a,3*u*v*v)
    .addScaledVector(b,3*u*u*v).addScaledVector(end,u**3);
   finish(.78,.68,-3);
   vertex(p.x,p.y,p.z,hair,.89+.04*Math.cos(3*angle+seed));
  }
 }
 for(let i=0;i<16;i++){
  const next=(i+1)%16;
  for(let k=0;k<5;k++){
   const x=base+5*i+k,y=base+5*next+k;
   const X=k===4?rim[i].edge:x+1,Y=k===4?rim[next].edge:y+1;
   triangles.push(x,y,X,X,y,Y);
   if(!photo)reduced.push(x,y,X,X,y,Y);
  }
 }
}

export function gatheredHair(tools,hair,accent,bun,photo,id,rim){
 const {loft,finish,count,vertex,triangles,reduced,flyaways}=tools;
 const seed=id*1.93;
 const p=new Vector3();
 const layer=bun?3:2;
 const place=bun?bunPoint:tailPoint;
 const rows=bun?coil:tiedRows.slice(0,12);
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
 loft(hair,rows.map(([y,r])=>[y,r,r]),bun?26:16,(p,a,k)=>{
  const left=Math.max(0,k-1),right=Math.min(rows.length-1,k+1);
  place(before,left,a+twistRate*(left-k),0,seed);
  place(after,right,a+twistRate*(right-k),0,seed);
  fibre(k,a-twistRate*k);
  return [hair,place(p,k,a,0,seed)];
 });
 // Each ribbon follows one joint along both edges. Choose by actual
 // length, keeping the shortest strands closest to the main motion.
 const total=bun?23:27;
 const length=10;
 const prev=new Vector3(),next=new Vector3();
 for(let n=0;n<total;n++){
  const phase=2*PI*n/total+seed;
  const u=sin(n*8.15+seed),v=cos(n*1.517+seed);
  const fine=n%3===0;
  const trim=7.65*u+3.45*v-1.6;
  const tip=bun?undefined:trim>3?'tailShort':trim< -6?'tailLong':'tailCentre';
  const gather=fine?0:.47*smoothstep(-trim,-7,7);
  const width=(fine?(bun?.009:.015):bun?.068:.146)*(.88+.21*v);
  // Narrow the blades that separate from the bundle at the tips.
  function halfWidth(t,s){
   if(bun)return width*(.044+.956*s);
   return width*(.039+.961*smoothstep(t,0,.15))*(1-.96*smoothstep(t,.59,1));
  }
  function sample(target,k,side){
   const t=k/length,s=sin(PI*t);
   const spread=halfWidth(t,s);
   const twist=bun?twistRate*k+.23*u*s:.28*u*(1-t)+.184*sin(4.44*t+v);
   // Keep a few fine flyaways at the edge. The wider locks must
   // turn in before they outgrow the compact centre of the ponytail.
   const fan=fine?5.1+1.35*u+1.22*v:
    2.45+.65*u+.84*v-3.85*smoothstep(k,0,1.1)*(1-smoothstep(k,1,3.8));
   const lift=bun?(.63+.35*u+(fine?.89:0))*s-4.1*(1-Math.min(1,2.4*s)):
    (1.26+.41*v+(fine?.81:0))*s+fan*(1-t)**3-3*t**5;
   const value=place(target,bun?k+1:k,phase+twist+side*spread,lift,seed);
   if(bun){
    target.y+=.67*s*v;target.z-=.89*v*s;
   }else{
    const end=(1-t)**2;
    target.y+=(trim-9.3)*end;
    target.x+=(1.89*v+.94*sin(phase*3))*end;
    target.z+=(1.32*u+.97*cos(phase*2))*end;
    if(fine){
     // Loose hairs relax at different rates as they leave the lock.
     const loose=1-smoothstep(t,.12,.58);
     target.x+=1.46*loose*cos(8.7*t+2.7*phase+u);
     target.z+=1.27*loose*sin(8.7*t+1.9*phase+v);
    }
    // Longer locks lean in towards the axis as they leave
    // the core. Preserve the edge width where the two sides converge.
    const inset=gather*(1-smoothstep(k,0,4.1)),edge=side*4.104*s;
    target.x+=inset*(-8.3-target.x+edge*cos(phase));
    target.z+=inset*(-147.9-target.z-edge*sin(phase));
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
  // Keep the paired guides for skinning, section widths and clearance
  // checks. Draw these fine hairs only once, in the soft edge pass.
  const thread=!bun&&fine;
  if(thread)flyaways.push({first:count(),rows:length+1});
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
   if(k&&!thread){
    triangles.push(j-2,j-1,j,j,j-1,j+1);
    if(!photo)reduced.push(j-2,j-1,j,j,j-1,j+1);
   }
  }
 }
 if(!bun){
  binding(tools,rim,hair,photo,seed);
  // Two overlapping turns of a cloth elastic seated on the narrowest
  // cross section. Preserve the pivot and keep the band on the head.
  finish(.94,0,-.375);
  loft(accent,[[-5.7,12.4],[-5,14.1],[-3,14.7],[-.84,14.08],[0,13.2],
   [.85,14.1],[2.6,14.6],[4.4,14],[5,12.2]].map(([h,r])=>[h,r,r]),20,(p,a,k)=>{
    const d=p.z,h=p.y+.74*cos(3*a+.42*k)+.64*sin(a);
    p.set(p.x-3,95+.739*h-.674*d,-124+.674*h+.739*d);
    return [accent,(.63+.1*cos(4*a+.12*k))*(k===4?.46:1)];
   });
 }
 finish();
}

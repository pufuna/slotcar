import {MathUtils,Vector3} from 'three';
const {sin,cos,PI}=Math;
const {smoothstep,clamp}=MathUtils;
const hump=x=>Math.exp(-x*x);
const pivot=new Vector3(-.003,.095,-.124);

// Keep the band and the hair above it rigid on the head. Only the
// portion below it is affected by the second transform.
export function weightTail(g,slot){
 const {position,finish,skinWeight,skinIndex}=g.attributes;
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)!==-3||finish.getY(i)!==2)continue;
  // The inner slope of the band reaches below 86 mm. Keep the
  // adjacent roots attached to the skull even in a fast turn.
  const inside=clamp(position.getZ(i)+.124,0,.012);
  const w=1-smoothstep(position.getY(i),.054,.086-inside);
  if(w>0){
   skinIndex.setY(i,slot);
   skinWeight.setXY(i,1-w,w);
  }
 }
}

export function hangTail({head,tail},swing=0){
 // Counter some of the head pitch, allowing room for the nape.
 const pitch=clamp(.65*(head.rotation.x-.05),-.12,.17);
 tail.quaternion.copy(head.quaternion);
 tail.rotateX(-pitch);tail.rotateZ(swing);
 tail.position.copy(pivot).applyQuaternion(head.quaternion).add(head.position);
 tail.position.sub(offset.copy(pivot).applyQuaternion(tail.quaternion));
}
const offset=new Vector3();

// The ends lag a turn, overshoot slightly and settle. Integrate the
// damped spring analytically so rendering a paused frame adds no motion.
export function followTail(rig,dt){
 const yaw=rig.yaw;
 if(dt<0||dt>.5||rig.tailYaw===undefined){
  rig.tailAim=rig.tailYaw=yaw;rig.tailRate=0;
 }else if(dt>0){
  const decay=Math.exp(-5.4*dt),c=cos(9*dt),s=sin(9*dt)/9;
  // Linear input over this tick avoids anticipating a fast head turn
  // on a lower frame rate. Subtract the moving particular solution.
  const omega2=81+5.4**2;
  const rate=(yaw-rig.tailAim)/dt,lag=10.8*rate/omega2;
  const delta=rig.tailYaw-rig.tailAim+lag,v=rig.tailRate-rate;
  rig.tailYaw=yaw-lag+decay*(delta*c+(v+5.4*delta)*s);
  rig.tailRate=rate+decay*(v*c-(5.4*v+omega2*delta)*s);
  rig.tailAim=yaw;
 }
 return .32*Math.tanh((yaw-rig.tailYaw)*1.6);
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
 [95,12,-124,.74],[99,12.6,-120.2,.79],[109.5,13.35,-118.5,.71],
 [117,18,-108,.67],[119,22,-94,.62],[125,19,-80,.68]
];

function tailPoint(p,k,a,lift,seed){
 const [y,r,z,angle]=tiedRows[k];
 const fall=Math.max(0,93-y);
 const wave=1.97*sin(5*a-.025*fall+seed)+1.16*cos(8*a+.036*fall)+.97*cos(3*a+.031*fall);
 const radius=r+lift+wave*smoothstep(r,1,13)*smoothstep(Math.abs(y-95),4,24);
 const depth=cos(a)*radius*(.89+.11*smoothstep(y,64,92));
 const bend=6.2*sin(fall*.041)+2.21*sin(seed+fall*.053)*smoothstep(fall,0,66);
 p.set(-3+bend+sin(a)*radius,y-depth*sin(angle),z+depth*cos(angle));
 return .88+.092*wave-.39*hump((y-95)/9);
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
 finish(.72,layer,-3);
 loft(hair,(bun?coil:tiedRows).map(([y,r])=>[y,r,r]),bun?26:18,
   (p,a,k)=>[hair,place(p,k,a,0,seed)]);
 // Broad locks model the body of the knot. Narrow wisps share its
 // movement, splay out from the bundle and end at different lengths.
 const total=bun?23:27;
 const length=bun?10:8;
 for(let n=0;n<total;n++){
  const phase=2*PI*n/total+seed;
  const u=sin(n*8.15+seed),v=cos(n*1.517+seed);
  const fine=n%3===0;
  for(let k=0;k<=length;k++){
   const t=k/length,j=count(),s=sin(PI*t);
   const spread=(fine?.009:bun?.068:.14)*(.88+.21*v)*(.044+.956*s);
   const twist=bun?1.87*t+.23*u*s:.43*u*(1-t)+.3*sin(6*t+v);
   const shape=bun?Math.min(1,2.4*s):1-t**3;
   const lift=bun?(1.08+.47*u+(fine?.98:0))*s-4.1*(1-shape):
    (.73+.59*v+(fine?2.26:0))*s+(6.6+5.9*u)*(1-t)**2-3*t**5;
   for(const side of [-1,1]){
    const a=phase+twist+side*spread;
    const value=place(p,bun?k+1:k,a,lift,seed);
    if(bun){
     p.y+=.67*s*v;p.z-=.89*v*s;
    }else{
     p.y+=(12.4*u+4*v-1.6)*(1-t)**3;
     p.x+=4*v*(1-t)**2;
    }
    vertex(p.x,p.y,p.z,hair,value*(.94+.23*cos(n*2.15)+.085*side));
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

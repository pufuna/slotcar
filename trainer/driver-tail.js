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
  const w=1-smoothstep(position.getY(i),.054,.086);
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

// The same section centres are used by the comb field. The elastic is
// a pair of fabric turns slipped around the narrowest part of the tail.
export function gatheredHair({loft,finish,count,vertex,triangles,reduced},hair,accent,bun,photo){
 if(bun){
  // Turn the axis back and up. The last rows curl into the knot instead
  // of meeting in a single point on the outside of an oval.
  const roll=[[-27,8],[-22,19],[-14,29],[-6,35],[0,38],[10,37],[17,34],
    [23,29],[27,23],[28,18],[26,13],[22,9],[17,6],[12,3]];
  finish(.68,3,-3);
  loft(hair,roll.map(([y,r])=>[y,r,r]),26,(p,a,k)=>{
   const [h,r]=roll[k],angle=a-.147*k;
   const wave=(1.61*sin(6*angle)+1.28*cos(9*angle)+1.07*cos(3*a))*smoothstep(r,3,14);
   const v=(r+wave)*cos(a);
   p.set((r+wave)*sin(a)+.11*h,166+.46*h+.888*v,-111-.888*h+.46*v);
   return [hair,(.89+.065*wave)*(1-.69*smoothstep(k,9,13))];
  });
  finish();return;
 }
 const rows=[[-30,3],[-23,9],[-6,13],[16,18],[42,23],[61,25],[76,23],[86,18],
  [90,15],[96,14],[101,15],[109,21],[121,25],[133,23],[142,17],[147,10],[149,3]];
 function tail(p,a,y,r){
  const high=Math.max(0,y-100),h=Math.max(0,93-y);
  const x=7*sin(h*.041)-3;
  const z=-124-.16*h+.48*high;
  const wave=1.84*sin(a*5-.033*y)+1.07*cos(a*8+.024*y)+.92*sin(3*a+.027*y);
  const extent=r+wave*smoothstep(r,3,15)*smoothstep(Math.abs(y-95),4,25);
  p.set(x+sin(a)*extent,y,z+cos(a)*extent*(high>1?1.24:.92));
  return .88+.075*wave-.31*hump((y-95)/11);
 }
 finish(.7,2,-3);
 loft(hair,rows.map(([y,r])=>[y,r,r]),18,(p,a,k)=>[hair,tail(p,a,...rows[k])]);
 // Loose ends stop at different heights below the central bundle.
 // Start each strip inside the bunch at the tie and curl it outwards.
 const p=new Vector3();
 for(let n=0;n<18;n++){
  const phase=2*PI*n/18,u=sin(n*8.15);
  for(let k=0;k<8;k++){
   const t=k/7,[y,r]=rows[k],j=count();
   const spread=(.21+.08*u)*(.19+.84*sin(t*PI));
   const lift=(1.7+.7*u)*sin(PI*t)+(.55+.55*u)*(1-t)*6-4*t**5;
   for(const s of [-1,1]){
    const a=phase+.37*sin(5*t+u)+s*spread;
    const value=tail(p,a,y,r+lift);
    p.y+=(3+11*u)*(1-t)**3;
    vertex(p.x,p.y,p.z,hair,value*(1+.15*cos(n*2.15)));
   }
   if(k){
    triangles.push(j-2,j-1,j,j,j-1,j+1);
    if(!photo)reduced.push(j-2,j-1,j,j,j-1,j+1);
   }
  }
 }
 finish(.92);
 loft(accent,[[88,16],[89,19],[91,20],[94,20],[95,19],[96,20],[99,20],[101,19],[102,16]]
  .map(([y,r])=>[y,r,r,-124,-3,y===95?.47:1]),14,(p,a)=>{
   p.y+=1.3*sin(a)+.46*cos(4*a);
  });
 finish();
}

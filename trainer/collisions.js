import {impact} from './damage.js';
import {bodyBox} from './drive.js';
import {guided,displace} from './motion.js';

// Same-class heats. Both loose and guided cars have a footprint in the
// local deck plane. A marshal lifting a car, or a car in service, is clear.
function envelope(s){
 if(s.clock+1e-8<s.pitTime||s.finish!=null||s.loose?.rest&&s.out<s.loose.rest.duration)return null;
 const pose=s.loose?null:s.track.pose(s.s);
 const b=s.loose||guided(pose,s.slide,s.car,s.drift,s.track,s.s,s.overload,s.guideRise);
 const c=Math.cos(b.yaw),d=Math.sin(b.yaw);
 const vx=s.loose?.vx??s.v*Math.cos(pose.yaw),vz=s.loose?.vz??s.v*Math.sin(pose.yaw);
 const [l,w,shift=0]=bodyBox(s.car);
 return {s,x:b.x+c*shift,y:b.y,z:b.z+d*shift,c,d,vx,vz,l,w,shift,radius:Math.sqrt(l*l+w*w)};
}
function extent(a,x,z){
 return a.l*Math.abs(a.c*x+a.d*z)+a.w*Math.abs(a.c*z-a.d*x);
}
function start(a){
 const {s}=a,p=s.previous;
 if(p.s===undefined||!!p.loose!==!!s.loose)return a;
 if(p.loose&&Math.abs(Math.sin(p.loose.yaw-s.loose.yaw))>.16)return a;
 const b=p.loose||guided(s.track.pose(p.s),p.slide,s.car,p.drift,s.track,p.s,p.overload,p.guideRise);
 // Do not sweep a reset, lane change or marshal placement.
 const from=a.shift?{x:b.x+a.shift*Math.cos(b.yaw),z:b.z+a.shift*Math.sin(b.yaw)}:b;
 return (from.x-a.x)**2+(from.z-a.z)**2>.025?a:from;
}
// Intersect all four separating-axis time intervals. Retain the first
// contact normal, even if a fast nose has passed the edge by the next tick.
function contact(a,b,sweep){
 const x=b.x-a.x,z=b.z-a.z;
 // Derive the early rejection distance from both shell diagonals.
 const span=a.radius+b.radius+(sweep?.32:0);
 if(Math.abs(a.y-b.y)>.03||x*x+z*z>span*span)return;
 const prevA=sweep?(a.start??=start(a)):a,prevB=sweep?(b.start??=start(b)):b;
 let entry=0,exit=1,depth=Infinity,nx,nz,ex,ez;
 for(const [u,v] of [[a.c,a.d],[-a.d,a.c],[b.c,b.d],[-b.d,b.c]]){
  const reach=extent(a,u,v)+extent(b,u,v);
  const p=x*u+z*v,h=reach-Math.abs(p);
  if(h<depth){depth=h;nx=p<0?-u:u;nz=p<0?-v:v}
  const before=(prevB.x-prevA.x)*u+(prevB.z-prevA.z)*v;
  if(before>reach||before< -reach){
   if(before*p>0&&h<=0)return;
   const sign=Math.sign(before);
   const t=(before-sign*reach)/(before-p);
   if(t>entry){entry=t;ex=u*sign;ez=v*sign}
  }
  if(h<0)exit=Math.min(exit,(Math.sign(p)*reach-before)/(p-before));
  if(entry>=exit)return;
 }
 if(entry>0){
  nx=ex;nz=ez;
  depth=extent(a,nx,nz)+extent(b,nx,nz)-x*nx-z*nz;
 }else if(depth<=0)return;
 return {nx,nz,depth,entry};
}
// A guide cannot drive through an obstacle resting across the slot.
// The outer wing can graze an offset car without losing the guide.
function blocked(a,b,nx,nz){
 if(a.s.loose||!b.s.loose)return false;
 const {track,s}=a.s;
 const {p,yaw}=track.pose(s),c=Math.cos(yaw),d=Math.sin(yaw);
 const x=b.x-p[0],z=b.z-p[2];
 if(x*c+z*d<=0)return false;
 // The guide follows the groove around the bend, not the tangent at
 // the car centre. An angled shell may have a nearly lateral contact
 // normal even though its centre covers the slot. For a side swipe,
 // require the groove to enter the body well inside its outer edge.
 const margin=c*nx+d*nz>.45?0:Math.min(a.w,b.w)*.35;
 const distance=Math.hypot(x,z),radius=Math.hypot(b.l,b.w);
 const end=distance+radius;
 for(let at=Math.max(.005,distance-radius);at<=end;at+=.008){
  const [u,h,v]=track.groove(s+at);
  const dx=b.x-u,dz=b.z-v;
  if(Math.abs(h-b.y)<=.03&&Math.abs(dx*b.c+dz*b.d)<=b.l-margin&&
     Math.abs(dz*b.c-dx*b.d)<=b.w-margin)return true;
 }
 return false;
}
function strike(a,nx,nz,j,rx,rz,block){
 const {s,c,d}=a;
 const along=c*nx+d*nz,side=c*nz-d*nx;
 const load=Math.min(1,Math.abs(s.slide));
 const severity=j*(.61+.56*Math.abs(side))+.6*load;
 s.impacts++;
 impact(s,j,(rx*c+rz*d)/a.l,side);
 if(!s.loose&&(block||severity>2.65*Math.sqrt(s.car.grip/80)))s.deslot();
 if(s.loose){
  const b=s.loose;
  if(b.rest)delete b.rest;
  s.out=Math.max(s.out,.85);
  b.vx+=j*nx;b.vz+=j*nz;
  const torque=(rx*nz-rz*nx)*j;
  b.omega=Math.max(-18,Math.min(18,b.omega+.65*torque/(a.l*a.l+a.w*a.w)));
 }else{
  s.v=Math.max(0,s.v+j*along-.16*j*Math.abs(side));
  s.drift=Math.max(-.32,Math.min(.32,s.drift-.071*side*j));
 }
}
// Separate the shells on every solver pass. Seated guides have zero
// lateral mobility. Nudge the loose shell clear instead of moving a slot.
function separate(a,b,nx,nz,h){
 const wa=a.s.loose?1/(a.s.car.weight??1):0,wb=b.s.loose?1/(b.s.car.weight??1):0;
 if(!wa&&!wb){
  // When both guides are seated it is the tail that moves. Rotate each
  // tail about its own flag, never translate the car onto another lane.
  const turn=Math.min(.09,(h+.00008)/(a.l+b.l));
  a.s.drift=Math.max(-.32,Math.min(.32,a.s.drift+turn*(a.c*nz-a.d*nx)));
  b.s.drift=Math.max(-.32,Math.min(.32,b.s.drift-turn*(b.c*nz-b.d*nx)));
  return;
 }
 const step=(h+.00008)/(wa+wb);
 const railA=wa&&displace(a.s,-nx*wa*step,-nz*wa*step);
 const railB=wb&&displace(b.s,nx*wb*step,nz*wb*step);
 return railA||railB;
}
// Marshal incident reports refer to positions in the original grid. Keep
// those IDs even when two simultaneous hits are settled in lane order.
function gridPairs(cars,ordered){
 const indices=cars.map((_,i)=>i),pairs=[];
 if(ordered)indices.sort((i,k)=>cars[i].index-cars[k].index);
 for(let m=0;m<indices.length;m++)for(let n=m+1;n<indices.length;n++){
  const i=indices[m],k=indices[n];
  pairs.push({i,k,id:8*Math.min(i,k)+Math.max(i,k)});
 }
 return pairs;
}
export class Contacts{
 constructor(){this.touching=new Set();this.orderedHits=true;this.grid=[]}
 // A submillimetre solver gap is still the same bump. A loose pair
 // can rebound and settle together without a second damage charge.
 release(a,b,id){
  const close=a&&b&&Math.abs(a.y-b.y)<.03&&
   [[a.c,a.d],[-a.d,a.c],[b.c,b.d],[-b.d,b.c]].every(([x,z])=>
    Math.abs((b.x-a.x)*x+(b.z-a.z)*z)<extent(a,x,z)+extent(b,x,z)+.002);
  if(!close&&!(a?.s.loose&&b?.s.loose&&a.s.out>1.3&&b.s.out>1.3))this.touching.delete(id);
 }
 // A fast nose can cross two edges in one tick. Resolve the nearer
 // edge first, then recheck any predicted hit involving a moved car.
 arrivals(bodies){
  const hits=[];
  for(const pair of this.pairs){
   const {i,k,id}=pair,a=bodies[i],b=bodies[k],ongoing=this.touching.has(id);
   const hit=a&&b&&contact(a,b,!ongoing);
   if(hit)hits.push({...pair,a,b,hit});
   else if(ongoing)this.release(a,b,id);
  }
  if(hits.length>1)hits.sort((x,y)=>x.hit.entry-y.hit.entry);
  return hits;
 }
 resolve(cars){
  const ordered=this.orderedHits&&cars.length>2;
  if(this.ordered!==ordered||this.grid.length!==cars.length||cars.some((s,i)=>s.index!==this.grid[i])){
   this.grid=cars.map(s=>s.index);
   this.ordered=ordered;
   this.pairs=gridPairs(cars,ordered);
  }
  const bodies=cars.map(envelope);
  // More than one pass is needed only for a pile-up, or when a rail
  // stops one car from accepting its full displacement.
  for(let pass=0;pass<8;pass++){
   let moved=false;
   const predicted=ordered&&!pass;
   for(const pair of predicted?this.arrivals(bodies):this.pairs){
    const {i,k,id}=pair,a=bodies[i],b=bodies[k];
    const ongoing=this.touching.has(id);
    const unchanged=predicted&&pair.a===a&&pair.b===b;
    const hit=unchanged?pair.hit:a&&b&&contact(a,b,!pass&&!ongoing);
    if(!hit){
     if(!pass&&ongoing)this.release(a,b,id);
     continue;
    }
    const {nx,nz,depth}=hit;
    const closing=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
    const stopA=blocked(a,b,nx,nz),stopB=blocked(b,a,-nx,-nz);
    if(!ongoing&&(closing>.12||closing>0&&(stopA||stopB))){
     this.touching.add(id);
     const ma=a.s.car.weight??1,mb=b.s.car.weight??1;
     const impulse=1.12*closing/(ma+mb),x=(b.x-a.x)/2,z=(b.z-a.z)/2;
     strike(a,-nx,-nz,impulse*mb,x,z,stopA);
     strike(b,nx,nz,impulse*ma,-x,-z,stopB);
    }
    // If a soft touch develops into a trapped guide after the obstacle
    // turns or hits a rail, release it without booking a second impact.
    if(ongoing&&closing>0){
     if(stopA)a.s.deslot();
     if(stopB)b.s.deslot();
    }
    const constrained=separate(a,b,nx,nz,depth);
    bodies[i]=envelope(a.s);bodies[k]=envelope(b.s);moved=true;
    // A loose shell can rotate into the rail while being pushed. If
    // the rail rejected the correction and the bodies still intersect,
    // a seated guide has no lateral escape. Release it and let the next
    // pass move both cars. Do not book a second impact for this jam.
    if(constrained&&pass<7&&!!a.s.loose!==!!b.s.loose){
     const x=bodies[i],y=bodies[k];
     if(x&&y&&contact(x,y,false)?.depth>.00025){
      const stuck=a.s.loose?k:i;
      const s=bodies[stuck].s;
      s.deslot();bodies[stuck]=envelope(s);
      this.touching.add(id);
     }
    }
   }
   if(!moved)return;
  }
 }
}

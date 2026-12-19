import {impact} from './damage.js';
import {footprint} from './drive.js';
import {guided} from './motion.js';

// Same-class heats. The chassis envelope is a rectangle in the local deck
// plane. Only cars on the same level can exchange impulses.
function envelope(s){
 if(s.clock+1e-8<s.pitTime||s.finish!=null||s.loose?.rest&&s.out<s.loose.rest.duration)return null;
 const pose=s.loose?null:s.track.pose(s.s);
 const b=s.loose||guided(pose,s.slide,s.car,s.drift,s.track,s.s,s.overload);
 const c=Math.cos(b.yaw),d=Math.sin(b.yaw);
 const vx=s.loose?.vx??s.v*Math.cos(pose.yaw),vz=s.loose?.vz??s.v*Math.sin(pose.yaw);
 const [l,w]=footprint[s.car.id];
 return {s,x:b.x,y:b.y,z:b.z,c,d,vx,vz,l,w};
}
function extent(a,x,z){
 return a.l*Math.abs(a.c*x+a.d*z)+a.w*Math.abs(a.c*z-a.d*x);
}
function strike(a,nx,nz,j,rx,rz){
 const {s,c,d}=a;
 const along=c*nx+d*nz,side=c*nz-d*nx;
 // Normal velocity change in m/s. A broadside hit can pull the guide free
 // with less energy than a bump along the slot, especially under load.
 const load=Math.min(1,Math.abs(s.slide));
 const severity=j*(.61+.56*Math.abs(side))+.6*load;
 s.impacts++;
 impact(s,j,(rx*c+rz*d)/a.l);
 if(!s.loose&&severity>2.65*Math.sqrt(s.car.grip/80))s.deslot();
 if(s.loose){
  const b=s.loose;
  // A late second impact must leave time for sliding and a smooth pickup.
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
export class Contacts{
 constructor(){this.touching=new Set()}
 resolve(cars){
  const bodies=cars.map(envelope);
  for(let i=0;i<bodies.length;i++)for(let k=i+1;k<bodies.length;k++){
   const a=bodies[i],b=bodies[k],id=8*i+k;
   if(!a||!b||Math.abs(a.y-b.y)>.03){this.touching.delete(id);continue}
   const x=b.x-a.x,z=b.z-a.z;
   if(x*x+z*z>.04){this.touching.delete(id);continue}
   // Separating axes of the two bodies. Use the least overlap as the
   // collision normal and the centre of the contact patch for yaw.
   let depth=Infinity,nx,nz;
   for(const [u,v] of [[a.c,a.d],[-a.d,a.c],[b.c,b.d],[-b.d,b.c]]){
    const p=x*u+z*v,h=extent(a,u,v)+extent(b,u,v)-Math.abs(p);
    if(h<depth){depth=h;nx=p<0?-u:u;nz=p<0?-v:v}
   }
   if(depth<=0){this.touching.delete(id);continue}
   if(this.touching.has(id))continue;
   const closing=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
   if(closing<.12)continue;
   this.touching.add(id);
   // Restitution 0.12. Ballast and chassis affect the impulse split.
   const ma=a.s.car.weight??1,mb=b.s.car.weight??1;
   const impulse=1.12*closing/(ma+mb);
   strike(a,-nx,-nz,impulse*mb,x/2,z/2);
   strike(b,nx,nz,impulse*ma,-x/2,-z/2);
   // A third car must see the velocities after the first impact.
   bodies[i]=envelope(a.s);bodies[k]=envelope(b.s);
  }
 }
}

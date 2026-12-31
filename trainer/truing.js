import {cuts} from './wheel-kit.js';
import {tunedProfile} from './setup.js';
import {refitPlan,refitPractice} from './refit.js';

// The stop is calibrated in radius. Retain the game's 0.1 mm diameter
// increments, including the largest cut that just kisses the smaller tyre.
export function stopsFor(t){
 const base=t.freshRadius-t.initial;
 return cuts.filter(c=>c<t.initial&&c<=t.clearance+1e-9)
  .sort((a,b)=>a-b).map(clearance=>{
   const radius=base+clearance;
   const gap=t.gearRadius==null?null:radius-t.gearRadius;
   return {clearance,radius,gap,safe:gap===null||gap>1e-9};
  });
}

export class TruingPass{
 constructor(t){
  this.source=t;
  this.original=[t.freshRadius-t.leftLoss,t.freshRadius-t.rightLoss];
  this.stops=stopsFor(t);
  this.park=Math.max(...this.original)+3;
  this.reset();
 }
 get target(){return this.stops[this.index]}
 get locked(){return this.power||this.spin>0||this.travel>0||this.finished||this.radii.some((r,i)=>r<this.original[i])}
 get ready(){return this.finished&&this.spin===0&&this.travel===0}
 get position(){return this.park-this.travel}
 get touching(){
  if(!this.power||this.spin<1||this.travel>this.feed*this.stroke)return 0;
  let count=0;
  for(const r of this.radii)if(r>=this.position-1e-8)count++;
  return count;
 }
 get stroke(){return this.target?this.park-this.target.radius:0}
 reset(index=this.stops.length-1){
  this.index=index;
  this.power=this.finished=false;
  this.turns=this.travel=this.feed=this.spin=0;
  this.radii=this.original.slice();
 }
 select(index){
  if(this.locked||!this.stops[index])return;
  this.index=index;
 }
 motor(on){
  if(!this.target?.safe||this.finished)return;
  this.power=on;
  if(!on)this.feed=0;
 }
 request(fraction){
  if(this.power)this.feed=Math.max(0,Math.min(1,fraction));
 }
 // Pause immediately on focus loss. A partial cut stays on the copy.
 pause(){
  this.motor(false);
  this.travel=this.spin=0;
 }
 advance(seconds){
  // Slow demonstration speed. Short substeps keep a slow renderer from
  // skipping first contact or removing material from a stationary wheel.
  while(seconds>0){
   const dt=Math.min(.01,seconds);
   seconds-=dt;
   this.spin=this.power?Math.min(1,this.spin+dt*2.5):Math.max(0,this.spin-dt*3);
   this.turns+=this.spin*dt*1.65;
   const asked=this.feed*this.stroke;
   if(asked<this.travel)this.travel=Math.max(asked,this.travel-8*dt);
   else if(this.power&&this.spin===1){
    const first=this.park-Math.max(...this.radii);
    // Spend only the time to contact on rapid approach. Subtracting
    // the current radius from park can leave a sub-ulp air gap even
    // during a continuous cut. Never spend the whole frame on that gap.
    const approach=Math.min(dt,Math.max(0,first-this.travel)/4.5);
    const limit=this.travel+4.5*approach+.16*(dt-approach);
    this.travel=Math.min(asked,limit);
    const r=Math.max(this.target.radius,this.position);
    for(let i=0;i<2;i++)this.radii[i]=Math.min(this.radii[i],r);
    if(this.travel===this.stroke){
     this.motor(false);
     this.finished=true;
    }
   }
  }
 }
 snapshot(){
  return {station:'truer',turns:this.turns,position:this.position,feed:this.feed,stroke:this.stroke,
   power:this.power,radii:this.radii.slice(),loss:this.radii.map((r,i)=>this.original[i]-r)};
 }
}

// Recheck the live pair on commit. This operation must never take a new
// pair from the box, restart practice or silently renew tyre treatment.
export function fitTruedPair(s,pass){
 if(!pass.ready||pass.source!==s.tyres||s.out||s.loose)return null;
 const {id,setup,tyres,shell}=s.car;
 const stop=stopsFor(s.tyres).find(v=>v.clearance===pass.target.clearance);
 if(!stop?.safe||pass.radii.some(r=>Math.abs(r-stop.radius)>1e-8))return null;
 const profile=tunedProfile(id,tyres,{...setup,clearance:stop.clearance},shell);
 const plan=refitPlan(s,profile);
 if(!plan.cut||plan.replace||Math.abs(plan.tyres.freshRadius-stop.radius)>1e-8)return null;
 return refitPractice(s,profile);
}

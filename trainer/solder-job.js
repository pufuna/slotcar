import {meshFit,seatOffset} from './mesh-fit.js';
import {setMotorSeat} from './practice.js';

// The two exposed fillets modelled in chassis.js. The inline crown,
// wing foot and brushless fork have different attachment points.
export function solderable({id,setup}){
 return id!=='f132'&&id!=='g7'&&setup.drive!=='bldc';
}
const ambient=22;
export const melt=183;
const joint=(temp=ambient)=>({temp,tin:false,wet:0,burn:0});
export const bonded=p=>p.tin&&p.wet===1&&p.burn<1;
export const solid=p=>bonded(p)&&p.temp<170;
export const seatBlocked=fit=>fit.low<0&&fit.seat!==0;

export class SolderJob{
 constructor(session,seat=session.mechanics.motorSeat){
  this.source=session;this.profile=session.car;
  this.original=session.mechanics.motorSeat;
  this.initial=this.motor=session.motorTemp;
  this.tip=ambient;this.setting=330;
  this.pads=[joint(),joint()];
  this.side=0;this.down=false;this.used=false;
  this.shift(seat);
 }
 get pad(){return this.pads[this.side]}
 get locked(){return this.down||this.pads.some(p=>p.tin)}
 get ready(){return !this.down&&!this.used&&this.pads.every(solid)&&!seatBlocked(this.fit)}
 shift(mm){
  if(this.locked||this.used)return;
  const {car,mechanics,damage}=this.source;
  this.fit=meshFit(car,mechanics,damage,seatOffset(mm));
 }
 setHeat(value){
  if(Number.isFinite(value))this.setting=Math.min(420,Math.max(230,Math.round(value/10)*10));
 }
 choose(i){
  if(!this.down&&(i===0||i===1))this.side=i;
 }
 touch(value){
  if(!value||!this.used&&!seatBlocked(this.fit))this.down=!!value;
 }
 feed(){
  if(!this.down||this.pad.tin||this.pad.burn===1)return;
  this.pad.tin=true;
  this.pad.temp=ambient+(this.pad.temp-ambient)*.89;
 }
 clean(){
  if(!this.down&&!this.used)this.pads[this.side]=joint(this.pad.temp);
 }
 advance(dt){
  if(this.used||!Number.isFinite(dt))return;
  // Lumped thermal model. Heating, contact transfer, cooling and
  // wetting rates are estimates. Short substeps keep flicks of the tip
  // and a long frame on a slow GPU consistent.
  while(dt>0){
   const h=Math.min(dt,1/240);
   dt-=h;
   const transfer=this.down?(this.tip-this.pad.temp)*.96:0;
   this.tip+=h*((this.setting-this.tip)*1.12-.29*transfer);
   for(const p of this.pads){
    const fromTip=this.down&&p===this.pad?transfer:0;
    p.temp+=h*(fromTip-(p.temp-ambient)*.31);
    // Motor windings have much more mass than the solder. Charge only
    // extra heat from this job, without cooling a live car at the desk.
    this.motor+=h*.0025*Math.max(0,p.temp-this.motor);
    if(p.temp>265)p.burn=Math.min(1,p.burn+h*(p.temp-265)/24);
    if(p.tin&&p.temp>=melt&&p.burn<1){
     p.wet=Math.min(1,p.wet+h*Math.min(2,.24+(p.temp-melt)/15));
    }
   }
  }
 }
 snapshot(){
  return {station:'iron',seat:this.fit.seat,tip:this.tip,side:this.side,down:this.down,
   pads:this.pads.map(p=>({...p}))};
 }
}

// Never make a trial adjustment to the live chassis while heating.
export function fitSolder(s,job){
 if(!job.ready||job.source!==s||job.profile!==s.car||!solderable(s.car)||
   s.out||s.loose||s.motorTemp!==job.initial||s.mechanics.motorSeat!==job.original)return false;
 const mm=job.fit.seat;
 if(mm!==job.original&&!setMotorSeat(s,mm))return false;
 s.motorTemp=job.motor;
 job.used=true;
 return true;
}

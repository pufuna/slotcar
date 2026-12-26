import {wheelKit} from './wheel-kit.js';
import {guideArm} from './drive.js';
// Thin strips in road UV space. Each lane spans 32 bins. Each
// longitudinal bin represents one section of the ribbon, not a world point:
// an overpass and the lane directly below it cannot share rubber.
import {slipAngle} from './motion.js';
export const rows=512,columns=32,maxBonus=.04;

const wrap=row=>(row%rows+rows)%rows;
export const setback={g7:.051,es24:.051,prod24:.051,junior24:.051,es32:.04131,prod32:.03825,junior32:.03825,f132:.044};

export class RubberLane{
 constructor(){
  this.film=new Float32Array(rows*columns);
  // Temporary conditioning of the tack coat, by section of this lane.
  // Time follows the fixed simulation clock, including marshal delays.
  this.warmth=new Float32Array(rows);
  this.lastPass=new Float64Array(rows);
  this.time=0;
  this.revision=0;
 }
 advanceTime(dt){this.time+=dt}
 heat(row){
  // Normalized response, not measured degrees. Idle sections cool lazily.
  return this.warmth[row]*Math.exp((this.lastPass[row]-this.time)/180);
 }
 clear(){
  this.film.fill(0);this.warmth.fill(0);this.lastPass.fill(0);
  this.time=0;this.revision++;
 }
 // Mean peak coating across the lap. This describes the lane, independent
 // of whether the current car's tyres overlap another class's contact paths.
 coverage(){
  let sum=0;
  for(let i=0;i<this.film.length;i+=columns){
   let peak=0;
   for(let j=i;j<i+columns;j++)peak=Math.max(peak,this.film[j]);
   sum+=peak;
  }
  return sum/rows;
 }
 writeImage(bytes,index){
  for(let y=0;y<rows;y++){
   const dst=(y*8+index)*columns;
   for(let x=0;x<columns;x++)bytes[dst+x]=Math.round(255*this.film[y*columns+x]);
  }
 }
}

// Reuse the two contact patches throughout one physics step. The previous
// load determines axle offset. A pass can't benefit from its own new deposit.
export class TyreContact{
 constructor(track,car,lane){
  this.track=track;
  this.lane=lane;
  this.car=car;
  this.weights=new Float32Array(columns);
  const wheels=car.wheels??wheelKit(car.id,car.setup);
  this.width=wheels.rim.width/1000;
  this.halfGauge=wheels.offset/1000;
  this.setback=setback[car.id];
 }
 sample(s,slide,drift,curvature,skew=0){
  const t=this.track,pitch=(t.pitch??.12)/columns,slip=slipAngle(slide,drift);
  const reach=guideArm(this.car.id,this.car.setup?.frame)+this.setback;
  const shift=-t.direction*(reach*Math.sin(slip)+curvature*this.setback**2*.5);
  this.axle=s-this.setback+reach*(1-Math.cos(slip));
  this.u=t.roadUV(this.axle);
  const y=this.u*rows-.5,row=Math.floor(y),blend=y-row;
  const a=wrap(row)*columns,b=wrap(row+1)*columns;
  const film=this.lane.film;
  // Three quarters of the bonus stays with the rubber. The remainder
  // depends on recent use. Fresh compound is our base grip (factor 1).
  const wa=(1-blend)*(.75+.25*this.lane.heat(a/columns));
  const wb=blend*(.75+.25*this.lane.heat(b/columns));
  let grip=0,total=0;
  for(let x=0;x<columns;x++){
   const z=(x+.5-columns/2)*pitch;
   const d=Math.abs(Math.abs(z-shift)-this.halfGauge);
   // Road UV follows the drawing, even when travel is reversed.
   const load=(z-shift)*t.direction<0?1+skew:1-skew;
   const patch=load*Math.min(1,Math.max(0,(this.width*.5-d)/pitch+.5));
   this.weights[x]=patch;
   grip+=patch*(film[a+x]*wa+film[b+x]*wb);
   total+=patch;
  }
  this.lastGrip=total>0?1+maxBonus*grip/total:1;
  return this.lastGrip;
 }
 deposit(advance,slide,spin){
  if(!(advance>0))return;
  const t=this.track,from=this.u*rows;
  // Unwrap across the timing line before splitting the distance into bins.
  let delta=(t.roadUV(this.axle+advance)-this.u)*rows;
  if(Math.abs(delta)>rows*.5)delta-=Math.sign(delta)*rows;
  const end=Math.max(from,from+delta);
  const rate=.027+.029*Math.min(1,Math.abs(slide))+.014*Math.min(1,spin);
  const film=this.lane.film;
  for(let p=Math.min(from,from+delta);p<end;){
   const row=Math.floor(p),next=Math.min(end,row+1);
   const dose=rate*(next-p);
   const section=wrap(row),start=section*columns;
   const heat=this.lane.heat(section);
   this.lane.warmth[section]=heat+(1-heat)*(-Math.expm1(-.09*(next-p)));
   this.lane.lastPass[section]=this.lane.time;
   for(let x=0;x<columns;x++){
    if(!this.weights[x])continue;
    const i=start+x;
    film[i]+=(1-film[i])*(-Math.expm1(-dose*this.weights[x]));
   }
   p=next;
  }
  this.lane.revision++;
 }
}

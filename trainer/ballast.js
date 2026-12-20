import {wingPads,wingFrame} from './wing-spec.js';
import {laminate} from './fr4.js';
import {hawkClass} from './frame-family.js';
import {drives,guideArm,pivotMM} from './drive.js';
import {setback} from './rubber.js';
import {panThickness} from './torsion.js';

// Paired cuts on the *upper* faces of the pans. Each row, from the
// guide towards the axle, gives the centre x, |z| and width on the
// frame drawing, lead thickness in physical mm and optional dz/dx.
// Up to three 1 g layers on either side. Thin ES24 rails
// follow the taper of the frame. Never scale the sheet gauge.
const c26=[[23.5,21.1,7,1,-.33],[1,36.1,5.85,.5],[-23.5,33.875,7.5,.8]];
const h16=[[20,15.14,1.79,1,-.0438],[.835,19.49,3.23,1,-.045],[-16,23.88,9,.8]];
const pads={
 g7:{wide:wingPads('wide'),narrow:wingPads('narrow'),m531r:wingPads('m531r')},
 prod24:{
  c26,c95:c26,c26t:c26,
  c25:[[23.5,20.9,10,.5],[1,21.25,10,.5],[-24.125,29.625,13,.8]],
  flexi2:[[13,33.85,7.9,1],[0,33.85,7.9,1],[-24,25.15,4.9,1]],
  champion:[[24.375,32.4,10.5,.8],[1,32.1,10,.5],[-21.69,25.47,2.72,1]]
 },
 prod32:{
  c1:[[23.875,23.375,13.5,.8],[1,23,13.5,.5],[-11.2,29.7,13.3,1]],
  c5:[[24,23.375,13.5,.8],[1,23,13.5,.5],[-11.2,29.7,13.3,1]],
  parma:[[23.75,24.14,12.36,1],[1.2,24.25,11.2,.5],[-20.07,33.48,8.74,1]]
 },
 es24:{
  h16,
  horky:[[20,16.16,1.87,1,-.0786],[2.7,17.515,1.87,1,-.0786],[-31.25,27.35,5.92,1]],
  dubick:[[14,16.38,1.95,1,-.0234],[0,16.705,2.16,1,-.0234],[-11.77,23.655,4.31,1,-.27]]
 },
 es32:{
  dubick:[[24,23.65,5.65,.8,.032],[1,22.96,5.89,.8,.031],[-10.08,22.63,5.87,1,.031]],
  salon:[[17.4,22.64,9.5,1],[4,23.12,11,1],[-7.4,23.24,11,1]],
  genesis:[[24,24.8,8.5,.8,-.08],[1,31.64,11.7,.5],[-21.5,32.11,10.6,1]],
  horky:[[23.75,24.77,5.595,1,-.33],[-3.55,31,11,1],[-16,24.07,14.5,.8]]
 },
 f132:{
  dubick:[[12,21.21,7.4,.8],[0,21.25,7.5,.5],[-15.125,20.71,9,.8]],
  horky:[[7.875,22.25,6,1],[0,22.25,6,.5],[-16.875,21.75,7,1]],
  mack:[[5.875,22.25,6,1],[-1.5,22.25,6,.8],[-16.875,18.62,10.5,.8]]
 }
};

pads.junior32=pads.prod32;
const fibre=[[19,30,10,1],[0,30,10,1],[-22.7,30,10,1]];
pads.junior24={one:fibre,split:fibre,kolhoza:fibre};
const products={.5:'Dubick 209',.8:'Lucky Bob LB1032',1:'Dubick 210'};
const positions={front:'спереди',middle:'по центру',rear:'сзади'};
const fmt=g=>String(g).replace('.',',');
export function ballastLabel({lead:b}){
 if(!b)return '';
 return b.grams+' г '+positions[b.position]+(b.left===b.right?'':' · Л '+fmt(b.left)+' / П '+fmt(b.right));
}
// Positive values move grams from right to left, viewed in driving direction.
// The first entry preserves old symmetric setups and their record keys.
export function splitOptions(grams){
 const g=Number(grams);
 const limit=Number.isInteger(g)&&g>0&&g<=6?Math.min(g,6-g):0;
 const shifts=[0];
 for(let i=1;i<=limit;i++)shifts.push(i/2,-i/2);
 return ['Слева / справа, г',shifts,shifts.map(v=>g>0&&g<=6?fmt(g/2+v)+' / '+fmt(g/2-v):'Без груза')];
}
// Moment about the car centreline. With no measured chassis skew, take
// the unballasted pair as equal. Results are scale readings in grams.
export function scales({kit,weight,guideShare,wheels}){
 const b=kit.lead;
 const guide=weight*guideShare,rear=weight-guide;
 const difference=b?(b.left-b.right)*b.z/wheels.offset:0;
 return {guide,left:(rear+difference)/2,right:(rear-difference)/2,difference};
}
export const leadDensity=.01134; // g/mm³
export function ballastPlan(id,s){
 const grams=s?.ballast;
 if(!grams)return null;
 const {frame,position}=s;
 const centre=position==='front'?0:position==='rear'?2:1;
 const [x,z,widthGrid,t,slope=0]=pads[id][frame][centre];
 const sy=1000*drives[id].scale,sx=1000*guideArm(id,frame)/pivotMM(id,frame),sz=id==='es32'?.77:sy;
 // Top surface includes the two bevels. All dimensions below in mm.
 const seat=id==='g7'?.8+wingFrame(frame).thickness:id==='junior24'?.8+laminate(frame).gauge:id==='prod24'?(pads[id][frame]===c26?.8+panThickness(frame):1.77):
  hawkClass(id)?.8+sy*(.74+.15):1.815*sy;
 const radius=.24,tape=.055,width=widthGrid*sz;
 const left=grams/2+(s.bias??0),right=grams-left;
 let moment=0;
 function stack(g){
  const cuts=[];
  for(;g>0;g--){
   const mass=Math.min(g,1);
   const length=(mass/(leadDensity*t)+(4-Math.PI)*radius**2)/width;
   const bottom=seat+cuts.length*(t+tape)+tape;
   cuts.push({length,bottom});
   moment+=mass*(bottom+t/2);
  }
  return cuts;
 }
 const leftCuts=stack(left),rightCuts=stack(right);
 const cuts=left>=right?leftCuts:rightCuts;
 const fromAxle=1000*setback[id]+x*sx;
 const span=1000*(guideArm(id,frame)+setback[id]);
 return {position,grams,left,right,leftCuts,rightCuts,rightSign:id==='f132'?1:-1,x:x*sx,z:z*sz,sx,sy,sz,width,thickness:t,radius,tape,seat,
  angle:Math.atan(slope*sz/sx),product:products[t],cuts,fromAxle,span,share:fromAxle/span,height:moment/grams};
}

import {drives,guideArm,pivotMM} from './drive.js';
import {setback} from './rubber.js';
import {panThickness} from './torsion.js';

// Paired cuts on the *upper* faces of the pans. Each row, from the
// guide towards the axle, gives the centre x, |z| and width on the
// frame drawing, lead thickness in physical mm and optional dz/dx.
// The left and right strips always have equal mass. Thin ES24 rails
// follow the taper of the frame. Never scale the sheet gauge.
const c26=[[24,21.1,7,1],[1,36,6,.5],[-23.5,33.875,7.5,.8]];
const h16=[[20,15.1,2.09,1,-.0445],[2,15.91,2.09,1,-.0445],[-16,24.125,9,.8]];
const pads={
 prod24:{
  c26,c95:c26,c26t:c26,
  c25:[[24,21.25,10,.5],[1,21.25,10,.5],[-24.125,29.625,13,.8]],
  champion:[[24.375,32.25,10.5,.8],[1,32,10,.5],[-23.25,25.75,3,1]]
 },
 prod32:{
  c1:[[23.875,23.375,13.5,.5],[1,23,13.5,.5],[-29.875,25.375,9.5,1]],
  c5:[[24,23.375,13.5,.5],[1,23,13.5,.5],[-29.875,25.375,9.5,1]],
  parma:[[23.875,23.875,12.5,.5],[1,24.25,11,.5],[-20.5,33,9.5,1]]
 },
 es24:{
  h16,
  horky:[[20,16.15,2.09,1,-.079],[2,17.57,2.09,1,-.079],[-31.25,27.125,6,1]],
  dubick:[[20,16.2,2.4,1,-.026],[0,16.72,2.4,1,-.026],[-14.25,22.625,7,1]]
 },
 es32:{
  dubick:[[24,21.5,10,.5],[1,22.75,13,.5],[-31,24,10,1]],
  genesis:[[24,24.75,8.5,.8],[1,31.125,12.5,.5],[-22.25,31.125,12.5,1]],
  horky:[[23.75,27.875,13.5,1],[1,31.125,11,.5],[-16,24.125,14.5,.8]]
 },
 f132:{
  dubick:[[12,21.125,7.5,.8],[0,21.125,7.5,.5],[-15.125,20.625,9,.8]],
  horky:[[7.875,22.25,6,1],[0,22.25,6,.5],[-16.875,21.75,7,1]],
  mack:[[5.875,22.25,6,1],[-1.5,22.25,6,.8],[-16.875,18.5,10.5,.8]]
 }
};

const products={.5:'Dubick 209',.8:'Lucky Bob LB1032',1:'Dubick 210'};
const positions={front:'спереди',middle:'по центру',rear:'сзади'};
export const ballastLabel=kit=>kit.lead?kit.lead.grams+' г '+positions[kit.lead.position]:'';
export const leadDensity=.01134; // g/mm³
export function ballastPlan(id,s){
 const grams=s?.ballast;
 if(!grams)return null;
 const {frame,position}=s;
 const centre=position==='front'?0:position==='rear'?2:1;
 const [x,z,widthGrid,t,slope=0]=pads[id][frame][centre];
 const sy=1000*drives[id].scale,sx=1000*guideArm(id)/pivotMM(id),sz=id==='es32'?.77:sy;
 // Top surface includes the two bevels. All dimensions below in mm.
 const seat=id==='prod24'?(pads[id][frame]===c26?.8+panThickness(frame):1.77):
  id==='prod32'?.8+sy*(.74+.15):1.815*sy;
 const radius=.24,tape=.055,width=widthGrid*sz;
 const cuts=[];
 let moment=0;
 for(let left=grams;left>0;left-=2){
  // One sheet per side per 2 g. For an odd gram, centre a shorter cut
  // on the top layer. The four rounded corners remove a little area.
  const mass=Math.min(left,2)/2;
  const length=(mass/(leadDensity*t)+(4-Math.PI)*radius**2)/width;
  const bottom=seat+cuts.length*(t+tape)+tape;
  cuts.push({length,bottom});
  moment+=mass*2*(bottom+t/2);
 }
 const fromAxle=1000*setback[id]+x*sx;
 const span=1000*(guideArm(id)+setback[id]);
 return {position,grams,x:x*sx,z:z*sz,sx,sy,sz,width,thickness:t,radius,tape,seat,
  angle:Math.atan(slope*sz/sx),product:products[t],cuts,fromAxle,span,share:fromAxle/span,height:moment/grams};
}

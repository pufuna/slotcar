import {wingWidth,wingGauge,wingHeights} from './wing-spec.js';
import {dpiGauge} from './dpi.js';
import {juniorGauge} from './junior.js';
import {drives,pivotMM} from './drive.js';
import {canonicalMould,decodeMould,nz,pressing,heightLimit} from './mould-profile.js';

// Heights in mm at the reference clearance (.80). These are three fitted
// shell/trim options, not a movable racing wing. The side dimensions and
// limits follow the Russian class drawings. Force coefficients are estimates.
export const wings={
 g7:{heights:wingHeights,width:wingWidth,max:63.5,edge:-51,stock:60},
 junior24:{heights:[33,31,34.4],width:82,max:35,edge:-82.36,stock:34.35},
 prod24:{heights:[32.5,30.5,33.4],width:82,max:35,edge:-85,stock:34.4},
 junior32:{heights:[29.5,27.5,31],width:61.5,max:32.5,edge:-85,stock:34.35},
 prod32:{heights:[25.7,24.3,27],width:61.5,max:35,edge:-85,stock:34.4},
 es24:{heights:[34,32,34.8],width:82,max:35,edge:-82.36,stock:34.35},
 es32:{heights:[30.6,29.1,32.2],width:63,max:32.5,edge:-85,stock:34.35},
 f132:{heights:[29,27.5,29.7],width:34,front:58,max:30,edge:-64,stock:29.17}
};
export const trims=['normal','low','high'];
export const heights=id=>wings[id].heights;
export const wingHeight=(id,wing)=>heights(id)[Math.max(0,trims.indexOf(wing))];
export const localWing=(id,wing)=>wingHeight(id,wing)/(drives[id].scale*1000);
// The drawing and race mesh deform the same trailing edge. Heights
// here are local mould units, before scaling and rotation on the guide.
export function tailHeight(id,wing){
 const peak=localWing(id,wing),delta=peak-wings[id].stock;
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 return (x,y)=>x>=-60||y<=14?y:Math.min(peak,y+smooth((-x-60)/18)*smooth((y-14)/15)*delta);
}
export const wingChoice=id=>[id==='g7'?'Интерцепторы':'Заднее антикрыло',trims,heights(id).map((mm,i)=>
 ['Штатное','Низкое','Высокое'][i]+' · '+mm.toFixed(1).replace('.',',')+' мм')];

// Keep the body on the same pivot as fitWear. A 0.5 mm change in tyre
// radius makes a larger change behind the rear axle than at the cabin.
export function rideHeight(id,x,y,clearance){
 const pivot=pivotMM(id)+5,base=pivot+(id==='f132'?44:51);
 const unit=drives[id].scale*1000;
 const sin=(clearance-.8)/(unit*base);
 return y*Math.sqrt(1-sin*sin)+(pivot-x)*unit*sin;
}
export function geometry(id,setup,shape=0){
 const {wing,clearance}=setup;
 const def=wings[id],height=wingHeight(id,wing);
 if(id==='g7')return wingGauge(setup,height);
 const rear=rideHeight(id,def.edge,height,clearance);
 if(id==='junior24')return {height,rear,...dpiGauge(shape,clearance,rideHeight)};
 if(id==='junior32')return {height,rear,...juniorGauge(shape,clearance,rideHeight)};
 if(id!=='prod24')return {height,rear};
 // A transverse roof datum on the cabin, excluding scoop, fins and glass.
 const shift=shape===1?-8:shape===2?5:0;
 const y=34.22+(shape===1?-.14:shape===2?-.32:0);
 const delta=pressing(id,shape)?.(78/169,0)??0;
 const roof=rideHeight(id,-7+shift,Math.min(heightLimit(id),y+delta),clearance);
 return {height,rear,roof};
}
const clamp=(v,limit)=>Math.min(limit,Math.max(-limit,v));
// Effective deviations relative to the stock mould. A narrow isolated
// spike is never credited as a full-width pressure surface. Average over
// longitudinal bands of the bounded sheet before estimating the forces.
function changes(id,shape){
 if(!shape)return [0,0,0];
 if(shape===1||shape===2){
  if(id.startsWith('prod'))return shape===1?[0,-.8,-.25]:[0,-1.2,-.6];
  if(id==='f132')return [shape===1?-.6:.65,0,0];
  return shape===1?[.35,.2,0]:[.85,.35,0];
 }
 const h=decodeMould(id,shape),mm=drives[id].scale*1000;
 function band(left,right){
  let sum=0;
  for(let i=left;i<right;i++)for(let j=1;j<nz-1;j++)sum+=h[i*nz+j];
  return sum*mm/((right-left)*(nz-2));
 }
 if(id==='f132')return [band(5,27)-band(31,40),0,0];
 return [band(28,34)-band(36,41),band(14,26),band(3,8)-band(9,13)];
}
export function resolveShell(id,shape){
 return shape===1||shape===2||canonicalMould(id,shape)?shape:0;
}
export function airflow(id,setup,shape,weight){
 const g=geometry(id,setup,shape);
 const {width,heights}=wings[id];
 const trim=g.height-heights[0];
 const [nose,cabin,deck]=changes(id,shape);
 // Relative to the class calibration. q = rho*v²/2. Incremental drag
 // comes from the projected area of the extra edge and raised bodywork.
 if(id==='g7'){
  // Tall fences feed the rear air dam. Tune the lip independently.
  // Nominal load uses the stock 52 g chassis. The increments are
  // estimates for a straight run, referenced to the standard trim.
  const back=trim+.45*deck,lip=g.spoiler-10+.25*nose;
  const drag=(.048+.00081*back+.00046*lip+.0002*cabin)*52/weight;
  return {...g,drag,lift:1+.018*back+.014*lip,balance:clamp(.009*lip-.005*back,.07)};
 }
 const rear=clamp(trim+.45*deck,2.7),front=clamp(nose,2);
 const area=width*(1.9*rear+.6*clamp(cabin,3)+.45*front);
 const drag=.027+clamp(.5*1.2*area*1e-6/(weight*.001),.006);
 const lift=1+rear*.058+front*.024;
 // Change in pressure centre. Raising the rear edge moves load to the axle.
 const balance=clamp(.023*front-.017*rear,.08);
 return {...g,drag,lift,balance};
}
// Force readout in gram-force, referenced to the class grip model. Never
// feed rounded UI values into the race integrator or the network.
export function airReading(profile,v){
 const load=profile.weight*profile.aero/profile.grip*v*v;
 return {load,drag:profile.wind.drag*v*v*profile.weight/9.81,
  front:load*(profile.guideShare+profile.wind.balance),rear:load*(1-profile.guideShare-profile.wind.balance)};
}

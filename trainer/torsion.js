import {hawkClass} from './frame-family.js';
// Russian rules §4.3.5 / §4.4.5. C26J contains six different wires.
// The first entry in each selector is the fitted part, also used to
// restore pre-0.32 setups and preserve their record keys.
export const jFrames=['c26','c26t','c95'];
export const jSizes=[.8,.9,1,1.1,1.2,1.3];
export const crossSizes=[1.1,1.2,1.3,1.4];
export const barStock={frontBar:1,rearBar:1.2,torsion:1.2};
export const panThickness=frame=>frame==='c26t'?.040*25.4:.82;
// Estimated additional mass over a standard pan. The area is from the
// unbent polygon, in mm². The stock gauge and steel density are assumptions.
export const thickPanMass=2916.04*(panThickness('c26t')-panThickness('c26'))*.00785;
const mm=n=>n.toFixed(1).replace('.',',');
export function barChoices(id,frame){
 const field=(title,key,list)=>{
  const standard=barStock[key],sizes=[standard,...list.filter(d=>d!==standard)];
  return [title,sizes,sizes.map(d=>mm(d)+' мм'+(d===standard?(key==='torsion'?' · база':' · штатный'):''))];
 };
 if(id==='prod24'&&jFrames.includes(frame??'c26'))return {
  frontBar:field('Передний J-торсион','frontBar',jSizes),
  rearBar:field('Задний J-торсион','rearBar',jSizes)
 };
 if(id==='prod24'&&frame==='c25'||hawkClass(id)&&frame!=='parma')
  return {torsion:field('Поперечный торсион','torsion',crossSizes)};
 return {};
}

export function cheetahBar(diameter,standard=1.2,plateRatio=1){
 // For equal material and free length GJ/L scales as d⁴, and the
 // flexural rigidity of the side pan as t³. Provisional compliance
 // shares at stock dimensions: 20% spring, 20% pan, 60% other flex.
 const stiffness=(diameter/standard)**4;
 return {diameter,stiffness,response:1/Math.sqrt(.6+.2/plateRatio**3+.2/stiffness)};
}
export function jPair(s){
 if(!jFrames.includes(s.frame))return null;
 const gauge=panThickness(s.frame),ratio=gauge/panThickness('c26');
 return {gauge,front:cheetahBar(s.frontBar,barStock.frontBar,ratio),
  rear:cheetahBar(s.rearBar,barStock.rearBar,ratio)};
}
export function barLabel(kit){
 const pair=kit.jBars;
 return pair?'J '+mm(pair.front.diameter)+' / '+mm(pair.rear.diameter)+' мм':
  kit.bar?'торсион '+mm(kit.bar.diameter)+' мм':'';
}

// On the guide / rear axle supports the fraction carried at the front
// rises during braking, falls under throttle. Mix compliances, not grip.
// The single time constant avoids a second force impulse when braking.
export function barResponse(kit,guideLoad){
 if(!kit?.jBars)return kit?.bar?.response??1;
 const {front,rear}=kit.jBars;
 if(front.response===rear.response)return front.response;
 return 1/Math.sqrt(guideLoad/front.response**2+(1-guideLoad)/rear.response**2);
}

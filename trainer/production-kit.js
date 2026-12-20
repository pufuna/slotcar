import {hawkClass,productionFrameClass} from './frame-family.js';
import {drives,guideArm} from './drive.js';
import {setback} from './rubber.js';

// Flat steel blanks, Parma 595 minus Champion 420. The Production test
// integrates productionCuts at 7.85 mg/mm³, subtracting through holes.
// g and g·mm, relative to the frame origin, before forming the bends.
export const flexiDelta={grams:7.84386257,moment:10.53015256,vertical:9.47570702};

// Russian rules §§4.3.5 / 4.4.5, fig. 2. A single U behind the axle,
// soldered to the inner faces. Dimensions here are real mm (even on P32).
export const braceSizes=[0,1,1.2,1.4,1.6];
export function standBrace(id,frame,diameter){
 if(!(diameter>0)||!productionFrameClass(id))return null;
 const scale=drives[id].scale*1000,r=diameter/2;
 const plate=frame==='c95'?.58:hawkClass(id)&&frame!=='parma'?.74:.82;
 const floor=.8+scale*(plate+.15);
 const half=(15-.46-.045)*scale-r;
 const height=drives[id].radius*scale;
 const base=floor+r,offset=3.16*scale+r;
 const bend=r+.78;
 const length=2*(height-base-bend+half-bend)+Math.PI*bend;
 const grams=length*Math.PI*r*r*.00785;
 // Fraction of the additional weight carried by the guide. The wire is
 // behind the axle, so the lever arm unloads the front slightly.
 const share=-offset/(1000*(guideArm(id)+setback[id]));
 // Only the flex of the uprights can be restrained. Keep the rest of the
 // damage (bent axle, bushes etc.) even with very stiff reinforcement.
 const stiffness=(diameter/1.4)**4;
 const protection=.35*stiffness/(1+stiffness);
 return {diameter,scale,half,height,base,offset,bend,length,grams,share,protection};
}
export function braceLabel(kit){
 return kit.brace?'П-усилитель Ø '+kit.brace.diameter.toFixed(1).replace('.',',')+' мм':'';
}

// §4.4.6.2. Use the rounded bare copper diameters in the rule book.
// The nine electrical turns can each consist of two parallel conductors.
const copper={29:.286,28:.321,31:.227};
export const nineGauges=[29,28,31];
export const nineKv=[9000,...Array.from({length:37},(_,i)=>6000+250*i).filter(v=>v!==9000)];
export function nineWinding(gauge){
 if(!nineGauges.includes(gauge))gauge=29;
 const wire=copper[gauge],strands=gauge===31?2:1,turns=9;
 const area=strands*Math.PI*wire**2/4;
 const reference=Math.PI*copper[29]**2/4;
 // Estimate the path around a 5 × 0.8 mm tooth, including turn ends.
 // Keep the coil count and flux constant. Kv is a separate measurement.
 const lengthM=9*turns*.0128;
 const grams=lengthM*8.96*(area-reference);
 const loss=reference/area;
 return {turns,strands,wire,gauge,area,grams,loss};
}
export const windingName=gauge=>{
 const {strands,wire}=nineWinding(gauge);
 return (strands===2?'2 × ':'')+'AWG '+gauge+' · '+String(wire).replace('.',',')+' мм';
};

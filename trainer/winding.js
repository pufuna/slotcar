// Koford 2026, Eurosport Armatures, pp. 2–3. Each pair is turns per
// pole and wire gauge. The first pair calibrates that blank to the
// existing class setup. The long 1/24 pairs are published winding limits.
const long24=[[18,24.5],[18,24],[23,25]];
const short32=[[22,25],[20,25],[45,29]];
const formula=Array.from({length:7},(_,i)=>44+i).flatMap(n=>[[n,29],[n,30]]);
// Provisional club winds for the custom G7 blank.
const seven=[[18,24],[17,24],[18,24.5],[19,24.5],[20,25]];
const tables={
 'M199SAW · 350':seven,'M199SAW · 330':seven,'M199SAW · Ø .485':seven,
 'M619M-E':long24,'M275M-E':long24,'M255M-E':[[22,25],[23,25],[26,26],[18,24],[19,24.5]],
 'M255F-E':short32,'M255EH':formula,'M275EH':formula
};
// Stock grinds used for the electrical calibration of these families.
const standardDiameter={M255EH:.465,M275EH:.459,'M275M-E':.459};
const fixed=['M255EH','M275EH'];
const reference=(id,name)=>fixed.includes(name)?4:id==='f132'?2:0;
const key=([turns,gauge])=>'t'+turns+'g'+String(gauge).replace('.','_');
const label=([turns,gauge])=>turns+' вит. · AWG '+String(gauge).replace('.',',');
// NBS Handbook 100. Nominal bare copper, without enamel. Interpolate
// half gauges on the same logarithmic diameter scale.
export const wireDiameter=gauge=>.127*92**((36-gauge)/39);

export function coilLabel(coil,separator=' '){
 return coil.turns+' вит.'+separator+(coil.estimatedGauge?'≈ ':'')+'AWG '+String(coil.gauge).replace('.',',');
}
export function windingOptions(id,name){
 const list=tables[name],standard=list[reference(id,name)];
 // SC54 indices for both legacy profiles precede the new winding limits.
 const rest=list.filter(pair=>pair!==standard);
 const limits=name==='M255M-E'?rest.splice(2):[];
 return ['Обмотка якоря',['stock',...rest.map(key),'torque','rpm',...limits.map(key)],
  [label(standard)+' · база',...rest.map(label),'Тяговый · профиль','Оборотистый · профиль',...limits.map(w=>label(w)+' · предел')]];
}
export function armatureWinding(id,armature,setup){
 if(!armature||['torque','rpm'].includes(setup.motor))return null;
 const {name,diameter,stack}=armature;
 // Calibrate the three ZHB options against the same long H blank.
 // Treating each as its own baseline would erase the effect of turns.
 const list=tables[armature.zhb?'M255M-E':name],standard=list[reference(id,name)];
 const [turns,gauge]=armature.zhb?[armature.zhb.turns,armature.zhb.gauge]:
  list.find(row=>key(row)===setup.motor)??standard;
 const wire=wireDiameter(gauge),relativeTurns=turns/standard[0];
 const area=Math.PI*wire*wire/4;
 const relativeArea=(wire/wireDiameter(standard[1]))**2;
 // Two stack passes and two end turns per loop. Estimate the centreline
 // from the armature diameter. This is a single pole, not a terminal reading.
 const turnLength=2*stack+Math.PI*.67*diameter;
 const lengthM=turns*turnLength/1000;
 // A different grind changes the end turns as well as the pole radius.
 // Scale the copper by wire length, keeping the old wind/shaft baselines.
 const nominal=armature.zhb?0.480:standardDiameter[name];
 const lengthRatio=nominal?turnLength/(2*stack+Math.PI*.67*(nominal*25.4)):1;
 const ohms20=.017241*lengthM/area;
 const resistance=relativeTurns/relativeArea*lengthRatio;
 // Keep the original estimate of 35% series resistance on the stock arm.
 const circuit=.35+.65*resistance;
 return {turns,gauge,wire,lengthM,ohms20,resistance,circuit,...(armature.zhb?.slotted?{estimatedGauge:true}:{}),
  copperShare:.65*resistance/circuit,turnRatio:relativeTurns,
  massRatio:relativeTurns*relativeArea*lengthRatio};
}

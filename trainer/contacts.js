import {zhbArm} from './zhb.js';
import {hawkClass,salon12} from './frame-family.js';
// Changes at the brush end, relative to a fresh stock assembly.
// Only Cahoza 255 vs 254 has a published force ratio. Never infer
// tension from the colour of the spring, or from the number of coils.
const springs={
 jk:['JK Hawk',2],fx:['ProSlot PS-2013',2],c254:['Cahoza 254',3],
 c255:['Cahoza 255',3,1.08],c161:['Cahoza 161',5],c160:['Cahoza 160',5],
 d600:['Dubick 600',3],cam:['Camen 1620.10',4]
};
const brushes={
 mixed:'Big Foot (+) / ProSlot (−)',std:'Штатные',slot:'С пазом под шунт',c351:'Cahoza 351',k476:'Koford M476 · с пазом',
 k485:'Koford M485',k768:'Koford M768 · мягкие'
};
const wires={stock:'Без шунтов',braid:'Медная плетёнка',silver:'Серебряная SL7219'};
function parts(id,s){
 if(s.drive==='bldc'||id==='f132'&&s.frame==='mack')return null;
 if(hawkClass(id))return [['jk','fx'],['std','slot']];
 if(id==='prod24'||id==='junior24'||salon12(id,s.frame))return id==='junior24'||id==='prod24'&&s.can==='ps16'?[['fx','c254','c255'],['std','k485','k768']]:
  [['c254','c255'],['c351','k476']];
 if(zhbArm(id,s.rotor))return [['c161','c160','cam','d600'],['mixed','std','slot']];
 const coils=id==='es24'||id==='g7'?['c161','c160','cam','d600']:['d600','cam','c161','c160'];
 return [coils,['std','slot']];
}
export const contactKeys=['spring','carbon','preload','shunts'];
export function brushOptions(id,s){
 const set=parts(id,s);
 if(!set)return {};
 const [coils,grades]=set;
 const leads=!salon12(id,s.frame)&&zhbArm(id,s.rotor)?['braid','stock','silver']:Object.keys(wires);
 return {
  spring:['Пара пружин',coils,coils.map(k=>springs[k][0]+' · '+springs[k][1]+' вит.')],
  carbon:['Щётки двигателя',grades,grades.map(k=>brushes[k])],
  preload:['Настройка прижима',[100,90,110],['Штатный','Ослабить на 10%','Усилить на 10%']],
  shunts:['Шунты щёток',leads,leads.map(k=>wires[k])]
 };
}
export function brushKit(id,s={}){
 const set=parts(id,s);
 if(!set)return null;
 const [coils,grades]=set;
 const spring=coils.includes(s.spring)?s.spring:coils[0];
 const carbon=grades.includes(s.carbon)?s.carbon:grades[0];
 const shunts=Object.hasOwn(wires,s.shunts)?s.shunts:'stock';
 const [name,turns,ratio=1]=springs[spring];
 const preload=[90,110].includes(s.preload)?s.preload:100;
 const pressure=ratio*preload/100,soft=carbon==='k768',short=carbon==='k476';
 const wire=shunts!=='stock',groove=short||carbon==='slot'||carbon==='mixed';
 // Slot Racing 16D dyno, like preload: the disconnected and connected
 // leads gave 55.08 and 56.47 W. Use this as a series-loss estimate
 // for the SpeedFX only. Do not equate motor power with road speed.
 const s16=id==='junior24'||id==='prod24'&&s.can==='ps16';
 const bypass=wire?(s16?1-55.08/56.47:hawkClass(id)?0:.012):0;
 const contact=.12*(1/Math.sqrt(pressure)-1);
 const rub=pressure*(soft?.97:1);
 return {spring,name,turns,carbon,grade:brushes[carbon],preload,pressure,short,soft,groove,
  shunts,wire,lead:wires[shunts],bypass,contact,rub,
  carbonRate:pressure*(soft?1.12:short?1.09:1),
  collectorRate:pressure*(soft?.94:1),
  modified:spring!==coils[0]||carbon!==grades[0]||preload!==100||wire};
}
export function brushLabel({brushes:b},full=false){
 if(!b||!full&&!b.modified)return '';
 return [b.name,b.grade,b.pressure===1?'':'прижим '+String(+(b.pressure*100).toFixed(1)).replace('.',',')+'%',
  b.wire?(b.shunts==='silver'?'SL7219':'шунты Cu'):''].filter(Boolean).join(' · ');
}
export function brushResistance(b,m){
 // A shunt bypasses part of the holder loss. It never bypasses the
 // carbon-copper interface. Keep the existing fresh Hawk calibration.
 const wear=(b.wire?.12:.14)*m.carbon**2/Math.sqrt(b.pressure)+.09*m.collector**2;
 return b.contact-b.bypass+wear;
}

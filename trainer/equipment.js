import {zhbArms,zhbArm,zhbAngles} from './zhb.js';
import {omoDelta} from './wing-plate.js';
import {laminates,group16,sixteen,plateDelta} from './fr4.js';
import {hawkClass,productionFrameClass,brushlessInClubOnly,aeolosConversion,salon12} from './frame-family.js';
import {axialOptions,axialKit} from './axial.js';
import {brushKit,brushOptions} from './contacts.js';
import {controllerList,controllerOptions,escBoard} from './esc.js';
import {flexiDelta,braceSizes,standBrace,nineGauges,nineWinding,windingName,nineKv} from './production-kit.js';
import {barChoices,cheetahBar,jPair,thickPanMass} from './torsion.js';
import {euroField,formulaCounts,formulaField} from './euro-field.js';
import {armatureWinding,windingOptions,wireDiameter} from './winding.js';

// The model names describe references for our own geometry. The mass
// deltas, flex response and electrical curves are estimates, not dyno data.
const frames={
 g7:[['wide','Koford · Wide Rail Xtra',0,1],['narrow','Koford · M736F',-1.6,.988],['m531r','Koford · M531R',omoDelta.grams,1]],
 es24:[['horky','Horky 2020',0,1],['dubick','Dubick 2026',-2,.99],['h16','Horky 2016',1,1.005]],
 es32:[['horky','Horky 2016',0,1],['dubick','Dubick 2026',1,1.016],['genesis','Mack Genesis',2,1.01],['salon','Mack Salon-12',2,1]],
 f132:[['horky','Horky F32 2017',0,1],['dubick','Dubick F1 2026',2,1.02],['mack','Mack F1/32 · Falcon',5,1.012]],
 prod24:[['c26','JK Cheetah Aeolos · C26',0,1],['c95','JK ISRA Brushless · C95',-1,1.012],['c25','JK Cheetah X25 · C25',1,1.006],['champion','Champion Turbo Flex · 420',3,1.014],
  ['c26t','JK Aeolos · C26T',thickPanMass,1],['flexi2','Parma Flexi‑2 · 595',3+flexiDelta.grams,1.014]],
 prod32:[['c1','JK Cheetah 11 · C1',0,1],['c5','JK Cheetah 11 · C5',1,.99],['parma','Parma International · 575',5,1.018]]
};
frames.junior24=[['one',laminates.one.name,0,1],['split',laminates.split.name,6,.993],['kolhoza',laminates.kolhoza.name,plateDelta,1]];
frames.junior32=frames.prod32;
export const frameList=id=>frames[id];
export const frameDrive=(id,frame)=>id==='g7'||brushlessInClubOnly(id)||aeolosConversion(id,frame)?null:['dubick','c95','genesis'].includes(frame)?'bldc':'dc';
// The shop rates this complete motor at 45,000 rpm. Torque, mass
// and transmission losses on the game supply have not been measured.
export const falcon={name:'ZHB · аналог Falcon 4',rpm:45000,torque:.61};
export const usesFalcon=(id,frame)=>id==='f132'&&frame==='mack';
export const brushedName={g7:'G-7 · Open',es24:'Open · 1/24',es32:'Open · 1/32',prod24:'X-12 · C-Can',junior24:'ProSlot SpeedFX S16D · 2001',prod32:'JK Hawk · M3',junior32:'JK Hawk · M3',f132:'Open · F32'};
// BLDC catalog entries are paired specifications. The 9T club set is a
// calculated 12 V option. The regulations specify the winding, not its Kv.
const es=[['d6','DoSlot 1105 · 17 500 Kv',17500,6],['d12','DoSlot 1105 · 18 500 Kv',18500,12]];
// The shop specifies can and shaft sizes but no pole count for Parma.
// Use provisional 12-pole bells for their sound and cutaway model.
const parma20=['p20','Parma 1106 · 20 000 Kv',20000,12];
const parma12=['p12','Parma 0805 · 12 000 Kv',12000,12];
const parma9=['p9','Parma 1105 · 9 000 Kv',9000,12];
// The shop specifies the ZHUK windings, but gives no Kv. Both start
// from the same provisional reference until a pilot enters a measurement.
const estimate=16000;
const zh6=['zh6','ZHUK & BSR · 6T · 6 магн.',estimate,6];
const zh12=['zh12','ZHUK & BSR · 4T × 2 · 12 магн.',estimate,12];
const high=['d6h','DoSlot 1105 · 21 500 Kv',21500,6];
const low=['f11','DoSlot F32 · 11 000 Kv',11000,12];
const calibration=[estimate,...Array.from({length:73},(_,n)=>8000+n*250).filter(n=>n!==estimate)];
const kvOptions=['Kv для расчёта',calibration,calibration.map(v=>v.toLocaleString('ru')+(v===estimate?' · оценка':''))];
export const bldc={
 es24:[...es,parma20,high,zh6],es32:[...es,parma20,high,zh6,zh12],
 f132:[['f32','DoSlot F32 · 13 000 Kv',13000,12],parma12,...es,low],
 prod24:[['ru9','Production · 9T · 12 магнитов',9000,12],parma9,...es],
 prod32:[['adapter','Клубный · ~6 500 Kv',6500,12],['club','Клубный · ~9 000 Kv',9000,12],parma9]
};
bldc.g7=[high,...es,parma20,zh6,zh12];
bldc.junior24=[...bldc.prod24,zh12];
bldc.junior32=bldc.prod32;
// Millimetres in world space, independent of the shell scale.
export function bellSpec(unit,wire9){
 const parma=['p9','p12','p20'].includes(unit);
 const flat=unit==='f32'||unit==='f11';
 const custom=unit==='zh6'||unit==='zh12';
 const doslot=flat||['d6','d12','d6h'].includes(unit);
 const bell=unit==='p12'?10:flat?13.2:parma||custom?13.8:14;
 // shaft is the pinion seat. Only the outer portion is ground down.
 const shaft=['ru9','p9','adapter','club'].includes(unit)?2:1.5;
 const bore=custom||doslot?2:shaft;
 const depth=unit==='p20'?6:flat?3:5;
 const stator=unit==='p12'?8:flat?10.5:11;
 const turns=unit==='ru9'?9:unit==='zh12'?4:6;
 const strands=unit==='zh12'?2:1,gauge=custom?(strands===2?30:26):null;
 const wire=gauge?wireDiameter(gauge):null;
 const nine=unit==='ru9'?nineWinding(wire9):null;
 return {bell,shaft,bore,stator,depth,parma,custom,doslot,turns,strands,gauge,wire,
  teeth:9,magnetLength:depth,bearing:5,nine,
  ...(nine?{gauge:nine.gauge,strands:nine.strands,wire:nine.wire}:{}),
  length:flat?11:13,grams:doslot?(flat?4.2:6.2):null};
}
export function bellLabel(spec){
 const mm=n=>String(n).replace('.',',');
 const nose=mm(spec.shaft)+' мм';
 return spec.bore===spec.shaft?'вал '+nose:'вал '+mm(spec.bore)+' мм, под трибку '+nose;
}
export function windingLabel(spec){
 return spec.turns+' вит. · '+(spec.strands===2?'2 × ':'')+'AWG '+spec.gauge;
}
function brushlessModel(id,s){
 const [,title,nominal,poles]=bldc[id].find(x=>x[0]===s.unit);
 const spec=bellSpec(s.unit,s.wire9);
 const kv=spec.custom||spec.nine?s.measuredKv:nominal;
 const name=spec.nine?'9T · '+(kv===9000?'≈ ':'')+kv.toLocaleString('ru')+' Kv · '+(spec.strands===2?'2 × ':'')+'AWG '+spec.gauge:title+(spec.custom?' · '+(kv===estimate?'≈ ':'')+kv.toLocaleString('ru')+' Kv':'');
 // Compare like-sized stators at the same normalised phase current.
 // Ignore end-turn differences. R scales with turns / total copper area.
 const loss=spec.nine?spec.nine.loss:spec.custom?spec.turns/6*(wireDiameter(26)/spec.wire)**2/spec.strands:1;
 // Thin rotating cup, mass proportional to diameter and stack length.
 // The class baseline already includes its stock rotor and wiring.
 const ref=bellSpec(bldc[id][0][0]);
 const inertiaRatio=spec.depth/ref.depth*(spec.bell/ref.bell)**3;
 const grams=spec.nine?spec.nine.grams:spec.grams&&ref.grams?spec.grams-ref.grams:0;
 return {spec,name,kv,poles,loss,inertiaRatio,grams};
}
// Reference blanks from Koford. Dimensions are inches in the paper
// catalogue. The default .480 diameter on the two custom long arms
// is a build choice, not a fixed manufacturer dimension.
const blanks={
 // M199SAW is custom. .490 fits the two M283-350 set-ups. Stack
 // lengths are winding choices, not Koford part numbers.
 g7:[['g350','M199SAW · 350',.490,.350],['g330','M199SAW · 330',.490,.330],['g485','M199SAW · Ø .485',.485,.350]],
 es24:[['k300','M619M-E',.480,.300],['s300','M275M-E',.459,.300],['s456','M275M-E',.456,.300]],
 es32:[['h240','M255F-E',.480,.240],['h300','M255M-E',.480,.300],
  ...zhbArms.map(a=>[a.key,a.name,.485,.300])],
 f132:[['h235','M255EH',.465,.235],['h240','M255F-E',.480,.240],['s235','M275EH',.459,.235],
  ['h470','M255EH',.470,.235],['s455','M275EH',.455,.235],['s456','M275EH',.456,.235],['s465','M275EH',.465,.235]]
};
// Include the diameter when the same part number denotes multiple cuts.
export function armatureLabel(arm){
 if(!arm||!['M255EH','M275EH','M275M-E'].includes(arm.name))return arm?.name;
 return arm.name+' Ø '+arm.diameter.toFixed(2).replace('.',',')+' мм';
}
export function rotorSpec(id,key){
 const list=blanks[id];
 if(!list)return;
 const [,name,diameter,length]=list.find(r=>r[0]===key)??list[0];
 const zhb=zhbArm(id,key);
 return {name,diameter:25.4*diameter,stack:25.4*length,...(zhb?{zhb}:{})};
}
// Russian 4.4.6.1. Use the minimum permitted stack as a nominal size.
// PS-3006 is sold as a balanced replacement. Its unlisted dimensions and
// winding are estimated from the X-12 class and the complete PS-3000.
const cans=[
 ['o','Cahoza X-12 O · 230',0,1],['u','Cahoza X-12 U · 231',-1,1.09],
 ['ul','Cahoza X-12 UL · 232',-1.6,1.16],['ps16','ProSlot SpeedFX S16D · 2001',4,.88]
];
const arms12=[
 ['box','Koford 468-BOX',[42,38,45,40,44,46,47,48]],
 ['hand','Koford M468-H12',[45,48]],
 ['ps','ProSlot PS-3006',[30]]
];
const x12Cans=cans.filter(([code])=>code!=='ps16');
const select12=code=>arms12.find(r=>r[0]===code)??arms12[0];
export function productionMotor(can,s={}){
 const [code,name,mass,cooling]=cans.find(x=>x[0]===can)??cans[0];
 if(code==='ps16')return {code,name,grams:mass,cooling,group:16,turns:60,gauge:28,timing:30,
  diameter:13,stack:10.4}; // The S16D dimensions are approximate.
 const [arm,label,angles]=select12(s.arm12);
 const timing=angles.includes(s.timing)?s.timing:angles[0];
 // Model shorter end turns for the hand wind. The vendor gives the
 // direction of both changes only. Keep the same back EMF per turn.
 const turns=50,gauge=29,wire=wireDiameter(gauge),diameter=.518*25.4,stack=8.89;
 const resistance=arm==='hand'?.97:1,circuit=.35+.65*resistance;
 const length=turns*(2*stack+Math.PI*.67*diameter)/1000;
 const area=Math.PI*wire**2/4,delta=3*length*area*8.96*(resistance-1);
 return {code,name,grams:mass+delta,cooling,group:12,arm,label,timing,diameter,stack,turns,gauge,wire,
  magnet:{length:12.7,height:13.97,thickness:3.81},resistance,circuit,copperShare:.65*resistance/circuit,
  ohms20:.017241*length*resistance/area,inertiaRatio:1+.14*(resistance-1)};
}
export const arm12Label=can=>can?.arm?can.label+' · '+(can.arm==='ps'?'≈ ':'')+can.timing+'°':'';
const angles={g7:[36,30,32,34,38,40,42,44],es24:[24,20,22,26],es32:[24,20,22,26,28],prod24:arms12[0][2],f132:[28,24,26]};
// The PS-4016 has two legal markings for the same replacement arm.
// No motor constant is inferred from its marking or the endbell colour.
export const hawkArms={m3:'JK M3A',ps:'PS-4016 RUS',hk:'PS-4016 НК'};
export function hawkSpec(s={}){
 const arm=Object.hasOwn(hawkArms,s.arm)?s.arm:'m3';
 const replacement=arm!=='m3',ps=replacement&&s.endbell==='ps4011';
 return {rotor:hawkArms[arm],replacement,ps,bell:ps?'PS-4011':'JK M3E',shunts:['braid','silver'].includes(s.shunts)};
}
export function hardwareChoices(id,values={}){
 const list=frames[id],motors=bldc[id];
 const select=(title,rows)=>[title,rows.map(r=>r[0]),rows.map(r=>r[1])];
 const out={frame:select('Шасси',list),drive:['Двигатель',['dc','bldc'],['Коллекторный','Бесколлекторный']]};
 Object.assign(out,barChoices(id,values?.frame));
 if(productionFrameClass(id))out.brace=['Усилитель стоек',braceSizes,
  braceSizes.map(d=>d?'Ø '+d.toFixed(1).replace('.',',')+' мм':'Без усилителя')];
 if(usesFalcon(id,values?.frame))return out;
 if(values?.drive==='bldc'){
  out.unit=select('Мотор и Kv',motors);
  const [unit,,nominal,poles]=motors.find(([code])=>code===values.unit)??motors[0];
  if(unit==='ru9'){
   out.wire9=['Провод на 9 витков',nineGauges,nineGauges.map(windingName)];
   out.measuredKv=['Kv для расчёта',nineKv,nineKv.map(n=>n.toLocaleString('ru')+(n===9000?' · оценка':''))];
  }
  if(bellSpec(unit).custom)out.measuredKv=kvOptions;
  const allowed=out.measuredKv?.[1];
  const kv=allowed?(allowed.find(k=>String(k)===String(values.measuredKv))??allowed[0]):nominal;
  out.board=controllerList(id,poles,kv);
  const code=out.board[1].includes(values.board)?values.board:'club';
  Object.assign(out,controllerOptions(code,poles,kv));
 }else{
  const salon=salon12(id,values?.frame);
  if(!salon&&blanks[id])out.rotor=select('Якорь',blanks[id].map(([key,name,d,l])=>{
   const [diameter,length]=[d,l].map(n=>(n*25.4).toFixed(2).replace('.',','));
   const caption=key==='g485'?'M735 · 28 · '+diameter+'×'+length:name+' · '+diameter+' × '+length;
   return [key,zhbArm(id,key)?'ZHB 12M · '+name:caption+' мм'];
  }));
  const arm=!salon&&rotorSpec(id,values?.rotor);
  if(arm){
   out.motor=arm.zhb?['Обмотка якоря',['stock'],[arm.zhb.turns+' вит. · '+(arm.zhb.slotted?'≈ ':'')+'AWG '+arm.zhb.gauge]]:windingOptions(id,arm.name);
   const shafts=arm.zhb?[1.5]:arm.name==='M255F-E'||id==='g7'&&values.rotor==='g485'?[1.5,2]:[1.5,1.25,2];
   out.shaft=['Вал якоря',shafts,shafts.map(n=>String(n).replace('.',',')+' мм')];
  }
  if(arm)out.airGap=['Воздушный зазор',[.2,.1,.15,.25,.3],
   ['0,20 мм','0,10 мм','0,15 мм','0,25 мм','0,30 мм']];
  if(arm&&(id==='g7'||id.startsWith('es'))){
   const counts=arm.zhb?[12]:id==='g7'?(values.rotor==='g485'?[28]:[20,24]):
    values.rotor==='s456'?[2,4]:[6,4,8,10,24,12,16,2];
   out.segments=['Сегменты магнитов',counts,counts.map(n=>n===28?'28 · M735':n+' · '+(euroField(arm,n).code??'Клубная сборка'))];
  }else if(id==='f132'){
   const counts=formulaCounts(arm);
   if(counts.length)out.segments=['Сегменты магнитов',counts,counts.map(n=>n+' · '+(formulaField(arm,n)?.code??'Цельная пара'))];
  }
  if(id==='junior24')out.can=select('Мотор группы 16',sixteen);
  if(id==='prod24'||salon){
   out.can=select('Мотор',salon?x12Cans:cans);
   if(salon||values?.can!=='ps16')out.arm12=select('Якорь X-12',arms12);
  }
  const leads=out.arm12?select12(values?.arm12)[2]:id==='es24'&&arm.name==='M275M-E'?[...angles.es24,28]:
   id==='f132'&&arm.name==='M255F-E'?[...angles.f132,20,22]:angles[id];
  if(leads&&(id!=='prod24'||values?.can!=='ps16')){
   const steps=out.arm12?leads:arm?.zhb?zhbAngles(arm.zhb):id.startsWith('es')||arm?.name==='M255F-E'?[...leads,21,23,25,...(leads.includes(28)?[27]:[])]:leads;
   out.timing=['Опережение коллектора',steps,steps.map(v=>(out.arm12&&values?.arm12==='ps'?'≈ ':'')+v+'°')];
  }
  if(hawkClass(id)){
   out.arm=['Ротор',Object.keys(hawkArms),Object.values(hawkArms)];
   const swap=hawkSpec(values??{}).replacement;
   out.endbell=swap?['Крышка',['m3e','ps4011'],['JK M3E','ProSlot PS-4011']]:['Крышка',['m3e'],['JK M3E']];
  }
  Object.assign(out,brushOptions(id,values??{}));
  const shaft=out.shaft?.[1].find(v=>v===Number(values?.shaft))??out.shaft?.[1][0];
  Object.assign(out,axialOptions(id,{...values,shaft}));
 }
 return out;
}
export function equipment(id,s,base){
 const [,frame,grams,stability]=frames[id].find(x=>x[0]===s.frame);
 const brushless=s.drive==='bldc';
 const bell=brushless?brushlessModel(id,s):null;
 const board=brushless?escBoard(id,s):null;
 const {name,kv,poles}=bell??{};
 const segments=s.segments??2;
 const salon=salon12(id,s.frame);
 const lead=s.timing==null?0:s.timing-angles[salon?'prod24':id][0];
 const can=brushless?null:id==='junior24'?group16(s.can):id==='prod24'||salon?productionMotor(s.can,s):null;
 // Extra iron, ferrites and endbell over the ES-32 reference motor.
 // Approximate until a pair of complete motors can be weighed together.
 if(salon)can.grams+=8;
 const hawk=hawkClass(id)&&!brushless?hawkSpec(s):null;
 const bar=s.torsion?cheetahBar(s.torsion):null;
 const jBars=jPair(s),brace=standBrace(id,s.frame,s.brace);
 const winding=id==='prod24'&&can?.group===16?.83:hawk?.replacement?1.025:1;
 // Relative flux. The same field couples torque and back EMF. A
 // tighter radial gap also reduces the current for a given load.
 const fixed=usesFalcon(id,s.frame);
 const armature=brushless||fixed||can?null:rotorSpec(id,s.rotor);
 const field=!armature||!s.segments?null:
  id==='f132'?formulaField(armature,segments):euroField(armature,segments);
 const coil=armatureWinding(id,armature,s);
 const reference=armature&&rotorSpec(id);
 const diameter=armature?armature.diameter/reference.diameter:1;
 const stack=armature?armature.stack/reference.stack:1;
 const flux=(1+.6*(.2-(s.airGap??.2)))*diameter**.65*stack**.28*(field?.gain??1);
 // Torque constant and back EMF both scale with the number of turns.
 // Only the stall current scales inversely with the circuit resistance.
 const turns=coil?.turnRatio??can?.turnRatio??1;
 const factor=brushless?1:(1-.011*lead)*flux/winding*turns/(coil?.circuit??can?.circuit??1);
 const speed=brushless?1:(1+.012*lead)*winding/flux/turns;
 const rated=base.topEnd??base;
 const referenceRpm=60*base.hzPerMetre*rated.power/rated.emf;
 // Estimated loaded fraction of the Kv rating. The 50/45 change in
 // Production-24 full-throttle pull also scales the reference RPM.
 // Keep the relative ESC curve and the low-trigger response unchanged.
 const loaded=id==='prod24'||id==='junior24'?.90:.81;
 const rpm=fixed?falcon.rpm/referenceRpm:brushless?kv*12*loaded/referenceRpm:speed;
 const torque=fixed?falcon.torque:brushless?Math.min(1.31,1.09/Math.sqrt(rpm)):factor;
 // Shaft length and steel density approximate the increment over 1.5 mm.
 const shaft=armature?s.shaft:undefined;
 const shaftMass=shaft?Math.PI/4*(shaft**2-1.5**2)*18*.00785:0;
 const copperMass=coil?3*coil.lengthM*Math.PI*coil.wire**2/4*8.96*(1-1/coil.massRatio):0;
 return {frame,...(id==='junior24'?{laminate:laminates[s.frame]}:{}),can,coil,shaft,hawk,axial:axialKit(id,s),brushes:brushKit(id,s),bar,jBars,brace,bell,board,grams:grams+(board?.delta??0)+(brace?.grams??0)+(brushless?bell.grams-(id==='junior24'?7:3):(can?.grams??0))+shaftMass+copperMass,stability,brushless,kv,poles,segments,
  // Approximate inertia of a slotted steel stack about the shaft.
  // Normalise to the class reference before applying it at the axle.
  armature,field,inertiaRatio:can?.inertiaRatio??stack*diameter**4*(1+.14*((coil?.massRatio??1)-1)),flux,brakeScale:board?.brake??(brushless?s.escBrake/100:1),
  name:fixed?falcon.name:brushless?name:armature?.zhb?'ZHB 12M':hawk?'JK Hawk · '+hawk.rotor:can?.name??brushedName[id],torque,rpm,
  ramp:board?.ramp??(brushless?({normal:.018,soft:.052,fast:.006})[s.esc]:0),
  noLoad:brushless?kv*12:referenceRpm*rpm*(s.motor==='torque'?.94:s.motor==='rpm'?1.09:1)};
}

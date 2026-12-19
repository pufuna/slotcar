// The model names describe references for our own geometry. The mass
// deltas, flex response and electrical curves are estimates, not dyno data.
const frames={
 es24:[['horky','Horky 2020',0,1],['dubick','Dubick 2026',-2,.99],['h16','Horky 2016',1,1.005]],
 es32:[['horky','Horky 2016',0,1],['dubick','Dubick 2026',1,1.016],['genesis','Mack Genesis',2,1.01]],
 f132:[['horky','Horky F32 2017',0,1],['dubick','Dubick F1 2026',2,1.02]],
 prod24:[['c26','JK Cheetah Aeolos · C26',0,1],['c95','JK ISRA Brushless · C95',-1,1.012],['c25','JK Cheetah X25 · C25',1,1.006]],
 prod32:[['c1','JK Cheetah 11 · C1',0,1],['c5','JK Cheetah 11 · C5',1,.99],['parma','Parma International · 575',5,1.018]]
};
export const frameList=id=>frames[id];
export const frameDrive=(id,frame)=>id==='prod32'?null:['dubick','c95','genesis'].includes(frame)?'bldc':'dc';
export const brushedName={es24:'Open · 1/24',es32:'Open · 1/32',prod24:'X-12 · C-Can',prod32:'JK Hawk · M3',f132:'Open · F32'};
// BLDC catalog entries are paired specifications. The 9T club set is a
// calculated 12 V option. The regulations specify the winding, not its Kv.
const es=[['d6','DoSlot 1105 · 17 500 Kv',17500,6],['d12','DoSlot 1105 · 18 500 Kv',18500,12]];
// The shop specifies can and shaft sizes but no pole count for Parma.
// Use provisional 12-pole bells for their sound and cutaway model.
const parma20=['p20','Parma 1106 · 20 000 Kv',20000,12];
const parma12=['p12','Parma 0805 · 12 000 Kv',12000,12];
const parma9=['p9','Parma 1105 · 9 000 Kv',9000,12];
export const bldc={
 es24:[...es,parma20],es32:[...es,parma20],f132:[['f32','DoSlot F32 · 13 000 Kv',13000,12],parma12,...es],
 prod24:[['ru9','Клубный 9T · ~9 000 Kv',9000,12],parma9,...es],
 prod32:[['adapter','Клубный · ~6 500 Kv',6500,12],['club','Клубный · ~9 000 Kv',9000,12],parma9]
};
// Millimetres in world space, independent of the shell scale.
export function bellSpec(unit){
 const parma=['p9','p12','p20'].includes(unit);
 const bell=unit==='p12'?10:unit==='f32'?13.2:parma?13.8:14;
 const shaft=['ru9','p9','adapter','club'].includes(unit)?2:1.5;
 const depth=unit==='p20'?6:unit==='f32'?3:5;
 const stator=unit==='p12'?8:unit==='f32'?10.5:11;
 return {bell,shaft,stator,depth,parma,turns:unit==='ru9'?9:6};
}
// Reference blanks from Koford. Dimensions are inches in the paper
// catalogue. The default .480 diameter on the two custom long arms
// is a build choice, not a fixed manufacturer dimension.
const blanks={
 es24:[['k300','M619M-E',.480,.300],['s300','M275M-E',.459,.300]],
 es32:[['h240','M255F-E',.480,.240],['h300','M255M-E',.480,.300]],
 f132:[['h235','M255EH',.465,.235],['h240','M255F-E',.480,.240]]
};
export function rotorSpec(id,key){
 const list=blanks[id];
 if(!list)return;
 const [,name,diameter,length]=list.find(r=>r[0]===key)??list[0];
 return {name,diameter:25.4*diameter,stack:25.4*length};
}
const angles={es24:[24,20,22,26],es32:[24,20,22,26,28],prod24:[42,38,45],f132:[28,24,26]};
export function hardwareChoices(id,values={}){
 const list=frames[id],motors=bldc[id];
 const select=(title,rows)=>[title,rows.map(r=>r[0]),rows.map(r=>r[1])];
 const out={frame:select('Шасси',list),drive:['Двигатель',['dc','bldc'],['Коллекторный','Бесколлекторный']]};
 if(values?.drive==='bldc'){
  out.unit=select('Мотор и Kv',motors);
  out.esc=['Отклик регулятора',['normal','soft','fast'],['Линейный','Плавный старт','Быстрый старт']];
  out.escBrake=['Тормоз ESC',[100,80,60,40,20,0],[100,80,60,40,20,0].map(n=>n+' %')];
 }else{
  if(blanks[id])out.rotor=select('Якорь',blanks[id].map(([key,name,d,l])=>[key,name+' · '+[d,l].map(n=>(n*25.4).toFixed(2).replace('.',',')).join(' × ')+' мм']));
  if(blanks[id])out.airGap=['Воздушный зазор',[.2,.1,.15,.25,.3],
   ['0,20 мм','0,10 мм','0,15 мм','0,25 мм','0,30 мм']];
  if(id.startsWith('es'))out.segments=['Сегменты магнитов',[6,4,8,10,24,12,16,2]];
  if(angles[id])out.timing=['Опережение коллектора',angles[id],angles[id].map(v=>v+'°')];
  if(id==='prod32')out.arm=['Ротор',['m3','ps'],['JK M3A','ProSlot PS-4016 · RUS']];
 }
 return out;
}
export function equipment(id,s,base){
 const [,frame,grams,stability]=frames[id].find(x=>x[0]===s.frame);
 const brushless=s.drive==='bldc';
 const [,name,kv,poles]=bldc[id].find(x=>x[0]===s.unit)??[];
 const segments=s.segments??2;
 const lead=s.timing==null?0:s.timing-angles[id][0];
 // A segmented two-pole brushed field is NOT a multipole rotating bell.
 const field=s.segments?Math.log2(segments/6):0;
 const winding=s.arm==='ps'?1.025:1;
 // Relative flux. The same field couples torque and back EMF. A
 // tighter radial gap also reduces the current for a given load.
 const armature=brushless?null:rotorSpec(id,s.rotor);
 const reference=armature&&rotorSpec(id);
 const diameter=armature?armature.diameter/reference.diameter:1;
 const stack=armature?armature.stack/reference.stack:1;
 const flux=(1+.6*(.2-(s.airGap??.2)))*diameter**.65*stack**.28;
 const factor=brushless?1:(1-.011*lead+.022*field)*flux/winding;
 const speed=brushless?1:(1+.012*lead-.013*field)*winding/flux;
 const rated=base.topEnd??base;
 const referenceRpm=60*base.hzPerMetre*rated.power/rated.emf;
 const rpm=brushless?kv*12*.81/referenceRpm:speed;
 const torque=brushless?Math.min(1.31,1.09/Math.sqrt(rpm)):factor;
 const issues=[];
 if(s.clearance<.8)issues.push('Клиренс перед серией от 0,8 мм (§ 4.2.12).');
 if(id==='prod32'&&s.pinion<8)issues.push('Production-32 допускает трибку с 8 зубьями и более (§ 4.3.9).');
 if(id==='prod32'&&brushless)issues.push('Для Production-32 нужен JK Hawk (§ 4.3.6).');
 if(id==='prod24'&&brushless&&s.unit!=='ru9')issues.push(s.unit==='p9'?
  'Для Parma 1105 не подтверждены 9 витков и 12 магнитов (§ 4.4.6.2).':'Вариант Б требует вал от 2 мм, 9 витков и 12 магнитов (§ 4.4.6.2).');
 return {frame,grams:grams+(brushless?-3:0),stability,brushless,kv,poles,segments,
  // Approximate inertia of a slotted steel stack about the shaft.
  // Normalise to the class reference before applying it at the axle.
  armature,inertiaRatio:stack*diameter**4,flux,brakeScale:brushless?s.escBrake/100:1,
  name:brushless?name:brushedName[id],issues,torque,rpm,
  ramp:brushless?({normal:.018,soft:.052,fast:.006})[s.esc]:0,
  noLoad:brushless?kv*12:referenceRpm*rpm};
}

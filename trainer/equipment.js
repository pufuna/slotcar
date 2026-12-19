// The model names describe references for our own geometry. The mass
// deltas, flex response and electrical curves are estimates, not dyno data.
const frames={
 es24:[['horky','Horky 2020',0,1],['dubick','Dubick 2026',-2,.99]],
 es32:[['horky','Horky 2016',0,1],['dubick','Dubick 2026',1,1.016]],
 f132:[['horky','Horky F32 2017',0,1],['dubick','Dubick F1 2026',2,1.02]],
 prod24:[['c26','JK Cheetah Aeolos · C26',0,1],['c95','JK ISRA Brushless · C95',-1,1.012],['c25','JK Cheetah X25 · C25',1,1.006]],
 prod32:[['c1','JK Cheetah 11 · C1',0,1],['c5','JK Cheetah 11 · C5',1,.99],['parma','Parma International · 575',5,1.018]]
};
export const frameList=id=>frames[id];
export const frameDrive=(id,frame)=>id==='prod32'?null:['dubick','c95'].includes(frame)?'bldc':'dc';
export const brushedName={es24:'Open · 1/24',es32:'Open · 1/32',prod24:'X-12 · C-Can',prod32:'JK Hawk · M3',f132:'Open · F32'};
// BLDC catalog entries are paired specifications. The 9T club set is a
// calculated 12 V option. The regulations specify the winding, not its Kv.
const es=[['d6','DoSlot 1105 · 17 500 Kv',17500,6],['d12','DoSlot 1105 · 18 500 Kv',18500,12]];
export const bldc={
 es24:es,es32:es,f132:[['f32','DoSlot F32 · 13 000 Kv',13000,12],...es],
 prod24:[['ru9','Клубный 9T · ~9 000 Kv',9000,12],...es],
 prod32:[['adapter','Клубный · ~6 500 Kv',6500,12],['club','Клубный · ~9 000 Kv',9000,12]]
};
const angles={es24:[24,20,22,26],es32:[24,20,22,26,28],prod24:[42,38,45],f132:[28,24,26]};
export function hardwareChoices(id,values={}){
 const list=frames[id],motors=bldc[id];
 const select=(title,rows)=>[title,rows.map(r=>r[0]),rows.map(r=>r[1])];
 const out={frame:select('Шасси',list),drive:['Двигатель',['dc','bldc'],['Коллекторный','Бесколлекторный']]};
 if(values?.drive==='bldc'){
  out.unit=select('Мотор и Kv',motors);
  out.esc=['Отклик регулятора',['normal','soft','fast'],['Линейный','Плавный старт','Быстрый старт']];
 }else{
  if(id.startsWith('es'))out.segments=['Сегменты магнитов',[6,4,8,10,24]];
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
 const factor=brushless?1:(1-.011*lead+.022*field)/winding;
 const speed=brushless?1:(1+.012*lead-.013*field)*winding;
 const rated=base.topEnd??base;
 const referenceRpm=60*base.hzPerMetre*rated.power/rated.emf;
 const rpm=brushless?kv*12*.81/referenceRpm:speed;
 const torque=brushless?Math.min(1.31,1.09/Math.sqrt(rpm)):factor;
 const issues=[];
 if(s.clearance<.8)issues.push('Клиренс перед серией от 0,8 мм (§ 4.2.12).');
 if(id==='prod32'&&s.pinion<8)issues.push('Production-32 допускает трибку с 8 зубьями и более (§ 4.3.9).');
 if(id==='prod32'&&brushless)issues.push('Для Production-32 нужен JK Hawk (§ 4.3.6).');
 if(id==='prod24'&&brushless&&s.unit!=='ru9')issues.push('Вариант Б требует 9 витков и 12 магнитов (§ 4.4.6.2).');
 return {frame,grams:grams+(brushless?-3:0),stability,brushless,kv,poles,segments,
  name:brushless?name:brushedName[id],issues,torque,rpm,
  ramp:brushless?({normal:.018,soft:.052,fast:.006})[s.esc]:0,
  noLoad:brushless?kv*12:referenceRpm*rpm};
}

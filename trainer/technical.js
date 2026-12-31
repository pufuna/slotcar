import {hawkClass,productionFrameClass,aeolosConversion} from './frame-family.js';
import {escLabel} from './esc.js';
import {frontAxle,frontFoot,formulaParts,panEdge,axleStand} from './formula-spec.js';
import {wings} from './aero.js';
import {guideArm} from './drive.js';
import {jSizes,crossSizes} from './torsion.js';
import {factoryRadius,freshClearance} from './wheel-kit.js';
import {setback} from './rubber.js';

// The parts desk and the admission gate consume the same rows. Only check
// characteristics represented in the simulation. No certification of real
// parts or of a particular event's supplementary rules is implied.
const clause={g7:'4.11.2',junior24:'4.9.2',junior32:'4.8.2',prod32:'4.3.2',prod24:'4.4.2',f132:'4.5.2',es32:'4.6.2',es24:'4.7.2'};
const lengths={junior24:120,junior32:105,prod24:120,f132:110,es32:105,es24:125};
const number=n=>Number(n.toFixed(2)).toString().replace('.',',');
const mm=n=>number(n)+' мм';
export const seriesClearance=.8;
export function technicalChecks(id,s,kit,wheels,wind,afterRace=false){
 const rows=[],rule=clause[id],junior=id==='junior32';
 const mods=junior?'4.8.4':id==='prod24'?'4.4.5':'4.3.5';
 const motorRule=junior?'4.8.5':'4.3.6',motorMods=junior?'4.8.6':'4.3.7';
 function check(label,value,limit,section,ok,message){
  rows.push({label,value,limit,section,issue:ok?null:(message??label+' — '+limit)+' (§ '+section+').'});
 }
 const min=(label,value,bound,section=rule)=>check(label,mm(value),'≥ '+mm(bound),section,value>=bound-1e-8);
 const max=(label,value,bound,section=rule)=>check(label,mm(value),'≤ '+mm(bound),section,value<=bound+1e-8);
 if(kit.axial&&productionFrameClass(id)){
  const {cover,drive}=kit.axial;
  check('Посадка опор вала',number(cover.od)+' / '+mm(drive.od),'≤ 6 мм',hawkClass(id)?motorMods:'4.4.6.1',Math.max(cover.od,drive.od)<=6);
 }
 // §3.1.5. Do not judge mutable dimensions on a worn or damaged car.
 if(!afterRace){
  min('Клиренс перед серией',s.clearance,seriesClearance,'4.2.12');
  max('Ширина задней шины',wheels.rim.width,id.endsWith('32')?16:20.7);
 }
 if(id==='junior24'){
  const glass=kit.laminate,can=kit.can;
  const frame='4.9.4',engine='4.9.5',body='4.9.3';
  max('Ширина модели',Math.max(wings[id].width,wheels.edge*2),83);
  min('Диаметр задней оси',wheels.axle,2.36);
  const solid=wheels.solid&&!wheels.spindle?.channel;
  check('Ось',solid?'Сплошная':'Трубчатая','Сплошная','4.9.7',solid);
  if(wheels.spindle?.bearing)check('Задний мост','Шариковые опоры','Разрешены',frame,true);
  max('Длина прототипа',wind.shellLength,165,body);
  min('Высота кабины',wind.roof,26,body);
  min('Боковое окно',wind.sideWindow,40,body);
  check('Ниши передних колёс',mm(wind.archLow)+' – '+mm(wind.archHigh),'15–18 мм',body,wind.archLow>=15&&wind.archHigh<=18);
  check('Стеклотекстолит',glass.parts+' дет. · '+mm(glass.gauge),'2–3 дет. · ≤ 2,2 мм',frame,
   [2,3].includes(glass.parts)&&glass.gauge>0&&glass.gauge<=2.2);
  check('Перемычки',glass.bridges.length+' × '+mm(glass.bridges[0]?.width??0),'Ширина ≥ 4 мм',frame,
   glass.bridges.length===glass.parts-1&&glass.bridges.every(b=>b.width>=4));
  if(s.ballast)check('Балласт на боковинах',s.ballast+' г · лента','Сверху',frame,
    kit.lead?.grams===s.ballast&&kit.lead.cuts[0]?.bottom>kit.lead.seat&&kit.lead.tape>0);
  check('Мотор и якорь',kit.brushless?'Бесколлекторный':can?.name,'Группа 16',engine,
   !kit.brushless&&can?.group===16&&['ps16','d16'].includes(can.code),'Для ES-24U нужен коллекторный мотор группы 16');
  if(can)check('Магниты',can.magnet?.material==='ferrite'?'Феррит · '+can.magnet.segments:'Другие','Два цельных',engine,
   can.magnet?.material==='ferrite'&&can.magnet.segments===2);
  if(kit.axial)max('Посадка опор вала',Math.max(kit.axial.cover.od,kit.axial.drive.od),6,'4.9.6');
 }
 if(id==='g7'){
  max('Ширина модели',Math.max(wings.g7.width,wheels.edge*2),83);
  max('Длина со спойлером',wind.shellLength,200);
  max('Интерцепторы над осью',wind.rear,63.5);
  max('На 93,5 мм впереди оси',wind.interceptor,50.8);
  max('Передний спойлер',wind.spoiler,13);
  min('Передние колёса',wind.frontDisc,12.7);
 }else if(id==='prod32'){
  if(!afterRace)max('Высота по крылу',wind.rear,35);
 }else max('Высота заднего антикрыла',wind.rear,wings[id].max,id==='junior24'?'4.9.3':rule);
 if(id==='prod24'){
  min('Крыша кабины',wind.roof,31);
  check('Крыша над антикрылом',mm(wind.roof-wind.rear),'> 0 мм',rule,wind.roof>wind.rear,'Опустите заднее антикрыло или уменьшите клиренс. Крыша должна быть выше антикрыла');
 }
 if(id==='f132'){
  const {tip,tail}=formulaParts(s.frame);
  max('Ширина по колёсам',2*Math.max(frontAxle.edge,wheels.edge),68);
  max('Шасси по боковинам',panEdge*2,52);
  max('Длина боковин',tip-tail,68);
  max('Рама у задней оси',axleStand*2,34);
  min('Диаметр передних колёс',frontAxle.radius*2,14);
  if(!afterRace)min('Клиренс под передними стойками',frontFoot(freshClearance-s.clearance),.8);
  const w=frontAxle.width;
  check('Ширина передних шин',mm(w),'4–10 мм',rule,w>=4&&w<=10);
  const span=wings[id].front;
  check('Переднее антикрыло',mm(span),'54–58 мм',rule,span>=54&&span<=58);
  max('Ширина заднего антикрыла',wings[id].width,34);
 }
 if(lengths[id])max('От флага до оси',(guideArm(id)+setback[id])*1000,lengths[id]);
 if(junior||id.startsWith('es'))min('Диаметр заднего колеса',wheels.radius*2,15);
 if(productionFrameClass(id)){
  if(s.ballast&&!afterRace){
   const b=kit.lead;
   check('Балласт на боковинах',s.ballast+' г · лента','Сверху',mods,
    b?.grams===s.ballast&&b.cuts[0]?.bottom>b.seat&&b.tape>0);
  }
  if(s.brace){
   const b=kit.brace,section=mods;
   check('Усилитель стоек',mm(s.brace),'П · ≤ 1,6 мм',section,
    b?.diameter===s.brace&&s.brace<=1.6&&b.offset>b.diameter/2&&b.height<=factoryRadius(id)+.001);
  }
  min('Диаметр задней оси',wheels.axle,2.36);
  min('От верха оси до низа рамы',wheels.radius-s.clearance+wheels.axle/2,8.6);
  check('Задняя ось и опоры',(wheels.solid?'Сплошная':'Трубчатая')+' · '+(wheels.bushings?'втулки':'шариковые'),
   'Сплошная · втулки',junior?'4.8.8':id==='prod24'?'4.4.7':'4.3.8',wheels.solid&&wheels.bushings);
 }
 if(id==='prod32'){
  check('Шасси',kit.frame,'JK C1 / C5 / Parma 575','4.3.4',['c1','c5','parma'].includes(s.frame));
  check('Модуль редуктора',mm(s.module),'0,40 мм · 64 Pitch','4.3.9',s.module===.4,'Для Production-32 нужен модуль 0,40 мм');
  check('Трибка',s.pinion+' зуб.','≥ 8 зуб.','4.3.9',s.pinion>=8,'Production-32 допускает трибку с 8 зубьями и более');
 }
 if(junior){
  check('Шасси',kit.frame,'C1 / C5 / 575 и др.','4.8.3',['c1','c5','parma'].includes(s.frame));
  max('Ширина модели',Math.max(wings[id].width,wheels.edge*2),64);
  max('Длина кузова',wind.shellLength,142);
  min('Длина кокпита по кромке',wind.cockpit,30);
  const a=mm(wind.archLow),b=mm(wind.archHigh);
  check('Высота передних ниш',a===b?a:a+' – '+b,'13,5–17,5 мм',rule,wind.archLow>=13.5&&wind.archHigh<=17.5);
  min('Дуга безопасности',wind.rollBar,24);
  check('Пара',number(s.module)+' · '+s.pinion+'/'+s.spur,'Без ограничений','4.8.7',true);
 }
 if(hawkClass(id)){
  check('Мотор',kit.brushless?'Бесколлекторный':'JK Hawk M3','JK Hawk M3',motorRule,!kit.brushless,'Для '+(junior?'ES-32U':'Production-32')+' нужен JK Hawk');
  if(kit.hawk){
   check('Ротор',kit.hawk.rotor,'M3A / PS-4016 RUS, НК',motorRule,['m3','ps','hk'].includes(s.arm));
   check('Крышка',kit.hawk.bell,kit.hawk.replacement?'M3E / PS-4011':'M3E',motorRule,
    s.endbell==='m3e'||kit.hawk.replacement&&s.endbell==='ps4011');
   check('Обмотка',s.motor==='stock'?'Штатная':'Клубная','Штатная',motorMods,s.motor==='stock','Верните штатную обмотку ротора Hawk');
  }
  if(kit.bar)check('Торсион',mm(kit.bar.diameter),'1,1–1,4 мм',mods,s.torsion>=1.1&&s.torsion<=1.4);
 }
 if(id==='prod24'){
  check('Шасси',kit.frame,'C25 / C26 / C26T / C95 / 420 / 595','4.4.4',
   ['c25','c26','c26t','c95','champion','flexi2'].includes(s.frame));
  if(kit.jBars){
   for(const [key,name] of [['frontBar','Передний'],['rearBar','Задний']]){
    check(name+' J-торсион',mm(s[key]),'C26J · 0,8–1,3 мм','4.4.5',jSizes.includes(s[key]));
   }
  }
  if(kit.bar)check('Торсион X25',mm(s.torsion),'1,1–1,4 мм','4.4.5',crossSizes.includes(s.torsion));
  if(kit.brushless){
   if(aeolosConversion(id,s.frame))check('Стойка мотора','BSR · пайка','Пайка разрешена','4.4.5',true);
   const b=kit.bell.spec;
   check('Плата ESC',kit.board?escLabel(kit):'Клубная','Без ограничений','4.4.6.2',true);
   const ok=s.unit==='ru9'&&b.turns===9&&kit.poles===12&&b.shaft>=2;
   check('Вариант Б',s.unit==='ru9'?'9 витков · 12 магн.':kit.kv+' Kv','9 витков · 12 магн.','4.4.6.2',ok,s.unit==='p9'?
    'Для Parma 1105 не подтверждены 9 витков и 12 магнитов':'Вариант Б требует вал от 2 мм, 9 витков и 12 магнитов');
   if(s.unit==='ru9'){
    const section='4.4.6.2';
    const range=(label,v,lo,hi)=>check(label,mm(v),number(lo)+'–'+mm(hi),section,v>=lo&&v<=hi);
    range('Диаметр статора',b.stator,10.8,11.2);
    range('Пакет статора',b.depth,4.8,5.2);
    check('Полюса статора',b.teeth,'9',section,b.teeth===9);
    const single=b.strands===1&&[28,29].includes(b.gauge)&&b.wire>=.286&&b.wire<=.321;
    const twin=b.strands===2&&b.gauge===31&&b.wire===.227;
    check('Провод обмотки',(b.strands===2?'2 × ':'')+'AWG '+b.gauge,'28–29 / 2 × 31',section,
     s.wire9===b.gauge&&(single||twin));
    range('Диаметр ротора',b.bell,13.7,14.2);
    range('Длина магнитов',b.magnetLength,4.8,5.1);
    min('Диаметр вала',b.shaft,2,section);
    check('Подшипники',b.bore+' × '+mm(b.bearing),'2 × 5 мм',section,b.bore===2&&b.bearing===5);
   }
  }else{
   const section='4.4.6.1',can=kit.can;
   check('Вариант А','Группа '+can.group,'12 или 16',section,[12,16].includes(can.group));
   if(can.group===12){
    max('Диаметр якоря',can.diameter,13.2,section);
    min('Пакет железа',can.stack,8.89,section);
    for(const [key,label,nominal] of [['length','Длина',12.7],['height','Высота',13.97],['thickness','Толщина',3.81]]){
     const value=can.magnet[key];
     check(label+' магнита',mm(value),mm(nominal)+' ± 10%',section,Math.abs(value/nominal-1)<=.1+1e-8);
    }
   }
  }
 }
 return rows;
}

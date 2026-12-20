import {coilLabel} from './winding.js';
import {partsRival} from './rival-parts.js';
import {motorTrial} from './motor-trials.js';
import {hawkClass,productionFrameClass} from './frame-family.js';
import {axialLabel} from './axial.js';
import {brushLabel} from './contacts.js';
import {escLabel} from './esc.js';
import {braceLabel} from './production-kit.js';
import {barLabel} from './torsion.js';
import {gearChoices,gearLabel} from './gearing.js';
import {rims} from './wheel-kit.js';
import {salon12} from './frame-family.js';
import {armatureLabel,arm12Label,frameList,frameDrive,bldc,usesFalcon} from './equipment.js';
import {choices,tunedProfile} from './setup.js';
import {Session,dt} from './simulation.js';
import {driver} from './racing.js';
import {drives} from './drive.js';

// Levels interpolate the same trigger model used by the championship.
// No opponent receives a grip multiplier, an extra volt or a time handicap.
export const abilities=['Начинающий','Любитель','Клубный','Спортсмен','Эксперт'];
export const equipmentModes={match:'Как у меня',motor:'Мой мотор',field:'Разные сборки',gears:'Подбор передачи',trials:'Сравнить моторы',stock:'Заводская',parts:'По деталям'};
export const pilotNames=['Илья','Ника','Олег','Саша','Кирилл','Рома','Даша','Павел','Анна','Егор','Денис','Лев','Марк','Ирина','Вадим',
 'Лена','Дима','Яна','Пётр','Руслан','Иван','Маша','Артём','Тимур','Полина','Борис','Данила',
 'Вера','Юра','Максим','Ольга','Виктор','Соня','Георгий','Алина','Роман','Лиза','Сергей','Марат'];
const motorFields=['drive','can','arm12','arm','endbell','spring','carbon','preload','shunts','coverSeat','driveSeat','coverShim','driveShim','rotor','shaft','airGap','motor','timing','segments','unit','wire9','measuredKv','board','program','escAuto','esc','escBrake'];
export const abilityName=value=>abilities[Math.round(value*2)]??'Клубный';
// Each driver rehearses on a private surface using only trigger inputs.
// Cache a result by the actual course object so deleting and redrawing a
// custom layout under the same title never reuses an obsolete ratio.
const rehearsals=new WeakMap();
export function trialLap(car,course,lane,level){
 const s=new Session(lane,car,course);
 const control=driver(s,level,()=>1);
 for(let i=0;i<60/dt&&!s.offs&&s.laps.length<2;i++)s.tick(control(i),.55);
 return s.laps[1]?.time??Infinity;
}
export function selectGears(player,course,lane,level,russian){
 let cache=rehearsals.get(course);
 if(!cache)rehearsals.set(course,cache=new Map());
 const key=[player.id,player.tyres,player.setupKey,lane,level,russian].join('/');
 if(cache.has(key))return cache.get(key);
 const spec=player.setup,opts=gearChoices(player.id,spec);
 const p=opts.pinion[1][0],s=opts.spur[1][0];
 const trials=[[spec.pinion,spec.spur],[p,s],[p,s+2],[p,s-2],[p+1,s],[p-1,s],[p+1,s+1],[p-1,s-1],
  ...opts.spur[1].flatMap(g=>opts.pinion[1].map(a=>[a,g]))];
 const seen=new Set();
 const budget=[1,2,3,5,7][Math.round(level*2)];
 let time=Infinity,chosen=player;
 for(const [pinion,spur] of trials){
  if(seen.size>=budget)break;
  const car=tunedProfile(player.id,player.tyres,{...spec,pinion,spur},player.shell);
  if(seen.has(car.setupKey)||russian&&car.kit.issues.length)continue;
  seen.add(car.setupKey);
  const lap=trialLap(car,course,lane,level);
  if(lap<time){chosen=car;time=lap}
 }
 if(cache.size>=128)cache.clear();
 cache.set(key,chosen);
 return chosen;
}
export function opponent(player,index,mode='match',russian=false,course,lane,level=1){
 const {id,setup,tyres}=player;
 if(mode==='match')return player;
 if(mode==='parts'||mode?.mode==='parts')return partsRival(player,index,mode.parts,russian).profile;
 if(mode==='gears')return selectGears(player,course,lane,level,russian);
 if(mode==='trials')return motorTrial(player,index,russian)?.car??player;
 if(mode==='stock')return tunedProfile(id,'black');
 const same=mode==='motor',d=drives[id];
 const frames=frameList(id).filter(([frame])=>!same||
  salon12(id,frame)===salon12(id,setup.frame)&&usesFalcon(id,frame)===usesFalcon(id,setup.frame)&&(!frameDrive(id,frame)||frameDrive(id,frame)===setup.drive));
 const frame=frames[index%frames.length][0];
 const drive=frameDrive(id,frame)??((id==='g7'||!russian)&&index%4===3?'bldc':'dc');
 const spec={frame,drive,rim:rims[id][index%rims[id].length].code,
  treatment:['normal','dry','sticky'][index%3],
  pinion:d.pinion+[0,1,0,-1,0,1,0][index%7],spur:d.spur+[1,2,-1,-2,0,1,-2][index%7],
  flex:['soft','stock','hard'][index%3],ballast:[2,0,0,2,4][index%5],
  compound:['stock','soft','stock','hard'][index%4],position:index%2?'rear':'front'};
 if(productionFrameClass(id))spec.brace=[0,1.2,0,1.6][index%4];
 if(hawkClass(id)){
  if(russian&&id==='prod32')spec.pinion=Math.max(8,spec.pinion);
  if(id==='junior32'&&!same){
   // §4.8.7 allows the junior field to mix 64, 72 and 80 DP pairs.
   [spec.module,spec.pinion,spec.spur]=[[.4,8,33],[.35,9,38],[.3,8,43],[.4,7,30]][index%4];
  }
  spec.torsion=[1.2,1.1,1.3,1.4][index%4];
 }
 if(id==='prod24'){
  spec.frontBar=[1,.9,1.1,1.2][index%4];
  spec.rearBar=[1.2,1.3,1.1,1][index%4];
  spec.torsion=[1.2,1.1,1.3,1.4][index%4];
 }
 if(same){
  for(const key of motorFields)if(key in setup)spec[key]=setup[key];
 }else if(drive==='bldc'){
  const units=bldc[id];
  spec.unit=russian&&id==='prod24'?'ru9':units[Math.floor(index/frames.length)%units.length][0];
  if(spec.unit==='ru9')spec.wire9=[29,31,28][index%3];
  const race=Math.floor(index/frames.length);
  const boards=choices(id,spec).board[1];
  spec.board=boards[(1+race+index)%boards.length];
  const options=choices(id,spec);
  if(options.program){
   const programs=options.program[1];
   spec.program=programs[index%programs.length];
  }else{
   spec.esc=index%2?'normal':'fast';
   spec.escBrake=index%3?100:80;
  }
 }else{
  spec.airGap=[.15,.2,.25][index%3];spec.segments=[8,6,10,16][index%4];
  spec.motor=['stock','rpm','torque'][index%3];
  if(salon12(id,frame)){
   const n=Math.floor(index/frames.length);
   spec.can=['o','u','ul'][n%3];
   spec.arm12=['box','hand','ps'][n%3];
  }else if(id==='prod24'){
   spec.can=['o','ul','u','ps16'][index%4];
   spec.arm12=['box','ps','hand'][index%3];
  }
  if(id==='junior24')spec.can=Math.floor(index/frames.length)%2?'d16':'ps16';
  spec.timing=id==='prod24'||salon12(id,frame)?[38,42,45][index%3]:[24,26][index%2];
  if(index%2){
   spec.arm='ps';
   spec.rotor=id==='es24'?'s300':id==='es32'?'h300':'h240';
  }
  if(id==='g7'){
   spec.segments=index%2?24:20;spec.timing=[34,36,38,40][index%4];
   spec.rotor=index%5===2?'g485':index%3?'g350':'g330';
   if(spec.rotor==='g485')spec.segments=28;
  }
  const options=choices(id,spec);
  if(options.spring){
   const parts=options.spring[1],grades=options.carbon[1];
   spec.spring=parts[index%parts.length];spec.carbon=grades[index%grades.length];
   spec.shunts=['stock','braid','silver'][index%3];
  }
  if(hawkClass(id)){
   if(russian)spec.motor='stock';
   spec.arm=['m3','ps','hk'][index%3];spec.endbell=index%2?'ps4011':'m3e';
   spec.shunts=index%3?'braid':'stock';
  }
  if(id!=='junior24'&&!productionFrameClass(id)&&!usesFalcon(id,frame)&&!salon12(id,frame)){
   // Every third entrant has an open Formula motor. Vary the rotor
   // within that frame rather than selecting it by the frame index.
   const build=Math.floor(index/frames.length);
   if(id==='f132')spec.rotor=['h235','h240','s235'][build%3];
   const {shaft,motor,segments}=choices(id,spec);
   if(id==='f132'){
    if(segments)spec.segments=segments[1].length===1?segments[1][0]:segments[1][1+(build-1)%(segments[1].length-1)];
    else delete spec.segments;
   }
   // Normal 1/32 and Formula entries use different winds even on the
   // shared M255F-E. Keep the 45-turn F1 wind out of a Euro sprint.
   const winds=id==='f132'?['stock','t45g29','t47g29','t46g30']:
    motor[1].filter(m=>!['t45g29','rpm','torque'].includes(m));
   const valid=winds.filter(m=>motor[1].includes(m));
   spec.motor=valid[index%valid.length];spec.shaft=shaft[1][index%shaft[1].length];
  }
  if(options.coverSeat){
   const parts=choices(id,spec);
   const seats=parts.driveSeat[1];
   spec.driveSeat=seats[index%seats.length];
   if(index%2)spec.coverShim=100;
  }
 }
 const car=tunedProfile(id,same?tyres:'black',spec);
 if(russian&&car.kit.issues.length)throw Error('opponent inspection');
 return car;
}
// Store the accepted configuration, not a generator seed. The exact same
// motor, gear pair and tyres travel with the pilot after every lane change.
export function fieldEntries(player,count,level,mode,russian,course,lane){
 return Array.from({length:count},(_,i)=>{
  if(!i)return null;
  const {tyres,setup,shell}=opponent(player,i-1,mode,russian,course,lane,level);
  return {tyres,setup,level,...(shell?{shell}:{})};
 });
}
export function equipmentLine(car,compact=false){
 const {setup:s,kit:k}=car;
 if(compact){
  const frame=({one:'СТ · 2 детали',split:'СТ · 3 детали',kolhoza:'KOLHOZA',c1:'JK C1',c5:'JK C5',c25:'JK C25',c26:'JK C26',c26t:'JK C26T',c95:'JK C95',champion:'Turbo Flex',flexi2:'Parma 595',parma:'Parma 575',genesis:'Genesis',salon:'Salon-12',
   mack:'Mack',h16:'Horky 16',horky:car.id==='es24'?'Horky 20':'Horky',dubick:'Dubick'})[s.frame]??k.frame;
  const motor=usesFalcon(car.id,s.frame)?'ZHB':k.brushless?(s.unit==='ru9'?'9T':k.kv+' Kv'):k.can?(k.can.group===16?(k.can.code==='d16'?'16D':'S16D'):s.arm12==='ps'?'PS-3006':s.arm12==='hand'?'H12 '+s.timing+'°':'X-12 '+s.can.toUpperCase()):armatureLabel(k.armature)??(k.hawk?.replacement?'PS-4016':'M3A');
  return frame+' · '+motor+' · '+s.pinion+'/'+s.spur;
 }
 return [k.frame,escLabel(k),k.brushless?k.name:armatureLabel(k.armature)??k.name,arm12Label(k.can),k.hawk?.bell,brushLabel(k),axialLabel(k),barLabel(k),braceLabel(k),
  s.segments&&s.segments+' сегм.',s.timing!=null&&!k.can&&s.timing+'°',
  s.airGap&&'зазор '+s.airGap.toFixed(2).replace('.',',')+' мм',
  k.coil&&coilLabel(k.coil),gearLabel(s),'крыло '+car.wind.rear.toFixed(2).replace('.',',')+' мм',car.wheels.rim.name+' Ø '+car.wheels.rim.diameter+' · Ø '+(2*car.wheels.radius).toFixed(2)+' мм · '+({normal:'обычная',dry:'сухая',sticky:'цепкая'})[s.treatment],car.tyres==='colour'?'цветная':''].filter(Boolean).join(' · ');
}

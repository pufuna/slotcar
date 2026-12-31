import {coilLabel} from './winding.js';
import {partsMode,partsPicker} from './parts-controls.js';
import {partsRival} from './rival-parts.js';
import {armatureLabel} from './equipment.js';
import {motorTrials,motorTrial} from './motor-trials.js';
import {abilities,trialLap,opponent,pilotNames,equipmentLine,equipmentModes} from './opponents.js';
import {sequence} from './lanes.js';
import {styleFor} from './pilot-style.js';
import {nextLane} from './heat.js';
import {laneNumber,laneColor} from './track.js';
const $=id=>document.getElementById(id);
const levels=abilities.map((label,i)=>[String(i/2),label]);
const options=Object.entries(equipmentModes);
const select=(s,items,v)=>{
 s.replaceChildren(...items.map(([value,name])=>new Option(name,value)));
 s.value=String(v);
 if(s.selectedIndex<0)s.selectedIndex=0;
};
const controls=['botCount','botLaps','botMinutes','botLevel','botCars'];
export const practiceSelected=()=>$('practiceMode').getAttribute('aria-pressed')==='true';
const setKey='slotcar-quick-v1';
function read(){
 try{return JSON.parse(localStorage.getItem(setKey))??{}}catch{return {}}
}
export function initRivals(){
 const saved=read();
 for(const key of ['botLevel','tourLevel'])select($(key),levels,1);
 for(const key of ['botCars','tourCars'])select($(key),options,'match');
 $('practiceMode').setAttribute('aria-pressed',saved.practice===true);
 for(const key of controls){
  const field=$(key);
  if([...field.options].some(o=>o.value===saved[key]))field.value=saved[key];
 }
}
const seconds=ms=>Number.isFinite(ms)?(ms/1000).toFixed(3).replace('.',',')+' с':'Нет времени';
function referenceMotor({kit,setup:s}){
 const parts=[armatureLabel(kit.armature)??kit.name];
 if(s.segments)parts.push('сегменты '+s.segments);
 if(s.timing!=null)parts.push((s.arm12==='ps'?'≈ ':'')+s.timing+'°');
 if(kit.coil)parts.push(coilLabel(kit.coil));
 if(s.airGap)parts.push('зазор '+s.airGap.toFixed(2).replace('.',',')+' мм');
 return parts.join(' · ');
}

export function quickGrid(player,lane,course){
 const venue=course.id;
 const count=$('botCount'),want=Number(count.value);
 count.replaceChildren(...Array.from({length:course.lanes-1},(_,i)=>new Option(i+1,i+1)));
 count.value=Math.min(want||3,course.lanes-1);
 const rows=$('botGrid'),level=$('botLevel'),cars=$('botCars');
 // Cache only while this grid, player and test lane stay the same.
 const laps=new Map(),base=player.id+'/'+player.setupKey;
 const measure=profile=>{
  if(!laps.has(profile))laps.set(profile,Math.round(trialLap(profile,course,lane,2)*1000));
  return laps.get(profile);
 };
 const picker=partsPicker('botParts',player,build);
 let edits=read().edits;
 if(!Array.isArray(edits))edits=[];
 function save(){
  const data=Object.fromEntries(controls.map(key=>[key,$(key).value]));
  try{localStorage.setItem(setKey,JSON.stringify({...data,edits,practice:practiceSelected()}))}catch{}
 }
 function summary(){
  $('botGridReset').disabled=!edits.some(x=>x?.level||x?.mode||x?.trial);
  const custom=!!rows.querySelector('.partsTest')||cars.value==='parts';
  picker(custom);
  const testing=rows.querySelector('.motorTest');
  $('botReference').hidden=!testing;
  if(testing){
   const laneNo=laneNumber(lane,course);
   $('testLane').textContent='Дорожка '+laneNo;
   $('testTime').textContent=seconds(measure(player));
   $('testCar').textContent='Твой мотор · '+referenceMotor(player);
   $('testConditions').textContent='Сравниваем вторые круги на чистой дорожке. Пилот — «Эксперт», тормоз 55%.';
   $('botChoice').textContent=motorTrials(player).length?
    'Зелёным отмечены сборки, которые прошли круг быстрее твоей. Уровень пилотов и их дорожки учитываются только в гонке.':
    'Для этого двигателя нет сменных вариантов. Соперники поедут на копиях твоей машины.';
   save();return;
  }
  $('botChoice').textContent=custom?'Без отметок боты повторят твою сборку. Личный выбор для каждого бота важнее общего.':
   edits.slice(0,+$('botCount').value).some(e=>(e?.mode||cars.value)==='gears')?
   'При подборе передачи бот пробует до семи пар на своей дорожке и сравнивает вторые круги без схода. Остальные детали как у тебя.':
   'У каждого пилота своя манера езды. Можно поменять уровень и машину. В заезде открой таблицу и выбери пилота, чтобы сравнить круги.';
  save();
 }
 function build(){
  const used=[lane];
  rows.replaceChildren();
  for(let i=0;i<Number($('botCount').value);i++){
   const index=nextLane(used,course.lanes);used.push(index);
   const name=pilotNames[i],row=document.createElement('div'),chip=document.createElement('i');
   const label=document.createElement('div'),info=document.createElement('span');
   const skill=document.createElement('select'),kit=document.createElement('select');
   chip.style.background=laneColor(index,venue);
   chip.textContent=laneNumber(index,venue);
   chip.style.color=[2,4,6].includes(+chip.textContent)?'#152032':'white';
   const result=document.createElement('span'),trial=document.createElement('select');
   result.className='motorResult';result.hidden=trial.hidden=true;
   trial.id='rivalTrial'+i;
   trial.setAttribute('aria-label',name+' · Вариант мотора');
   const style=styleFor(i+1),trait=document.createElement('em');
   trait.textContent=style.label;trait.title=style.description;
   label.append(name,trait,result,info,trial);
   skill.id='rivalLevel'+i;kit.id='rivalCar'+i;
   skill.setAttribute('aria-label',name+' · Уровень');kit.setAttribute('aria-label',name+' · Модель');
   select(skill,[['','Общий'],...levels],edits[i]?.level??'');
   select(kit,[['','Общая'],...options],edits[i]?.mode??'');
   skill.options[0].text='Как у всех';
   kit.options[0].text='Как у всех';
   const refresh=()=>{
    const mode=kit.value||cars.value,test=mode==='trials';
    row.classList.toggle('partsTest',mode==='parts');
    if(mode==='parts')picker(true);
    row.classList.toggle('motorTest',test);
    if(test&&!trial.options.length){
     const variants=motorTrials(player);
     const code=edits[i]?.base===base?edits[i]?.trial:'';
     const auto=motorTrial(player,i,false);
     select(trial,[['',auto?auto.name:'Как у меня'],...variants.filter(t=>t!==auto).map(t=>[t.code,t.name])],code);
    }
    const {profile,testMotor,partSummary}=gridPilot(player,i,course,index);
    trial.hidden=!test||!testMotor;result.hidden=!test;trait.hidden=test;
    info.hidden=!trial.hidden;
    edits[i]={level:skill.value,mode:kit.value,...(test&&trial.value?{base,trial:trial.value}:{})};
    info.title=equipmentLine(profile);
    info.textContent=partSummary||info.title;
    if(test){
     const current=measure(profile),delta=current-measure(player);
     const diff=!Number.isFinite(delta)?'':delta===0?'равно':(delta>0?'+':'−')+seconds(Math.abs(delta));
     result.textContent=seconds(current)+(diff?'  '+diff:'');
     result.classList.toggle('faster',Number.isFinite(delta)&&delta<0);
     const variant=motorTrial(player,i,false,trial.value);
     trial.title=variant?variant.original+' → '+variant.name:'';
    }
    skill.title=abilities[2*Number(skill.value||level.value)];
    kit.title=equipmentModes[kit.value||cars.value];
    skill.classList.toggle('override',!!skill.value);
    kit.classList.toggle('override',!!kit.value);
   };
   row.append(chip,label,skill,kit);rows.append(row);
   refresh();skill.onchange=kit.onchange=trial.onchange=()=>{refresh();summary()};
  }
  summary();
 }
 $('botCount').onchange=level.onchange=cars.onchange=build;
 function format(practice){
  $('practiceMode').setAttribute('aria-pressed',practice);
  $('sprintMode').setAttribute('aria-pressed',!practice);
  $('practiceLength').hidden=$('practiceInfo').hidden=!practice;
  $('sprintLength').hidden=practice;
  $('botTitle').textContent=practice?'Тренировка с ботами':'Гонка с ботами';
  $('botGo').textContent=practice?'Начать тренировку':'На старт';
  const order=sequence(course.lanes),i=order.indexOf(laneNumber(lane,course));
  $('practiceInfo').textContent=+$('botMinutes').value?
   'После каждого отрезка — пауза. Переход всей группы по дорожкам '+order.slice(i).concat(order.slice(0,i)).join(' → ')+'.':
   'Без ограничения времени. Меняй дорожки всей группой через L или цифры. В паузе выбери пилота, чтобы сравнить круги.';
  save();
 }
 $('practiceMode').onclick=()=>format(true);
 $('sprintMode').onclick=()=>format(false);
 $('botMinutes').onchange=()=>format(true);
 format(practiceSelected());
 $('botLaps').onchange=save;
 $('botGridReset').onclick=()=>{edits=[];build()};
 build();
}
export function gridPilot(player,i,course,lane){
 const level=Number($('rivalLevel'+i).value||$('botLevel').value);
 const mode=$('rivalCar'+i).value||$('botCars').value;
 if(mode==='parts'){
  const {profile,changes}=partsRival(player,i,partsMode(mode,'botParts').parts);
  return {profile,level,partSummary:changes.join(' · ')||'Как у меня'};
 }
 if(mode==='trials'){
  const option=motorTrial(player,i,false,$('rivalTrial'+i).value);
  return {profile:option?.car??player,testMotor:option?.name,level};
 }
 return {profile:opponent(player,i,mode,false,course,lane,level),level};
}

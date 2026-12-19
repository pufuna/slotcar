import {abilities,opponent,pilotNames,equipmentLine,equipmentModes} from './opponents.js';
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
const controls=['botCount','botLaps','botLevel','botCars'];
const setKey='slotcar-quick-v1';
function read(){
 try{return JSON.parse(localStorage.getItem(setKey))??{}}catch{return {}}
}
export function initRivals(){
 const saved=read();
 for(const key of ['botLevel','tourLevel'])select($(key),levels,1);
 for(const key of ['botCars','tourCars'])select($(key),options,'match');
 for(const key of controls){
  const field=$(key);
  if([...field.options].some(o=>o.value===saved[key]))field.value=saved[key];
 }
}
export function quickGrid(player,lane,course){
 const venue=course.id;
 const count=$('botCount'),want=Number(count.value);
 count.replaceChildren(...Array.from({length:course.lanes-1},(_,i)=>new Option(i+1,i+1)));
 count.value=Math.min(want||3,course.lanes-1);
 const rows=$('botGrid'),level=$('botLevel'),cars=$('botCars');
 let edits=read().edits;
 if(!Array.isArray(edits))edits=[];
 function save(){
  const data=Object.fromEntries(controls.map(key=>[key,$(key).value]));
  try{localStorage.setItem(setKey,JSON.stringify({...data,edits}))}catch{}
 }
 function summary(){
  $('botGridReset').disabled=!edits.some(x=>x?.level||x?.mode);
  $('botChoice').textContent=edits.slice(0,+$('botCount').value).some(e=>(e?.mode||cars.value)==='gears')?
   'При подборе передачи бот пробует до семи пар на своей дорожке и сравнивает вторые круги без схода. Остальные детали как у тебя.':
   'Для каждого пилота можно выбрать уровень и машину. «Мой мотор» оставляет твой двигатель, а шасси и передачи могут отличаться.';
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
   label.append(name,info);
   skill.id='rivalLevel'+i;kit.id='rivalCar'+i;
   skill.setAttribute('aria-label',name+' · Уровень');kit.setAttribute('aria-label',name+' · Модель');
   select(skill,[['','Общий'],...levels],edits[i]?.level??'');
   select(kit,[['','Общая'],...options],edits[i]?.mode??'');
   skill.options[0].text='Как у всех';
   kit.options[0].text='Как у всех';
   const refresh=()=>{
    edits[i]={level:skill.value,mode:kit.value};
    const profile=opponent(player,i,kit.value||cars.value,false,course,index,Number(skill.value||level.value));
    info.title=info.textContent=equipmentLine(profile);
    skill.title=abilities[2*Number(skill.value||level.value)];
    kit.title=equipmentModes[kit.value||cars.value];
    skill.classList.toggle('override',!!skill.value);
    kit.classList.toggle('override',!!kit.value);
   };
   refresh();skill.onchange=kit.onchange=()=>{refresh();summary()};
   row.append(chip,label,skill,kit);rows.append(row);
  }
  summary();
 }
 $('botCount').onchange=level.onchange=cars.onchange=build;
 $('botLaps').onchange=save;
 $('botGridReset').onclick=()=>{edits=[];build()};
 build();
}
export function gridPilot(player,i,course,lane){
 const level=Number($('rivalLevel'+i).value||$('botLevel').value);
 const mode=$('rivalCar'+i).value||$('botCars').value;
 return {profile:opponent(player,i,mode,false,course,lane,level),level};
}

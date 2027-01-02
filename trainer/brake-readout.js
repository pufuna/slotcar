import {brakeBands,brakeMap,runout} from './exit-braking.js';
import {beforeExit,exitReason} from './exit-trace.js';

const $=id=>document.getElementById(id);
const set=(id,value)=>{const node=$(id);if(node.textContent!==value)node.textContent=value};
const cm=m=>Math.round(Math.abs(m)*100)+' см';

// Only this strip describes the hypothetical drive. The picture, sound,
// time and controller readings always belong to the original recording.
export function brakeReading(clip){
 const map=clip.braking?.map;
 if(!map)return '';
 const i=Math.floor(clip.frame),cell=clip.frame>clip.exit?null:map.cells[i];
 let where='Расчёт сброса',outcome='';
 if(clip.frame>clip.exit)outcome='Модель уже вне паза';
 else if(i<map.first)outcome='Нет начальных данных';
 else if(!cell)outcome='Газ уже отпущен';
 else{
  where=i===clip.exit?'Сброс на шаге вылета':'Сброс за '+cm(cell.distance)+' до вылета';
  const position=Math.abs(cell.past)<.005?'в той же точке':
   cell.past<0?'на '+cm(cell.past)+' раньше':'на '+cm(cell.past)+' дальше';
  if(cell.status==='clear')outcome='Проходит ещё '+cm(runout)+' в пазу';
  else if(cell.status==='timeout')outcome='За 2 с не доехала до цели';
  else outcome=(cell.status==='off'?'Вылет ':'Остановка ')+position;
 }
 set('brakeAt',cell?'Расчёт · '+where:where);set('brakeOutcome',outcome);
 $('brakeOutcome').dataset.result=cell?.status??'';
 return ', '+where+', '+outcome;
}

export async function beginBraking(clip,active,seek){
 const current=clip.braking={};
 const same=()=>active()&&clip.braking===current;
 const from=clip.frame;
 set('brakeCause',exitReason(clip.report));
 set('brakeAt','Сброс до нуля');
 set('brakeOutcome','Расчёт по записи…');
 $('brakeOutcome').dataset.result='';
 $('brakeJump').hidden=$('brakeNone').hidden=true;
 for(const id of ['brakeClear','brakeShort','brakeOff'])$(id).setAttribute('d','');
 const map=await brakeMap(clip.report,same);
 if(!same()||!map)return;
 current.map=map;
 const {latest,last}=map,paths=brakeBands(map,clip.end);
 $('brakeClear').setAttribute('d',paths.clear);
 $('brakeShort').setAttribute('d',paths.short);
 $('brakeOff').setAttribute('d',paths.off);
 if(latest>=0){
  const ms=Math.round(beforeExit(clip.report,latest));
  set('brakeJump',ms?'Последний сброс · −'+ms+' мс':'Последний сброс · 0 мс');
  $('brakeJump').hidden=false;
 }else $('brakeNone').hidden=false;
 // A scrub or a play command during the calculation takes precedence.
 if(!clip.playing&&clip.frame===from)seek(latest>=0?latest:last);
 else clip.dirty=true;
}

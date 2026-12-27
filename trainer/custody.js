import {canPrepare,entryNumber,isProduction,qualifyingRuns} from './ru-race.js';
import {freshClearance} from './wear.js';
import {dt} from './simulation.js';
import {laneNumber} from './track.js';

// §§ 2.3.7–12. The race director, not the workshop, issues the sealed
// configuration. Independent groups are simulated on separate boards.
export function callPlan(series){
 const {config,phase,round,done,tried,groups}=series;
 const group=groups.findIndex(g=>g.includes(0));
 if(!config.russian||done||group===-1)return;
 const qual=phase==='qual';
 if(!qual&&(round||tried))return; // Lane transfer or warm-up already issued.
 const ids=qual?groups[0].slice().sort((a,b)=>series.pilots[a].call-series.pilots[b].call):groups[group];
 return {group,ids,qual,attempts:qual?qualifyingRuns(config):1,
  call:qual?series.pilots[0].call:null,number:entryNumber(config,0),
  practice:canPrepare(series),warmup:!qual&&!config.byDistance};
}

// Keep a dispatch log independent of lap scoring. Each row contains only
// cars that were called. A lane change is not a return to storage.
export function handover(heat){
 const {series,phase,round,practice,trial,qual}=heat;
 if(!series.config.russian||series.done)return;
 const closes=!trial&&(qual||round===(series.config.laneCount??8)-1);
 const action=practice?'practice':trial?'warmup':qual?'qual':closes?'return':round?'move':'start';
 const log=series.handover??=[];
 log.push({action,phase,round,seconds:Math.max(0,heat.tick)*dt,
  slots:heat.sessions.map(s=>s?laneNumber(s.index,s.course):0)});
}

// §4.2.12: qualifying and the first racing series are a single unit.
// On re-admission keep a legal pair, even if it has already been used.
// Fitting a matching pair below the gauge is a simulated workshop step
// at the boundary between series, never at a lane swap or after warm-up.
export function readmit(heat){
 const {series}=heat;
 if(!series.config.russian||series.done||heat.qual||series.round!==0||
   (heat.trial&&!heat.practice)||(!heat.practice&&heat.phase===series.phase))return;
 const note=series.handover.at(-1);
 for(const id of series.groups.flat()){
  const pilot=series.pilots[id],last=pilot.history.at(-1);
  if(!last||last.phase==='qual')continue;
  const tyres=heat.sessions[id].tyres;
  if(tyres.clearance+1e-8>=freshClearance)continue;
  (note.newPair??={})[id]=tyres.clearance;
  if(!heat.practice&&last.condition)last.condition.newPair=true;
  Object.assign(pilot,{wear:0,exposure:0,split:0});
 }
}

export function custodyNote(heat){
 const {series,qual,practice,trial,results,spectator}=heat;
 if(!series.config.russian)return '';
 if(series.done)return 'Судья принял модели. Итоги объявлены, модели можно забрать.';
 if(spectator||series.eliminated?.includes(0))return 'Ваша модель у судьи до объявления итогов. Доступно наблюдение.';
 if(!trial&&results&&series.pilots[0].pendingRepair)return 'Модель снята. На время смены дорожек ремонт приостановлен.';
 if(!results){
  if(heat.player?.servicing)return 'Модель у механика. Во время паузы ремонт приостановлен.';
  if(practice)return 'Модель выдана для тренировки. Дорожка закреплена. Круги вне зачёта, износ сохраняется.';
  if(trial)return 'Модель выдана на пробную минуту. Круги вне зачёта, износ сохраняется.';
  return qual?'Судья выдал модель на квалификацию. После попытки судья заберёт её в закрытую зону.':'Модель на трассе до окончания серии заездов группы.';
 }
 if(practice)return 'Тренировка завершена. Модель сдана судье перед вызовом группы.';
 if(trial)return 'Модель остаётся у пилота до старта на этой же дорожке.';
 if(!qual&&heat.round<(series.config.laneCount??8)-1)return 'Смена дорожки. Модель остаётся у пилота.';
 return 'Модель принята в закрытую зону. '+(series.phase==='qual'?'Следующая выдача по повторному вызову.':
  canPrepare(series)?'Доступна подготовка перед серией.':isProduction(series.config.model)?
   'Production выдадут при вызове вашей группы.':'Следующая выдача по вызову судьи.');
}

import {finishId,liveryFor,racePaint} from './paint.js';

// §4.2.8. Both shells share one immutable specification and participant
// number. 'other' contains only the damage on the shell off the car.
export function bodyCard(car,paint,entry){
 if(car.kit.issues.length||!Number.isInteger(entry)||entry<1||entry>40)return;
 const finish=finishId(liveryFor(car.id,paint),car.shell);
 return {model:car.id,frame:car.setup.frame,entry,finish};
}
export function matchesCard(a,b){
 return !!a&&!!b&&a.entry===b.entry&&a.model===b.model&&a.frame===b.frame&&a.finish===b.finish;
}
export function inspectBodies(car,paint,entry,second){
 const card=bodyCard(car,paint,entry);
 if(!card||second&&!matchesCard(card,second))return;
 return second?{...card,active:1,other:{body:0}}:{...card,active:1};
}
export function copyBodies(set){
 return set?.other?{...set,other:{...set.other}}:set&&{...set};
}
export function issuedPair(heat,s){
 const set=s.shells;
 if(!set?.other||![1,2].includes(set.active)||!heat.series.config.russian)return false;
 const issued=heat.series.pilots[s.pilotId]?.shells;
 if(!issued?.other||!matchesCard(issued,set))return false;
 const finish=racePaint(heat.series,s.pilotId);
 return (s.raceColour??finish)===finish&&matchesCard(set,bodyCard(s.car,finish,s.entry));
}

const fields=['body','shift','foldL','foldR','tearL','tearR'];
export function exchangeBody(s){
 const {shells,damage}=s,taken={};
 for(const k of fields){
  if(damage[k]!=null)taken[k]=damage[k];
  if(shells.other[k]==null)delete damage[k];
  else damage[k]=shells.other[k];
 }
 shells.other=taken;
 shells.active=3-shells.active;
}
export const tear=d=>Math.max(d.tearL??0,d.tearR??0);
export const shellName=n=>n===1?'Основной':'Запасной';
export function mountLabel(d){
 const pct=x=>x>0&&x<.005?'<1%':Math.round((x??0)*100)+'%';
 return 'Л '+pct(d.tearL)+' · П '+pct(d.tearR);
}

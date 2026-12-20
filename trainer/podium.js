import {entryNumber} from './ru-race.js';
import {standings} from './heat.js';
import {laneNumber} from './track.js';
import {finishId,liveries,liveryFor} from './paint.js';
import {finalRows} from './competition.js';

// Keep a compact, independent photograph of the result. A later workshop
// change must never respray a car from an earlier round of the season.
export function sprintPodium(cars,name,paint,online=false){
 if(cars.length<2||cars[0].finish==null||online&&cars.some(c=>c.finish==null))return;
 const {course,car}=cars[0];
 const drivers=standings(cars).slice(0,3).map(s=>({
  name:name(s),lane:laneNumber(s.index,course.id),paint:paint(s),
  setup:s.car.setup,tyres:s.car.tyres,laps:s.laps.length,finish:s.finish??null,
  best:s.laps.reduce((best,l)=>Math.min(best??Infinity,l.time),null)
 }));
 return {course:course.id,model:car.id,mode:online?'С друзьями':'Гонка с ботами',
  snapshot:!online&&cars.some(s=>s.finish==null),drivers};
}

// Same group-relative paint selection in the hall and on the podium,
// including another group's cars which weren't visible on this client.
export function racePaint(series,id){
 const {model,paint,shell,opponents}=series.config;
 const own=liveryFor(model,paint);
 if(!id)return finishId(own,shell);
 const group=series.groups.find(g=>g.includes(id));
 const slot=group.filter(i=>i!==0).indexOf(id);
 const colours=liveries.filter(s=>s.id!==(own.colour??own.id));
 return finishId(colours[slot%colours.length],opponents?.[id]?.shell);
}

export function cupPodium(series){
 if(!series?.done||series.phase!=='final')return;
 const c=series.config;
 const drivers=finalRows(series).slice(0,3).map(r=>{
  const spec=c.opponents?.[r.id]??c;
  return {name:r.name,entry:entryNumber(c,r.id),lane:series.pilots[r.id].history.at(-1)?.lane,paint:racePaint(series,r.id),
   setup:spec.setup,tyres:spec.tyres,laps:r.laps,part:r.part,best:r.best};
 });
 if(drivers.length<2)return;
 const mode=c.career?'Карьера · сезон '+c.career.season:c.russian?'Соревнования':'Клубный кубок';
 return {course:c.course,model:c.model,mode,drivers,defaultPaint:!c.paint};
}

// Dimensions in mm, derived from the visible model bounding boxes. The
// rotating footprint fits every heading without moving neighbouring cars.
export function podiumLayout(boxes){
 const size=Math.max(...boxes.map(b=>Math.hypot(b.x,b.z)));
 const width=size*1.065;
 return boxes.map((b,i)=>({
  x:width*(boxes.length===2?(i?-.5:.5):[0,-1,1][i]),
  height:width*[.45,.29,.185][i],width:width*.986,depth:width*.975
 }));
}

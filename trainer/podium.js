import {entryNumber} from './ru-race.js';
import {validOutfit} from './driver-outfit.js';
import {driverId,rosterFace} from './driver-style.js';
import {standings} from './heat.js';
import {laneNumber} from './track.js';
import {racePaint} from './paint.js';
export {racePaint};
import {finalRows} from './competition.js';

// Keep a compact, independent photograph of the result. A later workshop
// change must never respray a car from an earlier round of the season.
export function sprintPodium(cars,name,paint,online=false,local=cars[0]){
 if(cars.length<2||cars[0].finish==null||online&&cars.some(c=>c.finish==null))return;
 const {course,car}=cars[0];
 const drivers=standings(cars).slice(0,3).map(s=>({
  appearance:driverId(s,s===local),outfit:s.pilotStyle?0:validOutfit(s.outfit),
  name:name(s),lane:laneNumber(s.index,course.id),paint:paint(s),
  setup:s.car.setup&&{...s.car.setup},tyres:s.car.tyres,laps:s.laps.length,finish:s.finish??null,
  best:s.laps.reduce((best,l)=>Math.min(best??Infinity,l.time),null)
 }));
 return {course:course.id,model:car.id,mode:online?'С друзьями':'Гонка с ботами',
  snapshot:!online&&cars.some(s=>s.finish==null),drivers};
}

export function cupPodium(series){
 if(!series?.done||series.phase!=='final')return;
 const c=series.config;
 const drivers=finalRows(series).slice(0,3).map(r=>{
  const spec=c.opponents?.[r.id]??c;
  const appearance=r.id?rosterFace(r.name)||r.id:0;
  return {name:r.name,appearance,outfit:r.id?0:validOutfit(c.outfit),entry:entryNumber(c,r.id),lane:series.pilots[r.id].history.at(-1)?.lane,paint:racePaint(series,r.id),
   setup:spec.setup&&{...spec.setup},tyres:spec.tyres,laps:r.laps,part:r.part,best:r.best};
 });
 if(drivers.length<2)return;
 const mode=c.career?'Карьера · сезон '+c.career.season:c.russian?'Соревнования':'Клубный кубок';
 return {course:c.course,model:c.model,mode,drivers,defaultPaint:!c.paint};
}

// The poster, hit testing and the two 3D stages put second place on
// the left. The result data and the buttons remain in finishing order.
const pair=Object.freeze([1,0]),trio=Object.freeze([1,0,2]);
export const podiumOrder=n=>n===2?pair:trio;
export function podiumPick(n,x,y){
 if(!(x>=0&&x<1&&y>=.147&&y<1))return null;
 return podiumOrder(n)[Math.floor(n*x)];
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

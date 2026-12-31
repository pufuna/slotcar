import {laneNumber} from './track.js';

export const raceViews=['pilot','all','chase','hood'];
export const viewTitle={stations:'Зона пилотов',pilot:'С места пилота',all:'Вся трасса',chase:'Погоня',hood:'С модели'};
export const alternate={stations:'Весь ряд',pilot:'Другой масштаб',all:'Вид сверху',chase:'Другая дистанция',hood:'Другой угол обзора'};
export const onTrack=s=>s.finish==null&&!(s.clock+1e-8<s.pitTime);
const stationLabels=['Зона пилотов','Весь ряд','Пульт крупно','В полный рост'];
export const nextStationLens=index=>(index+1)%stationLabels.length;
export const viewLabel=(mode,alt)=>mode==='stations'?stationLabels[+alt]:
 viewTitle[mode]+(alt?' · '+alternate[mode]:'');
export function lensFor(mode,alt,zoom,prefs){
 if(!alt)return {zoom,prefs};
 if(mode==='pilot')zoom=zoom<1.4?Math.min(2.1,zoom*1.5):Math.max(.8,zoom/1.5);
 if(mode==='chase')prefs={...prefs,chaseGap:prefs.chaseGap>31?22:41};
 if(mode==='hood')prefs={...prefs,roadFov:prefs.roadFov>68?52:84};
 return {zoom,prefs};
}

// Keep the camera's identity separate from the driver and the heat's
// scoring focus. Lane indices do not necessarily run from red to black.
export class RaceView{
 constructor(){this.reset()}
 reset(){
  this.rival=null;this.alternate=false;this.stations=false;this.stationLens=0;
 }
 toggleStations(){
  this.stations=!this.stations;this.stationLens=0;
 }
 changeLens(){
  if(this.stations)this.stationLens=nextStationLens(this.stationLens);
  else this.alternate=!this.alternate;
 }
 current(own){return this.rival??own}
 // Pilots always listen from their own post. When spectating, swap
 // the selected finalist with the original subject in the mix only.
 audio(own,opponents,spectator){
  if(!spectator||!this.rival)return {listener:own,field:opponents};
  const listener=this.rival;
  return {listener,field:opponents.map(o=>o.rival===listener?{rival:own}:o)};
 }
 select(own,opponents,course,direction){
  if(!direction){this.rival=null;return own}
  const order=[own,...opponents.map(o=>o.rival)].filter(onTrack)
   .sort((a,b)=>laneNumber(a.index,course)-laneNumber(b.index,course));
  const at=order.indexOf(this.current(own)),n=order.length;
  const next=at<0?order[direction>0?0:n-1]:order[(at+direction+n)%n];
  this.rival=next&&next!==own?next:null;
  return this.current(own);
 }
 // A competing pilot returns to their own post. A spectator can
 // stay on the circuit if the original model is in service.
 reconcile(own,opponents,course,spectator){
  const was=this.current(own);
  if(this.rival&&(!onTrack(was)||!opponents.some(o=>o.rival===was)))this.rival=null;
  if(spectator&&!this.rival&&!onTrack(own))this.select(own,opponents,course,1);
  return was!==this.current(own);
 }
}

export function raceKey(e){
 if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
 switch(e.code){
  case 'F1':return 'help';
  case 'F2':return 'cycle';
  case 'F3':return 'info';
  case 'F4':return 'lens';
  case 'F5':return e.shiftKey?'prev':'next';
  case 'Home':return 'home';
  case 'F6':return 'mute';
  case 'F7':return 'stations';
  case 'KeyT':return 'showOrder';
  case 'KeyI':return 'showCondition';
  case 'KeyN':return 'showNames';
  case 'KeyH':return 'hud';
  case 'F9':return 'shot';
 }
}

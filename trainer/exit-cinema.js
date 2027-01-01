import {drivingCorner,closeCorner,prepareCorner,cornerKey,pauseCorner,drawCorner} from './corner-play.js';
import {dt} from './simulation.js';
import {releaseFrame,endFrame,filmFor,filmPose} from './exit-film.js';
import {filmRPM,railFrames} from './exit-audio.js';
import {lastPress} from './exit-trace.js';
import {driveAngle,filmAngles as labels} from './exit-lens.js';
import {driveMeter,driveReadings} from './drive-meter.js';
import {gripTimeline,tractionReadout} from './exit-grip.js';

const $=id=>document.getElementById(id);
const set=(id,value)=>{const node=$(id);if(node.textContent!==value)node.textContent=value};
const signed=n=>n>0?'+'+n:String(n).replace('-','−');
const rpmFormat=new Intl.NumberFormat('ru-RU');
let stage,clip,audible=true;
export const attachCinema=renderer=>{stage=renderer};
export const screening=()=>!!clip||drivingCorner();
export function closeFilm(back=false){
 if(drivingCorner())return closeCorner(back);
 if(!clip)return;
 const {returnTo,frame,exit}=clip;
 clip.audio?.pause();
 clip=null;
 $('lapBook').classList.remove('screening');
 document.body.classList.remove('screening');
 $('exitCinema').hidden=true;
 for(const id of ['filmToggle','filmAngle','filmRate','filmBack','filmPress','filmExit','filmCursor','filmSound','filmRail','filmLimit','filmPeak']){
  const node=$(id);node.onclick=node.oninput=node.onchange=null;
 }
 stage.close();
 if(back)returnTo(Math.min(exit,Math.round(frame)));
}

function play(on){
 if(!on)clip.audio?.pause();
 clip.playing=on;clip.previous=null;
 set('filmToggle',on?'Пауза':clip.frame>=clip.end?'Сначала':'Пуск');
 $('filmToggle').setAttribute('aria-pressed',String(on));
}
function seek(frame){
 clip.frame=Math.min(clip.end,Math.max(0,frame));
 play(false);clip.dirty=true;
 // A controller can jump and step again before the next rendered frame.
 const cursor=$('filmCursor');
 cursor.value=Math.round(clip.frame);
 cursor.focus({preventScroll:true});
}
export function filmKey(e){
 if(drivingCorner())return cornerKey(e);
 if(!clip||e.altKey||e.ctrlKey||e.metaKey)return;
 const act={KeyT:'filmLimit',KeyP:'filmPeak',Space:'filmToggle',KeyC:'filmAngle',KeyX:'filmPress',KeyY:'filmExit',KeyH:'filmRail',KeyM:'filmSound'}[e.code];
 if(act){
  e.preventDefault();
  if(!e.repeat&&!$(act).hidden)$(act).click();
 }else if(e.target!==$('filmRate')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.code)){
  e.preventDefault();
  seek(e.code==='Home'?0:e.code==='End'?clip.end:Math.round(clip.frame)+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?12:1));
 }
}

export function pauseFilm(){
 pauseCorner();
 if(clip?.playing)play(false);
}

function soundButton(){
 const button=$('filmSound');
 button.disabled=clip.failed;
 button.setAttribute('aria-pressed',String(!clip.failed&&audible));
 button.title=clip.failed?'Звук выключен в игре или недоступен':
  (audible?'Отключить':'Включить')+' звук повтора · M / R3';
 button.setAttribute('aria-label',button.title);
}
function prepareSound(course){
 const active=clip;
 active.loading=true;
 soundButton();
 $('filmSound').onclick=()=>{
  audible=!audible;
  if(!audible)clip.audio?.pause();
  soundButton();
 };
 stage.sound(course,active.track,active.report).catch(()=>null).then(audio=>{
  if(clip!==active)return;
  active.audio=audio;active.loading=false;active.failed=!audio;
  soundButton();
 });
}

export function prepareFilm(course,track,report,lane,position,returnTo,spin){
 const open=$('exitMovie'),film=filmFor(report);
 prepareCorner(stage,course,track,report,film,lane,position,returnTo);
 open.hidden=!stage||!film?.tail.length;
 if(open.hidden)return;
 open.onclick=()=>{
  const exit=releaseFrame(report),end=endFrame(report),press=lastPress(report);
  const from=+position.value;
  if(!stage.open(course,film))return;
  // The graph opens at release. An explicit peak jump must still
  // pause there when the largest excess occurred on that very tick.
  const {peak,start}=spin;
  const focus=(from===peak||from===start)&&(from!==exit||spin.selected);
  const rewind=from===exit&&!focus,angle=focus?driveAngle:0;
  clip={track,report,exit,end,returnTo,hits:railFrames(report),frame:rewind?0:from,dirty:true,angle};
  $('lapBook').classList.add('screening');document.body.classList.add('screening');
  $('exitCinema').hidden=false;
  set('filmTitle',film.car.name+'  /  Дорожка '+lane);
  const input=$('filmCursor');
  input.max=end;input.value=clip.frame;
  input.oninput=()=>seek(+input.value);
  for(const [id,index] of [['filmReleaseMark',exit],['filmPressMark',press]]){
   $(id).hidden=index<0;
   $(id).style.left=(end?100*index/end:0)+'%';
  }
  const {bar,fill,line,starts}=gripTimeline(report,spin,end);
  $('filmOver').setAttribute('d',bar);
  $('filmFill').setAttribute('d',fill);
  $('filmLine').setAttribute('d',line);
  clip.strip=input.parentElement;
  clip.strip.classList.toggle('hasPlot',!!(bar||line));
  $('filmPeak').hidden=peak<0;
  $('filmLimit').hidden=!starts.length;
  const jump=frame=>{
   if(frame==null||frame<0)return;
   clip.angle=driveAngle;set('filmAngle',labels[driveAngle]);seek(frame);
  };
  $('filmPeak').onclick=()=>jump(peak);
  $('filmLimit').onclick=()=>jump(starts.find(i=>i>clip.frame)??starts[0]);
  const marks=$('filmRailMarks');
  marks.replaceChildren();
  for(const frame of clip.hits){
   const mark=document.createElement('i');
   mark.style.left=100*frame/end+'%';marks.append(mark);
  }
  $('filmRail').hidden=!clip.hits.length;
  $('filmRail').onclick=()=>seek(clip.hits.find(i=>i>clip.frame)??clip.hits[0]);
  prepareSound(course);
  $('filmPress').hidden=press<0;
  $('filmPress').onclick=()=>seek(press);
  $('filmExit').onclick=()=>seek(exit);
  $('filmToggle').onclick=()=>{
   if(clip.frame>=end)clip.frame=0;
   play(!clip.playing);clip.dirty=true;
  };
  $('filmBack').onclick=()=>closeFilm(true);
  $('filmRate').onchange=()=>{clip.audio?.pause();clip.previous=null};
  set('filmAngle',labels[angle]);
  $('filmAngle').onclick=()=>{
   clip.angle=(clip.angle+1)%labels.length;
   set('filmAngle',labels[clip.angle]);clip.dirty=true;
  };
  input.focus({preventScroll:true});
  play(rewind&&end>0);
 };
}

// The game loop still reads the gamepad, but the practice clock stays
// paused. Use a separate playback clock anchored to the first drawn pose.
export function drawFilm(now,redraw){
 if(drivingCorner())return drawCorner(redraw);
 if(!clip)return false;
 if(!$('lapBook').open){closeFilm();return false}
 if(document.hidden||!document.hasFocus())pauseFilm();
 if(!clip.dirty&&!clip.playing&&!redraw)return true;
 const {report,track,exit,end}=clip;
 const rate=Number($('filmRate').value);
 // Give the short mix a chance to finish before the first frame moves.
 // Even with a broken audio device the movie never waits indefinitely.
 clip.first??=now;
 if(clip.playing&&clip.previous!=null&&!(audible&&clip.loading&&now-clip.first<200)){
  const elapsed=Math.max(0,Math.min(150,now-clip.previous));
  clip.frame=Math.min(end,clip.frame+elapsed*rate/(1000*dt));
  if(clip.frame>=end)play(false);
 }
 clip.previous=now;clip.dirty=false;
 const view=filmPose(report,track,clip.frame);
 const ms=Math.round((clip.frame-exit)*dt*1000);
 clip.strip.style.setProperty('--cursor',(end?100*clip.frame/end:0)+'%');
 $('filmCursor').value=Math.round(clip.frame);
 set('filmTime',signed(ms)+' мс');
 const hit=clip.hits.some(i=>clip.frame>=i&&clip.frame-i<4);
 set('filmState',hit?'Удар о борт':clip.frame<exit?'В пазу':clip.frame===exit?'Вылет':view.speed>.01?'Скольжение':'Остановка');
 set('filmSpeed',view.speed.toFixed(1).replace('.',','));
 set('filmRPM',rpmFormat.format(filmRPM(report,clip.frame)));
 set('filmGas',view.gas==null?'—':Math.round(view.gas)+'%');
 const demand=tractionReadout(report,clip.frame);
 set('filmPower',demand?.motor??'—');
 set('filmRequest',demand?.traction??'—');
 $('filmRequest').classList.toggle('over',!!demand?.over);
 const excess=driveReadings(view.speed,view.wheel,!demand)[2];
 set('filmSlip',excess==null?'—':(excess/10).toFixed(1).replace('.',','));
 const text=demand?', пульт '+$('filmGas').textContent+', мотор '+demand.motor+
  ', запрос тяги '+demand.traction+' от предела, пробуксовка '+$('filmSlip').textContent+' км/ч':'';
 $('filmCursor').setAttribute('aria-valuetext',signed(ms)+' мс от вылета, '+$('filmState').textContent+text);
 // At the exact transition the recorder still has the last seated
 // sample. Only the subsequent skid lacks a longitudinal comparison.
 driveMeter('filmDrive',clip.angle,view.speed,view.wheel,clip.frame>exit);
 stage.draw(view,track,clip.angle);
 if(clip.playing&&audible)clip.audio?.sync(clip.frame*dt,rate);
 return true;
}

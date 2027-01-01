import {dt} from './simulation.js';
import {releaseFrame,endFrame,filmFor,filmPose} from './exit-film.js';
import {lastPress} from './exit-trace.js';

const $=id=>document.getElementById(id);
const set=(id,value)=>{const node=$(id);if(node.textContent!==value)node.textContent=value};
const signed=n=>n>0?'+'+n:String(n).replace('-','−');
const labels=['За моделью','Сверху','Сбоку'];
let stage,clip;
export const attachCinema=renderer=>{stage=renderer};
export const screening=()=>!!clip;
export function closeFilm(back=false){
 if(!clip)return;
 const {returnTo,frame,exit}=clip;
 clip=null;
 $('lapBook').classList.remove('screening');
 document.body.classList.remove('screening');
 $('exitCinema').hidden=true;
 for(const id of ['filmToggle','filmAngle','filmRate','filmBack','filmPress','filmExit','filmCursor']){
  const node=$(id);node.onclick=node.oninput=node.onchange=null;
 }
 stage.close();
 if(back)returnTo(Math.min(exit,Math.round(frame)));
}

function play(on){
 clip.playing=on;clip.previous=null;
 set('filmToggle',on?'Пауза':clip.frame>=clip.end?'Сначала':'Пуск');
 $('filmToggle').setAttribute('aria-pressed',String(on));
}
function seek(frame){
 clip.frame=Math.min(clip.end,Math.max(0,frame));
 play(false);clip.dirty=true;
 $('filmCursor').focus({preventScroll:true});
}
export function filmKey(e){
 if(!clip||e.altKey||e.ctrlKey||e.metaKey)return;
 const act={Space:'filmToggle',KeyC:'filmAngle',KeyX:'filmPress',KeyY:'filmExit'}[e.code];
 if(act){
  e.preventDefault();
  if(!e.repeat&&!$(act).hidden)$(act).click();
 }else if(e.target!==$('filmRate')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.code)){
  e.preventDefault();
  seek(e.code==='Home'?0:e.code==='End'?clip.end:Math.round(clip.frame)+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?12:1));
 }
}

export function prepareFilm(course,track,report,lane,position,returnTo){
 const open=$('exitMovie'),film=filmFor(report);
 open.hidden=!stage||!film?.tail.length;
 if(open.hidden)return;
 open.onclick=()=>{
  const exit=releaseFrame(report),end=endFrame(report),press=lastPress(report);
  const from=+position.value;
  if(!stage.open(course,film))return;
  clip={track,report,exit,end,returnTo,frame:from===exit?0:from,dirty:true,angle:0};
  $('lapBook').classList.add('screening');document.body.classList.add('screening');
  $('exitCinema').hidden=false;
  set('filmTitle',film.car.name+'  /  Дорожка '+lane);
  const input=$('filmCursor');
  input.max=end;input.value=clip.frame;
  input.oninput=()=>seek(+input.value);
  for(const [id,index] of [['filmReleaseMark',exit],['filmPressMark',press]]){
   $(id).hidden=index<0;
   $(id).style.left=(end?100*index/end:100)+'%';
  }
  $('filmPress').hidden=press<0;
  $('filmPress').onclick=()=>seek(press);
  $('filmExit').onclick=()=>seek(exit);
  $('filmToggle').onclick=()=>{
   if(clip.frame>=end)clip.frame=0;
   play(!clip.playing);clip.dirty=true;
  };
  $('filmBack').onclick=()=>closeFilm(true);
  $('filmRate').onchange=()=>{clip.previous=null};
  set('filmAngle',labels[0]);
  $('filmAngle').onclick=()=>{
   clip.angle=(clip.angle+1)%labels.length;
   set('filmAngle',labels[clip.angle]);clip.dirty=true;
  };
  input.focus({preventScroll:true});
  play(from===exit&&end>0);
 };
}

// The game loop still reads the gamepad, but the practice clock stays
// paused. Use a separate playback clock anchored to the first drawn pose.
export function drawFilm(now,redraw){
 if(!clip)return false;
 if(!$('lapBook').open){closeFilm();return false}
 if(document.hidden||!document.hasFocus())play(false);
 if(!clip.dirty&&!clip.playing&&!redraw)return true;
 const {report,track,exit,end}=clip;
 if(clip.playing&&clip.previous!=null){
  const elapsed=Math.max(0,Math.min(150,now-clip.previous));
  clip.frame=Math.min(end,clip.frame+elapsed*Number($('filmRate').value)/(1000*dt));
  if(clip.frame>=end)play(false);
 }
 clip.previous=now;clip.dirty=false;
 const view=filmPose(report,track,clip.frame);
 const ms=Math.round((clip.frame-exit)*dt*1000);
 $('filmCursor').value=Math.round(clip.frame);
 set('filmTime',signed(ms)+' мс');
 set('filmState',ms<0?'В пазу':ms===0?'Вылет':view.speed>.01?'Скольжение':'Остановка');
 set('filmSpeed',view.speed.toFixed(1).replace('.',','));
 set('filmGas',view.gas==null?'—':Math.round(view.gas)+'%');
 $('filmCursor').setAttribute('aria-valuetext',signed(ms)+' мс от вылета, '+$('filmState').textContent);
 stage.draw(view,track,clip.angle);
 return true;
}

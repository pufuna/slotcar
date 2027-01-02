import {drivingCorner,closeCorner,prepareCorner,cornerKey,pauseCorner,drawCorner} from './corner-play.js';
import {dt} from './simulation.js';
import {releaseFrame,endFrame,filmFor,filmPose,trialPose,filmPickup} from './exit-film.js';
import {canTestBrake} from './exit-braking.js';
import {beginBraking,brakeReading} from './brake-readout.js';
import {exitTrials,exitConditions,trialId} from './exit-trial.js';
import {pairReadings} from './pair-readings.js';
import {filmRPM,railFrames} from './exit-audio.js';
import {lastPress} from './exit-trace.js';
import {driveAngle,pickupAngle,tailAngle,replayAngles as labels} from './exit-lens.js';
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
 for(const id of ['filmToggle','filmAngle','filmRate','filmBack','filmPress','filmExit','filmCursor','filmSound','filmRail','filmLimit','filmPeak','filmPair','filmTune','filmBrake','brakeJump','pair100','pair200']){
  const node=$(id);node.onclick=node.oninput=node.onchange=null;
 }
 stage.close();
 if(back)returnTo(Math.min(exit,Math.round(frame)));
}

function play(on){
 if(!on)clip.audio?.pause();
 clip.playing=on;clip.previous=null;
 set('filmToggle',on?'Пауза':clip.frame>=clip.stop?'Сначала':'Пуск');
 $('filmToggle').setAttribute('aria-pressed',String(on));
}
function seek(frame){
 clip.frame=Math.min(clip.stop,Math.max(clip.begin,frame));
 play(false);clip.dirty=true;
 // A controller can jump and step again before the next rendered frame.
 const cursor=$('filmCursor');
 cursor.value=Math.round(clip.frame);
 cursor.focus({preventScroll:true});
}
export function filmKey(e){
 if(drivingCorner())return cornerKey(e);
 if(!clip||e.altKey||e.ctrlKey||e.metaKey)return;
 const act={KeyG:'filmBrake',KeyD:'filmTune',KeyV:'filmPair',KeyT:clip.braking?'brakeJump':'filmLimit',KeyP:'filmPeak',Space:'filmToggle',KeyC:'filmAngle',KeyX:'filmPress',KeyY:'filmExit',KeyH:'filmRail',KeyM:'filmSound'}[e.code];
 if((e.code==='KeyF'||e.code==='KeyB')&&!clip.trial){
  e.preventDefault();
  if(!e.repeat)selectAngle(e.code==='KeyB'?tailAngle:pickupAngle);
  return;
 }
 if(act){
  e.preventDefault();
  if(!e.repeat&&!$(act).hidden)$(act).click();
 }else if(e.target!==$('filmRate')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.code)){
  e.preventDefault();
  seek(e.code==='Home'?clip.begin:e.code==='End'?clip.stop:Math.round(clip.frame)+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?12:1));
 }
}

function selectAngle(angle){
 clip.angle=angle;set('filmAngle',labels[angle]);clip.dirty=true;
}

// Only the common time interval is comparable. Keep the unmodified
// replay and its audio clock as the reference when switching back.
function configureRange(trial){
 const {exit,end,angle}=clip;
 clip.trial=trial;
 clip.begin=trial?.press??0;
 clip.stop=trial?(trial.off??exit):end;
 $('exitCinema').classList.toggle('paired',!!trial);
 $('pairInfo').hidden=!trial;
 $('filmTune').hidden=!trial?.ms||$('exitDrive').hidden;
 $('pairCondition').hidden=!trial?.condition;
 if(trial?.condition)set('pairCondition',trial.title+' · '+trial.initial);
 $('filmPress').hidden=clip.press<clip.begin||clip.press>clip.stop;
 for(const ms of [100,200])$('pair'+ms).setAttribute('aria-pressed',String(trial?.ms===ms));
 const input=$('filmCursor');
 input.min=clip.begin;input.max=clip.stop;
 input.setAttribute('aria-label',trial?.condition?'Время от начала расчёта':trial?'Время сравнения от нажатия':'Время повтора');
 set('filmMode',trial?'СРАВНЕНИЕ · СВЕРХУ':'ПОВТОР 3D');
 set('filmAngle',trial?'К записи':labels[angle]);
 $('filmAngle').title=trial?'Обычный повтор с того же момента · C / View':'Сменить ракурс · C / View. Флажок крупно · F. Сзади ¾ · B';
 set('filmExit',trial?'К концу':'К вылету');
 $('filmExit').title=trial?'До первого вылета · Y':'Момент вылета · Y';
 $('filmRail').hidden=!!trial||!clip.hits.length;
 $('filmBrake').hidden=!!trial||!clip.canBrake;
 brakeMode(false);
 soundButton();
}
function brakeMode(on){
 const {trial,starts,peak}=clip;
 clip.braking=null;
 $('exitCinema').classList.toggle('braking',on);
 $('brakeInfo').hidden=!on;
 $('brakeJump').hidden=true;
 $('filmGrip').hidden=on;
 $('filmLimit').hidden=on||!!trial||!starts.length;
 $('filmPeak').hidden=on||!!trial||peak<0;
 $('filmPair').hidden=on||!clip.canCompare;
 const button=$('filmBrake');
 button.setAttribute('aria-pressed',String(on));
 set('filmBrake',on?'Закрыть расчёт':'Где сбросить');
 button.title=(on?'Вернуть график пробуксовки':'Рассчитать полный сброс газа в разных точках записи')+' · G / LT + B';
}

function compare(trial){
 configureRange(trial);
 // Opening the comparison mid-play or during a skid shows the result
 // immediately. Paused scrubbing preserves the selected physics tick.
 seek(trial&&(clip.playing||clip.frame<clip.begin)?clip.stop:clip.frame);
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
  (audible?'Отключить':'Включить')+(clip.trial?' звук исходной записи':' звук повтора')+' · M / R3';
 button.setAttribute('aria-label',button.title);
}
function prepareSound(course){
 const active=clip;
 active.loading=true;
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
 const openCorner=prepareCorner(stage,course,track,report,film,lane,position,returnTo);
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
  clip={track,report,exit,end,press,returnTo,hits:railFrames(report),frame:rewind?0:from,dirty:true,angle};
  $('lapBook').classList.add('screening');document.body.classList.add('screening');
  $('exitCinema').hidden=false;
  set('filmTitle',film.car.name+'  /  Дорожка '+lane);
  const input=$('filmCursor');
  const condition=exitConditions(report).find(t=>$('exitCompare').value===trialId(t));
  const variants=condition?[condition]:exitTrials(report);
  const preferred=variants.find(t=>$('exitCompare').value===trialId(t));
  set('filmPair',condition?'Сравнить':'Сравнить газ');
  $('filmPair').title=(condition?condition.title:'Сравнить с плавной подачей газа с той же точки')+' · V / LT + A';
  const choices=preferred?[preferred,...variants.filter(t=>t!==preferred)]:variants;
  $('filmTune').onclick=()=>{
   const ms=clip.trial?.ms;
   if(!ms||!openCorner)return;
   closeFilm(true);
   openCorner(ms);
  };
  clip.canCompare=choices.length>0;
  clip.canBrake=canTestBrake(report);
  $('filmBrake').onclick=()=>{
   const owner=clip,on=!clip.braking;
   seek(Math.round(clip.frame));
   brakeMode(on);
   if(on)beginBraking(clip,()=>clip===owner,seek);
  };
  $('brakeJump').onclick=()=>{
   const index=clip.braking?.map?.latest;
   if(index>=0)seek(index);
  };
  $('filmPair').onclick=()=>compare(choices[choices.indexOf(clip.trial)+1]);
  for(const ms of [100,200]){
   const trial=variants.find(t=>t.ms===ms);
   $('pair'+ms).hidden=!trial;
   $('pair'+ms).onclick=()=>compare(trial);
  }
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
  clip.peak=peak;clip.starts=starts;
  configureRange();
  input.value=clip.frame;
  const jump=frame=>{
   if(frame==null||frame<0)return;
   selectAngle(driveAngle);seek(frame);
  };
  $('filmPeak').onclick=()=>jump(peak);
  $('filmLimit').onclick=()=>jump(starts.find(i=>i>clip.frame)??starts[0]);
  const marks=$('filmRailMarks');
  marks.replaceChildren();
  for(const frame of clip.hits){
   const mark=document.createElement('i');
   mark.style.left=100*frame/end+'%';marks.append(mark);
  }
  $('filmRail').onclick=()=>seek(clip.hits.find(i=>i>clip.frame)??clip.hits[0]);
  prepareSound(course);
  $('filmPress').onclick=()=>seek(press);
  $('filmExit').onclick=()=>seek(clip.trial?clip.stop:exit);
  $('filmToggle').onclick=()=>{
   if(clip.frame>=clip.stop)clip.frame=clip.begin;
   play(!clip.playing);clip.dirty=true;
  };
  $('filmBack').onclick=()=>closeFilm(true);
  $('filmRate').onchange=()=>{clip.audio?.pause();clip.previous=null};
  $('filmAngle').onclick=()=>{
   if(clip.trial)return compare();
   selectAngle((clip.angle+1)%labels.length);
  };
  input.focus({preventScroll:true});
  if(condition){
   clip.frame=Math.max(condition.press,from);
   compare(condition);
  }
  else play(rewind&&end>0);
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
 const {report,track,begin,stop,trial}=clip;
 const rate=Number($('filmRate').value);
 // Give the short mix a chance to finish before the first frame moves.
 // Even with a broken audio device the movie never waits indefinitely.
 clip.first??=now;
 if(clip.playing&&clip.previous!=null&&!(audible&&clip.loading&&now-clip.first<200)){
  const elapsed=Math.max(0,Math.min(150,now-clip.previous));
  clip.frame=Math.min(stop,clip.frame+elapsed*rate/(1000*dt));
  if(clip.frame>=stop)play(false);
 }
 clip.previous=now;clip.dirty=false;
 const view=filmPose(report,track,clip.frame);
 clip.strip.style.setProperty('--cursor',(stop>begin?100*(clip.frame-begin)/(stop-begin):0)+'%');
 $('filmCursor').value=Math.round(clip.frame);
 if(trial){
  const other=trialPose(report,trial,track,clip.frame);
  pairReadings($('filmCursor'),trial,clip.frame,view,other);
  $('filmDrive').hidden=true;
  $('filmPickup').hidden=true;
  stage.draw(view,track,1,other);
 }else showRecording(view);
 if(clip.playing&&audible)clip.audio?.sync(clip.frame*dt,rate);
 return true;
}

function showPickup(view){
 const visible=clip.angle===pickupAngle;
 $('filmPickup').hidden=!visible;
 if(!visible)return '';
 view.pickup=filmPickup(clip.report,clip.track,clip.frame,view);
 const {reading}=view.pickup;
 const degrees=reading?Math.round(reading.degrees*10)/10:0;
 const turn=reading?signed(degrees).replace('.',',')+'°':'—';
 const lift=reading?reading.lift.toFixed(2).replace('.',',')+' мм':'—';
 const load=reading?Math.round(reading.load)+'%':'—';
 set('filmTurn',turn);set('filmLift',lift);set('filmLoad',load);
 $('filmLift').classList.toggle('over',!!reading&&reading.lift>=clip.report.depth);
 $('filmLoad').classList.toggle('over',!!reading&&reading.load>=100);
 return reading?', поворот флажка '+turn+', подъём от тяги '+lift+', боковая перегрузка '+load:'';
}

function showRecording(view){
 const {report,track,exit}=clip;
 view.braking=!!clip.braking;
 view.compact=innerHeight<720;
 const ms=Math.round((clip.frame-exit)*dt*1000);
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
 const guideText=showPickup(view)+brakeReading(clip);
 $('filmCursor').setAttribute('aria-valuetext',signed(ms)+' мс от вылета, '+$('filmState').textContent+text+guideText);
 // At the exact transition the recorder still has the last seated
 // sample. Only the subsequent skid lacks a longitudinal comparison.
 driveMeter('filmDrive',clip.angle,view.speed,view.wheel,clip.frame>exit);
 stage.draw(view,track,clip.angle);
}

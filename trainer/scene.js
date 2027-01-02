import {meters,cautionLanes,cautionLocation} from './instruments.js';
import {sprintPodium,racePaint} from './podium.js';
import {callBoard} from './call-ui.js';
import {checkView} from './check-view.js';
import {outfitEditor} from './outfit-ui.js';
import {readOutfit,saveOutfit,packOutfit} from './driver-outfit.js';
import {awardsView} from './podium-view.js';
import {inspectionStand,frameLabel} from './inspection.js';
import {fitSolder} from './solder-job.js';
import {workplace} from './desk-home.js';
import {pilotStats} from './pilot-stats.js';
import {statisticsPanel} from './stats-ui.js';
import {serviceMenu} from './service-ui.js';
import {shellMotion} from './shell-motion.js';
import {displayCondition,maintenanceDue,operations,runningService} from './mechanics.js';
import {localDesk} from './pit-parts.js';
import {pitMenu} from './pit-menu.js';
import {trackBuilder} from './builder.js';
import {loadTracks} from './library.js';
import {careerMenu} from './career-ui.js';
import {gasLimitPanel} from './gas-limit.js';
import {brakePanel} from './brake-ui.js';
import {BrakeKeys} from './lane-brake.js';
import {StagedThrottle,stageCodes} from './stages.js';
import {sealBodies,createSeries,TimedHeat,freshLanes} from './competition.js';
import {cupMenu,raceLabel,saveCup} from './tour-ui.js';
import {practiceJournal,sprintJournal,groupPracticeCSV,withRivals} from './lap-journal.js';
import {openJournal,pilotTimes} from './lap-journal-ui.js';
import {fieldService} from './run-readings.js';
import {sprintProtocol,saveCSV} from './results.js';
import {canPit,requestPit} from './ru-race.js';
import {pilotNames as botNames,fieldEntries,abilityName,equipmentLine} from './opponents.js';
import {partsMode} from './parts-controls.js';
import {initRivals,quickGrid,gridPilot,practiceSelected} from './rivals-ui.js';
import {BotHeat} from './racing.js';
import {StartClock,GridFrame,redTicks} from './start-clock.js';
import {GroupPractice,practiceTime,lapsDriven} from './group-practice.js';
import {standings,nextLane,nickname} from './heat.js';
import {playback} from './playback.js';
import {filmBuffer,filmPlayer} from './exit-audio.js';
import {updateCorner,cornerLimit} from './corner-play.js';
import {attachCinema,drawFilm,pauseFilm} from './exit-cinema.js';
import {filmLens,pairLens,pickupAngle,pickupLens,tailAngle,tailLens} from './exit-lens.js';
import {trialOverlay} from './exit-overlay.js';
import {prefs,settings,displayProfile,frameGate} from './settings.js';
import {picoPad} from './pico.js';
import {triggerPanel} from './trigger-ui.js';
import {padUI} from './pad-ui.js';
import {makeContact} from './contact.js';
import {friends} from './friends.js';
import {RubberMap} from './rubber-map.js';
import {makeReflection,makeProbe} from './reflection.js';
import {makeOptics} from './optics.js';
import * as T from 'three';
import {drawDeck,throughRail} from './deck-view.js';
import {raceDetail} from './race-detail.js';
import {profiles,qualityFor,pixelScale,configureScene,releaseContext} from './graphics.js';
import {detailLevel,focusDistance,modelExposure,setHallLight} from './light.js';
import {follow,mobileView} from './sight.js';
import {RaceView,raceViews as views,raceKey,lensFor,onTrack} from './race-view.js';
import {racePanels} from './race-panel-ui.js';
import {raceOverlay} from './race-overlay.js';
import {motor} from './motor.js';
import {listenToGrid} from './sound-audition.js';
import {referee,phrases} from './referee.js';
import {pilotTeam,stationCamera,showDrivers} from './pilot-scene.js';
import {marshalTeam,showOfficials} from './marshal-scene.js';
import {version} from './package.json';
import {joystick,throttleSource,triggerStart,TriggerGate,reportTime} from './joystick.js';
import {classes,recordKey} from './classes.js';
import {finishId} from './paint.js';
import {buildModel,liveryFor,liveries} from './model.js';
import {hall} from './room.js';
import {hallScale} from './hall-plan.js';
import {guided,unseated} from './motion.js';
import {lanesText,paletteIndex,pilotStation} from './lanes.js';
import {renderRail} from './rail.js';
import {circuit,venues,colors,laneNumber,laneIndex,laneColor} from './track.js';
import {tunedProfile} from './setup.js';
import {assessment,worst} from './damage.js';
import {openWorkshop} from './workshop.js';
import {fitTruedPair} from './truing.js';
import {refitPractice,changePair,spareFit} from './refit.js';
import {showPair,drawerControls} from './pair-view.js';
import {PracticeCase,changePracticeLane,finishPracticeDeslot,practiceTick,afterService,setMotorSeat} from './practice.js';
import {Session,dt,decode} from './simulation.js';
const $=id=>document.getElementById(id);
const announcer=referee(),engine=motor(announcer.connect);
let volume=Math.min(100,Math.max(0,Number(localStorage.volume??65)));
$('volume').value=volume;$('vol').textContent=volume+'%';
$('volume').oninput=e=>{
 muted=false;volume=Number(e.target.value);localStorage.volume=volume;$('vol').textContent=volume+'%';
};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.025,50);
function createRenderer(){
 try{return new T.WebGLRenderer({canvas:$('screen'),antialias:true,powerPreference:'high-performance'})}
 catch(error){
  $('message').textContent='Для 3D нужен WebGL 2. Проверьте драйвер видеокарты.';
  $('message').hidden=false;
  throw error;
 }
}
camera.layers.enable(3);
let ownLook=readOutfit();
const renderer=createRenderer(),officials=marshalTeam(scene),pilots=pilotTeam(scene);
const contact=makeContact(renderer),optics=makeOptics(renderer),reflection=makeReflection(renderer),probe=makeProbe(renderer);
let quality=qualityFor(localStorage.graphicsQuality);
let chassisView=false,detailView='',stand;
const motorDetail=()=>['motorOnly','fieldOnly','pairOnly'].includes(detailView);
const onMat=()=>motorDetail()||detailView==='underside'||detailView==='frameOnly';
const stationaryView=()=>detailView==='brush'||onMat();
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
scene.background=new T.Color(0xdbe4ef);
loadTracks();
let parkedPractice=null;
const practiceBox=new PracticeCase();
let course=circuit(venues.find(v=>v.id===localStorage.course)?.id);
const rubber=new RubberMap();
function buildHall(){
 rubber.select(course.id);
 const group=new T.Group();
 hall(group,()=>{snap=true;probe.release();pits.invalidate()},course,rubber.texture);
 group.traverse(o=>{if(o.isLight)o.layers.enable(2)});
 configureScene(group,quality,renderer);
 scene.add(group);
 return group;
}
let room=buildHall();
function disposeHall(group){
 const materials=new Set();
 group.traverse(obj=>{
  obj.geometry?.dispose();
  obj.shadow?.dispose();
  if(obj.material)materials.add(obj.material);
 });
 for(const mat of materials){
  mat.map?.dispose();
  mat.userData.lightMapTexture?.dispose();
  mat.dispose();
 }
 scene.remove(group);
}
function switchHall(id){
 if(course.id===id)return;
 pilots.release();disposeHall(room);
 course=circuit(id);
 room=buildHall();
 renderer.shadowMap.needsUpdate=true;
 mode(viewMode);
}
function selectCourse(id){
 if(course.id===id)return;
 const selected=laneNumber(game.index,course.id);
 switchHall(id);
 if(!parkedPractice){
  practiceBox.clear();
  if(!course.guest)localStorage.course=id;
 }
 reset(laneIndex(Math.min(selected,course.lanes),id));
}
function schemeFor(id){
 return liveryFor(id,localStorage.getItem('paint-'+id));
}
function disposeModel(group){
 const materials=new Set();
 group.traverse(mesh=>{
  if(mesh.isMesh){mesh.geometry.dispose();materials.add(mesh.material)}
 });
 for(const material of materials){
  material.map?.dispose();material.dispose();
 }
}
function preferredProfile(id){
 let setup;
 try{setup=JSON.parse(localStorage['setup-'+id])}catch{}
 return tunedProfile(id,localStorage.prod32Tyres,setup,schemeFor(id)?.shape);
}
let model=preferredProfile(localStorage.model)||preferredProfile(classes[0].id),car;
let game;
function laneMark(index,entry){
 return {entry,number:laneNumber(index,course.id),color:laneColor(index,course.id)};
}
function mount(profile,paint,entry){
 if(car){stand?.clearMotor();scene.remove(car);disposeModel(car)}
 model=profile;
 if(!parkedPractice)localStorage.model=model.id;
 const scheme=liveryFor(model.id,paint??finishId(schemeFor(model.id),model.shell??0));
 car=buildModel(model.id,scheme.id,inspect&&quality.level===3,model.tyres,false,model.setup,laneMark(game?.index??0,entry));scene.add(car);
 car.showChassis(chassisView);
 if(stationaryView()||detailView==='slot')car.inspectPickup(true);
 updateFrameLabel();
 car.traverse(o=>{
  if(o.isMesh&&o.name!=='shadow'&&o.name!=='frame-contact')o.layers.enable(2);
 });
 configureScene(car,quality,renderer);
 $('className').textContent=model.name;
 $('inspect').style.setProperty('--paint',scheme.base);
 $('tyreChoice').hidden=model.id!=='prod32';
 for(const b of $('tyreChoice').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.tyres===model.tyres);
 $('paintName').textContent=scheme.name;
 $('basePaint').value=scheme.base;$('trimPaint').value=scheme.accent;
 for(const button of $('paints').children)button.setAttribute('aria-pressed',button.dataset.paint===(scheme.colour??scheme.id));
}
const chassis=document.createElement('button');
chassis.id='chassis';chassis.textContent='Шасси';
chassis.title='Снять или вернуть кузов';
chassis.setAttribute('aria-pressed','false');
function detailButton(id,label,title){
 const b=document.createElement('button');
 b.id=id;b.textContent=label;b.title=title;
 b.setAttribute('aria-pressed','false');
 b.onclick=()=>showDetail(detailView===id?'':id);
 return b;
}
import {gearDimensions,gearLabel} from './gearing.js';
import {fieldLabel} from './euro-field.js';
import {motorLabel} from './motor-view.js';
function updateFrameLabel(){
 fieldOnly.hidden=!model.kit?.field;
 if(detailView==='fieldOnly'){
  if(fieldOnly.hidden){showDetail('motorOnly');return}
  text('frameLabel',fieldLabel(model));return;
 }
 if(detailView==='pairOnly'&&model.setup?.module){
  const pair=gearDimensions(model.id,model.setup);
  const mm=n=>n.toFixed(2).replace('.',',')+' мм';
  text('frameLabel',gearLabel(model.setup)+'　·　Ø '+mm(pair.radius*2)+'　·　Межосевое '+mm(pair.center));
  return;
 }
 if(detailView==='motorOnly'){text('frameLabel',motorLabel(model));return}
 text('frameLabel',detailView==='frameOnly'?model.kit?.frame??model.name:frameLabel(model));
}
const pairOnly=detailButton('pairOnly','Пара','Осмотреть отдельно венец ведомой шестерни и трибку');
const motorOnly=detailButton('motorOnly','Мотор','Осмотреть якорь с трибкой или колокол и статор');
const fieldOnly=detailButton('fieldOnly','Магниты','Разложить магнитную систему и якорь на столе');
const frameOnly=detailButton('frameOnly','Рама','Рассмотреть раму без колёс, мотора и токосъёмника');
const underside=detailButton('underside','Снизу','Перевернуть шасси и осмотреть раму целиком');
const brush=detailButton('brush','Щётки','Повернуть токосъёмник, осмотреть щётки и клеммы');
let terminals=false;
function pickupSide(top){
 terminals=top;
 $('pickupBelow').setAttribute('aria-pressed',String(!top));
 $('pickupAbove').setAttribute('aria-pressed',String(top));
 angle=top?1.63:1.08;pitch=top?1.09:1.19;inspectZoom=1;
 snap=true;
}
$('pickupBelow').onclick=()=>pickupSide(false);
$('pickupAbove').onclick=()=>pickupSide(true);
$('pickupTurn').oninput=()=>{
 const degrees=$('pickupTurn').valueAsNumber;
 text('pickupAngle',(degrees>0?'+':'')+degrees+'°');
 snap=true;
};
$('pickupReset').onclick=()=>{
 $('pickupTurn').value='0';$('pickupTurn').oninput();
};
const slot=detailButton('slot','Паз','Посмотреть направляющую в пазу');
const gears=detailButton('gears','Привод','Рассмотреть зацепление шестерён при проезде');
function showDetail(id){
 detailView=id;
 $('pickupCheck').hidden=id!=='brush';
 if(id==='brush'){
  pickupSide(false);$('pickupReset').click();
 }
 updateFrameLabel();
 pairOnly.setAttribute('aria-pressed',id==='pairOnly');
 motorOnly.setAttribute('aria-pressed',id==='motorOnly');
 fieldOnly.setAttribute('aria-pressed',id==='fieldOnly');
 if(!motorDetail())stand?.clearMotor();
 frameOnly.setAttribute('aria-pressed',id==='frameOnly');
 if(onMat()){stand??=inspectionStand();stand.mat(localDesk()[2])}
 const flip=stationaryView(),drive=id==='gears';
 slot.setAttribute('aria-pressed',id==='slot');
 brush.setAttribute('aria-pressed',id==='brush');
 underside.setAttribute('aria-pressed',id==='underside');
 gears.setAttribute('aria-pressed',drive);
 if(flip)playPreview(false);
 chassisView=true;chassis.setAttribute('aria-pressed','true');car.showChassis(true);
 car.inspectPickup(flip||id==='slot');
 $('finish').hidden=flip||!inspect;
 pitch=id==='fieldOnly'?.58:id==='pairOnly'?.57:id==='motorOnly'?.58:id==='underside'?1.56:id==='frameOnly'?1.03:flip?1.19:drive?1.02:1.11;
 angle=id==='fieldOnly'?1.49:id==='pairOnly'?1.24:id==='motorOnly'?1.97:id==='underside'?Math.PI/2:id==='frameOnly'?1.89:flip?1.08:drive?2.16:1.78;
 inspectZoom=id==='frameOnly'?1.12:id?1:1.13;
 snap=true;
}
chassis.onclick=()=>{
 if(detailView){showDetail('');return}
 chassisView=!chassisView;
 chassis.setAttribute('aria-pressed',chassisView);
 car.showChassis(chassisView);
 pitch=chassisView?1.11:.36;
 angle=chassisView?1.78:model.id==='es24'?-1.03:1.03;inspectZoom=chassisView?1.13:1;
 snap=true;
};
const rearView=document.createElement('button');
rearView.id='rearView';rearView.textContent='Сзади';
rearView.title='Показать заднюю ось и передачу';
rearView.onclick=()=>{
 if(detailView)showDetail('');
 angle=Math.PI+.13;pitch=.094;inspectZoom=1.36;snap=true;
};
$('garage').append(chassis,frameOnly,underside,motorOnly,fieldOnly,pairOnly,gears,brush,slot,rearView);
for(const id of ['basePaint','trimPaint'])$(id).onchange=()=>{
 if(!desk.active||multiplayer.active)return;
 desk.colour($('basePaint').value+$('trimPaint').value);
};
for(const scheme of liveries){
 const b=document.createElement('button');
 b.dataset.paint=scheme.id;
 b.title=scheme.name;b.setAttribute('aria-label',scheme.name);
 b.style.setProperty('--base',scheme.base);b.style.setProperty('--accent',scheme.accent);
 b.onclick=()=>{if(desk.active)desk.colour(scheme.id)};
 $('paints').appendChild(b);
}
for(const b of $('tyreChoice').querySelectorAll('button')){
 b.onclick=()=>{
  if(!desk.active||model.id!=='prod32'||model.tyres===b.dataset.tyres||multiplayer.active)return;
  if(game.out||botRace||running)return;
  if(viewingSpare)return;
  const profile=tunedProfile(model.id,b.dataset.tyres,model.setup,model.shell);
  installPair(refitPractice(game,profile));
 };
}
let inspect=false,angle=1.03,pitch=.36,inspectZoom=1,drag=null;
mount(model);
const screen=$('screen'),map=$('plan').getContext('2d');
const aim=new T.Vector3(),target=new T.Vector3();
const director=new RaceView(),overlay=raceOverlay(),panels=racePanels();
let muted=false;
let viewMode=views.includes(localStorage.view)?localStorage.view:'pilot';
const mobile=()=>viewMode==='hood'||viewMode==='chase';
function cycleView(){mode(inspect?viewMode:views[(views.indexOf(viewMode)+1)%views.length])}
let desk,returnToDesk=false;
let running=false,paused=false,record=0,driveSince=0,pointer=null;
const eventTime=e=>e?.isTrusted?e.timeStamp:performance.now();
const brakes=brakePanel($,localStorage),brakeKeys=new BrakeKeys();
let choke=0,sensitivity=.5;
const startOnGas=triggerStart(),triggerGate=new TriggerGate();
function releaseControls(){
 pointer=null;drag=null;staged.clear();
 triggerGate.reset();startOnGas(0,false);
}
const staged=new StagedThrottle(localStorage),limitPanel=gasLimitPanel($,staged);
function loadStages(number){
 staged.select(course.id,number);
 text('stageTitle','Ступени газа · '+course.name+' · дорожка '+number);
 text('travelLane','Клавиатура и мышь · Дорожка '+number);
 const rise=$('keyRise'),start=$('keyStart');
 const modes=[['travelDirect',0,0],['travelSoft',100,0],['travelRoll',75,55]];
 function describeRise(){
  const ms=staged.rise,first=staged.start,top=staged.maximum;
  const time=staged.timeTo(100),initial=Math.min(first,top);
  const duration=t=>t?Math.max(1,Math.round(t))+' мс':'Сразу';
  rise.value=ms;rise.nextElementSibling.textContent=duration(ms);
  start.disabled=!ms;start.value=first;
  start.nextElementSibling.textContent=ms?first+'%':'—';
  for(const [id,t,v] of modes)$(id).setAttribute('aria-pressed',String(t===ms&&v===first));
  const span=Math.max(100,Math.ceil(ms/100)*100),x=43+254*time/span,y=92-.8*top;
  const path='M43 92V'+(92-.8*initial)+'L'+x+' '+y+'H297';
  $('travelLine').setAttribute('d',path);
  $('travelFill').setAttribute('d',path+'V92Z');
  $('travelDot').setAttribute('cx',x);$('travelDot').setAttribute('cy',y);
  text('travelHalf',span/2+' мс');text('travelEnd',span+' мс');
  staged.values.forEach((v,i)=>text('travel'+'ZXV'[i],duration(staged.timeTo(v))));
  text('travelFull',duration(time));
  const note=!time?'Каждая клавиша сразу даёт заданный газ в пределах '+top+'%.':
   initial?'Газ сразу до '+initial+'%, затем до '+top+'% за '+duration(time)+'.':
   'Равномерный набор газа. До '+top+'% за '+duration(time)+'.';
  text('keyRiseNote',note+' Сброс мгновенный. На геймпад и пульт не влияет.');
  $('travelGraph').setAttribute('aria-label','Пробел или левая кнопка мыши. '+note);
 }
 for(const [id,t,v] of modes)$(id).onclick=()=>{staged.setRise(t,v);describeRise()};
 rise.oninput=start.oninput=()=>{staged.setRise(rise.valueAsNumber,start.valueAsNumber);describeRise()};
 limitPanel.select(game.car,describeRise);
 describeRise();
 staged.values.forEach((value,i)=>{
  const el=$('keyGas'+i);el.value=value;
  el.nextElementSibling.textContent=value+'%';
  el.oninput=()=>{
   staged.set(i,el.valueAsNumber);el.nextElementSibling.textContent=el.value+'%';describeRise();
  };
 });
}
function control(id,out,initial,update){
 const el=$(id);
 el.value=localStorage.getItem('control-'+id)??initial;
 el.oninput=()=>{
  update(+el.value);
  $(out).textContent=el.value+(id==='choke'?'':'%');
  localStorage.setItem('control-'+id,el.value);
 };
 el.oninput();
}
control('choke','cl',0,v=>choke=v);
control('sensitivity','sl',50,v=>sensitivity=v/100);
function resize(){
 const w=screen.clientWidth,h=screen.clientHeight;
 if(!w||!h)return;
 const scale=pixelScale(quality,w,h,devicePixelRatio,renderer.capabilities.maxTextureSize);
 renderer.setDrawingBufferSize(w,h,scale);
 text('resolution',screen.width+' × '+screen.height+' пикс. · '+(quality.shadow?'Тени '+Math.min(quality.shadow,renderer.capabilities.maxTextureSize)+' px':'Тени зала отключены'));
 camera.aspect=w/h;
 camera.updateProjectionMatrix();snap=true;
}
let graphicsLost=false;
screen.addEventListener('webglcontextlost',()=>{
 pauseFilm();
 announcer.cancel();officials.release();pilots.release();
 if(!gridFrame.ready)gridFrame.reset();
 releaseControls();graphicsLost=true;optics.dispose();contact.dispose();reflection.release();probe.release();
 releaseContext(scene);
 rubber.texture.dispose();hostSurface?.texture.dispose();pits.loseContext();
 if(running)change();
 engine(game,false,0,0);
 $('message').textContent='Восстанавливаем изображение…';$('message').hidden=false;
});
screen.addEventListener('webglcontextrestored',()=>{
 graphicsLost=false;pits.restoreContext();
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 applyQuality();
});
let snap=true,zoom=T.MathUtils.clamp(Number(localStorage.zoom)||1,.8,2.1);
screen.addEventListener('wheel',e=>{
 if(inspect){
  inspectZoom=T.MathUtils.clamp(inspectZoom*Math.exp(-.001*e.deltaY),.8,1.65);
  snap=true;return;
 }
 if(mobile()){adjustLens(Math.sign(e.deltaY)*3);return}
 if(viewMode!=='pilot')return;
 zoom=T.MathUtils.clamp(zoom*Math.exp(-.001*e.deltaY),.8,2.1);
 localStorage.zoom=zoom;
 snap=true;
});
function adjustLens(change){
 const slider=$('roadFov');
 slider.value=prefs.roadFov+change;
 slider.dispatchEvent(new Event('input'));
}
function matchDetail(){
 if(car.userData.macro!==(inspect&&quality.level===3))mount(model,car.userData.livery,car.userData.entry);
}
function applyQuality(){
 quality=displayProfile(qualityFor(quality.id));
 matchDetail();
 detailLevel.value=quality.level;
 renderer.shadowMap.enabled=quality.shadow>0;
 renderer.shadowMap.needsUpdate=true;
 configureScene(scene,quality,renderer);
 for(const b of $('quality').children)b.setAttribute('aria-pressed',b.dataset.quality===quality.id);
 resize();
}
for(const profile of profiles){
 const b=document.createElement('button');
 b.dataset.quality=profile.id;
 b.innerHTML='<b>'+profile.label+'</b><small>'+profile.hint+'</small>';
 b.onclick=()=>{
  quality=profile;localStorage.graphicsQuality=profile.id;
  applyQuality();
 };
 $('quality').append(b);
}
$('display').onclick=()=>panel('graphics');
$('graphicsDone').onclick=()=>$('modal').close();
$('fpsToggle').checked=localStorage.showFPS==='true';
$('fpsToggle').onchange=()=>{localStorage.showFPS=$('fpsToggle').checked};
const triggerView=triggerPanel($);
const settingsPage=settings({
 resetCurve:triggerView.reset,
 station:edit=>desk.station(edit),graphics:applyQuality,view:()=>viewMode,camera:value=>mode(value),
 redraw:()=>{snap=true},
 zoom(value){if(value){zoom=value;localStorage.zoom=value}return zoom}
});
announcer.setTone(prefs.judgeTone);
$('judgeTone').addEventListener('input',()=>{
 announcer.setTone(prefs.judgeTone);judgePanel();
});
const audioLevel=()=>muted||prefs.muteBackground&&(!document.hasFocus()||document.hidden)?0:volume/100;
for(const [title,keys] of [
 ['Заезд',['ready','start','last','ten','finish','session','change']],
 ['Остановка',['stop','pile','over','under','sensors','pilots']],
 ['Тренировка и квалификация',['practice','practiceEnd','trial','trialEnd','quali','runEnd','qualEnd']],
 ['Смена дорожек',Object.keys(phrases).filter(k=>k.startsWith('lane'))],
 ['Вызов маршала',Object.keys(phrases).filter(k=>k.startsWith('marshal'))]
]){
 const group=document.createElement('optgroup');group.label=title;
 for(const key of keys)group.append(new Option(phrases[key][2],key));
 $('judgeExample').append(group);
}
$('judgeExample').value='under';
let listenMode='voice',listenTake=0,checkTimer,lastCheck=0;
const checkingSound=()=>$('modal').open&&!$('settings').hidden&&!$('sound').hidden;
function serviceCheck(){
 if(!announcer.checking)return;
 if(!checkingSound()||running||graphicsLost){announcer.cancel();return}
 if(performance.now()-lastCheck>=16){
  announcer.auditionFrame(audioLevel(),prefs);
  judgePanel();
 }
 if(announcer.checking)checkTimer=setTimeout(serviceCheck,17);
}
for(const b of $('judgeModes').children)b.onclick=()=>{
 if(listenMode===b.dataset.listen)return;
 announcer.cancel();
 listenMode=b.dataset.listen;
 for(const other of $('judgeModes').children)other.setAttribute('aria-pressed',String(other===b));
 $('judgeExample').hidden=listenMode==='start';
 $('checkStart').hidden=listenMode!=='start';
 judgePanel();
};
function selectTake(take){
 if(listenTake===take)return;
 announcer.cancel();
 listenTake=take;
 for(const b of $('judgeTake').querySelectorAll('button'))b.ariaPressed=String(+b.dataset.take===take);
 judgePanel();
}
for(const b of $('judgeTake').querySelectorAll('button'))b.onclick=()=>selectTake(+b.dataset.take);
$('defaults').addEventListener('click',()=>{if(checkingSound())selectTake(0)});
$('judgePlay').onclick=()=>{
 engine.unlock();
 const key=$('judgeExample').value;
 const grid=listenMode==='voice'?null:(c,samples,example)=>listenToGrid(c,samples,game,listenMode,key,example(listenMode));
 announcer.demo(key,audioLevel(),prefs,grid,game,listenTake);
 startCheckTimer();
};
const motorButtons=[...$('motorCheck').querySelectorAll('button')];
for(const b of motorButtons)b.onclick=()=>{
 engine.unlock();
 const focus=b.dataset.focus;
 announcer.motors(focus,c=>listenToGrid(c,null,game,focus));
 startCheckTimer();
};
function startCheckTimer(){
 clearTimeout(checkTimer);
 if(announcer.checking)checkTimer=setTimeout(serviceCheck,17);
 judgePanel();
}
$('judgeExample').onchange=()=>{announcer.cancel();judgePanel()};
for(const id of ['volume','judgeGain','judgeMode'])$(id).addEventListener('input',judgePanel);
function judgePanel(){
 const button=$('judgePlay');
 const solo=listenMode==='voice',check=announcer.status;
 const focus=check?.focus,run=focus?null:check;
 for(const b of motorButtons){
  b.disabled=!volume||muted||running;
  const pressed=String(focus===b.dataset.focus);
  if(b.ariaPressed!==pressed)b.ariaPressed=pressed;
 }
 $('motorLine').hidden=!focus;
 if(focus)$('motorLine').firstElementChild.style.transform='scaleX('+check.elapsed/check.duration+')';
 button.disabled=announcer.failed||!volume||muted||(!prefs.judgeGain&&solo)||running;
 const line=$('checkLine');
 line.hidden=!run;
 if(run)line.firstElementChild.style.transform='scaleX('+run.elapsed/run.duration+')';
 if(listenMode==='start'){
  const left=run?.heat.countdown;
  text('checkCount',left==null?'Отсчёт и старт':left||'Старт!');
  const lamps=$('checkLights');
  lamps.classList.toggle('go',left===0);
  for(const [i,lamp] of [...lamps.children].entries())lamp.classList.toggle('on',i<left);
 }
 const room=game.course.id==='ufa'?'СЮТ':game.course.id==='umelets'?'Умелец':game.course.city;
 text('judgeTakes',solo?room+' · Дорожка '+laneNumber(game.index,game.course):
  game.car.name+' · '+lanesText(game.course.lanes));
 text('motorCar',game.car.name);
 text('motorSeat',room+' · Дорожка '+laneNumber(game.index,game.course));
 const pressed=String(announcer.testing&&!focus);
 if(button.ariaPressed!==pressed)button.ariaPressed=pressed;
 text('judgePlay',pressed==='true'?'Остановить':'Прослушать');
 text('judgeHelp',announcer.failed?'Не удалось загрузить голос. Сигналы старта работают отдельно.':
  !volume||muted?'Включите общий звук для прослушивания.':
  running?'Проверить звук можно после остановки заезда.':
  !prefs.judgeGain?'Голос выключен. Сигналы старта регулируются отдельно.':
  prefs.judgeMode==='basic'?'Старт, остановка, возобновление, смена дорожек и финиш.':
  prefs.judgeMode==='race'?'К основным командам добавлены последний круг и предупреждение за 10 секунд до конца.':
  'Один вылет — цвет дорожки, несколько — «Маршалы!»');
}
text('buildID','v'+version);
new ResizeObserver(resize).observe(screen);applyQuality();
// The inspection run has its own distance. It never advances the driver's
// session, starts a lap, or writes a best time.
let previewTravel=0,playing=false;
function playPreview(on){
 playing=on;
 $('previewPlay').setAttribute('aria-pressed',String(on));
 text('previewPlay',on?'Пауза':'Проезд');
}
$('previewPlay').onclick=()=>playPreview(!playing);
$('previewPosition').oninput=e=>{
 previewTravel=game.track.length*e.target.valueAsNumber/1000;
 snap=true;
};
function mode(next,showModel=false){
 director.stations=false;
 if(viewMode!==next)director.alternate=false;
 if(showModel){director.reset();overlay.close()}
 if(detailView)showDetail('');
 if(showModel&&running)change();
 playPreview(false);
 inspect=showModel;matchDetail();
 if(!inspect&&chassisView){
  chassisView=false;car.showChassis(false);chassis.setAttribute('aria-pressed','false');
 }
 drag=null;
 if(inspect){
  angle=model.id==='es24'?-1.03:1.03;pitch=.36;inspectZoom=1;previewTravel=0;
  $('previewPosition').value=0;
 }
 $('inspect').setAttribute('aria-pressed',inspect);
 $('tuneFromView').hidden=!inspect;
 $('garage').hidden=$('finish').hidden=!inspect;
 $('help').hidden=inspect;$('rotate').hidden=!inspect;
 screen.style.cursor=inspect?'grab':'auto';
 if(next!=='all'||inspect)camera.layers.enable(1);else camera.layers.disable(1);
 viewMode=next;localStorage.view=next;snap=true;
 screen.classList.toggle('fullCircuit',next==='all'&&!inspect);
 $('pilot').setAttribute('aria-pressed',next==='pilot'&&!inspect);
 $('overview').setAttribute('aria-pressed',next==='all'&&!inspect);
 $('mobileView').setAttribute('aria-pressed',mobile()&&!inspect);
 $('map').hidden=next==='all'||inspect;
 $('zoomHelp').hidden=next==='all';
}
function inspectCar(){
 if(inspect&&returnToDesk){myBench();return}
 returnToDesk=desk.active;
 if(returnToDesk)desk.leave();
 mode(viewMode,!inspect);
}
$('inspect').onclick=inspectCar;
$('pilot').onclick=()=>mode('pilot');
$('overview').onclick=()=>mode('all');
$('mobileView').onclick=()=>mode(viewMode==='chase'?'hood':'chase');
let boardRecords=[],mixedLap=false;
function loadRecords(){
 boardRecords=colors.map((_,i)=>Number(localStorage[recordKey(model.id,i,course.id,model.tyres)+(model.setupKey??"")])||0);
 record=boardRecords[game.index];
}
let networkLaps=0,lightTimer;
const lights=new StartClock(),gridFrame=new GridFrame(renderer.getContext());
function reset(index=game.index,session){
 releaseControls();
 networkLaps=0;gridFrame.reset();
 clearTimeout(lightTimer);lights.reset();
 director.reset();overlay.close();
 if(!Number.isInteger(index)||index<0||index>=course.lanes)index=Math.floor(course.lanes/2);
 game=session??new Session(index,model,course,rubber.lanes[index]);
 // Parked practice cars can predate an edit. Competition entries
 // instead carry the outfit recorded at sign-up for the whole event.
 if(game.pilotId==null&&!game.pilotStyle)game.outfit=packOutfit(ownLook);
 pits.park();
 acc=0;
 document.body.classList.remove('driving');
 text('venueName',course.city+' · '+course.name);
 text('venueDetails',(course.plan?lanesText(course.lanes)+' · ':course.points?'Эскиз · ':'')+String(course.length).replace('.',',')+' м');
 document.title='Slotcar Training · '+course.city;
 for(const el of $('venueOptions').children)el.setAttribute('aria-pressed',el.dataset.id===course.id);
 const {number,color}=laneMark(index);
 car.setLane(number,color);
 $('badge').style.setProperty('--lane',color);
 $('badge').style.color=[1,3,5].includes(paletteIndex(number,course.lanes))?'#151922':'#fff';
 loadStages(number);brakeKeys.clear();brakes.select(course,number,color);
 text('badge',number);text('modelName',model.name);
 laneControl(number);
 $('lapDelta').hidden=true;
 text('last',game.laps.length?fmt(game.laps.at(-1).time):'—');
 running=paused=false;snap=true;
 if(!parkedPractice)localStorage.lane=index;
 mixedLap=false;loadRecords();
 $('laneButton').style.setProperty('--lane',color);
 $('laneButton').querySelector('span').textContent='Дорожка '+number;
 const ordered=[];
 laneButtons.slice(0,course.lanes).forEach((b,i)=>{
  const n=laneNumber(i,course.id);
  ordered[n-1]=b;
  b.style.setProperty('--lane',laneColor(i,course.id));
  b.querySelector('span').textContent=String(n);
  const left=i<course.mid;
  b.querySelector('em').textContent=i===course.mid?'По центру':(left?i+1:course.lanes-i)+'-й '+(left?'слева':'справа');
  b.querySelector('small').textContent=course.distances[i].at(-1).toFixed(2).replace('.',',')+' м';
  b.setAttribute('aria-pressed',index===i);
 });
 $('options').replaceChildren(...ordered);
 renderRail(course,number,ordered,selectPracticeLane);
 text('raceCity',course.city);
 desk?.refresh();
}
// A race borrows the hall, car mesh and dashboard. Keep the actual solo
// session (including the lap traces keyed by object identity) off the grid.
// Restarts, heats and spectator changes must never replace it.
function parkPractice(){
 parkedPractice??={session:game,profile:model,paused:paused||running,mixedLap};
}
function restorePractice(){
 const home=parkedPractice;
 switchHall(home.session.course.id);
 rubber.select(course.id);
 mount(home.profile);
 reset(home.session.index,home.session);
 paused=home.paused;
 mixedLap=home.mixedLap;
 parkedPractice=null;
}
let opponents=[];
const distantCars=[];
function describeRace({course:id,model:mid,tyres,laps,format}){
 const v=venues.find(v=>v.id===id);
 return [v.city+' · '+v.name+(v.plan?' · '+v.length.toFixed(2).replace('.',',')+' м '+(v.reverse?'←':'→'):''),classes.find(c=>c.id===mid).name,
  mid==='prod32'&&(!format||format==='stock')?(tyres==='colour'?'Цветная резина':'Чёрная резина'):'',laps===undefined?'':laps?laps+' кр.':'Тренировка'].filter(Boolean).join('　');
}
// Use a second camera on the actual hall. A guest may inspect the host's
// circuit before accepting a grid without losing an unfinished solo run.
let hostHall,hostSurface;
function pilotEntry(){
 return {profile:model,wear:game.tyres,damage:displayCondition(game),paint:schemeFor(model.id).id,
  name:nickname(localStorage.pilotName)||'Пилот',lane:game.index,color:laneColor(game.index,course.id),
  number:laneNumber(game.index,course.id),data:localDesk()};
}
let fitFrame;
const pits=pitMenu({
 scene,renderer,course:()=>course,entry:pilotEntry,
 paint:id=>schemeFor(id).id,tool:item=>item.startsWith('frame-')?fitFrame?.(item.slice(6)):desk.tool(item),hint:item=>desk.hint(item),profile:preferredProfile,
 render(lens,venue,macro,focus){
  if(graphicsLost)return;
  if(venue.id!==course.id&&!hostHall){
   hostHall=new T.Group();hostSurface=new RubberMap();hostSurface.texture.needsUpdate=true;
   hall(hostHall,()=>pits.invalidate(),venue,hostSurface.texture);
   configureScene(hostHall,quality,renderer);scene.add(hostHall);
   renderer.shadowMap.needsUpdate=true;
  }
  room.visible=!hostHall;
  if(!hostHall)updateTiming(performance.now());
  const visible=car.visible;car.visible=false;
  modelExposure.value=1;focusDistance.value=0;
  contact.release();reflection.release();probe.release();
  try{
   if((macro||focus)&&prefs.lens&&quality.level>=2)optics.draw(scene,lens,quality.level,focus||0,macro);
   else renderer.render(scene,lens);
  }finally{car.visible=visible;room.visible=true}
 },
 end(){
  if(hostHall){
   disposeHall(hostHall);hostSurface.texture.dispose();hostHall=hostSurface=null;
   const {sx,sz}=hallScale(course);
   setHallLight(course,sx,sz);
  }
  renderer.shadowMap.needsUpdate=true;snap=true;
 }
});
desk=workplace({pits,entry:pilotEntry,session:()=>game,resize,inspect:inspectCar,resume:()=>paused,
 stored:id=>practiceBox.stored(id),
 fitTrued(pass){
  if(!desk.rolling||multiplayer.active||botRace||running||$('modal').open)return false;
  const next=fitTruedPair(game,pass);
  if(!next)return false;
  installPair(next);
  return true;
 },
 serviceRoll(jobs){
  if(!desk.rolling||multiplayer.active||botRace)return false;
  const next=runningService(game,jobs);
  if(!next)return false;
  Object.assign(game.mechanics,next);
  applyBenchWork(game);
  return true;
 },
 finishSolder(job){
  if(!desk.rolling||multiplayer.active||botRace||running||$('modal').open||!fitSolder(game,job))return false;
  applyBenchWork(game);
  return true;
 },
 setSeat(mm){
  if(!desk.rolling||multiplayer.active||botRace||!setMotorSeat(game,mm))return false;
  applyBenchWork(game);
  return true;
 },
 tune:atBench,removed:()=>openTyres(true),tyres:()=>openTyres(!!game.sparePair,true),service:()=>diagnose(()=>$('modal').close()),
 paint(id){
  localStorage.setItem('paint-'+model.id,id);
  const old=model.shell;
  mount(preferredProfile(model.id));
  if(old!==model.shell){
   applyBenchWork(refitPractice(game,model));
  }
  snap=true;
 }
});
$('friends').addEventListener('click',()=>desk.leave());
$('room').addEventListener('close',()=>{
 if(!$('room').open&&!multiplayer.active&&!botRace)myBench();
});
const awards=awardsView(renderer,pits);
const editOutfit=outfitEditor(renderer,look=>{
 if(!saveOutfit(look))return false;
 ownLook=look;
 game.outfit=packOutfit(look);
 snap=true;
 return true;
});
$('homePilot').onclick=$('outfitFromCareer').onclick=$('outfitFromSettings').onclick=()=>{
 if(!cup&&!botRace&&!multiplayer.active&&!running)
  editOutfit(ownLook,nickname(localStorage.pilotName)||'Пилот');
};
const {admission:technical,verifyFinish}=checkView(renderer,pits),dispatch=callBoard(renderer,pits);
const raceLivery=s=>(s===game?car:opponents.find(o=>o.rival===s).body).userData.livery;
const stats=pilotStats(localStorage);
$('statistics').onclick=statisticsPanel(stats,()=>({course,model}),()=>panel('statsPanel'));
let keyboardOnly=false;
const multiplayer=friends({pits,outfit:()=>packOutfit(ownLook),
 foregroundKeys(){
  if(!keyboardOnly||!running||graphicsLost||inspect||desk.active||game.finish!=null||
     document.hidden||!document.hasFocus()||document.querySelector('dialog[open]'))return null;
  return staged;
 },
 progress(s,cars,racing){
  if(racing)stats.sprint(s,cars,true);
  else stats.drive(s,'practice');
 },
 podium:(heat,name)=>awards.show(sprintPodium(heat,name,raceLivery,true,game)),
 options(){
  const opts={course:course.id,model:model.id,tyres:model.tyres,lane:game.index};
  return {...opts,description:describeRace(opts)+'　·　Дорожка '+laneNumber(game.index,course.id)};
 },
 describe:describeRace,
 personal(id){return {profile:preferredProfile(id),paint:schemeFor(id).id}},
 edit(profile,venue,apply){
  const temp=new Session(3,profile,circuit(venue));
  fitFrame=openWorkshop(temp,setup=>{
   $('modal').close();apply(setup);
  },pits,'motor',true);
  panel('tunePanel');
 },
 closeGarage(){if($('modal').open&&!$('tunePanel').hidden)$('modal').close()},
 setup(options,local,grid){
  keyboardOnly=false;
  parkPractice();
  mode(viewMode);selectCourse(options.course);
  const own=grid[options.lanes.indexOf(local)];
  mount(own.profile,own.paint);
  rubber.select('heat');reset(local);record=0;
  const races=options.lanes.map((i,n)=>{
   if(i===local)return game;
   const {profile,paint}=grid[n];
   const body=buildModel(profile.id,paint,false,profile.tyres,true,profile.setup,laneMark(i));
   scene.add(body);configureScene(body,quality,renderer);
   const rival=new Session(i,profile,course,rubber.lanes[i]);
   opponents.push({body,rival});return rival;
  });
  running=true;document.body.classList.add('driving');
  return races;
 },
 exit(){
  running=false;
  clearRivals();rubber.courses.delete('heat');
  restorePractice();
 }
});
let botRace;
initRivals();
let cup,roads,saved=true;
const career=careerMenu({
 outfit:()=>packOutfit(ownLook),
 conclude:stats.conclude,
 paint:id=>schemeFor(id).id,technical,
 verifyFinish,
 podium:awards.show,
 show:()=>panel('careerPanel'),
 workshop(profile,venue,locked,apply){
  fitFrame=openWorkshop(new Session(3,profile,venue),apply,pits,'motor',true,locked);
  panel('tunePanel');
 },
 start({series,banks}){
  parkPractice();
  cup=series;roads=banks;
  selectCourse(series.config.course);
  const c=series.config;
  mount(tunedProfile(c.model,c.tyres,c.setup,c.shell));
  saved=true;nextCall();
 }
});
$('career').onclick=()=>career.open();
function storeCup(){
 return cup.config.career?career.checkpoint(cup,roads):saveCup(cup,roads);
}
function checkpoint(){
 stats.checkpoint(botRace);
 if(botRace.results&&(botRace.qual||botRace.round===course.lanes-1)&&!cup.done)
  roads=cup.groups.map(freshLanes);
 saved=storeCup();
}
function cupSetup(){
 cupMenu(cup?botRace:null,{
  technical,verifyFinish,paint:car.userData.livery,
  podium:awards.show,
  description:course.city+' · '+course.name+'　/　'+model.name+'　/　Дорожка '+laneNumber(game.index,course.id),
  lanes:course.lanes,profile:model,diagnose:()=>diagnose(cupSetup),show:()=>panel('tourPanel'),back:()=>$('modal').close(),saved,
  leave:()=>exitRace(),service:()=>{saved=storeCup();cupSetup()},
  start:(previous,juniors,second)=>{
   if(previous){
    parkPractice();
    cup=previous.series;roads=previous.banks;
    const c=cup.config;
    selectCourse(c.course);mount(tunedProfile(c.model,c.tyres,c.setup,c.shell));
   }else{
    cup=createSeries({juniors,outfit:packOutfit(ownLook),paint:car.userData.livery,entry:+$('tourNumber').value,russian:$('tourFormat').value==='ru',setup:model.setup,shell:model.shell,course:course.id,model:model.id,tyres:model.tyres,lane:laneNumber(game.index,course.id),
     name:nickname(localStorage.pilotName),level:+$('tourLevel').value,
     opponents:fieldEntries(model,+$('tourCount').value,+$('tourLevel').value,partsMode($('tourCars').value,'tourParts'),$('tourFormat').value==='ru',course,game.index),
     marshal:$('tourMarshal').value==='yes',cut:$('tourCut').value,
     qual:+$('tourQual').value,duration:+$('tourTime').value,count:+$('tourCount').value});
    if(cup.config.russian&&!sealBodies(cup,model,second)){
     cup=null;
     $('tourStatus').textContent='Проверьте номер и кузова в Техкоме перед стартом.';
     return;
    }
    parkPractice();
    roads=[freshLanes()];
   }
   nextCall();
  },
  finishPractice:()=>{
   if(!botRace?.practice||botRace.results)return;
   botRace.complete();checkpoint();cupSetup();
  },
  proceed:()=>{
   if(botRace.results)return nextCall();
   $('modal').close();change();
  }
 });
}
function nextCall(){
 // Commit the chosen body before showing the sealed car, so a return
 // to the workbench cannot restyle it when resuming a saved event.
 cup.config.paint??=car.userData.livery;
 const initial=!botRace;
 const save=()=>{saved=storeCup()};
 if(initial)save();
 dispatch(cup,course,model,{save,enter:startStint,initial,back:()=>{
  if(initial)exitRace();else cupSetup();
 }});
}
function startStint(trial=false){
 $('modal').close();mode(viewMode);clearRivals();botMode(true);
 botRace=new TimedHeat(cup,course,model,roads,Math.random,trial);
 for(const s of botRace.sessions)if(s)s.raceColour=racePaint(cup,s.pilotId);
 const paint=botRace.player.raceColour;
 if(botRace.spectator||car.userData.livery!==paint||car.userData.entry!==botRace.player.entry)
  mount(botRace.player.car,paint,botRace.player.entry);
 rubber.courses.set('cup',roads[botRace.active]);rubber.select('cup');
 reset(botRace.player.index,botRace.player);record=cup.pilots[botRace.focus].score.best||0;
 for(const rival of botRace.cars){
  if(rival===game)continue;
  const body=buildModel(rival.car.id,rival.raceColour,false,rival.car.tyres,true,rival.car.setup,laneMark(rival.index,rival.entry));
  scene.add(body);configureScene(body,quality,renderer);opponents.push({rival,body});
 }
 when=performance.now();running=true;document.body.classList.add('driving');
}
$('cup').onclick=cupSetup;
const sprintName=s=>s===game?nickname(localStorage.pilotName)||'Вы':botNames[botRace.cars.indexOf(s)-1];
$('botPodium').onclick=()=>awards.show(sprintPodium(botRace.cars,sprintName,raceLivery));
function botSetup(){
 if(cup)return cupSetup();
 const {index}=game;
 text('botSetup',course.city+' · '+course.name+'　/　'+model.name+'　/　Дорожка '+laneNumber(index,course.id));
 const finished=game.finish!=null,group=botRace?.groupPractice?botRace:null;
 $('practiceHead').hidden=$('groupActions').hidden=!group;
 $('quickHead').hidden=!!group;
 text('botTitle',!botRace?'Гонка с ботами':finished?'Финиш':'Пауза');
 text('botGo',!botRace?'На старт':finished?'Ещё гонка':'Продолжить');
 $('botPodium').hidden=!botRace||!finished||!!group;
 $('botCSV').disabled=false;
 if(group){
  text('botTitle',group.ended?'Итоги тренировки':finished?'Время на дорожке вышло':'Тренировка · Пауза');
  text('botGo',group.ended?'Ещё тренировка':finished?'На дорожку '+laneNumber(group.next,course):'Продолжить');
  $('groupActions').hidden=group.ended;
  $('botTiming').scrollTop=0;
  $('groupNext').hidden=finished||group.next===null;
  if(group.next!==null)text('groupNext','Далее · дорожка '+laneNumber(group.next,course));
  $('botCSV').disabled=!group.cars.some(lapsDriven);
 }
 $('botOptions').hidden=!!botRace;
 if(!botRace)quickGrid(model,index,course);
 $('botResult').hidden=$('botCSV').hidden=!botRace;
 $('botExit').hidden=!!botRace;
 $('botAgain').hidden=!botRace||finished;
 if(botRace){
  $('botRows').replaceChildren();
  const order=group?group.rows().map(row=>row.s):standings(botRace.cars);
  order.forEach((r,i)=>{
   const row=$('botRows').insertRow(),me=r===game;
   if(me)row.className='me';
   row.insertCell().textContent=group?laneNumber(r.index,course):i+1;
   const cell=row.insertCell(),dot=document.createElement('i');
   dot.style.background=laneColor(r.index,course.id);
   dot.title='Дорожка '+laneNumber(r.index,course.id);
   cell.append(dot);
   pilotTimes(row,cell,sprintName(r),()=>withRivals(
    group?practiceJournal(r,sprintName(r),true):sprintJournal(r,sprintName(r),false,finished),
    r,botRace.cars,sprintName));
   const kit=document.createElement('span');
   if(r.partSummary)kit.className='partSummary';
   kit.title=(me?'':abilityName(r.level)+' · ')+equipmentLine(r.car);
   kit.textContent=(me?'':abilityName(r.level)+' · ')+(r.partSummary||r.testMotor||equipmentLine(r.car,true));
   cell.append(kit);
   row.insertCell().textContent=lapsDriven(r);
   row.insertCell().textContent=group?r.laps.length:r.finish!=null?fmt(r.finish):'—';
   row.insertCell().textContent=r.laps.length?fmt(Math.min(...r.laps.map(l=>l.time))):'—';
   const work=row.insertCell(),{paid,left}=fieldService(r);
   work.textContent=paid||left?fmt(paid/1000):'—';
   if(left){
    const due=document.createElement('span');
    due.textContent='Ещё '+fmt(left/1000)+' с';
    work.append(due);
   }
  });
  $('botJobs').hidden=finished;
  $('quickRepair').disabled=!canPit(botRace,game);
  text('botHealth',assessment(game.damage)+'　·　Клиренс '+mm(game.tyres.clearance));
  text('botNote',group?
   'Дорожки · '+group.visited.size+' из '+course.lanes+'　/　Выбери пилота для просмотра кругов и замеров.':
   finished?'Завершено кругов — '+game.laps.length+' из '+botRace.laps+'. Места на момент твоего финиша. Нажми на пилота для замеров.':
    'Круг '+(game.laps.length+1)+' из '+botRace.laps+'　·　Выбери пилота для просмотра кругов и замеров.');
 }
 panel('botPanel');
}
function clearRivals(){
 for(const {body} of opponents){scene.remove(body);disposeModel(body)}
 opponents=[];
}
function botMode(active){
 if(active)desk.leave();
 document.body.classList.toggle('botHeat',active);
 for(const id of ['location','inspect','friends','laneButton','wearButton'])$(id).disabled=active;
 $('botBar').hidden=!active;
 const resetLabel=cup&&active?'Пауза и протокол':'Начать заново';
 $('reset').title=resetLabel;$('reset').setAttribute('aria-label',resetLabel);
}
function startBots(){
 parkPractice();
 $('modal').close();
 mode(viewMode);clearRivals();botMode(true);
 rubber.courses.delete('bots');rubber.select('bots');reset();record=0;
 const paints=liveries.filter(s=>s.id!==schemeFor(model.id).id);
 const lanes=[game.index],levels=[];
 for(let j=0;j<Math.min(course.lanes-1,+$('botCount').value);j++){
  const i=nextLane(lanes,course.lanes);lanes.push(i);
  const {profile,level,testMotor,partSummary}=gridPilot(model,j,course,i);levels.push(level);
  const rival=new Session(i,profile,course,rubber.lanes[i]);
  if(testMotor)rival.testMotor=testMotor;
  if(partSummary)rival.partSummary=partSummary;
  const body=buildModel(profile.id,finishId(paints[j],profile.shell),false,profile.tyres,true,profile.setup,laneMark(i));
  scene.add(body);configureScene(body,quality,renderer);
  opponents.push({rival,body});
 }
 const rivals=opponents.map(o=>o.rival);
 botRace=practiceSelected()?new GroupPractice(game,rivals,60*+$('botMinutes').value,levels,rubber.lanes):
  new BotHeat(game,rivals,+$('botLaps').value,levels);
 laneControl(laneNumber(game.index,course));
 when=performance.now();running=true;document.body.classList.add('driving');
}
$('bots').onclick=botSetup;
$('botBar').onclick=()=>running?change():botSetup();
$('groupLanes').onclick=()=>$('badge').click();
$('groupNext').onclick=()=>{
 if(!botRace?.groupPractice||botRace.ended||botRace.next==null)return;
 selectPracticeLane(botRace.next);
 $('modal').close();change();
};
$('groupStop').onclick=()=>{
 if(!botRace?.groupPractice)return;
 botRace.stop();botSetup();
};
$('botGo').onclick=()=>{
 if(botRace?.groupPractice&&game.finish!=null&&!botRace.ended)return $('groupNext').onclick();
 if(!botRace||game.finish!=null)return startBots();
 $('modal').close();change();
};
$('botCSV').onclick=()=>botRace.groupPractice?
 saveCSV(groupPracticeCSV(botRace,sprintName),'Slotcar-practice-'+course.id+'-'+model.id+'.csv'):
 saveCSV(sprintProtocol(botRace,localStorage.pilotName),'Slotcar-sprint-'+course.id+'-'+model.id+'.csv');
$('quickRepair').onclick=()=>{
 if(requestPit(botRace,game)){$('modal').close();change()}
};
$('quickDrive').onclick=()=>diagnose(botSetup);
$('botAgain').onclick=startBots;
$('botExit').onclick=()=>exitRace();
$('raceHome').onclick=()=>exitRace(true);
function exitRace(toMenu=false){
 $('modal').close();
 if(!botRace&&!cup)return;
 if(botRace?.trial&&!botRace.results){botRace.complete();checkpoint()}
 botRace=null;botMode(false);clearRivals();rubber.courses.delete('bots');
 const returning=cup?.config.career;
 cup=roads=null;rubber.courses.delete('cup');
 restorePractice();
 myBench();if(returning&&!toMenu)career.open();
}
function change(event){
 brakeKeys.clear();
 if(desk.active)return;
 if(running){releaseControls();overlay.close()}
 if(botRace&&game.finish!=null){botSetup();return}
 if(multiplayer.active){multiplayer.menu();return}
 if(multiplayer.open)return;
 if(graphicsLost&&!running)return;
 if(inspect)mode(viewMode);
 if(running){
  clearTimeout(lightTimer);lights.pause(eventTime(event));
  paused=true;running=false;
 }
 else if(!$('modal').open){
  paused=false;running=true;driveSince=eventTime(event);
  if(gridFrame.ready&&redTicks(botRace))wakeLights();
 }
 document.body.classList.toggle('driving',running);
 if(botRace&&paused)botSetup();
}
function canSwitchLane(){
 return (!botRace||!!botRace.groupPractice&&!botRace.ended)&&!cup&&!multiplayer.active&&!multiplayer.open&&!inspect;
}
function selectPracticeLane(index){
 if(index===game.index||!canSwitchLane())return;
 const inProgress=running||paused;
 if(botRace?.groupPractice){
  if(!botRace.rotate(index))return;
  opponents.forEach((o,j)=>{
   o.rival=botRace.cars[j+1];
   const {number,color}=laneMark(o.rival.index);
   o.body.setLane(number,color);
  });
  reset(index,botRace.player);
  record=game.laps.reduce((best,l)=>!best||l.time<best?l.time:best,0);
 }else reset(index,changePracticeLane(game,index,rubber.lanes));
 paused=inProgress;
 desk.refresh();
}
function showSurface(){
 const group=!!botRace?.groupPractice;
 $('groupShift').hidden=!group;
 if(group)text('groupShift','Перейдёт вся группа. Текущий отрезок закончится, неполный круг не запишется. Накат останется на каждой дорожке.');
 $('cleanLane').parentElement.hidden=group;
 $('lanes').querySelector('.surfaceNote').hidden=group;
 rubber.lanes.slice(0,course.lanes).forEach((lane,i)=>{
  const percent=Math.round(lane.coverage()*100);
  const el=laneButtons[i],number=laneNumber(i,course.id);
  el.style.setProperty('--coat',percent+'%');
  el.title='Дорожка '+number+' · Пост '+el.querySelector('em').textContent.toLowerCase()+' · '+el.querySelector('small').textContent+' · Накат '+percent+'%';
  el.setAttribute('aria-label',el.title);
  if(i===game.index){
   text('coatValue',percent+'%');
   text('cleanLane','Очистить дорожку '+number);
   $('cleanLane').disabled=!lane.film.some(value=>value>0);
  }
 });
}
$('cleanLane').onclick=()=>{
 rubber.lanes[game.index].clear();
 rubber.sync();showSurface();snap=true;
};
const mm=value=>value.toFixed(2).replace('.',',');
let viewingSpare=null,inDrawer=false;
const wheelDrawer=drawerControls(pair=>tyrePanel(pair,true));
function applyBenchWork(session){
 if(!session){reset();return}
 game=session;
 if(game.pilotId==null&&!game.pilotStyle)game.outfit=packOutfit(ownLook);
 afterService(game);
 mixedLap=game.started;
 loadRecords();acc=0;snap=true;
 $('lapDelta').hidden=true;
}
function installPair(next){
 if(!next)return;
 const profile=next.car;
 localStorage['setup-'+profile.id]=JSON.stringify(profile.setup);
 if(profile.id==='prod32')localStorage.prod32Tyres=profile.tyres;
 if(profile!==model)mount(profile);
 applyBenchWork(next);
 desk.refresh();
 if($('modal').open&&!$('tyrePanel').hidden)tyrePanel();
}
function tyrePanel(spare=false,drawer=false){
 const fit=spare?spareFit(game,spare===true?game.sparePair:spare):null;
 viewingSpare=fit?.pair??null;
 inDrawer=!!fit&&drawer;
 $('tyreSwitch').append($('tyreChoice'));
 showPair(game,fit,inDrawer);
 if($('modal').classList.contains('serviceDesk'))fitPair(false,fit);
}
function fitPair(reset,fit=viewingSpare?spareFit(game,viewingSpare):null){
 if(inDrawer&&fit){
  const stock=wheelDrawer(game,fit.pair);
  pits.fit(model,'tyreBox',null,displayCondition(game),reset,game.tyres,stock);
  return;
 }
 text('fitName',fit?'Примерка пары №'+fit.pair.number:'Задняя ось');
 pits.fit(fit?.profile??model,'wheels',null,displayCondition(game),reset,fit?.tyres??game.tyres);
}
$('modal').addEventListener('close',()=>{
 if(!$('modal').open){
  // Native dialogs put focus back on their opener. An accelerator key
  // must not activate the lane badge again after a selection or Escape.
  if(!$('lanes').hidden&&!desk.active&&document.activeElement===$('badge'))screen.focus({preventScroll:true});
  viewingSpare=null;inDrawer=false;
  $('finish').insertBefore($('tyreChoice'),$('previewControls'));
  for(const b of $('tyreChoice').querySelectorAll('button'))b.disabled=false;
 }
});
function myBench(){
 if(multiplayer.active||botRace)return;
 if(running)change();
 if(inspect)mode(viewMode);
 if(!cup)finishPracticeDeslot(game);
 director.reset();overlay.close();returnToDesk=false;desk.enter();
}
$('workshop').onclick=()=>botRace?exitRace(true):myBench();
function diagnose(back){
 if(multiplayer.active)return;
 serviceMenu(game,botRace,back,()=>{$('modal').close();change()},()=>applyBenchWork(game));
 panel('drivePanel');
}

$('tyreService').onclick=()=>diagnose(()=>{tyrePanel();panel('tyrePanel')});
$('tuneFromView').onclick=myBench;
function atBench(task,id=model.id){
 if(!desk.active||multiplayer.active||botRace)return;
 const swap=id!==model.id;
 const stored=swap&&!!practiceBox.stored(id);
 const session=swap?practiceBox.preview(game,preferredProfile(id),rubber.lanes):game;
 fitFrame=openWorkshop(session,(setup,accept,repaired,renew)=>{
  if(setup){
   localStorage['setup-'+id]=JSON.stringify(setup);
   mount(preferredProfile(id));
  }
  if(swap&&accept){
   const selected=practiceBox.exchange(game,session);
   const next=refitPractice(selected,model,{renew});
   reset(game.index,next);
   paused=game.clock>0;
   mixedLap=game.started;
  }else if(setup||renew)applyBenchWork(refitPractice(game,model,{renew}));
  else if(repaired)applyBenchWork(game);
  $('modal').close();
  if(accept)desk.home();
 },pits,task,false,null,stored?'stored':swap?'new':null);
 panel('tunePanel');
}
function releaseFit(){
 if(!fitFrame&&!$('modal').classList.contains('serviceDesk'))return;
 $('modal').classList.remove('serviceDesk');
 // The tyre and drive panels borrow this stage without a workshop draw.
 for(const id of ['playReadings','axleSlide','armSpin','bearingSpin','brushPreview'])$(id).hidden=true;
 $('tunePanel').prepend($('fitMain'));
 fitFrame=null;pits.restore();
}
$('modal').addEventListener('close',()=>{if(!$('modal').open)releaseFit()});
function openTyres(spare,drawer=false){
 if(multiplayer.active||botRace)return;
 if(!desk.active)myBench();
 tyrePanel(spare,drawer);panel('tyrePanel');
}
$('wearButton').onclick=()=>openTyres(false);
$('changeSet').onclick=()=>{
 if(!desk.active||multiplayer.active||botRace||running||game.out)return;
 installPair(changePair(game,viewingSpare));
};
$('setMounted').onclick=()=>tyrePanel(false);
$('setSpare').onclick=()=>tyrePanel(viewingSpare??true);
$('setBox').onclick=()=>tyrePanel(viewingSpare??true,true);
$('backTyres').onclick=()=>$('modal').close();
$('tyreLathe').onclick=()=>{
 if(!desk.active||multiplayer.active||botRace||viewingSpare)return;
 $('modal').close();
 releaseFit();
 desk.tool('truer');
};
$('driveGears').onclick=()=>atBench('gear');
function serviceDesk(which){
 const wheels=which==='tyrePanel';
 $('modal').classList.add('serviceDesk');
 $('modal').prepend($('fitMain'));
 $('fitLabel').textContent='Рабочее место   /   '+model.name;
 $('fitName').textContent=wheels?'Задняя ось':model.kit.name;
 $('fitHint').textContent='Повернуть мышью  ·  Приблизить колёсиком';
 const look=reset=>wheels?fitPair(reset):pits.fit(model,'gear',null,displayCondition(game),reset,game.tyres);
 $('fitReset').onclick=()=>look(true);
 look(true);
}
function panel(which){
 if(which!=='tunePanel')releaseFit();
 else if($('modal').classList.contains('serviceDesk')){
  $('modal').classList.remove('serviceDesk');$('tunePanel').prepend($('fitMain'));
 }
 if(desk.active&&!botRace&&(which==='tyrePanel'||which==='drivePanel'))serviceDesk(which);
 $('driveGears').hidden=!desk.active||!!botRace;
 $('drivePanel').hidden=which!=='drivePanel';
 if(which==='lanes')showSurface();
 if(running)change();
 $('settings').hidden=!['graphics','controls','devicesPage'].includes(which);
 $('outfitFromSettings').hidden=!!cup||!!botRace||multiplayer.active;
 if(!$('settings').hidden)settingsPage(which);
 $('careerPanel').hidden=which!=='careerPanel';
 $('statsPanel').hidden=which!=='statsPanel';
 $('tunePanel').hidden=which!=='tunePanel';
 $('tourPanel').hidden=which!=='tourPanel';
 $('botPanel').hidden=which!=='botPanel';
 $('tyrePanel').hidden=which!=='tyrePanel';
 $('venues').hidden=which!=='venues';
 $('builder').hidden=which!=='builder';
 $('releases').hidden=which!=='releases';
 $('raceNav').hidden=!botRace||!['tourPanel','botPanel','drivePanel'].includes(which);
 if(!$('raceNav').hidden)text('raceImpact',game.finish!=null?'':botRace.trial?'Выезд завершится, износ сохранится.':cup&&saved?'При возврате заезд начнётся заново.':'Текущий заезд завершится.');
 $('lanes').hidden=which!=='lanes';$('modal').showModal();
 if(!$('raceNav').hidden)$('modal').scrollTop=0;
}
const layoutViewer=trackBuilder(()=>course,selectCourse,panel);
const laneButtons=colors.map((_,i)=>{
 const b=document.createElement('button');
 b.innerHTML='<i></i><span></span><small></small><em></em>';
 b.onclick=()=>{selectPracticeLane(i);$('modal').close()};
 return b;
});
$('pad').onclick=()=>panel('controls');
$('version').textContent=version;
let offer='',busy=false;
const notices={
 empty:'Публичных выпусков на GitHub пока нет. Текущая версия доступна для тренировок.',
 current:'Установлена последняя версия.',
 invalid:'Не удалось подтвердить целостность выпуска. Установка отменена.',
 failed:'Не удалось получить обновление. Повторите попытку или скачайте установщик с GitHub и запустите его после закрытия тренажёра.',
 launchFailed:'Windows не запустила установщик. Проверьте права на запуск и попробуйте установить вручную.',
 starting:'Запускается установка…',busy:'Идёт проверка…'
};
window.trainerUpdates?.progress(pct=>{
 $('download').hidden=false;$('download').value=pct;
 text('updateStatus','Загрузка обновления · '+pct+'%');
});
$('manualUpdate').onclick=async()=>{
 if(!await window.trainerUpdates.openReleases().catch(()=>false)){
  text('updateStatus','Откройте в браузере github.com/pufuna/slotcar/releases/latest и скачайте установщик для Windows.');
 }
};
function updateNotice(status){
 text('updateStatus',notices[status]);
 $('manualUpdate').hidden=!['failed','invalid','launchFailed'].includes(status);
}
async function checkRelease(){
 if(busy)return;
 busy=true;$('updateAction').disabled=true;$('manualUpdate').hidden=true;
 try{
  if(!window.trainerUpdates){
   text('updateStatus','Обновления доступны в приложении для Windows.');return;
  }
  if(offer){
   text('updateStatus','Подтвердите установку в открывшемся окне.');
   const status=await window.trainerUpdates.install();
   if(status!=='cancelled'){offer='';updateNotice(status)}
  }else{
   text('updateStatus','Проверяем выпуски на GitHub…');
   const result=await window.trainerUpdates.check();
   if(result.status==='available')offer=result.version;
   else updateNotice(result.status);
  }
  if(offer)text('updateStatus','Доступна версия '+offer+'. После установки приложение перезапустится.');
 }catch{offer='';updateNotice('failed')}
 finally{
  busy=false;$('download').hidden=true;$('updateAction').disabled=false;
  text('updateAction',offer?'Установить '+offer:'Проверить ещё раз');
 }
}
$('updates').onclick=()=>{
 panel('releases');
 if(!busy){offer='';checkRelease()}
};
$('updateAction').onclick=checkRelease;
$('badge').onclick=$('laneButton').onclick=()=>{
 if(!canSwitchLane())return;
 panel('lanes');
 laneButtons[game.index].focus({preventScroll:true});
};
$('close').onclick=()=>$('modal').close();
$('pause').onclick=change;
$('lapJournal').onclick=()=>{
 if(desk.active||!canSwitchLane())return;
 if(running)change();
 const book=practiceJournal(game,nickname(localStorage.pilotName)||'Вы',!!botRace?.groupPractice);
 openJournal(botRace?.groupPractice?withRivals(book,game,botRace.cars,sprintName):book);
};
$('run').onclick=change;$('reset').onclick=()=>cup?(running?change():cupSetup()):botRace?startBots():reset();
function viewName(s){
 if(cup&&botRace)return cup.pilots[s.pilotId].name;
 if(multiplayer.active)return multiplayer.pilotName(s.index)||'Пилот '+laneNumber(s.index,course);
 return botRace?sprintName(s):nickname(localStorage.pilotName)||'Вы';
}
function adjustController(action,time){
 if(!running||botRace?.spectator)return;
 // Seed the previous setting even before the first frame after a resume.
 if(!physical)staged.dials.record(time,brakes.fraction(),choke);
 if(action==='chokeUp'||action==='chokeDown'){
  if(physical){overlay.flash('Чок Pico · Ступень '+physical.step+' · Регулятор на пульте');return}
  const el=$('choke');
  el.value=choke+(action==='chokeUp'?1:-1);
  el.oninput();
  overlay.flash('Чок · '+(choke?'Ступень '+choke+' из 6':'Выключен'));
 }else overlay.flash(brakes.adjust(action==='brakeUp'?5:action==='brakeDown'?-5:0,physical));
 if(!physical)staged.dials.record(time,brakes.fraction(),choke);
}
function viewAction(action,now,stamp){
 if(['showNames','showOrder','showCondition'].includes(action)){
  if(running){
   overlay.closeHelp();
   const input=$(action);
   input.checked=document.body.classList.contains('clearRoad')||!input.checked;
   document.body.classList.remove('clearRoad');
   input.dispatchEvent(new Event('input'));snap=true;
  }
  return;
 }
 if(action==='brakeUp'||action==='brakeDown'||action==='chokeUp'||action==='chokeDown'){
  adjustController(action,reportTime(now,triggerGate.poll,stamp)??now??performance.now());
  return;
 }
 if(action==='help'){overlay.toggleHelp();return}
 if(action==='shot'){
  if(!window.raceSnapshot)return;
  window.raceSnapshot().then(name=>{
   if(name)overlay.flash('Снимок сохранён · Изображения / Slotcar');
   else if(name===null)overlay.flash('Не удалось сохранить снимок');
  }).catch(()=>overlay.flash('Не удалось сохранить снимок'));
  return;
 }
 if(action==='mute'){
  muted=!muted;overlay.flash(muted?'Звук выключен · F6':'Громкость · '+volume+'%');return;
 }
 if(action==='hud'){
  if(running){overlay.closeHelp();document.body.classList.toggle('clearRoad');snap=true}
  return;
 }
 if(action==='stations'||action==='cycle'&&director.stations){
  if(!director.stations&&prefs.drivers==='off'){
   overlay.flash('Пилоты с пультами выключены в настройках графики');return;
  }
  director.toggleStations();
 }else if(action==='cycle')cycleView();
 if(action==='lens')director.changeLens();
 if(action==='prev'||action==='next'||action==='home'){
  const old=director.current(game);
  const selected=director.select(game,opponents,course,action==='home'?0:action==='next'?1:-1);
  if(old===selected&&action!=='home')overlay.flash('Других моделей на трассе нет');
 }
 overlay.show();snap=true;
}
// Pausing clears throttle immediately, but the original physical press
// still belongs to the track until keyup, even if a dialog gains focus.
let drivingSpace=false;
window.onkeydown=e=>{
 if($('outfit').open)return;
 if(e.code==='Space'){
  if(e.repeat&&drivingSpace){e.preventDefault();return}
  if(!e.repeat)drivingSpace=false;
 }
 if($('lapBook').open){
  if(e.code==='KeyJ'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey)$('lapBook').close();
  return;
 }
 // Consume held F-keys before Chromium can interpret an auto-repeat
 // as a page reload. Never steal input from an open dialog.
 const adjust=brakeKeys.press(e,running&&!botRace?.spectator&&!inspect&&!desk.active&&!document.querySelector('dialog[open]'));
 if(adjust!==undefined){
  e.preventDefault();
  if(!e.repeat)adjustController(adjust===5?'brakeUp':adjust===-5?'brakeDown':adjust,eventTime(e));
  return;
 }
 const action=raceKey(e);
 if(action&&!desk.active&&!inspect&&!document.querySelector('dialog[open]')){
  e.preventDefault();
  if(!e.repeat)viewAction(action);
  return;
 }
 if(e.repeat){
  // Chromium arms a focused button on a repeated Space keydown and
  // clicks it on keyup, even when the first keydown was prevented.
  if(e.code==='Space'&&(!desk.active||desk.rolling)&&!document.querySelector('dialog[open]'))e.preventDefault();
  return;
 }
 if($('dispatch').open||$('scrutineering').open||$('layoutView').open||$('podium').open||$('mould').open||$('studio').open||multiplayer.open)return;
 const number=Number(/^(?:Digit|Numpad)([1-8])$/.exec(e.code)?.[1]);
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&number<=course.lanes&&canSwitchLane()&&
   ($('modal').open?!$('lanes').hidden:!desk.active)){
  e.preventDefault();
  laneButtons[laneIndex(number,course.id)].click();return;
 }
 if($('modal').open)return;
 if(desk.active){
  if(!e.altKey&&!e.ctrlKey&&!e.metaKey){
   if(desk.rollKey(e)){e.preventDefault();return}
   const zoomKey={KeyF:'toggle',Equal:1.5,NumpadAdd:1.5,Minus:1/1.5,NumpadSubtract:1/1.5}[e.code];
   if(zoomKey&&desk.magnify(zoomKey))e.preventDefault();
  }
  if(e.code==='Escape')desk.back();
  if(e.code==='KeyC')desk.camera();
  return;
 }
 if(e.code==='KeyJ'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&canSwitchLane()){$('lapJournal').click();return}
 if(e.code==='KeyL'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&canSwitchLane()){$('badge').click();return}
 if(e.code==='KeyC'){if(inspect)cycleView();else viewAction('cycle')}
 if(e.code==='KeyR'&&!multiplayer.active)$('reset').click();
 if(e.code==='Escape'){
  e.preventDefault();
  if(inspect)inspectCar();else if(paused||running)change();else if(!botRace&&!multiplayer.active)myBench();
 }
 if(stageCodes.includes(e.code)&&!inspect){
  e.preventDefault();if(!running)change(e);
  if(running)staged.press(e.code,eventTime(e));
 }
 if(e.code==='Space'){
  e.preventDefault();drivingSpace=true;
  if(inspect){if(!stationaryView())playPreview(!playing);return}
  if(!running)change(e);
  if(running)staged.press(e.code,eventTime(e));
 }
};
window.onkeyup=e=>{
 brakeKeys.release(e.code);staged.release(e.code,eventTime(e));
 if(e.code==='Space'){
  if(drivingSpace)e.preventDefault();
  drivingSpace=false;
 }
};
screen.onpointerdown=e=>{
 if(e.button||pointer!==null)return;
 pointer=e.pointerId;
 screen.setPointerCapture(e.pointerId);
 if(inspect){drag=[e.clientX,e.clientY,angle,pitch];screen.style.cursor='grabbing';return}
 if(!running)change(e);
 if(running)staged.press('Pointer',eventTime(e));
};
screen.onpointermove=e=>{
 if(!inspect||!drag||e.pointerId!==pointer)return;
 angle=drag[2]+(e.clientX-drag[0])*.009;
 pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.006,.055,1.56);snap=true;
};
screen.onlostpointercapture=window.onpointerup=window.onpointercancel=e=>{
 if(e.pointerId!==pointer)return;
 pointer=null;staged.release('Pointer',eventTime(e));drag=null;
 if(inspect)screen.style.cursor='grab';
};
function loseFocus(){
 pauseFilm();
 if(prefs.muteBackground||!multiplayer.active)announcer.cancel();
 releaseControls();brakeKeys.clear();
 if(desk.rolling||activeCorner)engine(game,false,0,0);
 if(inspect)screen.style.cursor='grab';
 if(running&&!multiplayer.active)change();
}
window.addEventListener('blur',loseFocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus()});
$('raceBar').addEventListener('click',releaseControls);
let port,reader,level=null,stamp=0,low=null,high=null;
const serialChanges=[];
function serialStatus(){
 const connected=Boolean(port);
 $('serial').textContent=connected?'Отключить адаптер':'Выбрать COM-порт';
 $('cal').hidden=!connected;
 $('connection').textContent=connected?'До калибровки VSC доступен геймпад. Отпустите курок и запишите ноль, затем зажмите его и запишите максимум.':'';
}
$('idle').onclick=()=>{if(level!==null&&performance.now()-stamp<450){low=level;high=null;$('connection').textContent='Ноль записан. Нажмите курок до упора и запишите максимум.'}};
$('peak').onclick=()=>{
 if(low!==null&&level!==null&&Math.abs(level-low)>=5&&performance.now()-stamp<450){
  high=level;$('connection').textContent='Газ поступает с VSC. Для игры с геймпадом отключите адаптер.';
 }else $('connection').textContent='Проверьте сигнал и повторите запись крайних положений.';
};
$('serial').onclick=async()=>{
 if(port){$('serial').disabled=true;await reader?.cancel();return}
 if(!navigator.serial){$('connection').textContent='Последовательный порт недоступен.';return}
 $('serial').disabled=true;
 let failure=false;
 try{
  const p=await navigator.serial.requestPort();
  await p.open({baudRate:9600});port=p;reader=p.readable.getReader();serialStatus();$('serial').disabled=false;
  const decoder=new TextDecoder();let pending='';
  while(true){
   const {value,done}=await reader.read();if(done)break;
   const lines=(pending+decoder.decode(value,{stream:true})).split('\n');pending=lines.pop().slice(-48);
   for(const line of lines){
    const sample=decode(line);if(!sample)continue;
    stamp=performance.now();
    if(high!==null&&sample.level!==level){
     const {gas}=throttleSource(0,sample.level,low,high,0);
     serialChanges.push({time:stamp,raw:gas});
     // Bound the inbox if the window is hidden and no frames run.
     while(serialChanges[0].time<stamp-250)serialChanges.shift();
    }
    level=sample.level;$('raw').textContent=level;
   }
  }
 }catch{failure=true}
 finally{
  reader?.releaseLock();reader=null;if(port)await port.close().catch(()=>{});
  if(running&&high!==null)change();level=low=high=port=null;serialStatus();$('serial').disabled=false;
  if(failure)$('connection').textContent='Нет подключения. Проверьте порт и доступ к нему.';
 }
};
const navigatePad=padUI({
 turnPodium:awards.turn,layoutViewer,
 desk, running:()=>running,inspect:()=>inspect,pause:change,
 viewAction,camera:()=>inspect?cycleView():viewAction('cycle'),
 orbit(x,y,scale,delta){
  const step=Math.min(delta,.06)*prefs.orbitRate/100;
  if(prefs.invertY)y=-y;
  angle+=x*step*3.4;pitch=T.MathUtils.clamp(pitch+y*step*2.35,.055,1.56);
  inspectZoom=T.MathUtils.clamp(inspectZoom+scale*step*.96,.8,1.65);snap=true;
 },
 zoom(value,delta){
  if(mobile()){adjustLens(-Math.sign(value)*Math.ceil(32*Math.min(delta,.06)));return}
  if(viewMode!=='pilot')return;
  zoom=T.MathUtils.clamp(zoom+value*Math.min(delta,.06),.8,2.1);
  localStorage.zoom=zoom;snap=true;
 }
});
let physical=null;
// Last accepted physical stroke for the local driver's hand only.
const stroke={owner:null,raw:0,command:0};
const getThrottle=joystick(()=>{
 // Invalidate menu edges even when a replacement reuses the same USB
 // slot and reports held buttons before the very next animation frame.
 navigatePad(null,null,0,0);
 if(high===null){
  releaseControls();
  if(running)change();
 }
},(pad,channel,now,delta,pico)=>{
 physical=pico;
 if(pad&&pico)navigatePad(picoPad(pad,inspect),'',now,delta);
 else navigatePad(pad,channel,now,delta);
},()=>prefs.deadZone/100);
let activeCorner=null;
function input(now,delta){
 const pad=getThrottle(now,delta);
 const age=now-stamp;
 const {gas,source}=throttleSource(pad.gas,level,low,high,age);
 if(source!=='pad')physical=null;
 if(port&&age>=450)$('raw').textContent='—';
 if(source==='lost'){
  if(running)change();
  low=high=null;
  text('connection','Сигнал VSC потерян. Повторите калибровку или используйте геймпад.');
 }
 const binding=source==='vsc'?port:source==='pad'?pad.source:null;
 const device=!binding?'':source==='vsc'?'USB · VSC':physical?'Пульт Pico':'Геймпад';
 if($('modal').open&&!$('settings').hidden&&!$('controls').hidden){
  if(!physical)brakes.preview(game.car);
  limitPanel.preview(game,physical?.step??choke,physical);
 }
 const maximum=cornerLimit()??staged.maximum;
 const command=triggerView.sample(gas,prefs.triggerCurve,sensitivity,physical,device,maximum);
 const timestamp=source==='vsc'?stamp:pad.timestamp;
 const batch=source==='vsc'&&serialChanges.length?serialChanges:null;
 if(batch)for(const sample of batch)sample.command=triggerView.serial(sample.raw,prefs.triggerCurve,sensitivity,maximum);
 const blocked=desk.active||multiplayer.open||document.hidden||!document.hasFocus();
 const enabled=!blocked&&!inspect&&!$('modal').open&&!$('lapBook').open&&!$('dispatch').open;
 activeCorner=updateCorner(now,binding,gas,command,physical,physical?.step??choke,blocked||!$('lapBook').open,timestamp,batch);
 const accepted=triggerGate.capture(now,binding,gas,enabled,command,timestamp,batch);
 serialChanges.length=0;
 if(startOnGas(gas,accepted&&prefs.gasResume&&!running))change();
 if(running){
  stroke.owner=accepted&&!blocked&&binding?game:null;
  stroke.raw=gas;stroke.command=command;
 }
 if(blocked)return null;
 return accepted?command:0;
}
function updateTiming(now){
 room.userData.updateTiming(game,opponents,boardRecords,cup&&botRace?botRace.title:botRace?.groupPractice?'Тренировка с ботами':botRace?'bots':multiplayer.active,running,now);
}
// A replay borrows the hall, never the active model or pilot camera.
const filmCamera=new T.PerspectiveCamera(35,1,.005,50);
filmCamera.layers.enable(3);
const pairCamera=new T.OrthographicCamera();
pairCamera.layers.enable(3);
let filmModel,filmData,filmOverlay;
const filmPivot=new T.Vector3();
function placeInFilm(view,track){
 const {body,loose,distance}=view;
 filmModel.position.set(body.x,body.y+.0001,body.z);
 filmModel.rotation.set(body.roll??0,-body.yaw,body.pitch,'YXZ');
 if(loose)filmModel.aimPickup(-(view.pickup?.turn??0));else filmModel.aimPickup(body.heading,body.grade);
 filmModel.setLaneLight(course.laneLight,filmData.index,track.roadUV(distance),loose);
 filmModel.setWear(view.wear??filmData.wear);
 filmModel.setDamage(view.damage,filmData.mechanics);
 filmModel.setWheelTravel(view.drive,view.roll);
}
attachCinema({
 async sound(venue,track,report){
  const level=audioLevel();
  if(!level)return null;
  const context=engine.unlock();
  return filmPlayer(context,await filmBuffer(report,venue,track,prefs,level));
 },
 open(venue,film){
  if(venue!==course||running||inspect||desk.active||multiplayer.active||botRace||graphicsLost)return false;
  const {car:profile,index,paint}=film;
  filmModel=buildModel(profile.id,paint??finishId(schemeFor(profile.id),profile.shell??0),
   quality.level===3,profile.tyres,false,profile.setup,laneMark(index));
  filmModel.traverse(o=>{
   if(o.isMesh&&o.name!=='shadow'&&o.name!=='frame-contact')o.layers.enable(2);
  });
  filmModel.setWear(film.wear);
  configureScene(filmModel,quality,renderer);
  filmData=film;
  scene.add(filmModel);
  snap=true;
  return true;
 },
 draw(view,track,angle,other){
  const {index,car:profile}=filmData;
  if(view.surface)rubber.sync(performance.now(),index,view.surface);
  const pickup=!other&&angle===pickupAngle;
  if(filmModel.showLeads!==pickup){
   filmModel.showChassis(pickup);
   filmModel.inspectPickup(pickup);
  }
  placeInFilm(view,track);
  const lens=other?pairCamera:filmCamera;
  if(other)pairLens(lens,track,camera.aspect,profile.scale,view,other);
  else{
   lens.aspect=camera.aspect;
   if(pickup)pickupLens(lens,view.body,filmModel.guide.getWorldPosition(filmPivot));
   else if(angle===tailAngle)tailLens(lens,view,profile);
   else filmLens(lens,course,track,index,profile.scale,view,angle);
  }
  const visible=car.visible;
  car.visible=false;
  try{
   contact.draw(scene,filmModel,quality.level);
   throughRail(room,lens,renderer,()=>optics.draw(scene,lens,quality.level,0));
   if(other){
    filmOverlay??=trialOverlay();
    placeInFilm(other,track);
    filmOverlay.draw(renderer,lens,filmModel);
   }
  }finally{car.visible=visible}
 },
 close(){
  if(activeCorner){engine(activeCorner.car,false,0,0);activeCorner=null}
  contact.release();
  filmOverlay?.dispose();filmOverlay=null;
  rubber.sync();
  scene.remove(filmModel);disposeModel(filmModel);
  filmModel=filmData=null;
  snap=true;
 }
});
function render(delta,now){
 updateTiming(now);
 function place(mesh,race,preview=false){
  const view=preview?race:playback(race,acc/dt);
  const distance=preview?previewTravel:view.s;
  const pose=race.track.pose(distance),loose=!preview&&view.loose;
  const body=loose?unseated(loose,race.car):
   guided(pose,preview?0:view.slide,race.car,preview?0:view.drift,race.track,distance,preview?0:view.overload,preview?0:view.guideRise);
  mesh.position.set(body.x,body.y+.0001,body.z);
  mesh.rotation.set(body.roll??0,-body.yaw,body.pitch,'YXZ');
  // Use the same signed heading as in the replay. Positive is a right turn.
  if(preview&&detailView==='brush')mesh.aimPickup(-$('pickupTurn').valueAsNumber*Math.PI/180);
  else if(loose||preview&&stationaryView())mesh.aimPickup(0);
  else mesh.aimPickup(body.heading,body.grade);
  mesh.setLaneLight(preview&&onMat()?null:course.laneLight,race.index,race.track.roadUV(distance),loose);
  mesh.setWear(race.tyres);
  const float=prefs.shellMotion&&!(preview&&stationaryView())?
   shellMotion(race,view,preview?distance:undefined):0;
  mesh.setDamage(race.damage,race.mechanics,float);
  mesh.setWheelTravel(preview?previewTravel*race.tyres.ratio:view.driveTravel,preview?previewTravel:view.rollTravel);
  return {body,view,distance,yaw:pose.yaw};
 }
 const watch=director.current(game);
 let lensMesh=car,watched;
 for(const {body,rival} of opponents){
  body.visible=onTrack(rival);
  if(!body.visible)continue;
  const pose=place(body,rival);
  if(watch===rival){watched=pose;lensMesh=body}
 }
 const returned=cup?.config.russian&&botRace?.results&&
  (botRace.practice||botRace.qual||!botRace.trial&&botRace.round===course.lanes-1);
 car.visible=!returned&&!(game.clock+1e-8<game.pitTime);
 const own=place(car,game,inspect);
 const {body,view,distance,yaw}=watched??own;
 const lens=lensFor(viewMode,director.alternate,zoom,prefs);
 target.copy(lensMesh.position);target.y+=.04;
 if(onMat()){
  $('target').hidden=true;
  const bare=detailView==='frameOnly';
  focusDistance.value=0;modelExposure.value=bare&&quality.level>=2?.56:1;
  reflection.release();probe.release();
  if(motorDetail()){
   modelExposure.value=quality.level>=2?.56:1;
   contact.release();
   stand.motor(optics,quality.level,car,model,camera.aspect,angle,pitch,inspectZoom,detailView);
   return;
  }
  stand.draw(optics,quality.level,car,camera.aspect,model.id,angle,pitch,inspectZoom,bare,contact);
  return;
 }
 const pickupView=detailView==='brush',driveView=detailView==='gears';
 // Recover depth precision at the far wall while preserving close garage views.
 const pilot=viewMode==='pilot'&&!director.stations;
 camera.near=detailView?.003:inspect?.025:pilot?.16:director.stations?.06:.5;
 if(detailView==='slot'){
  camera.near=.0008;camera.fov=35;
  aim.copy(car.guide.localToWorld(new T.Vector3(7,.5,0)));
  const az=body.heading+.24*Math.sin(angle);
  camera.position.set(Math.cos(az),.08+.08*pitch,Math.sin(az)).multiplyScalar(.049/inspectZoom).add(aim);
 }else if(pickupView){
  // Keep the pivot in shot as the braids and terminals swing together.
  car.position.y+=.024;
  if(!terminals)car.rotateX(Math.PI);
  aim.copy(car.localToWorld(new T.Vector3(car.guide.position.x+(terminals?-2:4.4),terminals?3.9:.15,0)));
  const azimuth=angle+yaw,tilt=Math.max(.31,pitch);
  // Leave room between the two button rows for the outside of the loop.
  const span=(model.id==='es24'||model.id==='f132')?.116:.096;
  const lens=(terminals?span:.067)*Math.max(1,1.56/camera.aspect)/inspectZoom;
  camera.fov=27;
  camera.position.set(Math.cos(azimuth)*Math.cos(tilt),Math.sin(tilt),Math.sin(azimuth)*Math.cos(tilt)).multiplyScalar(lens).add(aim);
 }else if(inspect){
  // The two Production bodies share one inspection lens and camera pose.
  const cameraScale=model.id==='prod32'?1:model.scale;
  if(driveView){
   aim.set(model.id==='f132'?-39:-43,7,model.id==='f132'?0:-13);
   car.localToWorld(aim);
  }else{aim.copy(car.position);aim.y+=.014*cameraScale}
  camera.fov=Math.max(26,2*Math.atan(.356/camera.aspect)*180/Math.PI);
  const framing=(chassisView?1.14:1)*Math.max(1,Math.min(1.24,565/screen.clientHeight));
  const dist=(driveView?.11:.316)*cameraScale*framing/inspectZoom, azimuth=angle+yaw;
  // Ease below the elevated span before the lens reaches the underpass.
  let overhead=Infinity;
  for(let i=0;i<course.road.length;i+=6){
   const q=course.road[i];
   if(q.y>body.y+.13)overhead=Math.min(overhead,Math.hypot(q.x-body.x,q.z-body.z));
  }
  // 210 mm deck spacing, 93 mm fascia and a margin for the near plane.
  const ceiling=T.MathUtils.lerp(Math.asin(Math.min(.5,.086/dist)),1.56,
   T.MathUtils.smoothstep(overhead,.61+dist,1.19+dist));
  const outer=game.index===0||game.index===course.lanes-1;
  const minPitch=driveView?.29:outer&&Math.abs(Math.sin(angle))>.28?.22:.055;
  const elevation=Math.min(ceiling,Math.max(pitch,minPitch));
  camera.position.set(Math.cos(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.sin(azimuth)*Math.cos(elevation)).multiplyScalar(dist).add(aim);
 }else if(director.stations){
  stationCamera(camera,aim,course,watch,director.stationLens,watch===game);
 }else if(mobile()){
  mobileView(camera,aim,viewMode,watch.track,distance,body,watch.car.scale,!!view.loose,lens.prefs);
 }else if(pilot){
  // The head turns, but the pilot stays in one place for the entire session.
  const post=pilotStation(course,watch.index);
  camera.position.set(post.x,prefs.eyeHeight/100,post.eyeZ);
  const ahead=view.loose?[body.x,body.y,body.z]:watch.track.at(distance+Math.min(.85,view.v*.055)*prefs.anticipate/100);
  camera.fov=follow(camera.position,aim,target,ahead,camera.fov,camera.aspect,lens.zoom,delta*prefs.followRate/100,snap);
 }else{
  camera.fov=35;
  const h=Math.max((course.halfDepth+.32)*(screen.clientHeight<560?1.5:1.32),
   (course.halfWidth+.52)/camera.aspect)/Math.tan(camera.fov*Math.PI/360);
  if(director.alternate){camera.position.set(0,h,.001);aim.set(0,.03,0)}
  else{camera.position.set(0,h,.12*h);aim.set(0,.03,.08)}
 }
 camera.lookAt(aim);camera.updateProjectionMatrix();snap=false;
 modelExposure.value=1;
 if(inspect){
  focusDistance.value=0;
  if(pickupView)contact.release();else contact.draw(scene,car,quality.level);
  probe.draw(scene,car,quality.level);
  focusDistance.value=prefs.lens?camera.position.distanceTo(aim):0;
  if(pickupView||!prefs.mirrors)reflection.release();else reflection.draw(scene,camera,car,quality.level);
 }else{
  focusDistance.value=0;contact.release();reflection.release();probe.release();
 }
 // Draw the small powertrain only in the race camera. Restore the actual
 // assembly before the workbench, pickup, timing and inspection passes.
 try{
  if(!inspect){
   camera.updateMatrixWorld();
   const heat=multiplayer.active?multiplayer:botRace;
   if(showDrivers(prefs.drivers,quality.level,heat,director.stations?'stations':viewMode)){
    pilots.draw(course,game,car,opponents,heat,camera,{
     brake:brakes.fraction(physical),step:physical?.step??choke,
     trim:physical?.trim,speed:physical?.speed??sensitivity,stroke
    },renderer.domElement.height,director.stations&&director.stationLens===3?watch:null);
   }
   if(showOfficials(prefs.marshals,quality.level,heat)){
    officials.draw(course,game,heat,watch,director.stations?'stations':viewMode,camera,acc/dt);
    if(director.stations)officials.group.visible=false;
   }else officials.clear();
   const h=renderer.domElement.height;
   const ownDetail=raceDetail(car,camera,h,quality.level);
   if(ownDetail)distantCars.push(ownDetail);
   for(const {body} of opponents){
    const detail=raceDetail(body,camera,h,quality.level);
    if(detail)distantCars.push(detail);
   }
  }
  const draw=()=>optics.draw(scene,camera,quality.level,focusDistance.value);
  if(inspect)draw();else drawDeck(room,camera,renderer.shadowMap,draw);
 }finally{
  officials.group.visible=pilots.group.visible=false;
  for(const detail of distantCars)detail.restore();
  distantCars.length=0;
 }
 panels(now,running&&!inspect&&!desk.active,prefs,{
  own:game,watch,course,opponents,heat:cup?botRace:null,group:botRace?.groupPractice?botRace:null,network:multiplayer.active,
  name:viewName,car,camera,screen,mode:director.stations?'stations':viewMode,
  stations:director.stations?pilots.rigs:null,stationLens:director.stationLens
 });
 target.project(camera);
 const marker=$('target');
 if(viewMode==='all'&&running){
  marker.style.left=(screen.offsetLeft+(1+target.x)*screen.clientWidth/2)+'px';
  marker.style.top=(screen.offsetTop+(1-target.y)*screen.clientHeight/2-6)+'px';
 }else{
  marker.style.left=((1+target.x)*50)+'%';
  marker.style.top='calc('+((1-target.y)*50)+'% - '+(pilot?16:6)+'px)';
 }
 $('target').hidden=director.stations||!lensMesh.visible||inspect||mobile()||pilot&&running&&(watch.v>0||watch.out>0);
 if(viewMode==='all'||inspect||running||director.stations)return;
 const {road}=course;
 const scale=Math.min(190/course.halfWidth,89/course.halfDepth);
 map.clearRect(0,0,410,202);map.lineJoin='round';
 map.beginPath();for(let i=0;i<road.length;i+=6)map.lineTo(205+road[i].x*scale,101+road[i].z*scale);
 map.closePath();map.strokeStyle='#696e78';map.lineWidth=19;map.stroke();
 map.strokeStyle='#dee1e6';map.lineWidth=3;map.stroke();
 if(!lensMesh.visible)return;
 map.beginPath();map.arc(205+body.x*scale,101+body.z*scale,11,0,Math.PI*2);map.fillStyle='#ff3928';map.fill();map.strokeStyle='white';map.stroke();
}
function serviceCountdown(s){
 const tenths=Math.ceil(fieldService(s).left/100);
 return 'Сервис · До выезда '+(tenths/10).toFixed(1).replace('.',',')+' с';
}
function fmt(t){return (Math.round(t*1000)/1000).toFixed(3).replace('.',',')}
function text(id,str){const el=$(id);if(el.textContent!==String(str))el.textContent=str}
function laneControl(number){
 const locked=!canSwitchLane();
 $('badge').disabled=locked;$('laneHelp').hidden=locked;
 $('lapJournal').disabled=locked;
 $('lapJournal').title=locked?'Текущий круг':'Круги и графики · J';
 $('badge').setAttribute('aria-label','Дорожка '+number+(locked?'':' · Сменить дорожку'));
 $('badge').title=locked?'':'Сменить дорожку · L или цифра 1–'+course.lanes;
}
let shownCaution=0,cautionCourse;
function instruments(watch){
 const live=running&&!inspect&&prefs.dashStyle!=='none';
 const cut=!!(botRace?.stoppage||botRace?.countdown);
 const meter=$('telemetry');
 meter.hidden=!live||!prefs.showMeters;
 if(!meter.hidden){
  const {kmh,volts}=meters(watch,cut);
  text('roadSpeed',kmh);text('railVolts',volts.toFixed(1).replace('.',','));
 }
 const mask=live&&prefs.showCaution&&!cut?cautionLanes(game,opponents):0;
 if(shownCaution===mask&&cautionCourse===course)return;
 shownCaution=mask;cautionCourse=course;
 $('caution').hidden=!mask;
 text('incidentPost',cautionLocation(game,opponents,mask));
 const list=$('incidentLanes');
 list.replaceChildren();
 for(let i=1;i<=course.lanes;i++)if(mask&(1<<(i-1))){
  const chip=document.createElement('b');
  chip.textContent=i;
  const color=laneColor(laneIndex(i,course),course);
  chip.style.background=color;
  chip.style.color=[colors[1],colors[3],colors[5]].includes(color)?'#221b14':'white';
  list.append(chip);
 }
}
// The dashboard stays with the driver's controls. Only a spectator's
// instruments and rank move to the camera subject.
function hud(throttle,game){
 instruments(game);
 if(botRace?.spectator){
  const {number,color}=laneMark(game.index);
  text('badge',number);text('modelName',game.car.name);
  $('badge').style.setProperty('--lane',color);
  $('badge').style.color=[1,3,5].includes(paletteIndex(number,course.lanes))?'#151922':'#fff';
  text('last',game.laps.length?fmt(game.laps.at(-1).time):'—');
  $('lapDelta').hidden=true;
  throttle=game.command;
 }
 if($('badge').disabled===canSwitchLane())laneControl($('badge').textContent);
 if($('run').dataset.live!==String(running))$('run').dataset.live=running;
 $('botBar').classList.toggle('judge',!!botRace?.stoppage);
 if(botRace?.tick<0&&!gridFrame.ready)text('botBar','Подготовка старта…');
 else if(cup&&botRace)text('botBar',raceLabel(botRace,game));
 else if(botRace?.groupPractice){
  const group=botRace;
  const clock=(group.timed?'Осталось ':'Время ')+practiceTime(group.seconds);
  const title=group.ended?'Итоги тренировки':game.finish!=null?'Смена дорожки':
   group.countdown?'Старт через '+group.countdown:
   game.servicing?serviceCountdown(game):'Тренировка · '+clock;
  text('botBar',title+'　·　Дорожка '+laneNumber(game.index,course)+'　·　Esc');
 }else if(botRace){
  const place=standings(botRace.cars).indexOf(game)+1;
  text('botBar',game.servicing?serviceCountdown(game):botRace.countdown?'Старт через '+botRace.countdown:
   (game.finish!=null?'Финиш':'Круг '+(game.laps.length+1)+' / '+botRace.laps)+'　·　'+place+' из '+botRace.cars.length+'　·　Esc');
 }
 text('run',botRace&&game.finish!=null?'Итоги':running?'Ⅱ Пауза':paused?'Продолжить':'Старт');
 text('lap',(game.carried?.laps??0)+(game.otherLaps??0)+game.laps.length+(game.finish==null?1:0));
 let best=record;
 if(botRace?.spectator){
  best=cup.pilots[game.pilotId].score.best;
  for(const lap of game.laps)if(!best||lap.time<best)best=lap.time;
 }
 text('best',best?fmt(best):'—');
 text('lapClock',fmt(game.finish==null?game.lapTime:game.laps.at(-1)?.time??0));
 const tyres=game.tyres;
 text('clearance',mm(tyres.clearance));
 text('diameter','Ø '+mm(tyres.diameter));
 $('wearButton').disabled=multiplayer.active||!!botRace;
 const state=tyres.rub||tyres.clearance<.18?'low':tyres.clearance<.4?'used':'normal';
 if($('wearButton').dataset.state!==state)$('wearButton').dataset.state=state;
 const hurt=worst(game.damage)>=.005;
 const due=maintenanceDue(game.mechanics,game.car);
 const warning=tyres.rub?'Шестерня задевает полотно':due?'Сервис · '+operations[due].title:'';
 $('damageAlert').hidden=!(hurt||warning)||inspect;
 if(hurt||warning)text('damageAlert',[warning,hurt?assessment(game.damage):''].filter(Boolean).join(' · '));
 const hideLimit=staged.maximum===100||!!physical||!!botRace?.spectator;
 if($('gasStopMark').hidden!==hideLimit)$('gasStopMark').hidden=hideLimit;
 text('pct',Math.round(throttle*100)+'%');$('fill').style.width=$('pct').textContent;
 let msg='';
 if(!inspect&&!botRace?.countdown&&!(botRace&&game.finish!=null)){
  const resume=document.body.classList.contains('gamepad')?'Menu':'Esc';
  if(triggerGate.waiting&&!throttle){
   msg=paused&&!prefs.gasResume?'Отпустите курок · Продолжить — '+resume:'Отпустите курок и нажмите снова';
  }else if(paused){
   msg='Пауза · Продолжить — '+resume;
   if(prefs.gasResume&&triggerGate.source)msg+=' или новое нажатие газа';
  }else if(game.out)msg='Круг · '+fmt(game.lapTime)+' с';
  else if(running&&!botRace&&!multiplayer.active&&!game.started&&game.v===0)msg='Нажмите курок или удерживайте пробел';
 }
 $('message').hidden=!msg;text('message',msg);
}
let changed=true,fpsTime=0,frames=0;
const shouldDraw=frameGate();
let when=performance.now(),lastDraw=when,acc=0;
// Rendering the stationary grid may take longer than one light on a
// software GPU. A timer may service a red light, never a driving tick.
function advanceLights(){
 const now=performance.now(),next=lights.next;
 staged.at(now);staged.dials.at(now);staged.sample(0,dt);
 if(lights.advance(botRace,now)){
  clearTimeout(lightTimer);
  driveSince=when=performance.now();acc=0;
  return;
 }
 acc=lights.fraction*dt;
 if(next!==null&&Math.abs(next-lights.next)<.001)return;
 clearTimeout(lightTimer);
 lightTimer=setTimeout(wakeLights,Math.max(0,Math.ceil(lights.next-performance.now())));
}
function wakeLights(){
 if(!running||!gridFrame.ready||graphicsLost||multiplayer.active||!redTicks(botRace))return;
 lights.next=null;
 advanceLights();
 const {listener,field}=director.audio(game,opponents,botRace.spectator);
 const sound=audioLevel();
 engine(listener,!botRace.stoppage,0,sound,prefs,field,botRace);
 announcer.frame(botRace,game,true,sound,prefs,false);
 hud(0,listener);
}
function frame(now){
 // A timer or a resume can be newer than the compositor timestamp.
 now=Math.max(now,when);
 const delta=Math.min(.25,Math.max(0,(now-when)/1000));when=now;
 if(graphicsLost){requestAnimationFrame(frame);return}
 const analogue=input(now,delta);
 const stop=brakes.fraction(physical),step=physical?.step??choke;
 if(running)staged.dials.record(physical?triggerGate.timestamp??now:now,stop,step);
 const blocked=analogue==null||cup&&(!botRace||botRace.spectator)||multiplayer.active&&(!multiplayer.driving||game.finish!=null);
 const target=blocked?0:staged.gas;
 const trigger=blocked?0:analogue;
 // Reading the HUD must not release a ramp before its last scheduled tick.
 let gas=Math.max(trigger,staged.rise?Math.min(staged.level,target):target);
 // Loading the first on-track shaders can stall a slow GPU. Show the
 // grid before starting the local clock or playing the first signal.
 // Network heats already wait for all peers to render their grids.
 if(gridFrame.pending&&!snap)gridFrame.poll();
 const preparing=botRace?.tick<0&&!gridFrame.ready;
 if(running&&!preparing){
  const n=multiplayer.active?networkLaps:game.laps.length;
  if(multiplayer.active){
   // Transmit the actual sampled trigger so peers don't need our settings.
   const history=triggerGate.history;
   const command=!blocked&&(staged.changes.length||staged.level!==target||history.changes.length||staged.dials.changes.length)?(limit,age,steps)=>{
    const sample=staged.packet(now-age*1000,limit,dt,history,steps);
    gas=Array.isArray(sample[1])?sample[1].at(-1):sample[1];return sample;
   }:gas;
   keyboardOnly=!blocked&&!trigger&&!history.changes.length&&!physical&&!port;
   acc=multiplayer.step(game,command,stop,step,now);
   networkLaps=game.laps.length;
   multiplayer.display();
  }else if(redTicks(botRace)){
   advanceLights();gas=0;
  }else{
   // A resume can happen between frames, or inside input() itself.
   // Preserve the fractional tick but never charge paused wall time.
   acc+=Math.min(delta,Math.max(0,(now-driveSince)/1000));
   while(acc+1e-12>=dt){
    const at=now-(acc-dt/2)*1000;
    const demand=staged.at(at),held=triggerGate.history.at(at);
    const dials=staged.dials.at(at);
    const waiting=game.clock+1e-8<game.pitTime;
    gas=Math.max(blocked?0:held,staged.sample(waiting||blocked?0:demand,dt));
    if(botRace){
     botRace.step(gas,dials.brake,dials.step);
     // Anchor the hold when its first announcement can actually play.
     if(botRace.stoppage){advanceLights();gas=0;break}
    }else{
     practiceTick(game,gas,dials.brake,dials.step,mixedLap&&game.laps.length===n,true,car.userData.livery);
     practiceBox.advance(dt);
    }
    acc=Math.max(0,acc-dt);
   }
   if(!cup){
    if(botRace&&!botRace.groupPractice)stats.sprint(game,botRace.cars);
    else stats.drive(game,botRace?'group':'solo');
   }
   if(game.justReturned){game.justReturned=false;snap=true}
   if(botRace&&game.finish!=null){
    running=false;paused=true;releaseControls();
    if(cup)checkpoint();
    document.body.classList.remove('driving');botSetup();snap=true;
   }
  }
  if(n<game.laps.length){
   const lap=game.laps.at(-1);
   text('last',fmt(lap.time));
   const eligible=!lap.mixed;mixedLap=false;
   $('lapDelta').hidden=!record||!eligible;
   if(eligible&&record){
    const diff=Math.round(lap.time*1000)-Math.round(record*1000);
    text('lapDelta',(diff>0?'+':'')+fmt(diff/1000));
    $('lapDelta').classList.toggle('slower',diff>0);
   }
   if(eligible&&(!record||lap.time<record)){
    record=lap.time;
    if(!multiplayer.active&&!botRace)localStorage[recordKey(model.id,game.index,course.id,model.tyres)+(model.setupKey??"")]=record;
   }
  }
 }
 if(director.reconcile(game,opponents,course,botRace?.spectator)){
  overlay.show();snap=true;
 }
 const watch=director.current(game);
 const {listener,field}=director.audio(game,opponents,botRace?.spectator);
 const heat=multiplayer.active?multiplayer:preparing?null:botRace;
 const sound=audioLevel();
 if(activeCorner)engine(activeCorner.car,true,activeCorner.gas,sound,prefs);
 else engine(listener,running&&!preparing&&!botRace?.stoppage,listener===game?gas:listener.throttle,
  sound,prefs,field,heat,desk.spindle);
 const testing=checkingSound();
 if(testing)lastCheck=performance.now();
 announcer.frame(heat,game,running&&!preparing,sound,prefs,testing);
 if(testing)judgePanel();
 const preview=inspect&&playing&&!$('modal').open&&!document.hidden;
 if(preview)previewTravel+=.12*delta;
 if(!shouldDraw(now,prefs.frameCap)){
  requestAnimationFrame(frame);return;
 }
 if(drawFilm(now,snap)){
  snap=false;lastDraw=now;requestAnimationFrame(frame);return;
 }
 hud(gas,listener);
 if(prefs.drivers==='off')director.stations=false;
 if(!inspect&&!desk.active)overlay.draw(game,watch,course,director.stations?'stations':viewMode,
  director.stations?director.stationLens:director.alternate,viewName,{
  muted,running,network:multiplayer.active,quick:!!botRace&&!cup,group:!!botRace?.groupPractice,cup:!!cup,
  spectator:!!botRace?.spectator,more:opponents.length>0,stages:staged.values,maximum:staged.maximum
 });
 if(inspect){
  const pos=$('previewPosition'),lap=game.track.length;
  if(preview)pos.value=1000*(previewTravel%lap)/lap;
  const metres=preview?previewTravel%lap:lap*pos.valueAsNumber/1000;
  text('previewScale',String(pos.valueAsNumber/10).replace('.',',')+'/100 · '+metres.toFixed(2).replace('.',',')+' м');
 }
 // Keep the first view of the grid. Camera changes still force a draw.
 const still=running&&botRace?.tick<0&&(gridFrame.pending||gridFrame.ready)&&!snap;
 const showFPS=$('fpsToggle').checked&&(running||preview)&&!still;
 $('fps').hidden=!showFPS;
 if(showFPS){
  if(!fpsTime){fpsTime=now;text('fps','… FPS')}
  else frames++;
  if(now-fpsTime>=800){
   text('fps',Math.round(frames*1000/(now-fpsTime))+' FPS'+(prefs.showFrameTime?' · '+((now-fpsTime)/frames).toFixed(1)+' мс':''));frames=0;fpsTime=now;
  }
 }else frames=fpsTime=0;
 if(!still&&(running||changed||snap))rubber.sync(running&&!snap?now:0);
 if(!pits.active&&!still&&(snap||running||changed||preview)){
  render(Math.min(.25,(now-lastDraw)/1000),now);lastDraw=now;
  if(preparing&&running){gridFrame.submit();when=performance.now()}
 }
 changed=running;requestAnimationFrame(frame);
}
reset(Number(localStorage.lane??4));mode(viewMode);desk.enter();requestAnimationFrame(frame);

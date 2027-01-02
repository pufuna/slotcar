import {zhbArm,zhbNote} from './zhb.js';
import {coilLabel} from './winding.js';
import {euroHousing} from './euro-field.js';
import {euroMounts,pinViews} from './euro-mounts.js';
import {frontViews,frontAxle} from './formula-spec.js';
import {playViews,axleStops,axleTravel} from './fr4.js';
import {checkSheet} from './check-sheet.js';
import {wingFrame} from './wing-spec.js';
import {aeolosConversion,brushlessInClubOnly,hawkClass} from './frame-family.js';
import {axialKeys,hotPlay,axialLabel} from './axial.js';
import {bellViews,bellReadings} from './bell-view.js';
import {brushLabel,contactKeys} from './contacts.js';
import {escLabel} from './esc.js';
import {ballastLabel} from './ballast.js';
import {braceLabel} from './production-kit.js';
import {barLabel,barResponse} from './torsion.js';
import {gearDimensions,formatModule} from './gearing.js';
import {windTunnel} from './wind-tunnel.js';
import {armatureLabel,frameList,frameDrive,arm12Label,bellLabel,windingLabel,usesFalcon} from './equipment.js';
import {repairView,repairSelection} from './repair-ui.js';
import {intact,worst} from './damage.js';
import {lathe,matchCut,gearWarning} from './wheel-ui.js';
import {refitPlan} from './refit.js';
import {TyreSet} from './wear.js';
import {choices,tunedProfile} from './setup.js';
const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
function refitSummary(plan,game,stored){
 const box=$('refitSummary');
 box.hidden=!plan;
 if(!plan)return;
 box.classList.toggle('warning',!!plan.restart);
 const title=box.querySelector('strong'),note=box.querySelector('span');
 if(plan.restart){
  title.textContent='Другое шасси · новая тренировка';
  note.textContent='На этой раме отсчёт кругов начнётся заново. Рекорды сохранятся.';
  return;
 }
 const parts=[];
 if(plan.motor)parts.push('новый мотор');
 if(plan.rotor)parts.push('новый якорь');
 if(plan.bearings)parts.push('новые опоры мотора');
 if(plan.carbon)parts.push('новые щётки двигателя');
 if(plan.gears)parts.push('новая зубчатая пара');
 if(plan.replace)parts.push('новый комплект колёс');
 if(plan.cut)parts.push('проточка текущей пары');
 if(plan.treat&&!plan.replace)parts.push('смена пропитки');
 if(plan.renew)parts.push('обновление цепкой пропитки');
 const progress=game.started?'С места снятия · круг без рекорда':'Со старта';
 title.textContent=stored?'Из ящика · '+((game.otherLaps??0)+game.laps.length)+' кр. · '+progress:
  game.started?'Продолжение с места снятия · круг без рекорда':'Шасси остаётся на этой дорожке';
 const work=parts.join(', ')||'износ деталей сохранится';
 note.textContent=work[0].toUpperCase()+work.slice(1)+' · клиренс '+fmt(plan.tyres.clearance,2)+' мм';
}
// Each open drawer has its own short-lived drafts. A preview of a
// brushless chassis must never strip the armature, brush and pickup
// choices from a previously visited brushed chassis (or vice versa).
export function frameOptions(profile,drafts){
 const {id,setup,tyres,shell}=profile;
 drafts?.set(setup.frame,profile);
 return frameList(id).map(([frame])=>drafts?.get(frame)??tunedProfile(id,tyres,{
  ...setup,frame,drive:frameDrive(id,frame)??setup.drive
 },shell));
}
const pages=['motor','ride','wheels','aero','bench','check','gear','case','repair'];
const labels=['Мотор','Ходовая','Колёса','Аэродинамика','Стенд','Техком','Передача','Ящик с шасси','Ремонт'];
export function openWorkshop(game,close,pits,initial='motor',temporary=false,locked=null,swap=null){
 const stored=swap==='stored';
 const {id,tyres,setup}=game.car;
 const fields=$('tuneFields'),controls={};
 fields.replaceChildren();
 $('tuneTitle').textContent=(locked?'Карьера · ':temporary?'На этот заезд · ':'')+game.car.name;
 const repairs=repairSelection(game,()=>draw());
 $('kitRepair').hidden=temporary;
 let partView='ride';
 const stripped=()=>active===0&&!!profile.kit.bell&&bellViews.includes(partView);
 const repair=repairView(game,()=>draw());
 const task=()=>active===REPAIR?repair.view:stripped()||active===1||active===0&&['mount','escTop','escBack','rotorHousing','rotorSide','rotorEnd','rotorField','rotorSplit','brushFace','brushOpen','axialParts','axialCover','axialRest','axialDrive'].includes(partView)?partView:pages[active];
 const inspecting=()=>active===0&&partView.startsWith('brush')&&!!profile.kit.brushes;
 const measuring=()=>active===0&&partView.startsWith('axial')&&!!profile.kit.axial;
 $('bellRemove').onclick=()=>{partView='bellPair';populate()};
 $('bellMounted').onclick=()=>{partView='ride';populate()};
 for(const id of bellViews)$(id).onclick=()=>{partView=id;id==='bellBuilt'?populate():draw()};
 $('motorAxial').onclick=()=>{partView='axialParts';populate()};
 const positions=$('axialViews').querySelectorAll('button');
 for(const b of positions)b.onclick=()=>{partView=b.id;draw()};
 $('motorMain').onclick=()=>{partView='ride';populate()};
 $('motorBrushes').onclick=()=>{partView='brushFace';populate()};
 for(const id of ['brushFace','brushOpen'])$(id).onclick=()=>{partView=id;draw()};
 const examining=()=>active===0&&profile.kit.armature&&partView.startsWith('rotor');
 const rotorViews=$('rotorAngles').querySelectorAll('button');
 for(const b of rotorViews)b.onclick=()=>{partView=b.dataset.focus;populate()};
 const boardViews=$('escAngles').querySelectorAll('button');
 for(const b of boardViews)b.onclick=()=>{partView=b.dataset.focus;draw()};
 $('mountView').onclick=()=>{partView=partView==='mount'?'ride':'mount';draw()};
 let shown=game.damage,wear=0;
 const preview=$('brushPreview'),slider=$('brushWear');
 let fittedWear=0,comparison=null,brushKey;
 function showBrush(){
  const value=comparison??fittedWear;
  slider.value=Math.round(value*100);
  $('brushLoss').textContent=slider.value+'%';
  slider.setAttribute('aria-valuetext',slider.value+'%');
  pits.previewBrush(value);
 }
 slider.oninput=()=>{
  if(preview.hidden)return;
  comparison=+slider.value/100;
  showBrush();
 };
 const spin=$('armSpin'),turn=$('armTurn');
 turn.value=0;
 turn.oninput=()=>{
  const text=turn.value+'°';
  $('armAngle').textContent=text;
  turn.setAttribute('aria-valuetext',text);
  if(!spin.hidden)pits.turnArm(+turn.value);
 };
 const play=$('playReadings'),slide=$('axleShift');
 const washer=$('gapWasher'),board=$('gapBoard');
 let shift=0,atBoard=false;
 const microns=mm=>Math.round(mm*1000);
 const mmText=n=>fmt(microns(n)/1000,3)+' мм';
 function revealBridge(){
  const panel=$('bridgePanel'),list=$('fitScroll');
  if(panel.hidden)return;
  // The compact desk has room for the bridge or the setup selectors.
  // Move only as far as needed to bring the stops and readings into view.
  const clipped=panel.getBoundingClientRect().bottom+6-list.getBoundingClientRect().bottom;
  if(clipped>0)list.scrollTop+=Math.ceil(clipped);
 }
 function showPlay(reset=false){
  if(play.hidden)return;
  const r=pits.slideAxle(shift,atBoard,reset);
  if(!r)return;
  shift=r.shift;
  slide.value=microns(shift);
  const position=(shift>0?'+':'')+mmText(shift);
  $('shiftValue').textContent=position;
  slide.setAttribute('aria-valuetext',position);
  washer.lastElementChild.textContent=mmText(r.washer);
  board.lastElementChild.textContent=mmText(r.board);
  washer.setAttribute('aria-pressed',!atBoard);
  board.setAttribute('aria-pressed',atBoard);
  $('bridgeDepth').lastElementChild.textContent=mmText(r.wheel);
  const stops=axleStops(profile.wheels);
  for(const b of $('rearPlay').children){
   b.setAttribute('aria-pressed',microns(shift)===microns(axleTravel(stops,b.dataset.view)));
  }
 }
 slide.oninput=()=>{shift=+slide.value/1000;showPlay()};
 washer.onclick=()=>{atBoard=false;showPlay(true)};
 board.onclick=()=>{atBoard=true;showPlay(true)};
 const support=$('bearingSpin'),ring=$('bearingTurn'),cover=$('bearingCover');
 let uncover=false;
 ring.value=0;
 ring.oninput=()=>{
  if(support.hidden)return;
  const angle=pits.turnBearing(+ring.value,uncover);
  $('bearingAngle').textContent=ring.value+'°';
  ring.setAttribute('aria-valuetext',ring.value+'°');
  $('fitHint').textContent=angle==null?'Поворот кольца':'Сепаратор ≈ '+fmt(angle)+'°';
  cover.textContent=uncover?'Поставить шайбу справа':'Снять шайбу справа';
 };
 cover.onclick=()=>{
  if(support.hidden||cover.hidden)return;
  uncover=!uncover;
  ring.oninput();
 };
 $('fitReset').onclick=()=>{
  turn.value=0;
  ring.value=0;uncover=false;
  pits.fit(profile,task(),variants,shown,true,wear);
  comparison=null;
  if(!play.hidden){shift=0;showPlay(true)}
  if(!preview.hidden)showBrush();
  if(!spin.hidden)turn.oninput();
  if(!support.hidden)ring.oninput();
 };
 const service=$('tuneService');
 const defaults=tunedProfile(id,tyres);
 const WHEELS=2,AERO=3,BENCH=4,INSPECT=5,GEAR=6,RACK=7,REPAIR=8;
 const tabs=['kitMotor','kitRide','kitWheels','kitAero','kitTest','kitInspect','kitGear','kitRack','kitRepair'];
 let active=Math.max(0,pages.indexOf(initial)),profile=game.car,warm=false,saved=null,variants;
 let trial='acceleration';
 const pairKeys=['module','cut','pinion','spur'];
 const frameDrafts=new Map();
 function pickFrame(frame){
  if(active!==RACK||locked?.('frame'))return;
  const next=variants.find(p=>p.setup.frame===frame);
  if(!next)return;
  profile=next;draft={...next.setup};populate();
 }
 function drawTray(){
  const cards=$('frameCards');cards.replaceChildren();cards.hidden=active!==RACK;
  variants=null;
  if(active!==RACK)return;
  variants=frameOptions(profile,frameDrafts);
  for(const p of variants){
   const b=document.createElement('button'),title=document.createElement('strong');
   const engine=document.createElement('span'),mass=document.createElement('b');
   title.textContent=p.kit.frame;
   engine.textContent=(p.kit.brushless?'Бесколлекторный':'Коллекторный')+' · '+p.kit.name;
   if(aeolosConversion(id,p.setup.frame))engine.textContent+=p.kit.brushless?' · Стойка BSR':' · Можно поставить БК';
   mass.textContent=fmt(p.weight,id==='g7'?2:1)+' г';
   if(id==='g7'){
    const f=wingFrame(p.setup.frame);
    engine.textContent+=' · До флага '+fmt(f.lead,2)+' мм';
   }
   if(stored&&p.setup.frame===setup.frame){
    const tag=document.createElement('small');
    tag.textContent=worst(game.damage)>0?'Из ящика · нужен ремонт':'Из ящика · '+fmt(game.tyres.clearance,2)+' мм';
    tag.classList.toggle('needs',worst(game.damage)>0);
    title.append(tag);
   }
   b.dataset.frame=p.setup.frame;b.setAttribute('aria-pressed',p.setup.frame===profile.setup.frame);
   b.append(title,engine,mass);b.disabled=!!locked?.('frame');
   b.onclick=()=>pickFrame(p.setup.frame);
   cards.append(b);
  }
  if(locked?.('frame'))cards.append('Откройте в карьере «'+locked('frame')+'».');
 }
 let draft={...setup};
 let renew=false;
 const ride=['flex','torsion','frontBar','rearBar','brace','clearance','position','ballast','bias'];
 const wheel=['compound','rim','clearance','treatment'];
 $('airSpeed').value=36;
 $('airSpeed').oninput=()=>windTunnel(profile,defaults);
 $('wheelTime').value=0;
 $('wheelTime').oninput=()=>draw();
 const draw=()=>{
  const {kit,setup:s,ratio,rollout,weight,guideShare}=profile;
  const changed=JSON.stringify(setup)!==JSON.stringify(s);
  const plan=temporary?null:swap==='new'?{restart:true}:stored||changed||renew?refitPlan(game,profile,renew):null;
  // Changing the pair or choosing another treatment cancels a queued recoat.
  renew=!!plan?.renew;
  const wheels=plan?.tyres??(changed?new TyreSet(id,s):game.tyres);
  const stats=$('tuneStats');stats.replaceChildren();
  for(const [label,value] of [['Передача',fmt(ratio,2)+' ∶ 1'],['За оборот',fmt(rollout/wheels.ratio,2)+' мм'],['Масса',fmt(weight,1)+' г'],['На флаге',fmt(guideShare*100)+' %']]){
   const block=document.createElement('span'),b=document.createElement('b');
   b.textContent=value;block.append(label,b);stats.append(block);
  }
  const delta=key=>{const n=(profile[key]/defaults[key]-1)*100;return (n>0?'+':'')+fmt(n)+'%'};
  $('tuneDelta').textContent='К базовой настройке　·　Тяга '+delta('power')+'　·　Тормоз '+delta('braking')+'　·　Базовый зацеп '+delta('grip');
  const repaired=repairs.changed;
  $('tuneApply').textContent=changed||swap||renew?(locked?'Сохранить в карьере':temporary?'Взять в заезд':swap||active===RACK?'На стапель':'Применить'):repaired?'Завершить ремонт':repairs.cleaning?'Завершить чистку':'Готово';
  $('tuneApply').onclick=()=>{
   if(!plan?.restart&&(repaired||repairs.cleaning))repairs.commit();
   close(changed||swap?s:null,true,repaired,renew);
  };
  const hint=$('fitHint');
  hint.textContent=active===RACK?'Нажмите на шасси в лотке':'Повернуть мышью  ·  Приблизить колёсиком';
  $('fitLabel').textContent=labels[active]+'   /   '+profile.name;
  $('fitName').textContent=active===GEAR?(s.module?'М'+fmt(s.module,2)+(s.cut?' · '+s.cut+'°':'')+'    /    ':'')+s.pinion+' : '+s.spur:
   active===0?kit.name:kit.frame;
  $('kitDescription').hidden=![0,1,GEAR].includes(active);
  refitSummary(plan,game,stored);
  const showBars=active===1;
  $('barBench').hidden=!showBars;
  if(showBars){
   if(partView==='bearingParts'&&!profile.wheels.spindle?.bearing)partView='ride';
   if(id!=='junior24'&&playViews.includes(partView))partView='ride';
   const bridge=profile.wheels.spindle&&[...playViews,'bridge','posts','spindle','spindleEnd','bushes','bearingParts'].includes(partView);
   $('bridgePanel').hidden=!bridge;
   const k=euroMounts(id,s.frame);
   if(!k&&pinViews.includes(partView))partView='ride';
   const pins=pinViews.includes(partView);
   $('pinPanel').hidden=!pins;
   if(pins){
    $('fitLabel').textContent='Крепление кузова   /   '+profile.name;
    const side=partView.replace('Open',''),open=partView.endsWith('Open');
    for(const b of $('pinViews').querySelectorAll('[data-view]')){
     b.setAttribute('aria-pressed',side===b.dataset.view);
     b.onclick=()=>{partView=b.dataset.view;draw()};
    }
    const pull=$('pullPin'),all=side==='pinAll';
    pull.hidden=all;
    pull.textContent=open?'Вставить':'Вынуть';
    pull.onclick=()=>{partView=side+(open?'':'Open');draw()};
    const [rear,nose]=k.stations,p=side==='pinRear'?rear:nose;
    const size=(id,label,n)=>{
     const value=document.createElement('b');
     value.textContent='≈ '+fmt(n,2)+' мм';
     $(id).replaceChildren(label,value);
    };
    $('pinSpan').textContent='≈ '+fmt((nose.x-rear.x)*k.sx,1)+' мм';
    size('pinTube',all?'Трубка спереди':'Длина трубки',p.length);
    size('pinSeat',all?'Трубка сзади':'Глубина посадки',all?rear.length:p.depth);
   }
   const front=id==='f132'&&frontViews.includes(partView);
   $('frontPanel').hidden=!front;
   if(front){
    $('fitLabel').textContent='Передняя ось   /   '+profile.name;
    $('fitName').textContent=kit.frame;
    $('frontOD').textContent='Ø '+fmt(frontAxle.radius*2)+' мм';
    $('frontTread').textContent='≈ '+fmt(frontAxle.width)+' мм';
    $('frontEye').textContent='Ø '+fmt(frontAxle.eye)+' мм';
    for(const b of $('frontViews').children){
     b.setAttribute('aria-pressed',partView===b.dataset.view);
     b.onclick=()=>{partView=b.dataset.view;draw()};
    }
   }
   for(const b of $('barAngles').children){
    const part=b.dataset.part;
    b.hidden=part==='pinAll'?!k:part==='frontMount'?id!=='f132':part==='bridge'?!profile.wheels.spindle:part!=='ride'&&part!=='solder'&&s[part]==null;
    b.setAttribute('aria-pressed',part==='pinAll'?pins:part==='frontMount'?front:part==='bridge'?!!bridge:partView===part);
    b.onclick=()=>{partView=part;draw();if(part==='bridge')revealBridge()};
   }
   if(bridge){
    const {spindle,axle,edge,rim}=profile.wheels;
    const {name,bush,bearing,length}=spindle,loose=partView==='bushes'||partView==='bearingParts';
    const support=bearing??bush;
    const spec=(key,label,n,estimate=false)=>{
     const value=document.createElement('b');
     value.textContent=(estimate?'≈ ':'')+fmt(Math.round((n+1e-9)*100)/100,2)+' мм';
     $(key).replaceChildren(label,value);
    };
    $('fitName').textContent=loose?support.name:kit.frame+' · '+name;
    if(partView==='spindle'||partView==='spindleEnd'){
     $('fitName').textContent=name;
     $('fitLabel').textContent=(partView==='spindle'?'Задняя ось':'Торец оси')+'   /   '+profile.name;
    }
    if(loose&&bearing)$('fitLabel').textContent=(partView==='bearingParts'?'Разборка':'Подшипники')+'   /   '+profile.name;
    $('spindleOD').textContent=fmt(axle,2)+' мм';
    spec('bridgeLength',loose?'Посадка':'Длина оси',loose?support.od:length,loose?bearing?.estimated&&!bearing.shield:!!spindle.channel);
    spec('bridgeDepth',loose?(bearing?'Ширина':'Длина буксы'):'В ступице',loose?support.length:length/2-(edge-rim.width),loose?bearing?.estimated:!!spindle.channel);
    if(partView==='spindle'||partView==='spindleEnd'){
     if(spindle.channel)spec('bridgeDepth','Канал',spindle.channel);
     else if(spindle.flats)spec('bridgeDepth','Ширина лыски',spindle.flats[0][1],true);
    }
    $('rearPlay').hidden=id!=='junior24';
    if(playViews.includes(partView)){
     const {drive,wheel,total}=axleStops(profile.wheels);
     slide.min=-microns(wheel);slide.max=microns(drive);
     $('fitLabel').textContent='Осевой люфт   /   '+profile.name+'   ·   '+s.pinion+'/'+s.spur;
     spec('bridgeLength','Общий ход',total);
     spec('bridgeDepth','У колеса',0);
    }
    for(const b of [...$('bridgeViews').children,...$('rearPlay').children]){
     if(playViews.includes(b.dataset.view)){
      b.setAttribute('aria-pressed',false);
      b.onclick=()=>{
       shift=axleTravel(axleStops(profile.wheels),b.dataset.view);
       if(playViews.includes(partView))showPlay();
       else{partView='playRest';atBoard=false;draw()}
      };
      continue;
     }
     if(b.dataset.view==='bushes')b.textContent=bearing?'Подшипники':'Буксы';
     if(b.dataset.view==='bearingParts')b.hidden=!bearing;
     b.setAttribute('aria-pressed',partView===b.dataset.view);
     b.onclick=()=>{partView=b.dataset.view;draw();revealBridge()};
    }
   }
   const weighing=partView==='ballast';
   $('balance').hidden=!weighing;
   if(weighing){
    const added=kit.lead;
    $('fitName').textContent=added?'Балласт · '+ballastLabel(kit):'Без балласта';
    const {left,right,guide,difference}=profile.balance;
    $('guideLoad').textContent=fmt(guide,2)+' г';
    $('leftLoad').textContent=fmt(left,2)+' г';
    $('rightLoad').textContent=fmt(right,2)+' г';
    const gap=Math.abs(difference),alert=gap>2;
    const mark=$('balance').querySelector('i'),size=Math.min(50,gap*10);
    mark.style.left=(difference>0?50-size:50)+'%';
    mark.style.width=size+'%';
    $('balance').classList.toggle('alert',alert);
    $('loadGap').textContent=gap?(difference>0?'Слева':'Справа')+' тяжелее на '+fmt(gap,2)+' г'+(alert?' · Проверьте развесовку':''):'Задние колёса нагружены поровну';
    $('leadSpec').textContent=added?added.product+'  ·  '+fmt(added.thickness)+' мм  ·  На задней оси '+fmt(left+right,2)+' г':
     'Выберите массу от 1 до 6 г и место установки.';
   }
   $('barTiming').hidden=pins||bridge||weighing||!kit.jBars&&!kit.bar;
   $('braceStats').hidden=pins||bridge||weighing||!kit.brace;
   if(kit.brace){
    const support=kit.brace;
    $('braceMass').textContent='+'+fmt(support.grams,2)+' г';
    $('braceEffect').textContent='Удар сзади · урон оси −'+fmt(100*support.protection,0)+' %';
   }
   const time=1000*Math.log(10)/(25*barResponse(kit,guideShare));
   $('barResponse').textContent=fmt(time,1)+' мс';
   if(partView==='brace'){
    $('fitName').textContent=braceLabel(kit)||'Стойки без усилителя';
   }else if(['frontBar','rearBar','torsion'].includes(partView)){
    const which=partView==='frontBar'?'Передний J-торсион':partView==='rearBar'?'Задний J-торсион':'Поперечный торсион';
    $('fitName').textContent=which+' · Ø '+fmt(s[partView])+' мм';
   }
  }
  const brush=inspecting(),axial=measuring();
  $('motorAxial').setAttribute('aria-pressed',axial);
  $('axialPanel').hidden=!axial;
  if(axial){
   $('kitDescription').hidden=true;
   const k=kit.axial;
   $('fitName').textContent='Вал Ø '+fmt(k.bore,2)+' мм';
   $('fitLabel').textContent='Опоры вала   /   '+profile.name;
   for(const b of positions)b.setAttribute('aria-pressed',b.id===partView);
   const shift=partView==='axialCover'?k.lo:partView==='axialDrive'?k.hi:k.shift;
   const span=k.a+k.b;
   const pct=v=>100*v/span+'%';
   $('axialRange').style.left=pct(k.left);
   $('axialRange').style.right=pct(k.right);
   $('axialCore').style.left=pct(k.a+shift);
   $('axialGauge').style.setProperty('--centre',pct(k.a));
   $('axialPlay').textContent=fmt(k.play/1000,3)+' мм';
   const readout=$('axialStats');readout.replaceChildren();
   for(const [name,value] of [['У крышки',shift-k.lo],['У трибки',k.hi-shift],['Люфт при 80 °C',Math.max(0,Math.round(hotPlay(k,80)))]]){
    const row=document.createElement('span'),v=document.createElement('b');
    v.textContent=value+' мкм';row.append(name,v);readout.append(row);
   }
   const warn=k.pressure||k.play<60;
   $('axialReadout').classList.toggle('tight',!!warn);
   const caution=(k.pressure?'Якорь смещён от центра поля на '+Math.abs(k.shift)+' мкм. Снимите часть шайб '+(k.shift>0?'у крышки':'у трибки')+'. ':'')+
    (k.play<60?'При нагреве запас хода мал. Возрастут трение и износ. ':'');
   $('axialNote').textContent=caution+
    (partView==='axialParts'?'Слева лежит опора крышки, справа — опора стакана. Внутренние кольца для шайб. ':
     'Красная риска показывает положение ротора, тёмная — центр магнитного поля. ')+
    'Зазоры расчётные. Для хода оставлено от 20 мкм.';
  }
  $('contactTabs').hidden=active!==0||!kit.brushes;
  $('motorMain').setAttribute('aria-pressed',!brush&&!axial);
  $('motorBrushes').setAttribute('aria-pressed',brush);
  $('brushPanel').hidden=!brush;
  if(brush){
   const b=kit.brushes;
   $('fitName').textContent=b.name+' · '+b.turns+' вит.';
   $('fitLabel').textContent='Щёточный узел   /   '+profile.name;
   $('kitDescription').hidden=true;
   for(const id of ['brushFace','brushOpen'])$(id).setAttribute('aria-pressed',id===partView);
   const summary=$('brushStats');summary.replaceChildren();
   for(const [name,value] of [['Прижим',b.pressure],['Трение',b.rub],['Темп износа',b.carbonRate]]){
    const row=document.createElement('span'),v=document.createElement('b');
    v.textContent=fmt(value*100,Math.abs(value*100-Math.round(value*100))<.01?0:1)+'%';
    row.append(name,v);summary.append(row);
   }
   $('brushNote').textContent='Ползунок меняет только вид щёток. Показатели даны относительно штатной пары при одинаковом токе. '+
    (b.spring==='c255'?'Пружина 255 по каталогу на 8% сильнее 254. ':'')+
    (b.short?'Укороченная щётка с пазом имеет меньший запас длины. ':b.soft?'Более мягкая щётка быстрее расходуется и меньше изнашивает коллектор. ':'')+
    (b.wire?'Шунт подводит ток прямо к щётке. Сравните торможение при износе 70% на стенде.':'Сильнее прижим — меньше потери в контакте, но больше трение.');
  }
  const arm=kit.can?.arm;
  const {armature,coil,field}=kit;
  $('rotorAngles').hidden=active!==0||!(arm||armature)||brush||axial;
  if(!armature&&(!arm||!['rotorSide','rotorEnd'].includes(partView))&&partView.startsWith('rotor'))partView='ride';
  if(active===0&&(arm||armature)){
   for(const b of rotorViews){
    b.hidden=!armature&&['rotorField','rotorSplit','rotorHousing'].includes(b.dataset.focus);
    b.setAttribute('aria-pressed',b.dataset.focus===partView);
   }
   if(arm&&partView.startsWith('rotor'))$('fitName').textContent=arm12Label(kit.can);
   if(partView==='rotorEnd')hint.textContent='Длинная риска — ось полюса. Медная дуга показывает опережение.';
  }
  $('armPanel').hidden=!examining();
  if(examining()){
   $('kitDescription').hidden=true;
   $('fitLabel').textContent=({rotorHousing:'Мотор в сборе',rotorSide:'Якорь',rotorEnd:'Опережение коллектора',rotorSplit:'Магнитная система',rotorField:'Радиальный зазор'})[partView]+'   /   '+profile.name;
   const armName=field?.can==='M735'?'M199SAW · Ø '+fmt(armature.diameter,2)+' мм':armatureLabel(armature);
   $('fitName').textContent=armName+' · '+(partView==='rotorField'?fmt(s.airGap,2)+' мм':
    partView==='rotorSplit'?'2 × '+kit.segments/2:partView==='rotorSide'&&coil?coil.turns+' вит.':s.timing+'°');
   $('armSpeed').textContent='≈ '+Math.round(kit.noLoad).toLocaleString('ru');
   $('armBore').textContent='Ø '+fmt(armature.diameter+2*s.airGap,2)+' мм';
   $('armOhms').textContent=coil?'≈ '+fmt(coil.ohms20*1000,1)+' мОм':'Нет данных';
   const note=partView==='rotorHousing'?
     (armature.zhb?zhbNote(armature.zhb)+' ':field?.can==='M735'?'M735 · крышка по M287-TA. ':'')+
     (kit.axial.cover.key===kit.axial.drive.key?'Обе опоры — '+kit.axial.cover.name+'.':
      'У крышки — '+kit.axial.cover.name+', у трибки — '+kit.axial.drive.name+'.'):
    partView==='rotorEnd'?'Одно деление равно 1°. Больше опережение — выше обороты и слабее тяга на старте.':
    partView==='rotorSide'?'Пакет Ø '+fmt(armature.diameter,2)+' × '+fmt(armature.stack,2)+' мм. '+
     (coil?'Провод Ø '+(coil.estimatedGauge?'≈ ':'')+fmt(coil.wire,3)+' мм без эмали. ':'Для примера показана базовая обмотка. ')+
     (armature.zhb?zhbNote(armature.zhb):armature.name.endsWith('EH')?'Выводы коллектора наклонены.':''):
    partView==='rotorSplit'&&id==='f132'&&!field&&armature.name!=='M255F-E'?'Два цельных магнита. Для наборных выбери M255F-E или M275EH Ø 11,66 мм.':
    partView==='rotorSplit'?(field?(field.code??'Клубная сборка')+(field.can?' · '+field.can:'')+'. На каждом из двух полюсов по '+field.count/2+' сегм.':'Два цельных магнита.')+' Для осмотра детали раздвинуты.':
    'Магниты на месте. Между железом и каждым магнитом '+fmt(s.airGap,2)+' мм. Меньше зазор — сильнее поле и ниже обороты.';
   if(field&&(id.startsWith('es')||id==='g7')&&partView==='rotorSplit'){
    const housing=euroHousing(field);
    const diameter=field.can==='M652'?'наружный Ø '+fmt(2*housing.outside,2):
     'внутренний Ø '+(housing.known||housing.knownBore||field.can==='M521'?'':'≈ ')+fmt(2*housing.inside,2);
    $('armNote').textContent=(field.code??'Клубная сборка')+' · '+field.count/2+' сегм. на полюс. '+
     'Высота '+fmt(field.height,2)+' мм, длина '+fmt(field.length,2)+' мм. '+
     (field.can==='M471I'?'По M471I':field.can??'Корпус')+' · '+diameter+' мм, стенка '+(housing.known?'':'≈ ')+fmt(housing.wall,2)+' мм.';
   }else $('armNote').textContent=note+(coil?' Обороты и сопротивление расчётные.':' Обороты расчётные.');
  }
  const openBell=stripped();
  $('bellTabs').hidden=active!==0||!kit.bell;
  $('bellPanel').hidden=!openBell;
  $('bellMounted').setAttribute('aria-pressed',!openBell);
  const built=openBell&&partView==='bellBuilt';
  $('bellBuilt').setAttribute('aria-pressed',built);
  $('bellRemove').setAttribute('aria-pressed',openBell&&!built);
  $('bellViews').hidden=built;
  if(openBell){
   $('kitDescription').hidden=true;
   const {spec,poles}=kit.bell;
   const {pairs,rpm,hz,estimate,gap}=bellReadings(kit);
   for(const id of bellViews)$(id).setAttribute('aria-pressed',partView===id);
   $('fitName').textContent=spec.custom?'ZHUK & BSR · 1105':kit.name.split(' · ')[0];
   $('fitLabel').textContent=({bellBuilt:'Мотор в сборе',bellGap:'Радиальный зазор',bellPair:'Колокол и статор',bellInside:'Магниты',bellEnd:'Торец колокола',bellCore:'Статор'})[partView]+'   /   '+profile.name;
   $('bellCount').textContent=poles+(spec.parma||['adapter','club'].includes(s.unit)?' · оценка':' шт.');
   $('bellDiameter').textContent='Ø '+fmt(spec.bell)+' мм';
   $('coreSize').textContent=fmt(spec.stator)+' × '+spec.depth;
   $('idleSpeed').textContent=(estimate?'≈ ':'')+rpm.toLocaleString('ru')+' об/мин';
   $('electricalSpeed').textContent='Частота поля '+hz.toLocaleString('ru')+' Гц · '+pairs+' '+(pairs===3?'пары':'пар')+' полюсов';
   const note=built?(spec.doslot?'Корпус ≈ '+spec.length+' мм · с проводами ≈ '+fmt(spec.grams)+' г. ':'')+
     'Подшипники остаются на статоре. Колокол вращается вместе с валом. ':
    partView==='bellGap'?'Радиальный зазор ≈ '+fmt(gap,2)+' мм. Вид со стороны трибки без фланца и подшипников. Толщина магнитов оценочная. ':
    partView==='bellPair'?'Слева колокол с валом, справа статор с обмоткой. ':
    partView==='bellInside'?'Каждая пара магнитов даёт один электрический цикл за оборот. ':
    partView==='bellEnd'?'Вместе с колоколом вращается '+bellLabel(spec)+'. ':
    'На статоре модели '+spec.teeth+' зубцов. ';
   $('bellNote').textContent=note+(spec.custom||spec.nine?windingLabel(spec)+'. ':'')+
    (estimate?(spec.nine||spec.custom?'Kv по умолчанию оценочный. Если есть замер, введите его выше.':'Для клубного мотора Kv и число магнитов оценочные.'):'');
  }
  const board=kit.board;
  $('escPanel').hidden=active!==0||!board||openBell;
  if(!board&&partView.startsWith('esc'))partView='ride';
  if(active===0&&board){
   for(const b of boardViews)b.setAttribute('aria-pressed',b.dataset.focus===partView);
   const name=escLabel(kit)+' · '+board.title;
   if(partView.startsWith('esc'))$('fitName').textContent=name;
   $('escSpec').textContent=board.length+' × '+board.width.toLocaleString('ru')+' мм · '+(board.lsp?'≈ ':'')+fmt(board.grams)+' г · пуск ≈ '+fmt(board.minV)+' В';
   $('escInfo').textContent=board.lsp?
    (board.autoBrake?'При сходе плата тормозит заднюю ось даже без контакта с дорожкой. ':'При сходе ось катится свободно. ')+
    (board.code==='isra'?'Для этой платы угол задан производителем.':'Чем меньше угол, тем резче отклик на газ.'):
    board.code==='ec2'?'W подходит к обоим типам ротора. Белая изоляция закрывает обе стороны.':
    kit.poles===6?'Для 6 магнитов доступны N, мягкая NS, резкая NA и плавная Y.':
    kit.kv<=11000?'Для 12 магнитов до 11 000 Kv можно выбрать более плавную Y.':'Для 12 магнитов свыше 11 000 Kv доступна W.';
  }
  const folded=id!=='prod24';
  const hasFork=kit.brushless;
  if(!hasFork&&partView==='mount')partView='ride';
  $('mountView').hidden=active!==0||!hasFork||openBell;
  $('mountView').textContent=partView==='mount'?'← Вернуть мотор и колёса':folded?'Рассмотреть стойку':'Рассмотреть стойку BSR';
  if(task()==='mount')$('fitName').textContent=folded?'Стойка · '+kit.frame:'Стойка BSR · JK '+s.frame.toUpperCase();
  $('repairPanel').hidden=active!==REPAIR||temporary;
  wear=active===WHEELS?lathe(profile,wheels):wheels;
  if(active===WHEELS){
   const treat=$('wheelTreat'),selector=controls.treatment;
   const sticky=setup.treatment==='sticky',selected=s.treatment==='sticky';
   const staged=sticky?renew:selected;
   treat.hidden=temporary||plan?.restart||plan?.replace||selector.disabled||
    sticky&&(!selected||!game.tyres.surfaceAge);
   treat.textContent=staged?'Отменить нанесение':sticky?'Обновить пропитку':'Нанести цепкую';
   treat.setAttribute('aria-pressed',staged);
   treat.onclick=()=>{
    if(treat.hidden)return;
    $('wheelTime').value=0;
    if(sticky){renew=!renew;draw()}
    else{
     selector.value=selected?setup.treatment:'sticky';
     selector.dispatchEvent(new Event('change'));
    }
   };
   const match=$('wheelMatch'),select=controls.clearance;
   const cut=temporary||plan?.replace||plan?.restart||select.disabled||+$('wheelTime').value?
    null:matchCut(wheels);
   match.hidden=cut==null;
   match.onclick=null;
   if(cut!=null){
    const target=2*(wheels.freshRadius-wheels.initial+cut);
    match.textContent='Подобрать проточку пары до Ø '+fmt(target,2)+' мм';
    match.onclick=()=>{
     select.value=String(cut);
     select.dispatchEvent(new Event('change'));
     select.focus();
    };
   }
  }
  const state=plan?.restart?intact():repairs.preview();
  // A new motor or armature gets a clean commutator. Changing
  // brushes alone leaves the original brush track on the copper.
  if(plan?.motor||plan?.rotor)state.collector=0;
  if(plan?.motor||plan?.carbon)state.carbon=0;
  preview.hidden=!brush;
  // Compare only the inspection copy. Changing parts or leaving the
  // inspection returns to actual wear, toggling covers keeps the preview.
  const key=brush?JSON.stringify([s,state.carbon]):null;
  if(key!==brushKey)comparison=null;
  brushKey=key;
  if(brush){
   fittedWear=state.carbon??0;
   hint.textContent='Износ щёток · '+Math.round(fittedWear*100)+'%'+(fittedWear>=.8?' · Пора менять':'');
  }
  play.hidden=$('axleSlide').hidden=!playViews.includes(task());
  support.hidden=task()!=='bushes'||!profile.wheels.spindle?.bearing;
  cover.hidden=support.hidden||!profile.wheels.spindle.bearing.shield;
  spin.hidden=task()!=='rotorSide';
  if(!spin.hidden)hint.textContent='Износ коллектора · '+Math.round((state.collector??0)*100)+'%';
  shown=state;
  if(!$('repairPanel').hidden){
   const inspection=repair.draw(profile,state,wheels,repaired,plan?.restart);
   shown=inspection.damage;
   wear=inspection.tyres;
  }
  if(plan?.restart)service.hidden=true;
  pits.fit(profile,task(),variants,shown,false,wear);
  if(!play.hidden)showPlay();
  if(brush)showBrush();
  if(!spin.hidden)turn.oninput();
  if(!support.hidden)ring.oninput();
  $('wheelLathe').hidden=active!==WHEELS;
  if(active===AERO)windTunnel(profile,defaults);
  const forecast=active===GEAR&&straightForecast(profile,game.course,game.index);
  const pace=$('fitPace');pace.hidden=!forecast;
  if(forecast){
   pace.querySelector('small').textContent=fmt(forecast.length,2)+' м · вход 7 м/с · полный газ';
   pace.querySelector('b').textContent='≈ '+fmt(forecast.speed)+' км/ч';
  }
  const rpm=Math.round(kit.noLoad/100)*100;
  const spec=kit.bell?.spec;
  const desc=kit.brushless?'Колокол Ø '+fmt(spec.bell)+' мм, '+bellLabel(spec)+'. '+
   (spec.custom?windingLabel(spec)+'. Kv в каталоге не указан. Подставьте свой замер. ':spec.grams?fmt(spec.grams)+' г с проводкой. ':'')+
   (s.unit==='ru9'?'9 витков на полюс, 12 магнитов. Сечение меди '+fmt(spec.nine.area,3)+' мм². Сопротивление '+fmt(spec.nine.loss,2)+'× к AWG 29. Kv по умолчанию оценочный. ':spec.parma?'В модели принято 12 магнитов. ':kit.poles+' магн. ')+
   'При 12 В без нагрузки ≈ '+rpm.toLocaleString('ru')+' об/мин.':
   usesFalcon(id,s.frame)?'Закрытый мотор в сборе · '+rpm.toLocaleString('ru')+' об/мин. Передаточное число меняется подбором трибки и ведомой шестерни.':
   kit.hawk?'Статор JK M3S. '+(kit.hawk.replacement?'Для PS-4016 доступны крышки M3E и PS-4011. ':'Крышка JK M3E. ')+
    (kit.hawk.shunts?'Шунты снижают потери в изношенном щёточном узле.':'Шунты дублируют путь тока к щёткам.')+
    (s.motor==='stock'?'':' Для соревнований верните штатную обмотку.'):
   kit.armature?'Якорь Ø '+fmt(kit.armature.diameter,2)+' мм, пакет '+fmt(kit.armature.stack,2)+
    ' мм. '+(kit.armature.zhb?zhbNote(kit.armature.zhb)+' ':'')+(kit.coil?'Провод Ø '+(kit.coil.estimatedGauge?'≈ ':'')+fmt(kit.coil.wire,3)+' мм без эмали. ':'')+
    (kit.field?'По '+kit.field.count/2+' на полюс'+(kit.field.can?', корпус '+kit.field.can:'')+'. ':'')+
    'Без нагрузки ≈ '+rpm.toLocaleString('ru')+' об/мин.':
   arm?'Ø '+fmt(kit.can.diameter,2)+' мм · пакет '+fmt(kit.can.stack,2)+' мм · ≈ 50 витков AWG 29. '+
    (arm==='ps'?'Балансированный якорь. Угол и обмотка оценены по PS-3000.':
     arm==='hand'?'Ручная намотка. В расчёте сопротивление обмотки ниже на 3%, масса меньше на 0,12 г.':
     'Серийный якорь. Больше опережение — выше обороты, но слабее старт.')+
    ' При 12 В без нагрузки ≈ '+rpm.toLocaleString('ru')+' об/мин.':
   kit.can?.group===16?'Группа 16. Штатный якорь '+(kit.can.code==='d16'?'16D':'S16D')+' · '+kit.can.turns+' витков AWG '+kit.can.gauge+' · '+kit.can.timing+'°.':
   s.timing?'Больше опережение — выше обороты, но слабее старт.':'Штатный корпус Hawk. Сменный ротор меняет тягу и обороты.';
  const pairBars=kit.jBars;
  $('kitDescription').textContent=active===1?(kit.laminate?
   s.frame==='kolhoza'?'KOLHOZA · Стеклотекстолит 1,5 мм. Две верхние перемычки, потайные заклёпки и косое окно под мотор. Масса и развесовка расчётные.':
   'Стеклотекстолит '+fmt(kit.laminate.gauge,1)+' мм · '+(kit.laminate.foil?'фольга, цельные боковины с передней перемычкой':'раздельные боковины с двумя накладными перемычками')+'. Грузы на ленте сверху.':
   id==='g7'?'Алюминий '+fmt(wingFrame(s.frame).thickness,2)+' мм. От оси до флага '+fmt(wingFrame(s.frame).lead,2)+' мм. '+
    (s.frame==='m531r'?'M531R · Стальные стойки и ступенчатая распорка. Масса и развесовка расчётные.':'Грузы на боковых лонжеронах.'):
   s.frame==='salon'?'Mack Salon-12 · Рама 1/32 под коллекторный X-12. Вал 2 мм, разрезные боковины и поперечная перемычка. Размеры по фото, масса расчётная.':
   s.frame==='flexi2'?'Parma № 595 · Две продольные лапки удерживают поперечную перемычку. Размеры по фото, масса расчётная.':
   pairBars?
   'C26J · Относительная жёсткость спереди '+fmt(pairBars.front.stiffness,2)+'×, сзади '+fmt(pairBars.rear.stiffness,2)+'×. '+
   (s.frame==='c26t'?'Реконструкция C26T по боковинам C26PT толщиной 1,016 мм. Масса расчётная.':
    'За единицу принята штатная пара 1,0 и 1,2 мм. На торможении сильнее влияет передний торсион, под газом — задний.'):
   kit.bar?
   'Жёсткость торсиона относительно Ø 1,2 мм — '+fmt(kit.bar.stiffness,2)+'×. Чем толще торсион, тем быстрее рама реагирует на вход в поворот и разгрузку.':
   'Клиренс зависит от диаметра колёс. Передний балласт нагружает токосъёмник, задний — ведущие колёса.'):
   kit.frame+' · '+kit.name+'. '+desc;
  if(active===GEAR)$('kitDescription').textContent=id==='f132'?'Коронная передача. ':'';
  if(id!=='f132'&&active===GEAR){
   const pair=gearDimensions(id,s);
   const {gearGap,clearance}=wheels;
   $('kitDescription').textContent+=' Ø ведомой '+fmt(2*pair.radius,2)+' мм. Межосевое расстояние '+fmt(pair.center,2)+' мм. Под шестернёй '+fmt(gearGap,2)+' мм.'+
    (Math.abs(pair.shift)>.001?' Мотор смещён '+(pair.shift>0?'от оси':'к оси')+' на '+fmt(Math.abs(pair.shift),2)+' мм.':'')+
    ' '+(gearWarning(wheels)||(gearGap<clearance?'При износе шин шестерня коснётся трассы раньше шасси.':''));
  }
  $('kitRule').textContent=kit.issues.length?'Вне регламента · '+kit.issues.join(' '):'Предварительная проверка · Ограничений по выбранным настройкам нет';
  $('kitRule').classList.toggle('warn',!!kit.issues.length);
  if(active===INSPECT){
   $('checkCar').textContent=kit.frame+' · '+kit.name;
   checkSheet($('checkRows'),kit);
  }
  if(task()==='mount')$('kitDescription').textContent=id==='f132'?
   'У стойки Dubick четыре проушины. Два винта по диагонали крепят мотор. Между лапками видна перемычка перед коронной шестернёй.':
   id==='g7'?
   (s.frame==='m531r'?'Лапки припаяны к стальному хвостовику опоры задней оси. ':
    'Две полые заклёпки удерживают лапки на алюминиевой раме. Поверните шасси, чтобы увидеть потай снизу. ')+
   'Два винта по диагонали крепят мотор к стойке.':
   id==='junior24'?
   (kit.laminate.foil?'Лапки припаяны к медной фольге у края окна. ':'Две полые заклёпки проходят сквозь лапки и стеклотекстолит. Снизу они утоплены заподлицо. ')+
   'Мотор удерживают два винта по диагонали. Поверните раму, чтобы рассмотреть крепление.':
   hawkClass(id)?
   (s.frame==='parma'?'В клубной сборке стойка заменяет штатную стенку на латунной раме. ':'Обе лапки припаяны к узкой стальной полосе у шестерни. ')+
   'Мотор удерживают два винта по диагонали. Поверните шасси, чтобы увидеть, как лапки опираются на раму.':
   folded?
   'Две лапки припаяны к краю рамы со стороны шестерни. Мотор крепится двумя винтами по диагонали. Между ушками остаётся место под подшипник вала.':
   aeolosConversion(id,s.frame)?
   'Лапка стойки припаяна к краю окна со стороны шестерни. Два винта М2 по диагонали удерживают мотор. Положение стойки зависит от передачи.':
   'Четыре паза под винты М2 и вырез под вал. Поверните шасси, чтобы увидеть крепление со стороны трибки. Положение стойки меняется вместе с передачей.';
  if(active===1&&partView==='ballast'){
   const b=kit.lead;
   $('kitDescription').textContent=b?
    'До задней оси '+fmt(b.fromAxle)+' мм. Токосъёмник получил ещё '+fmt(b.grams*b.share,2)+' г. Стороны указаны по ходу движения.':
    'На весах показана статическая нагрузка. В движении она меняется при разгоне и торможении.';
  }
  if(active===1&&profile.wheels.spindle){
   const {bearing,channel,flats}=profile.wheels.spindle;
   const desc=$('kitDescription');
   if(partView==='spindle'||partView==='spindleEnd')desc.textContent=channel?
    'Полая ось с лысками под винты. У M697N длина меньше на 3,175 мм. Длина заготовки M697F и форма лысок оценочные.':
    flats?'Сплошная ось. Широкая лыска в центре служит для крепления коронки. Размеры лыски оценочные.':
    'Сплошная ось на двух призмах. Одно деление линейки равно 1 мм. При смене дисков длина оси сохраняется.';
   if(partView==='bridge')desc.textContent=(bearing?(channel?'Полая':'Сплошная')+' ось на двух '+bearing.name+'. ':'Сплошная ось проходит через обе буксы. ')+
    'Глубина посадки в каждой ступице указана для дисков '+profile.wheels.rim.name+'.';
   if(playViews.includes(partView))desc.textContent='Выберите зазор над моделью и сдвиньте ось ползунком. Когда шайба JK U54 упрётся во внутреннее кольцо, до кромки платы ещё останется место. Размеры вдоль оси расчётные. Сдвиг виден только на стапеле.';
   if(partView==='posts')desc.textContent='Ось снята. Поверните раму и посмотрите через '+(bearing?'внутренние кольца. Фланцы':'обе буксы. Буртики')+' обращены к колёсам.';
   if(partView==='bushes')desc.textContent=bearing?
    'Поверните внутреннее кольцо ползунком. '+(bearing.shield?'Снимите шайбу справа, чтобы увидеть сепаратор. ':'')+
    'Красные метки показывают, как сепаратор отстаёт от кольца. Слева фланец снизу, справа сверху.':
    'Бронзовые буксы показаны с двух сторон. Наружная канавка служит для регулировки положения оси. Буксы требуют смазки.';
   if(partView==='bearingParts')desc.textContent='Наружное кольцо с фланцем, сепаратор с шариками и внутреннее кольцо.'+
    (bearing.shield?' По краям лежат две защитные шайбы.':'')+
    (bearing.knownBalls?' В каждом подшипнике '+bearing.balls+' шариков.':bearing.estimated||!bearing.shield?' Число шариков оценочное.':'');
   if(partView==='bushes'&&bearing?.estimated)desc.textContent+=bearing.shield?' Ширина оценочная.':' Ширина и посадочный диаметр оценочные.';
  }
  if(active===1&&pinViews.includes(partView)){
   $('kitDescription').textContent=partView==='pinAll'?
    'Кузов держится на четырёх булавках у нижнего края бортов. Выберите переднюю или заднюю пару для осмотра. Размеры оценены по фото.':
    partView.endsWith('Open')?'Булавка вынута для осмотра. На торце латунной трубки видно сквозное отверстие.':
    'Булавка проходит через борт кузова и входит в трубку. Остриё остаётся внутри. Кузов скрыт для осмотра.';
  }
  if(active===1&&frontViews.includes(partView)){
   $('kitDescription').textContent=partView==='frontSplit'?
    'Снаружи стоит латунная втулка Koford M536. За ней колесо, затем внутренний упор. Детали раздвинуты для осмотра.':
    partView==='frontRim'?'У колеса Dubick глубокий чёрный диск. Ступица вращается на неподвижной полуоси. Жёлтая метка показывает поворот колеса.':
    'Две отдельные полуоси закреплены в стойках. В Техкоме F1-32 проверяются диаметр колеса, ширина шины и клиренс под стойками.';
  }
  if(active===1&&partView==='solder'){
   $('fitLabel').textContent='Рама   /   '+profile.name;
   $('kitDescription').textContent='Рама без навесных деталей. Стапель повёрнут стороной для пайки, если он установлен. Нажмите «Шасси», чтобы вернуть собранную модель.';
  }
  if(active===1&&partView==='brace')$('kitDescription').textContent='Проволока за осью связывает стойки при ударе сзади. Влияет на массу и развесовку. Степень защиты расчётная.';
  if(active===BENCH)compare(saved??defaults,profile,game.course,warm,!!saved,trial);
 };
 function populate(){
  tabs.forEach((key,i)=>$(key).setAttribute('aria-pressed',i===active));
  $('kitBench').hidden=active!==BENCH;
  $('kitSheet').hidden=active!==INSPECT;
  $('aeroBench').hidden=active!==AERO;
  fields.hidden=active>=BENCH&&active!==GEAR;
  drawTray();
  service.hidden=temporary||active!==REPAIR;
  fields.replaceChildren();
  if(bellViews.includes(partView)&&!profile.kit.bell)partView='ride';
  const changeDrive=aeolosConversion(id,profile.setup.frame);
  const options=choices(id,profile.setup);
  if(changeDrive)options.drive=['Привод',options.drive[1],['Коллекторный','Бесколлекторный · BSR']];
  for(const key of Object.keys(controls))if(!options[key])delete controls[key];
  if(active===1||active===AERO)options.clearance=['Клиренс, мм',options.clearance[1]];
  for(const [key,[title,list,labels]] of Object.entries(options)){
   if(stripped()&&!['unit','measuredKv','wire9','drive'].includes(key))continue;
   const visible=active===AERO?key==='wing'||key==='spoiler'||key==='clearance':active===WHEELS?wheel.includes(key):active===1?ride.includes(key):
    active===GEAR?pairKeys.includes(key):
    active===0&&key!=='frame'&&(key!=='drive'||changeDrive||id==='g7'||brushlessInClubOnly(id))&&key!=='wing'&&key!=='spoiler'&&!ride.includes(key)&&!wheel.includes(key)&&!pairKeys.includes(key);
   if(!visible||active===0&&(contactKeys.includes(key)!==inspecting()||axialKeys.includes(key)!==measuring()))continue;
   const select=document.createElement('select'),label=document.createElement('label');
   controls[key]=select;select.id='tune-'+key;
   const values=['clearance','segments','timing','measuredKv','frontBar','rearBar','torsion'].includes(key)?[...list].sort((a,b)=>a-b):list;
   values.forEach(v=>select.add(new Option(labels?.[list.indexOf(v)]??String(v).replace('.',','),v,false,v===profile.setup[key])));
   if(key==='coverShim'){
    const k=profile.kit.axial;
    for(const o of select.options)o.disabled=k.a+k.b-Number(o.value)-k.right<20;
   }
   if((key==='coverSeat'||key==='driveSeat')&&list.length===1)select.disabled=true;
   select.onchange=()=>{
    draft[key]=values[select.selectedIndex];
    if(['frontBar','rearBar','torsion','brace'].includes(key))partView=key;
    if(['ballast','position','bias'].includes(key))partView='ballast';
    if((id==='f132'||id==='g7')&&key==='segments')partView='rotorSplit';
    if(key==='rotor'&&id==='es32'){
     const zhb=zhbArm(id,draft.rotor);
     if(zhb){
      draft.timing=zhb.lead;
      if(!profile.kit.armature?.zhb){
       // A complete assembly brings its own contacts and bearings.
       for(const k of [...contactKeys,...axialKeys,'airGap'])delete draft[k];
      }
      if(!partView.startsWith('rotor'))partView='rotorSide';
     }
    }
    if(id==='g7'&&key==='rotor'&&draft.rotor==='g485'&&partView==='ride')partView='rotorHousing';
    if(key==='arm12'&&!partView.startsWith('rotor'))partView='rotorSide';
    if(key==='board'||key==='program'||key==='escAuto')partView='escTop';
    if(key==='module')delete draft.cut;
    if(key==='frame'&&frameDrive(id,draft.frame))draft.drive=frameDrive(id,draft.frame);
    profile=tunedProfile(id,tyres,draft,game.car.shell);
    if(id==='f132'&&profile.setup.segments==null)delete draft.segments;
    if(key==='drive'){
     partView='ride';draft.frame=profile.setup.frame;populate();controls.drive.focus();
    }else if(['coverShim','driveShim','board','measuredKv','ballast','rotor','can','arm12','module','cut','shaft','unit','arm'].includes(key)||key==='frame'&&!brushlessInClubOnly(id)){
     // Drop options the new blank cannot take, including unsupported
     // shaft sizes, rather than resurrecting an invisible previous value.
     Object.assign(draft,profile.setup);
     populate();controls[key].focus();
    }else{
     draw();
    }
   };
   if(key==='position')select.disabled=!profile.setup.ballast;
   if(profile.kit.armature?.zhb&&['motor','shaft'].includes(key))select.disabled=true;
   if((key==='endbell'||key==='bias'||key==='segments'||key==='timing'||key==='program')&&list.length===1)select.disabled=true;
   const required=locked?.(key);
   if(required){
    select.disabled=true;select.title='Магазин · '+required;
    select.replaceChildren(new Option('Закрыто · '+select.options[select.selectedIndex].text));
   }
   label.append(title,select);fields.append(label);
  }
  if(active===0&&!inspecting()&&!measuring()&&!stripped()&&!examining()&&!brushlessInClubOnly(id)){
   const note=document.createElement('button');note.className='motorFrame';
   note.textContent=(changeDrive?'JK '+profile.setup.frame.toUpperCase():profile.kit.brushless?'Бесколлекторный':'Коллекторный')+'   ·   Сменить шасси в ящике  ›';
   note.onclick=()=>$('kitRack').click();fields.prepend(note);
  }
  draw();
 }
 $('kitSave').onclick=()=>{
  saved=profile;active=0;populate();
  (fields.querySelector('select')??$('kitMotor')).focus();
 };
 for(const mode of ['acceleration','deceleration','released','loads']){
  $(mode).onclick=()=>{trial=mode;draw()};
 }
 for(const id of ['entrySpeed','entryBrake']){
  const speed=id==='entrySpeed';
  const options=speed?[4,6,8,10,12,16]:[0,25,50,75,100];
  $(id).replaceChildren(...options.map(v=>new Option(v+(speed?' м/с · '+fmt(v*3.6)+' км/ч':' %'),v)));
  $(id).value=speed?'8':'100';$(id).onchange=draw;
 }
 $('benchWear').value='0';$('benchWear').onchange=draw;
 $('kitClear').onclick=()=>{saved=null;draw()};
 $('kitCold').onclick=()=>{warm=false;draw()};
 $('kitHot').onclick=()=>{warm=true;draw()};
 tabs.forEach((key,i)=>$(key).onclick=()=>{active=i;partView='ride';populate();$('fitScroll').scrollTop=0});
 $('tuneStock').onclick=()=>{
  renew=false;
  for(const k of Object.keys(draft))delete draft[k];
  Object.assign(draft,defaults.setup,{frame:profile.setup.frame,drive:profile.setup.drive});
  profile=tunedProfile(id,tyres,draft,game.car.shell);populate();
 };
 $('tuneStock').title='Сбросить настройки установленного шасси';
 $('tuneCancel').onclick=()=>close(null,false);
 $('fitScroll').scrollTop=0;
 populate();
 return pickFrame;
}
import {dt} from './simulation.js';
import {bench,stopBench,straightForecast,loadBench} from './bench.js';
function compare(stock,profile,course,warm,pinned,trial){
 const loads=trial==='loads',braking=!loads&&trial!=='acceleration',loose=trial==='released';
 $('loadChoice').hidden=$('loadProbe').hidden=!loads;
 $('kitChart').setAttribute('aria-label','Скорость на прямой в километрах в час');
 const speed=+$('entrySpeed').value,brake=+$('entryBrake').value/100;
 for(const b of $('benchMode').children)b.setAttribute('aria-pressed',trial===b.id);
 $('benchControls').hidden=!braking;
 $('entryBrake').disabled=loose;
 $('kitLegend').firstElementChild.textContent=loose?'После схода · км/ч':braking?'Торможение · км/ч':'Разгон за 1,5 с · км/ч';
 $('kitClear').disabled=!pinned;
 $('kitSave').textContent=pinned?'Заменить А':'Запомнить А';
 $('kitReference').textContent=pinned?'А · своя':'А · базовая';
 const contact=!loose&&[stock,profile].some(p=>p.kit.brushes);
 $('simulatedWear').hidden=!contact;
 const wear=contact?+$('benchWear').value:0;
 const caption=({kit,setup:s})=>[
  armatureLabel(kit.armature)??kit.name,kit.can?.label,kit.hawk?.bell,brushLabel(kit,contact),axialLabel(kit,!!(stock.kit.axial?.modified||profile.kit.axial?.modified)),barLabel(kit),braceLabel(kit),ballastLabel(kit),
  kit.coil?coilLabel(kit.coil,' · '):
    s.motor==='rpm'?'Оборотистый':s.motor==='torque'?'Тяговый':'',
  s.shaft?'вал '+String(s.shaft).replace('.',',')+' мм':'',
  s.segments?s.segments+' сегм.':'',s.airGap?'зазор '+fmt(s.airGap,2)+' мм':'',s.timing?(kit.can?.arm==='ps'?'≈ ':'')+s.timing+'°':'',
  kit.board?escLabel(kit):kit.brushless?'тормоз '+s.escBrake+'%':'',s.module?'М'+formatModule(s.module)+(s.cut?' / '+s.cut+'°':''):'',s.pinion+'/'+s.spur
 ].filter(Boolean).join(' · ');
 $('kitA').textContent='А　'+caption(stock);
 $('kitB').textContent='Б　'+caption(profile);
 $('kitCold').setAttribute('aria-pressed',!warm);
 $('kitHot').setAttribute('aria-pressed',warm);
 $('kitConditions').textContent=(warm?'60 циклов по 0,6 с газа и 0,4 с торможения. ':'Старт при 22 °C. ')+
  (loose?'После схода контакт с пультом потерян. Автотормоз работает внутри платы. Прямая без бортов, возврат модели не учитывается.':
   braking?'На ровной прямой со свежими шинами. Свободный выбег измерен с отключённым тормозом пульта.':
   'Расчёт на чистой прямой со свежими шинами. Торможение с 8 м/с, пульт на 100%, с учётом ESC.');
 if(wear)$('kitConditions').textContent+=' Износ задан только для щёток коллекторных моторов на стенде.';
 if(loads){
  $('kitConditions').textContent=(warm?'После минуты нагрузки. ':'При 22 °C. ')+
   'Полный газ до 300 мс, затем тормоз 100%. Двигайте ползунок и выбирайте опору над графиком. Нагрузки приведены к весу модели. Строки «Вращение» показывают вклад ротора и колёс в прижим токосъёмника и разность нагрузок слева и справа.'+
   (wear?' Задан износ щёток.':'');
  plotLoads([stock,profile].map(p=>loadBench(p,course,warm,wear)));
  return;
 }
 const runs=[stock,profile].map(p=>braking?stopBench(p,course,warm,speed,brake,wear):bench(p,course,warm,wear));
 [stock,profile].forEach(({kit},i)=>{runs[i].ohms=kit.coil?.ohms20??kit.can?.ohms20});
 const kind=loose?'off':'on';
 const max=braking?Math.ceil(speed*3.6/6)*6:Math.ceil(Math.max(...runs.map(r=>r.peak))*3.6/30)*30;
 const duration=braking?Math.max(...runs.map(r=>r[kind].time)):1.5;
 const node=chartNodes();
 for(let i=0;i<=3;i++){
  const y=119-34*i;
  node('line',{x1:38,x2:521,y1:y,y2:y,stroke:'#d7ccc1'});
  node('text',{x:5,y:y+4,fill:'var(--muted)','font-size':12}).textContent=Math.round(max*i/3);
 }
 for(const i of [0,1,2,3]){
  node('text',{x:38+483*i/3,y:134,'text-anchor':i===3?'end':'start',fill:'var(--muted)','font-size':11}).textContent=fmt(i*duration/3,2)+' с';
 }
 runs.forEach((r,j)=>{
  const data=braking?r[kind].curve:r.curve,step=braking?dt:dt*6;
  node('polyline',{points:data.map((v,i)=>[38+483*i*step/duration,119-102*v*3.6/max].join(',')).join(' '),
   stroke:j?'var(--good)':'var(--muted)','stroke-width':j?2.5:5,'stroke-dasharray':j?'none':'6 4',fill:'none'});
 });
 const table=$('kitNumbers');table.replaceChildren();
 const stops=loose?[
  ['detached','Путь после схода',' см',1,100],['looseTime','До остановки',' с',3,1],
  ['coasting','Выбег в пазу',' м',2,1]]:[
  ['braking','Тормозной путь',' м',2,1],['brakeTime','До остановки',' с',3,1],
  ['coasting','Свободный выбег',' м',2,1],['detached','После схода',' см',1,100]];
 for(const [key,label,unit,d,mult] of braking?stops:[['launch','Через 0,1 с',' км/ч',1,3.6],['sprint','Первые 3 м',' с',3,1],['peak','Пиковая скорость',' км/ч',1,3.6],['braking','Тормозной путь',' м',2,1],
  ['rpm','Макс. обороты',' об/мин',0,1],['temperature','Мотор перед тестом',' °C',1,1],
  ['ohms','Полюс при 20 °C, оценка',' мОм',1,1000]]){
  if(!runs.some(run=>run[key]!=null)&&key==='ohms')continue;
  const row=document.createElement('div');row.append(label);
  for(const { [key]:value } of runs){
   const b=document.createElement('b');b.textContent=value?fmt(value*mult,d)+unit:'—';row.append(b);
  }
  table.append(row);
 }
}

function chartNodes(){
 const svg=$('kitChart');
 svg.replaceChildren();
 return (type,attrs)=>{
  const n=document.createElementNS(svg.namespaceURI,type);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  svg.append(n);return n;
 };
}

function plotLoads(runs){
 const slider=$('loadTime'),table=$('kitNumbers'),buttons=[...$('loadChoice').children];
 const end=runs[0].points.length-1,split=runs[0].pulse;
 slider.max=end;
 const x=i=>38+483*i/end;
 // Keep the measurements in the same time slice when switching supports.
 function select(button){
  const key=button.dataset.load;
  for(const b of buttons)b.setAttribute('aria-pressed',b===button);
  $('kitChart').setAttribute('aria-label',button.textContent+' · нагрузка в грамм-силах за 600 миллисекунд');
  $('kitLegend').firstElementChild.textContent='Нагрузка · гс';
  const values=runs.flatMap(r=>r.points.map(p=>p[key]));
  const min=Math.max(0,Math.floor(Math.min(...values))-1);
  const step=Math.ceil((Math.max(...values)+1-min)/3);
  const y=v=>114-31*(v-min)/step;
  const node=chartNodes();
  const text=(x,y,s,anchor='start')=>{
   node('text',{x,y,fill:'var(--muted)','text-anchor':anchor,'font-size':12}).textContent=s;
  };
  node('rect',{x:x(split),y:19,width:x(end)-x(split),height:95,fill:'var(--red)',opacity:.06});
  text(x(split/2),14,'ГАЗ','middle');text(x(split*1.5),14,'ТОРМОЗ','middle');
  for(let i=0;i<4;i++){
   const value=min+step*i;
   node('line',{x1:x(0),x2:x(end),y1:y(value),y2:y(value),stroke:'#d7ccc1'});
   text(6,y(value)+4,value);
  }
  for(const i of [0,split,end])text(x(i),131,Math.round(i*dt*1000)+' мс',i===0?'start':i===end?'end':'middle');
  runs.forEach(({points},j)=>{
   node('polyline',{points:points.map((p,i)=>x(i)+','+y(p[key])).join(' '),
    stroke:j?'var(--good)':'var(--muted)','stroke-width':j?2.5:5,'stroke-dasharray':j?'none':'6 4',fill:'none'});
  });
  const marker=node('line',{stroke:'var(--red)','stroke-width':1.5,y1:18,y2:116});
  const dots=runs.map((r,j)=>node('circle',{fill:j?'var(--good)':'var(--muted)',stroke:'white','stroke-width':1.5,r:j?4:5}));
  table.replaceChildren();
  const fields=[['left','Левое заднее'],['guide','Токосъёмник'],['right','Правое заднее'],
   ['pitch','Вращение · флаг'],['roll','Вращение · Л − П'],['speed','Скорость']].map(([name,label])=>{
    const row=document.createElement('div');row.append(label);
    if(key===name)row.className='selectedLoad';
    const cells=runs.map(()=>document.createElement('b'));row.append(...cells);table.append(row);
    return {name,cells};
   });
  slider.oninput=()=>{
   const i=+slider.value;
   const stamp=fmt(i*dt*1000,1)+' мс · '+(!i?'старт':i<=split?'газ':'тормоз');
   $('loadStamp').textContent=stamp;
   slider.setAttribute('aria-valuetext',stamp);
   marker.setAttribute('x1',x(i));marker.setAttribute('x2',x(i));
   runs.forEach(({points},j)=>{
    const p=points[i];
    dots[j].setAttribute('cx',x(i));dots[j].setAttribute('cy',y(p[key]));
    for(const {name,cells} of fields){
     const n=p[name],signed=name==='pitch'||name==='roll';
     cells[j].textContent=name==='speed'?fmt(n)+' км/ч':
      (signed&&n>=.005?'+':'')+fmt(Math.abs(n)<.005?0:n,2)+' гс';
    }
   });
  };
  slider.oninput();
 }
 for(const b of buttons)b.onclick=()=>select(b);
 select(buttons.find(b=>b.getAttribute('aria-pressed')==='true'));
}

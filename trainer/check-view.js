import * as T from 'three';
import {bodyCard,matchesCard,shellName,mountLabel} from './body-entry.js';
import {inspectionDesk} from './control-desk.js';
import {controlCard} from './control-card.js';
import {checkSheet} from './check-sheet.js';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {photograph,visibleBounds} from './podium-view.js';
import {tunedProfile} from './setup.js';
import {laneNumber,laneColor,laneIndex,venues} from './track.js';
import {equipmentLine} from './opponents.js';

const $=id=>document.getElementById(id);

// Read both the full view and its enlargement from the same rendered
// surface. This keeps holes, mirrored frames and obstructions visible.
function take(renderer,world,model,bottom){
 model.showChassis(bottom);
 for(const name of ['shadow','frame-contact'])model.getObjectByName(name).visible=false;
 const bounds=visibleBounds(model),size=bounds.getSize(new T.Vector3());
 const centre=bounds.getCenter(new T.Vector3()),span=Math.max(size.x,size.z*2)*1.05;
 const camera=new T.OrthographicCamera(-span/2,span/2,span/4,-span/4,1,800);
 camera.position.set(centre.x,bottom?-300:300,centre.z);
 camera.up.set(0,0,bottom?1:-1);camera.lookAt(centre);
 const photo=photograph(renderer,{world,camera},1920,960);
 const id=bottom?'tcFrame':'tcBody',full=$(id),detail=$(id+'Mark');
 full.width=photo.width;full.height=photo.height;
 full.getContext('2d').drawImage(photo,0,0);
 const marks=model.userData.marks;
 detail.parentElement.hidden=!marks;
 if(!marks)return;
 const [x,z,y,w]=bottom?marks.place:marks.hood;
 const ref=bottom?model.getObjectByName('chassis'):model;
 const point=ref.localToWorld(new T.Vector3(x,y,z)).project(camera);
 const d=Math.ceil(w*1.35*model.scale.x*photo.width/span);
 detail.width=detail.height=d;
 detail.getContext('2d').drawImage(photo,Math.round((1+point.x)*photo.width/2-d/2),
  Math.round((1-point.y)*photo.height/2-d/2),d,d,0,0,d,d);
}

const mm=value=>value.toFixed(3).replace('.',',')+' мм';
function controls(renderer,pits){
 const dialog=$('scrutineering'),scene=$('tcScene'),seat=$('tcSeat');
 const pages=[$('tcStage'),$('tcPhotos'),$('tcSheet')];
 const tabs=[$('tcBench'),$('tcMarks'),$('tcToggle')];
 const tools=[...$('tcTools').children];
 let item,desk,index=0,mode='deck',seated=true,marked=false;
 function reset(){
  desk?.dispose();
  desk=null;item=null;marked=false;
 }
 function hint(){
  const {data,note}=item;
  let message=note;
  if(data.ok&&!index){
   if(mode==='deck')message='Выберите замер справа. Чтобы повернуть модель, потяните изображение в сторону или нажмите стрелку.';
   else if(mode==='frame')message=data.entry?'Перед серией под шасси должен пройти щуп 0,80 мм. Измеряем со стороны более изношенной шины.':
    'Износ в заезде допускается. Проверка щупом показывает текущий зазор и не отменяет допуск.';
   else message=seated?'Микрометр сомкнут. Индикатор показывает диаметр шины в миллиметрах.':
    'Микрометр открыт. На индикаторе расстояние между губками. Сведите их до касания с шиной.';
  }
  $('tcNote').textContent=message+(data.single?' В архиве сохранён только средний диаметр.':'');
 }
 function update(delta=0){
  const {data}=item;
  const frame=mode==='frame',left=mode==='left';
  const base=mode==='deck';
  hint();seat.hidden=base;
  const text=base?'Поверочная плита':frame?
   'Щуп 0,80 мм'+(seated?(data.blade.pass?' проходит':' не проходит'):' отведён'):
   (data.single?'Средний Ø':left?'Левое колесо':'Правое колесо')+(seated?' · '+mm(data.sides[mode]/1000):' · нет контакта');
  seat.textContent=frame?(seated?'Убрать щуп':'Вставить щуп'):(seated?'Развести':'Свести');
  $('tcReading').textContent=text;scene.setAttribute('aria-label',text);
  for(const key of tools)key.setAttribute('aria-pressed',String(key.dataset.controlTool===mode));
  desk??=inspectionDesk(scene,renderer,pits,item);
  desk.set(mode,seated,delta);
 }
 function page(n){
  index=n;
  pages.forEach((p,k)=>{
   p.hidden=k!==index;
   tabs[k].setAttribute('aria-pressed',String(k===index));
  });
  if(!n)update();
  else if(n===1&&!marked){
   modelPhoto(renderer,pits,item);
   marked=true;
  }
  if(n)hint();
  dialog.scrollTop=0;
 }
 tabs.forEach((button,k)=>button.onclick=()=>page(k));
 for(const key of tools)key.onclick=()=>{
  mode=key.dataset.controlTool;seated=true;page(0);
 };
 seat.onclick=()=>{seated=!seated;update()};
 $('tcLeft').onclick=()=>update(-.32);
 $('tcRight').onclick=()=>update(.32);
 // Dragging changes the angle on release. No GPU work while idle.
 let start;
 scene.onpointerdown=e=>{
  if(e.button)return;
  scene.setPointerCapture(e.pointerId);start=e.clientX;
 };
 scene.onpointercancel=()=>{start=null};
 scene.onpointerup=e=>{
  if(start==null||!scene.hasPointerCapture(e.pointerId))return;
  const dx=e.clientX-start;start=null;
  if(Math.abs(dx)>5)update(-dx*1.6/scene.clientWidth);
 };
 function display(next,first){
  reset();item=next;
  const {car,data}=item;
  $('tcScale').textContent=car.id.endsWith('32')?'1:32':'1:24';
  $('tcGap').textContent=mm(data.pair.clearance);
  $('tcNear').textContent=mm(data.sides.left/1000);
  $('tcFar').textContent=data.single?'':mm(data.sides.right/1000);
  $('tcDiameter').textContent=data.single?'Ø средний':'Ø слева';
  tools[3].hidden=data.single;
  if(first!=null||data.single&&mode==='right')mode='deck';
  seated=true;
  $('tcSheet').scrollTop=0;
  page(first??index);
 }
 return {display,reset};
}

export function checkView(renderer,pits){
 const dialog=$('scrutineering'),pick=$('tcPick'),submit=$('tcSubmit');
 const stand=controls(renderer,pits);
 $('tcClose').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  if(dialog.open)return;
  stand.reset();pick.onchange=submit.onclick=$('tcSpare').onclick=null;
 };
 function admission(heat,profile,paint,number,second,change,transfer){
  $('tcAudit').hidden=true;
  submit.hidden=true;submit.onclick=null;
  const entries=heat?heat.sessions.filter(Boolean).sort((a,b)=>a.entry-b.entry):
   [{entry:number,car:profile,raceColour:paint}];
  pick.replaceChildren(...entries.map(s=>new Option('№ '+s.entry+(heat?' · '+heat.series.pilots[s.pilotId].name:''),s.entry)));
  pick.hidden=!heat;
  pick.value=String(heat?heat.player.entry:number);
  $('tcLevel').textContent=heat?heat.title:'Заявка на квалификацию';
  const draw=first=>{
   const s=entries[pick.selectedIndex],{car,entry}=s,errors=car.kit.issues;
   checkSheet($('tcRows'),car.kit);
   const ok=!errors.length,lane=heat?laneNumber(s.index,s.course):null;
   $('tcTitle').textContent='Техком · '+car.name+(heat?'':' · № '+entry);
   $('tcState').textContent=ok?(heat?'Дорожка '+lane:'Модель допущена'):'Нет допуска';
   $('tcState').classList.toggle('failed',!ok);
   $('tcSpec').textContent=equipmentLine(car,true);
   const note=!ok?errors.join(' · '):heat?
    'Номер участника остаётся на кузове и шасси. Цветная наклейка меняется вместе с дорожкой.':
    'Образец маркировки. На шасси рядом с номером ставится отметка контролёра. Цветную наклейку дорожки добавят перед стартом.';
   const row=$('tcBodies'),button=$('tcSpare');
   row.hidden=!ok||(heat?!s.shells:!change);
   button.hidden=!!heat;
   button.onclick=null;
   if(!row.hidden){
    if(heat){
     const set=s.shells;
     $('tcCount').textContent=shellName(set.active)+' на модели · '+(set.other?'допущены оба кузова':'один кузов');
     $('tcMatch').textContent='Крепления · '+mountLabel(s.damage)+(set.other?'　/　'+shellName(3-set.active)+' · '+mountLabel(set.other):'');
    }else{
     const main=bodyCard(car,paint,entry);
     const refresh=()=>{
      const pair=matchesCard(main,second);
      $('tcCount').textContent=pair?'Допущены основной и запасной · № '+entry:'Основной кузов · № '+entry;
      $('tcMatch').textContent=pair?'Форма и окраска совпадают. Номер общий.':'§ 4.2.8 · Можно добавить точную копию с той же окраской.';
      button.setAttribute('aria-pressed',String(pair));
      button.textContent=pair?'Снять запасной':'Заявить запасной';
     };
     button.onclick=()=>{
      second=matchesCard(main,second)?undefined:{...main};
      change(second);refresh();
     };
     refresh();
    }
   }
   const mark=ok?{entry,number:lane,color:heat?laneColor(s.index,s.course):null}:null;
   submit.hidden=!!heat||!transfer||!ok;
   if(!submit.hidden){
    submit.textContent=transfer.replace?'К подтверждению замены':'Сдать в закрытый парк';
    submit.onclick=()=>{
     if(!dialog.open)return;
     dialog.close();transfer.send();
    };
   }
   const data=controlCard(car,{session:heat?s:null});
   stand.display({car,paint:s.raceColour??paint,mark,data,note},first);
  };
  pick.onchange=()=>draw();draw(0);dialog.showModal();
 }
 function verifyFinish({course,records,children}){
  const venue=venues.find(v=>v.id===course);
  const options=records.map(r=>new Option((r.dsq?'ДСК · ':'')+'№ '+r.entry+' · '+r.name,r.entry));
  pick.replaceChildren(...options);
  pick.hidden=false;
  pick.selectedIndex=Math.max(0,records.findIndex(r=>!r.id));
  $('tcLevel').textContent=(venue?.city??'Кубок')+' · Финиш · § 2.3.13';
  $('tcTitle').textContent='Итоговый Техком · '+records.length;
  $('tcBodies').hidden=true;$('tcSpare').onclick=null;
  $('tcAudit').hidden=false;
  submit.hidden=true;submit.onclick=null;
  function draw(first){
   const r=records[pick.selectedIndex];
   checkSheet($('tcRows'),r);
   $('tcState').textContent=r.dsq?'Дисквалификация · § 3.1.5':'Техком пройден';
   $('tcState').classList.toggle('failed',r.dsq);
   $('tcSpec').textContent='Production-32 · Вызваны первые '+Math.min(records.length,8)+' из общего зачёта'+
    (children?' и '+Math.min(children,8)+' из детского. Совпадения учтены один раз.':'.');
   $('tcPlaces').textContent='До проверки · общий '+r.overall+(r.child?' / детский '+r.child:'');
   $('tcWear').textContent='Клиренс '+mm(r.clearance)+' · Ø колёс '+mm(r.diameter);
   const car=tunedProfile('prod32',r.tyres,r.setup,r.shell);
   const data=controlCard(car,{record:r});
   const note=r.dsq?r.checks.filter(c=>c.issue).map(c=>c.issue).join(' '):
    'Допустимый износ за гонку не влияет на решение Техкома.';
   const mark={entry:r.entry,number:r.lane,color:laneColor(laneIndex(r.lane,course),course)};
   stand.display({car,paint:r.paint,data,mark,note},first);
  }
  pick.onchange=()=>draw();draw(2);dialog.showModal();
 }
 return {admission,verifyFinish};
}

function modelPhoto(renderer,pits,{car,paint,mark,data}){
 const world=new T.Scene();
 world.environment=pits.environment;world.environmentIntensity=.52;
 const key=new T.DirectionalLight(0xfff4e3,2.1),rim=new T.DirectionalLight(0xe4f1ff,2.4);
 key.position.set(-2,5,3);rim.position.set(3,-4,-1);
 world.add(key,rim,new T.HemisphereLight(0xfff9f2,0xd5dfe8,1.45));
 try{
  const model=displayCar(car,paint,false,mark);
  world.add(model);model.setWear(data.pair);
  take(renderer,world,model,false);
  take(renderer,world,model,true);
 }finally{releaseDisplay(world)}
}

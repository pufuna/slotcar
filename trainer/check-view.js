import * as T from 'three';
import {bodyCard,matchesCard,shellName,mountLabel} from './body-entry.js';
import {checkSheet} from './check-sheet.js';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {photograph,visibleBounds} from './podium-view.js';
import {tunedProfile} from './setup.js';
import {laneNumber,laneColor,laneIndex,venues} from './track.js';
import {equipmentLine} from './opponents.js';

const $=id=>document.getElementById(id);

// Read both the full view and its enlargement from the same rendered
// surface. This keeps holes, mirrored frames and obstructions visible.
function take(renderer,world,model,bottom,card){
 model.showChassis(bottom);
 for(const name of ['shadow','frame-contact'])model.getObjectByName(name).visible=false;
 const bounds=visibleBounds(model),size=bounds.getSize(new T.Vector3());
 const centre=bounds.getCenter(new T.Vector3()),span=Math.max(size.x,size.z*2)*1.05;
 const camera=new T.OrthographicCamera(-span/2,span/2,span/4,-span/4,1,800);
 camera.position.set(centre.x,bottom?-300:300,centre.z);
 camera.up.set(0,0,bottom?1:-1);camera.lookAt(centre);
 const photo=photograph(renderer,{world,camera},1920,960);
 if(card){
  card.width=photo.width;card.height=photo.height;
  card.getContext('2d').drawImage(photo,0,0);return;
 }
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

export function checkView(renderer,pits){
 const dialog=$('scrutineering'),pick=$('tcPick');
 const table=$('tcSheet'),toggle=$('tcToggle'),photos=dialog.querySelector('.tcFrames');
 let onView;
 function readings(show){
  onView?.(show);
  table.hidden=!show;photos.hidden=show;
  toggle.textContent=show?'Маркировка':'Замеры';
  toggle.setAttribute('aria-expanded',String(show));
  dialog.scrollTop=0;
 }
 toggle.onclick=()=>readings(table.hidden);
 $('tcClose').onclick=()=>dialog.close();
 dialog.onclose=()=>{if(!dialog.open)pick.onchange=onView=null};
 function admission(heat,profile,paint,number,second,change){
  $('tcAudit').hidden=true;
  onView=null;
  const entries=heat?heat.sessions.filter(Boolean).sort((a,b)=>a.entry-b.entry):
   [{entry:number,car:profile,raceColour:paint}];
  pick.replaceChildren(...entries.map(s=>new Option('№ '+s.entry+(heat?' · '+heat.series.pilots[s.pilotId].name:''),s.entry)));
  pick.hidden=!heat;
  pick.value=String(heat?heat.player.entry:number);
  $('tcLevel').textContent=heat?heat.title:'Заявка на квалификацию';
  const draw=()=>{
   const s=entries[pick.selectedIndex],{car,entry}=s,errors=car.kit.issues;
   checkSheet($('tcRows'),car.kit);
   const ok=!errors.length,lane=heat?laneNumber(s.index,s.course):null;
   $('tcTitle').textContent='Техком · '+car.name+(heat?'':' · № '+entry);
   $('tcState').textContent=ok?(heat?'Дорожка '+lane:'Модель допущена'):'Нет допуска';
   $('tcState').classList.toggle('failed',!ok);
   $('tcSpec').textContent=equipmentLine(car,true);
   $('tcNote').textContent=!ok?errors.join(' · '):heat?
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
   modelPhoto(renderer,pits,car,s.raceColour??paint,mark);
  };
  readings(false);pick.onchange=draw;draw();dialog.showModal();
 }
 function verifyFinish({course,records,children}){
  const mm=x=>x.toFixed(3).replace('.',',')+' мм';
  const venue=venues.find(v=>v.id===course);
  const options=records.map(r=>new Option((r.dsq?'ДСК · ':'')+'№ '+r.entry+' · '+r.name,r.entry));
  pick.replaceChildren(...options);
  pick.hidden=false;
  pick.selectedIndex=Math.max(0,records.findIndex(r=>!r.id));
  $('tcLevel').textContent=(venue?.city??'Кубок')+' · Финиш · § 2.3.13';
  $('tcTitle').textContent='Итоговый Техком · '+records.length;
  $('tcBodies').hidden=true;$('tcSpare').onclick=null;
  $('tcAudit').hidden=false;
  let photo;
  // The stored readings are authoritative. Rebuild the illustration
  // only on demand, using the paint and parts from this particular race.
  onView=show=>{
   const r=records[pick.selectedIndex];
   if(show||photo===r)return;
   photo=r;
   const car=tunedProfile('prod32',r.tyres,r.setup,r.shell);
   modelPhoto(renderer,pits,car,r.paint,{entry:r.entry,number:r.lane,color:laneColor(laneIndex(r.lane,course),course)});
  };
  const draw=()=>{
   const r=records[pick.selectedIndex];
   checkSheet($('tcRows'),r);
   $('tcState').textContent=r.dsq?'Дисквалификация · § 3.1.5':'Техком пройден';
   $('tcState').classList.toggle('failed',r.dsq);
   $('tcSpec').textContent='Production-32 · Вызваны первые '+Math.min(records.length,8)+' из общего зачёта'+
    (children?' и '+Math.min(children,8)+' из детского. Совпадения учтены один раз.':'.');
   $('tcPlaces').textContent='До проверки · общий '+r.overall+(r.child?' / детский '+r.child:'');
   $('tcWear').textContent='Клиренс '+mm(r.clearance)+' · Ø колёс '+mm(r.diameter);
   $('tcNote').textContent=r.dsq?r.checks.filter(c=>c.issue).map(c=>c.issue).join(' '):
    'Клиренс и диаметр колёс показаны для справки. Износ шин за гонку допускается.';
   readings(!table.hidden);
  };
  table.hidden=false;pick.onchange=draw;draw();dialog.showModal();
 }
 return {admission,verifyFinish};
}

export function modelPhoto(renderer,pits,car,paint,mark,card){
 const world=new T.Scene();
 world.environment=pits.environment;world.environmentIntensity=.52;
 const key=new T.DirectionalLight(0xfff4e3,2.1),rim=new T.DirectionalLight(0xe4f1ff,2.4);
 key.position.set(-2,5,3);rim.position.set(3,-4,-1);
 world.add(key,rim,new T.HemisphereLight(0xfff9f2,0xd5dfe8,1.45));
 try{
  const model=displayCar(car,paint,false,mark);
  world.add(model);
  take(renderer,world,model,false,card);
  if(!card)take(renderer,world,model,true);
 }finally{releaseDisplay(world)}
}

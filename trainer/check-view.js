import * as T from 'three';
import {checkSheet} from './check-sheet.js';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {photograph,visibleBounds} from './podium-view.js';
import {laneNumber,laneColor} from './track.js';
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
 function readings(show){
  table.hidden=!show;photos.hidden=show;
  toggle.textContent=show?'Маркировка':'Замеры';
  toggle.setAttribute('aria-expanded',String(show));
  dialog.scrollTop=0;
 }
 toggle.onclick=()=>readings(table.hidden);
 $('tcClose').onclick=()=>dialog.close();
 dialog.onclose=()=>{if(!dialog.open)pick.onchange=null};
 return (heat,profile,paint,number)=>{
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
   const mark=ok?{entry,number:lane,color:heat?laneColor(s.index,s.course):null}:null;
   modelPhoto(renderer,pits,car,s.raceColour??paint,mark);
  };
  readings(false);pick.onchange=draw;draw();dialog.showModal();
 };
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

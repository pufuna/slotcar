import {paletteIndex,colors} from './lanes.js';
import {laneIndex} from './track.js';

const names=['Красная','Белая','Зелёная','Оранжевая','Синяя','Жёлтая','Фиолетовая','Чёрная'];
const $=id=>document.getElementById(id);

// Use the physical route, including bridges and user-built clubs.
export function planPath({halfWidth,halfDepth,road}){
 const k=Math.min(114/halfWidth,49/halfDepth);
 const path=[];
 for(let i=0;i<road.length;i+=Math.max(1,Math.floor(road.length/320))){
  const {x,z}=road[i];
  path.push((120+x*k).toFixed(2)+' '+(55+z*k).toFixed(2));
 }
 return 'M'+path.join('L')+'Z';
}
export function renderRail(course,selected,ordered,pick){
 const h=$('homeTrack'),n=course.lanes;
 h.querySelector('b').textContent=course.city;
 h.classList.toggle('longName',course.city.length>8);
 h.querySelector('span').textContent=course.name+' · '+String(course.length).replace('.',',')+' м';
 h.title='Выбрать трассу · '+course.city+' · '+course.name;
 $('homePlan').setAttribute('d',planPath(course));
 $('laneButton').querySelector('em').textContent=names[paletteIndex(selected,n)];
 $('railSlots').replaceChildren(...ordered.map((source,i)=>{
  const button=document.createElement('button'),number=i+1,c=paletteIndex(number,n);
  button.textContent=number;
  button.style.background=colors[c];
  button.style.color=[1,2,3,5].includes(c)?'#181511':'#fff';
  button.title=names[c]+' · '+source.querySelector('small').textContent;
  button.setAttribute('aria-label','Дорожка '+number+' · '+button.title);
  button.setAttribute('aria-pressed',selected===number);
  button.onclick=()=>pick(laneIndex(number,course.id));
  return button;
 }));
}

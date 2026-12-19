import {design,readLayout} from './layout.js';
import {venues,forgetLayout} from './track.js';

const key='slotcar-layouts-v1';
export const savedTracks=()=>venues.filter(v=>v.plan&&!v.guest);
function existing(v){
 const old=venues.find(item=>item.id===v.id);
 if(old&&JSON.stringify(old.plan)!==JSON.stringify(v.plan))throw Error('Совпали ключи двух разных схем.');
 return old;
}
function write(items,storage){
 try{storage.setItem(key,JSON.stringify(items.map(v=>v.plan)))}
 catch{throw Error('Не хватает места для записи. Выгрузи схему в файл.')}
}
export function loadTracks(storage=localStorage){
 let plans;
 try{plans=JSON.parse(storage.getItem(key))}catch{return}
 if(!Array.isArray(plans))return;
 for(const plan of plans.slice(0,20)){
  try{const v=design(plan);if(!existing(v))venues.push(v)}catch{ /* isolate a damaged save */ }
 }
}
export function saveTrack(plan,storage=localStorage){
 const v=design(plan),old=existing(v);
 if(old)return old;
 const tracks=savedTracks();
 if(tracks.length>=20)throw Error('В библиотеке уже 20 трасс. Сохрани лишнюю в файл и удали из списка.');
 write([...tracks,v],storage);
 venues.push(v);return v;
}
export function removeTrack(id,storage=localStorage){
 let active;
 try{active=JSON.parse(storage.getItem('club-cup-v1'))?.series?.config?.course}catch{ /* corrupt cup */ }
 if(active===id)throw Error('Эта схема нужна для сохранённого кубка. Сначала начни другой кубок.');
 write(savedTracks().filter(v=>v.id!==id),storage);
 forgetLayout(id);
}
export function shareLayout(course){
 return venues.find(v=>v.id===course)?.plan;
}
export function receiveLayout({course,layout}){
 const known=venues.find(v=>v.id===course);
 if(known){
  if(known.plan?JSON.stringify(known.plan)!==JSON.stringify(readLayout(layout)):layout!==undefined)throw Error('changed layout');
  return;
 }
 const v=design(layout);
 if(course!==v.id)throw Error('wrong track');
 venues.push({...v,guest:true});
 return v.id;
}

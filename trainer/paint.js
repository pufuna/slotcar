import {canonicalMould,points} from './mould-profile.js';
import {decodeArt} from './stencils.js';
// Two-tone body and contrasting decals. A driver's choice is per class.
export const liveries=[
 {id:'scarlet',name:'Алый',base:'#ff2615',accent:'#ffbd08'},
 {id:'azure',name:'Кобальт',base:'#125af1',accent:'#39e4ff'},
 {id:'mint',name:'Бирюза',base:'#00ddce',accent:'#dbff1d'},
 {id:'pink',name:'Фуксия',base:'#fc207f',accent:'#baff33'},
 {id:'sun',name:'Янтарь',base:'#ffcb06',accent:'#ff4c11'},
 {id:'lime',name:'Лайм',base:'#a5fa0e',accent:'#00acca'},
 {id:'violet',name:'Ультрафиолет',base:'#8332e8',accent:'#ff749f'},
 {id:'pearl',name:'Жемчуг',base:'#f6f7fa',accent:'#ff4523'},
 {id:'sky',name:'Лазурь',base:'#46b7ed',accent:'#ff6727'}
];
const defaults={g7:'sky',es24:'scarlet',es32:'mint',prod24:'azure',prod32:'pink',junior32:'lime',junior24:'violet',f132:'sun'};
export function liveryFor(id,choice){
 const str=typeof choice==='string',end=points+3;
 const mod=str&&choice[end]===':'&&canonicalMould(id,choice.slice(0,end));
 const shape=mod?choice.slice(0,end):str&&/^s[12]:/.test(choice)?+choice[1]:0;
 const colour=shape?choice.slice(mod?end+1:3):choice;
 const selected=liveries.find(p=>p.id===colour)??(typeof colour==='string'&&/^#[a-f0-9]{6}#[a-f0-9]{6}$/.test(colour)?
  {id:colour,name:'Своя',base:colour.slice(0,7),accent:colour.slice(7)}:decodeArt(colour));
 if(!selected)return liveries.find(p=>p.id===defaults[id]);
 return shape?{...selected,id:choice,colour,shape}:selected;
}

// Cosmetic mould profiles share the class wheelbase and mounting points.
export function shellNames(id){
 return id==='g7'?['Клин · Lola','Прямой гребень','Двойной гребень']:
  id==='junior24'?['Прототип U','Длинный нос','Узкий обтекатель']:
  id==='junior32'?['Спайдер U','Длинный обтекатель','Широкие крылья']:
  id==='f132'?['Формула','Узкий нос','Широкий нос']:
  id.startsWith('prod')?['Туринг','Фастбэк','Купе']:
  ['Спайдер','Длинный обтекатель','Широкие крылья'];
}
export function finishId(scheme,shape){
 if(typeof shape==='string')return shape+':'+(scheme.colour??scheme.id);
 return shape===1||shape===2?'s'+shape+':'+(scheme.colour??scheme.id):scheme.colour??scheme.id;
}

// Same group-relative paint selection in the hall and on the podium,
// including another group's cars which weren't visible on this client.
export function racePaint(series,id){
 const {model,paint,shell,opponents}=series.config;
 const own=liveryFor(model,paint);
 if(!id)return finishId(own,shell);
 // The sealed finish stays with the pilot through re-seeding.
 const issued=series.pilots?.[id]?.shells;
 if(issued)return issued.finish;
 const group=series.groups.find(g=>g.includes(id));
 const slot=group.filter(i=>i!==0).indexOf(id);
 const colours=liveries.filter(s=>s.id!==(own.colour??own.id));
 return finishId(colours[slot%colours.length],opponents?.[id]?.shell);
}

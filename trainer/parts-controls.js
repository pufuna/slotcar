import {rivalParts} from './rival-parts.js';

// The preview and the actual grid both consume the active buttons. A
// saved preference may be unavailable on another chassis or under §4.
export function partsMode(value,id){
 if(value!=='parts')return value;
 const buttons=document.getElementById(id).querySelectorAll('button[data-part][aria-pressed=true]:enabled');
 return {mode:value,parts:Array.from(buttons,b=>b.dataset.part)};
}
export function partsPicker(id,player,refresh){
 const panel=document.getElementById(id);
 const key=['slotcar-parts-v1',id,player.id,player.setup.drive].join('/');
 let saved;
 try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 const selected=new Set(Array.isArray(saved)?saved:['pinion','spur']);
 panel.replaceChildren();
 panel.hidden=true;
 let rules;
 return (shown,russian=false)=>{
  panel.hidden=!shown;
  if(!shown||rules===russian)return;
  rules=russian;
  const heading=document.createElement('strong');
  heading.textContent='Что могут менять соперники';
  const picks=document.createElement('div');
  picks.className='partsPick';
  for(const {code,title,variants} of rivalParts(player,russian)){
   const b=document.createElement('button');
   b.type='button';b.dataset.part=code;
   b.textContent=title;
   b.disabled=!variants.length;
   b.title=variants.length?'Вариантов замены — '+variants.length:'Нет совместимой замены для этой сборки';
   b.setAttribute('aria-pressed',!b.disabled&&selected.has(code));
   b.onclick=()=>{
    if(!selected.delete(code))selected.add(code);
    b.setAttribute('aria-pressed',selected.has(code));
    try{localStorage.setItem(key,JSON.stringify([...selected]))}catch{}
    refresh();
   };
   picks.append(b);
  }
  panel.replaceChildren(heading,picks);
 };
}

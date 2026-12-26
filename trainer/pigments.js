export const pigments=[
 [0xf23421,'Красная'],[0x0a8eff,'Голубая'],[0xffcd11,'Жёлтая'],[0x09d6bb,'Бирюзовая'],[0xb05afb,'Фиолетовая'],
 [0xec3586,'Розовая'],[0x83dc14,'Салатовая'],[0xffffff,'Белая'],[0x212431,'Чёрная'],[0xfd6512,'Оранжевая']
];
export const inkAction=i=>'ink-'+pigments[i][0].toString(16).padStart(6,'0');

const samples=pigments.map(([rgb,name])=>({name,value:'#'+rgb.toString(16).padStart(6,'0')}));
export const pigmentName=value=>samples.find(p=>p.value===value)?.name;
export function nextPigment(value,direction){
 const i=samples.findIndex(p=>p.value===value);
 const n=samples.length;
 if(i<0)return samples[direction<0?n-1:0];
 return samples[(i+direction+n)%n];
}

// Follow the physical colours, skipping any caps outside the current view.
export function adjacentPot(button,step){
 let value=button.dataset.ink;
 for(let i=0;i<samples.length;i++){
  value=nextPigment(value,step).value;
  const next=button.parentElement.querySelector('[data-ink="'+value+'"]');
  if(next&&!next.hidden)return next;
 }
 return button;
}
export function changePigment(input,step){
 const {value}=nextPigment(input.value,step);
 input.value=value;
 input.dispatchEvent(new Event('change',{bubbles:true}));
}

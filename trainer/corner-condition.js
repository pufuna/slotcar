import {cooled} from './simulation.js';

export const conditions=['recorded','tyres','cold','clean'];

// For a rolling comparison change only the pair of sponges. The workshop
// reset also stops the axle and erases slip, even when both sets are new.
export function applyCondition(s,condition){
 if(condition==='tyres')s.tyres.replace();
 if(condition==='cold')s.motorTemp=cooled();
 if(condition==='clean')s.contact.lane.clear();
 return s;
}

const fixed=(n,k)=>n.toFixed(k).replace('.',',');
export const titles={recorded:'Как в заезде',tyres:'Новые шины',cold:'Остывший мотор',clean:'Без наката'};

export function conditionLabels(s){
 const range=(a,b,k,unit)=>fixed(a,k)===fixed(b,k)?fixed(b,k)+unit:fixed(a,k)+' → '+fixed(b,k)+unit;
 const tyres=s.tyres;
 return {
  recorded:'Без изменений',
  tyres:range(tyres.clearance,tyres.initial,2,' мм'),
  cold:range(s.motorTemp,cooled(),1,' °C'),
  clean:range(100*s.contact.lane.coverage(),0,1,'%')
 };
}

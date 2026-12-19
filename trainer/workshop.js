import {parts,worst} from './damage.js';
import {choices,tunedProfile} from './setup.js';
const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
export function openWorkshop(game,close){
 const {id,tyres,setup}=game.car;
 const fields=$('tuneFields'),controls={};
 fields.replaceChildren();
 $('tuneTitle').textContent='Гараж · '+game.car.name;
 const service=$('tuneService');
 function repairs(){
  service.replaceChildren();
  const header=document.createElement('small');
  header.textContent='ПОВРЕЖДЕНИЯ'+(game.out?' · ДОЖДИТЕСЬ ВОЗВРАТА В ПАЗ':worst(game.damage)>0?' · НАЖМИТЕ ДЛЯ РЕМОНТА':'');
  service.append(header);
  for(const [key,name] of Object.entries(parts)){
   const b=document.createElement('button');
   b.textContent=name+' '+Math.round(game.damage[key]*100)+'%';
   b.disabled=!game.damage[key]||!!game.out;
   b.onclick=()=>{game.damage[key]=0;repairs()};
   service.append(b);
  }
 }
 repairs();
 const defaults=tunedProfile(id,tyres);
 function update(){
  const profile=tunedProfile(id,tyres,Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value])));
  controls.position.disabled=!profile.setup.ballast;
  const {ratio,rollout,weight,guideShare}=profile;
  const stats=$('tuneStats');stats.replaceChildren();
  for(const [label,value] of [['Передача',fmt(ratio,2)+' ∶ 1'],['За оборот',fmt(rollout,2)+' мм'],['Масса',weight+' г'],['На флаге',fmt(guideShare*100)+' %']]){
   const block=document.createElement('span'),b=document.createElement('b');
   b.textContent=value;block.append(label,b);stats.append(block);
  }
  const delta=(key)=>{const n=(profile[key]/defaults[key]-1)*100;return (n>0?'+':'')+fmt(n)+'%'};
  $('tuneDelta').textContent='К базовой настройке　·　Тяга '+delta('power')+'　·　Тормоз '+delta('braking')+'　·　Зацеп '+delta('grip');
  const changed=Object.keys(controls).some(k=>setup[k]!==profile.setup[k]);
  $('tuneApply').textContent=changed?'Применить и начать заново':'Готово';
  $('tuneApply').onclick=()=>close(changed?profile.setup:null);
 }
 for(const [key,[title,choicesList,labels]] of Object.entries(choices(id))){
  const select=document.createElement('select'),label=document.createElement('label');
  controls[key]=select;select.id='tune-'+key;
  choicesList.forEach((value,i)=>select.add(new Option(labels?.[i]??String(value).replace('.',','),value,false,value===setup[key])));
  select.onchange=update;label.append(title,select);fields.append(label);
 }
 $('tuneStock').onclick=()=>{
  Object.values(controls).forEach(s=>s.selectedIndex=0);update();
 };
 $('tuneCancel').onclick=()=>close(null);
 update();
}

import {throttleTrial} from './bench.js';

// Only sample the virtual straight with the settings page open. The
// active car may have changed wheels without leaving its class.
export function gasLimitPanel($,staged){
 const range=$('maxGas'),presets=[...$('gasStops').children];
 let refresh,trial;
 function show(){
  const n=staged.maximum;
  range.value=n;
  $('maxGasRead').textContent=n+'%';
  range.setAttribute('aria-valuetext',n+'% газа');
  for(const button of presets)button.setAttribute('aria-pressed',String(+button.value===n));
  $('gasStopMark').style.left=n+'%';
  $('gasStopMark').hidden=n===100;
 }
 function set(n){
  staged.setMaximum(n);
  show();refresh();
 }
 range.oninput=()=>set(range.valueAsNumber);
 for(const button of presets)button.onclick=()=>set(+button.value);
 const speed=x=>x==null?'—':x.toFixed(2).replace('.',',');
 return {
  select(profile,updateKeys){
   staged.selectClass(profile.id);
   refresh=updateKeys;trial=null;
   $('maxGasClass').textContent=profile.name;
   const values=profile.id==='prod24'?[90,93,100]:[80,90,100];
   presets.forEach((b,i)=>{
    b.value=values[i];
    b.textContent=values[i]===100?'Без ограничения':values[i]+'%';
   });
   show();
  },
  preview(s,step,pico){
   const {car,course,tyres}=s;
   const key=[staged.maximum,step,!!pico,tyres.seconds,tyres.leftLoss,tyres.rightLoss,tyres.surfaceAge].join('/');
   if(trial?.car===car&&trial.tyres===tyres&&trial.key===key)return;
   trial={car,tyres,key};
   const n=staged.maximum,now=throttleTrial(car,course,n,step,tyres);
   const full=n===100?now:throttleTrial(car,course,100,step,tyres);
   const fresh=throttleTrial(car,course,n,step);
   $('maxGasCurrent').textContent=speed(now);
   $('maxGasFresh').textContent=speed(fresh);
   $('maxGasFull').textContent=speed(full);
   $('maxGasStep').textContent='Чок '+step+' · 22 °C';
   $('maxGasHint').textContent=(pico?'Клавиши и мышь. У Pico свой регулятор.':
    'Клавиши, мышь, геймпад и VSC.')+' На всех трассах для этого класса. Ниже предела отклик прежний.';
  }
 };
}

import {gripEffect,wheelTime} from './wheel-ui.js';
const $=id=>document.getElementById(id);
const text=(id,value)=>$(id).textContent=value;
const mm=value=>value.toFixed(Math.abs(value)<.01?3:2).replace('.',',')+' мм';
const compound={stock:'средняя',soft:'мягкая',hard:'жёсткая'};
const treatment={sticky:'цепкая пропитка',normal:'обычная пропитка',dry:'без пропитки'};

export function showPair(game,fit){
 const t=fit?.tyres??game.tyres,p=fit?.profile??game.car;
 const spare=!!fit;
 $('setMounted').setAttribute('aria-pressed',!spare);
 $('setSpare').setAttribute('aria-pressed',spare);
 $('setSpare').disabled=!game.sparePair;
 $('tyreSwitch').hidden=$('tyreLathe').hidden=$('tyreService').hidden=spare;
 for(const b of $('tyreChoice').querySelectorAll('button'))b.disabled=!!game.out||spare;
 text('setLabel',t.wheels.rim.name+' Ø '+mm(t.wheels.rim.diameter)+' · '+(p.tyres==='colour'?'Цветная':'Чёрная')+', '+compound[p.setup.compound]+' · '+treatment[p.setup.treatment]+
  (t.tack?' · '+gripEffect(t).replace(' ',' ')+' к зацепу':''));
 text('setDiameter',mm(2*(t.freshRadius-t.leftLoss)));
 text('setRightDiameter',mm(2*(t.freshRadius-t.rightLoss)));
 text('setClearance',mm(t.clearance));
 text('setGap',t.gearGap===null?'—':mm(t.gearGap));
 const seconds=Math.floor(t.seconds);
 text('setTime',Math.floor(seconds/60)+' мин '+String(seconds%60).padStart(2,'0')+' с');
 const {seconds:remaining,gear}=t.firstContact;
 text('setReserve',(remaining>=1?'≈ ':'')+wheelTime(remaining));
 text('setLimit',gear?'До касания шестернёй':'До касания шасси');
 $('setWear').value=1-t.clearance/t.initial;
 text('setPercent',Math.round(100*$('setWear').value)+'%');
 text('setTravel',Math.round(fit?.wheelTravel??game.wheelTravel).toLocaleString('ru-RU')+' м');
 text('setTemp',Math.round(game.motorTemp)+' °C');
 $('changeSet').disabled=!!game.out||(!spare&&!t.loss);
 text('changeSet',spare?'Поменять местами':'Новая пара');
 const warning=game.out?'Продолжи заезд до возвращения модели в паз.':
  t.gearGap!==null&&t.gearGap<=0?'Шестерня задевает полотно.':t.clearance<=0?'Шасси задевает полотно.':
  t.clearance<.18?'Клиренс меньше 0,18 мм. При нагрузке шасси может задевать полотно.':'';
 $('setHelp').classList.toggle('low',!!warning);
 text('setHelp',warning||(spare?'Примерка с текущей передачей. При замене колёса с модели останутся на столе.':
  game.sparePair?'На столе есть место для одной пары. При замене сохранится та, что сейчас на модели.':
  'После замены снятую пару можно вернуть до конца тренировки на этом шасси.'));
}

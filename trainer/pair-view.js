import {gearWarning,gripEffect,wheelTime} from './wheel-ui.js';
import {pairNumber,pageSize,sortedPairs,spareFit} from './refit.js';
const $=id=>document.getElementById(id);
const text=(id,value)=>$(id).textContent=value;
const fmt=x=>x.toFixed(3).replace('.',',');
const mm=value=>fmt(value)+' мм';
const compound={stock:'средняя',soft:'мягкая',hard:'жёсткая'};
const treatment={sticky:'цепкая пропитка',normal:'обычная пропитка',dry:'без пропитки'};

export function showPair(game,fit,drawer=false){
 const t=fit?.tyres??game.tyres,p=fit?.profile??game.car;
 const spare=!!fit;
 $('setMounted').setAttribute('aria-pressed',!spare);
 $('tyrePanel').toggleAttribute('data-drawer',drawer);
 $('setSpare').setAttribute('aria-pressed',spare&&!drawer);
 $('setBox').setAttribute('aria-pressed',drawer);
 const count=game.sparePair?1+(game.olderPairs?.length??0):0;
 $('setBox').disabled=!count;
 text('setBox','Ящик · '+count);
 text('setMounted','На модели №'+pairNumber(game));
 text('setSpare',drawer?'Примерить №'+fit.pair.number:spare?'Снятая №'+fit.pair.number:'Снятая пара');
 $('setSpare').disabled=!game.sparePair;
 $('tyreSwitch').hidden=$('tyreLathe').hidden=$('tyreService').hidden=spare;
 for(const b of $('tyreChoice').querySelectorAll('button'))b.disabled=!!game.out||spare;
 text('setLabel',t.wheels.rim.name+' Ø '+mm(t.wheels.rim.diameter)+' · '+(p.tyres==='colour'?'Цветная':'Чёрная')+', '+compound[p.setup.compound]+' · '+treatment[p.setup.treatment]+
  (t.tack?' · '+gripEffect(t).replace(' ',' ')+' к зацепу':''));
 const diameter=loss=>mm(2*(t.freshRadius-loss));
 text('setDiameter',diameter(t.leftLoss));
 text('setRightDiameter',diameter(t.rightLoss));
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
 $('pairCompare').hidden=!fit;
 if(fit){
  text('pairFrom','На оси №'+pairNumber(game));
  text('pairTo','Пара №'+fit.pair.number);
  const compare=(key,before,after)=>{
   // Compare the same thousandths the pilot can read in the two columns.
   const delta=Number(after.toFixed(3))-Number(before.toFixed(3)),amount=fmt(Math.abs(delta));
   text('current'+key,fmt(before));text('preview'+key,fmt(after));
   text('delta'+key,(amount==='0,000'?'':delta<0?'−':'+')+amount);
  };
  compare('Gap',game.tyres.clearance,t.clearance);
  compare('Travel',game.car.rollout/game.tyres.ratio,p.rollout/t.ratio);
 }
 $('changeSet').disabled=!!game.out||(!spare&&!t.loss);
 text('changeSet',spare?'Установить №'+fit.pair.number:'Новая пара');
 const warning=game.out?'Продолжи заезд до возвращения модели в паз.':
  gearWarning(t)||(t.clearance<=0?'Шасси задевает полотно.':
  t.clearance<.18?'Клиренс меньше 0,18 мм. При нагрузке шасси может задевать полотно.':'');
 $('setHelp').classList.toggle('low',!!warning);
 text('setHelp',warning||(drawer?'На бирке — меньший диаметр и износ. Нажмите на пару, затем «Примерить» для осмотра на оси.':spare?'Примерка с текущей передачей. При замене колёса с модели останутся на столе.':
  game.sparePair?'Последняя снятая пара остаётся на коврике. Все комплекты доступны в ящике этого шасси.':
  'После замены снятую пару можно вернуть до конца тренировки на этом шасси.'));
}

export function drawerControls(select){
 let order='recent',reverse=false,ordered=[],at=0;
 const buttons=$('boxSort').querySelectorAll('button');
 for(const b of buttons)b.onclick=()=>{
  const key=b.dataset.order;
  reverse=key===order?!reverse:false;
  order=key;
  select(ordered[at]);
 };
 function move(offset){
  const n=ordered.length;
  if(n>1)select(ordered[(at+offset+n)%n]);
 }
 $('boxPrev').onclick=()=>move(-1);
 $('boxNext').onclick=()=>move(1);
 function turn(delta){
  const n=Math.ceil(ordered.length/pageSize);
  if(n>1)select(ordered[((Math.floor(at/pageSize)+delta+n)%n)*pageSize]);
 }
 $('boxPage').onclick=()=>turn(1);
 $('modal').addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||!$('boxSort').getClientRects().length)return;
  const dir={ArrowLeft:-1,ArrowRight:1,PageUp:-1,PageDown:1}[e.code];
  if(!dir)return;
  e.preventDefault();
  if(!e.repeat)(e.code.startsWith('Page')?turn:move)(dir);
 });
 $('boxReset').onclick=()=>$('fitReset').click();
 return (s,pair)=>{
  ordered=sortedPairs(s,order,reverse);
  at=ordered.indexOf(pair);
  const page=Math.floor(at/pageSize),pages=Math.ceil(ordered.length/pageSize);
  for(const b of buttons){
   const active=b.dataset.order===order;
   b.setAttribute('aria-pressed',active);
   const ascending=reverse===(order==='recent');
   b.dataset.arrow=active?(ascending?'↑':'↓'):'';
   b.setAttribute('aria-label',b.textContent+(active?(ascending?', по возрастанию':', по убыванию'):''));
  }
  $('boxNext').disabled=$('boxPrev').disabled=ordered.length<2;
  text('boxIndex','№'+pair.number+'  ·  '+(at+1)+' из '+ordered.length);
  $('boxPage').hidden=pages===1;
  text('boxPage','Лоток '+(page+1)+' / '+pages+' ›');
  const current=ordered.slice(page*pageSize,(page+1)*pageSize);
  const fits=current.map(p=>spareFit(s,p));
  return {number:pair.number,fits,choose(number){
   const chosen=current.find(p=>p.number===number);
   if(chosen)select(chosen);
  }};
 };
}

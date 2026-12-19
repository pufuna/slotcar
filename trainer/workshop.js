import {gearDimensions,formatModule} from './gearing.js';
import {windTunnel} from './wind-tunnel.js';
import {frameDrive,bellSpec,usesFalcon} from './equipment.js';
import {parts,worst} from './damage.js';
import {lathe} from './wheel-ui.js';
import {TyreSet} from './wear.js';
import {choices,tunedProfile} from './setup.js';
const $=id=>document.getElementById(id);
const fmt=(n,d=1)=>n.toFixed(d).replace('.',',');
export function openWorkshop(game,close,temporary=false,locked=null){
 const {id,tyres,setup}=game.car;
 const fields=$('tuneFields'),controls={};
 fields.replaceChildren();
 $('tuneTitle').textContent=(locked?'Карьера · ':temporary?'На этот заезд · ':'Рабочее место · ')+game.car.name;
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
 const WHEELS=2,AERO=3,BENCH=4,INSPECT=5;
 const tabs=['kitGear','kitRide','kitWheels','kitAero','kitTest','kitInspect'];
 let active=0,profile=game.car,warm=false,saved=null;
 const draft={...setup};
 const ride=['flex','clearance','position','ballast'];
 const wheel=['compound','rim','clearance','treatment'];
 $('airSpeed').value=36;
 $('airSpeed').oninput=()=>windTunnel(profile,defaults);
 $('wheelTime').value=0;
 $('wheelTime').oninput=()=>lathe(profile);
 const draw=()=>{
  const {kit,setup:s,ratio,rollout,weight,guideShare}=profile;
  const stats=$('tuneStats');stats.replaceChildren();
  for(const [label,value] of [['Передача',fmt(ratio,2)+' ∶ 1'],['За оборот',fmt(rollout,2)+' мм'],['Масса',fmt(weight,1)+' г'],['На флаге',fmt(guideShare*100)+' %']]){
   const block=document.createElement('span'),b=document.createElement('b');
   b.textContent=value;block.append(label,b);stats.append(block);
  }
  const delta=key=>{const n=(profile[key]/defaults[key]-1)*100;return (n>0?'+':'')+fmt(n)+'%'};
  $('tuneDelta').textContent='К базовой настройке　·　Тяга '+delta('power')+'　·　Тормоз '+delta('braking')+'　·　Зацеп '+delta('grip');
  const changed=JSON.stringify(setup)!==JSON.stringify(s);
  $('tuneApply').textContent=changed?(locked?'Сохранить в карьере':temporary?'Взять в заезд':'Применить и начать заново'):'Готово';
  $('tuneApply').onclick=()=>close(changed?s:null);
  $('kitDescription').hidden=active>=WHEELS;
  $('wheelLathe').hidden=active!==WHEELS;
  if(active===WHEELS)lathe(profile);
  if(active===AERO)windTunnel(profile,defaults);
  const rpm=Math.round(kit.noLoad/100)*100;
  const spec=kit.brushless&&bellSpec(s.unit);
  const desc=kit.brushless?'Колокол Ø '+fmt(spec.bell)+' мм, вал '+fmt(spec.shaft)+' мм. '+
   (s.unit==='ru9'?'9 витков на полюс, 12 магнитов. ':spec.parma?'В модели принято 12 магнитов. ':kit.poles+' магн. ')+
   'При 12 В без нагрузки ≈ '+rpm.toLocaleString('ru')+' об/мин.':
   usesFalcon(id,s.frame)?'Закрытый мотор в сборе · '+rpm.toLocaleString('ru')+' об/мин. Передаточное число меняется подбором трибки и ведомой шестерни.':
   kit.armature?'Якорь Ø '+fmt(kit.armature.diameter,2)+' мм, пакет '+fmt(kit.armature.stack,2)+
    ' мм. '+(kit.coil?'Провод Ø '+fmt(kit.coil.wire,3)+' мм без эмали. ':'')+
    'Без нагрузки ≈ '+rpm.toLocaleString('ru')+' об/мин.':
   kit.can?.group===12?'Группа 12. Koford 468-BOX-'+s.timing+', Ø '+fmt(kit.can.diameter,2)+' мм, пакет '+fmt(kit.can.stack,2)+' мм. Два цельных ферритовых магнита.':
   kit.can?.group===16?'Группа 16. Штатный якорь S16D и обмотка в сборе. Угол установлен заводом.':
   s.timing?'Больше опережение — выше обороты, но слабее старт.':'Штатный корпус Hawk. Сменный ротор меняет тягу и обороты.';
  $('kitDescription').textContent=active===1?'Клиренс зависит от диаметра колёс. Передний балласт нагружает токосъёмник, задний — ведущие колёса.':
   kit.frame+' · '+kit.name+'. '+desc;
  if(id!=='f132'&&active===0){
   const pair=gearDimensions(id,s);
   const {gearGap}=new TyreSet(id,s);
   $('kitDescription').textContent+=' Ø ведомой '+fmt(2*pair.radius,2)+' мм. Межосевое расстояние '+fmt(pair.center,2)+' мм. Под шестернёй '+fmt(gearGap,2)+' мм.'+
    (Math.abs(pair.shift)>.001?' Мотор смещён '+(pair.shift>0?'от оси':'к оси')+' на '+fmt(Math.abs(pair.shift),2)+' мм.':'')+
    (gearGap<s.clearance?' При износе шин шестерня коснётся трассы раньше шасси.':'');
  }
  $('kitRule').textContent=kit.issues.length?'Вне регламента · '+kit.issues.join(' '):'Предварительная проверка · Ограничений по выбранным настройкам нет';
  $('kitRule').classList.toggle('warn',!!kit.issues.length);
  if(active===INSPECT){
   $('checkCar').textContent=kit.frame+' · '+kit.name;
   const body=$('checkRows');body.replaceChildren();
   for(const line of kit.checks){
    const row=body.insertRow();
    row.classList.toggle('violation',!!line.issue);
    for(const value of [line.label,line.value,line.limit,line.section])row.insertCell().textContent=value;
   }
  }
  if(active===BENCH)compare(saved??defaults,profile,game.course,warm,!!saved);
 };
 function populate(){
  tabs.forEach((key,i)=>$(key).setAttribute('aria-pressed',i===active));
  $('kitBench').hidden=active!==BENCH;
  $('kitSheet').hidden=active!==INSPECT;
  $('aeroBench').hidden=active!==AERO;
  fields.hidden=active>=BENCH;
  service.hidden=temporary||active>=WHEELS||(!game.out&&!worst(game.damage));
  fields.replaceChildren();
  const options=choices(id,profile.setup);
  for(const key of Object.keys(controls))if(!options[key])delete controls[key];
  if(active===1||active===AERO)options.clearance=['Клиренс, мм',options.clearance[1]];
  for(const [key,[title,list,labels]] of Object.entries(options)){
   const visible=active===AERO?key==='wing'||key==='clearance':active===WHEELS?wheel.includes(key):active===1?ride.includes(key):
    active===0&&key!=='wing'&&!ride.includes(key)&&!wheel.includes(key);
   if(!visible)continue;
   const select=document.createElement('select'),label=document.createElement('label');
   controls[key]=select;select.id='tune-'+key;
   const values=key==='clearance'?[...list].sort((a,b)=>a-b):list;
   values.forEach(v=>select.add(new Option(labels?.[list.indexOf(v)]??String(v).replace('.',','),v,false,v===profile.setup[key])));
   select.onchange=()=>{
    draft[key]=values[select.selectedIndex];
    if(key==='module')delete draft.cut;
    if(key==='frame'&&id!=='prod32')draft.drive=frameDrive(id,draft.frame);
    profile=tunedProfile(id,tyres,draft,game.car.shell);
    if(key==='drive'){
     draft.frame=profile.setup.frame;populate();controls.drive.focus();
    }else if(['rotor','can','module','cut','shaft','unit'].includes(key)||key==='frame'&&id!=='prod32'){
     // Drop options the new blank cannot take, including unsupported
     // shaft sizes, rather than resurrecting an invisible previous value.
     Object.assign(draft,profile.setup);
     populate();controls[key].focus();
    }else{
     if(key==='ballast')controls.position.disabled=!profile.setup.ballast||!!locked?.('position');
     draw();
    }
   };
   if(key==='position')select.disabled=!profile.setup.ballast;
   const required=locked?.(key);
   if(required){
    select.disabled=true;select.title='Магазин · '+required;
    select.replaceChildren(new Option('Закрыто · '+select.options[select.selectedIndex].text));
   }
   label.append(title,select);fields.append(label);
  }
  draw();
 }
 $('kitSave').onclick=()=>{
  saved=profile;active=0;populate();
  (controls.motor??controls.unit??controls.pinion).focus();
 };
 $('kitClear').onclick=()=>{saved=null;draw()};
 $('kitCold').onclick=()=>{warm=false;draw()};
 $('kitHot').onclick=()=>{warm=true;draw()};
 tabs.forEach((key,i)=>$(key).onclick=()=>{active=i;populate()});
 $('tuneStock').onclick=()=>{
  for(const k of Object.keys(draft))delete draft[k];
  Object.assign(draft,defaults.setup);profile=tunedProfile(id,tyres,draft,game.car.shell);populate();
 };
 $('tuneCancel').onclick=()=>close(null);
 populate();
}
import {bench} from './bench.js';
function compare(stock,profile,course,warm,pinned){
 $('kitClear').disabled=!pinned;
 $('kitSave').textContent=pinned?'Заменить А':'Запомнить А';
 $('kitReference').textContent=pinned?'А · своя':'А · базовая';
 const caption=({kit,setup:s})=>[
  kit.armature?.name??kit.name,
  kit.coil?kit.coil.turns+' вит. · AWG '+String(kit.coil.gauge).replace('.',','):
    s.motor==='rpm'?'Оборотистый':s.motor==='torque'?'Тяговый':'',
  s.shaft?'вал '+String(s.shaft).replace('.',',')+' мм':'',
  s.segments?s.segments+' сегм.':'',s.timing?s.timing+'°':'',
  kit.brushless?'тормоз '+s.escBrake+'%':'',s.module?'М'+formatModule(s.module)+(s.cut?' / '+s.cut+'°':''):'',s.pinion+'/'+s.spur
 ].filter(Boolean).join(' · ');
 $('kitA').textContent='А　'+caption(stock);
 $('kitB').textContent='Б　'+caption(profile);
 $('kitCold').setAttribute('aria-pressed',!warm);
 $('kitHot').setAttribute('aria-pressed',warm);
 $('kitConditions').textContent=(warm?'60 циклов по 0,6 с газа и 0,4 с торможения. ':'Старт при 22 °C. ')+
  'Расчёт на чистой прямой со свежими шинами. Торможение с 8 м/с, пульт на 100%, с учётом ESC.';
 const runs=[bench(stock,course,warm),bench(profile,course,warm)];
 if(stock.kit.coil||profile.kit.coil){
  runs[0].ohms=stock.kit.coil?.ohms20;
  runs[1].ohms=profile.kit.coil?.ohms20;
 }
 const max=Math.ceil(Math.max(...runs.map(r=>r.peak))*3.6/30)*30;
 const svg=$('kitChart');
 svg.replaceChildren();
 function node(type,attrs){
  const n=document.createElementNS(svg.namespaceURI,type);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  svg.append(n);return n;
 }
 for(let i=0;i<=3;i++){
  const y=119-34*i;
  node('line',{x1:38,x2:521,y1:y,y2:y,stroke:'#36465c'});
  node('text',{x:5,y:y+4,fill:'#bac8d7','font-size':12}).textContent=Math.round(max*i/3);
 }
 runs.forEach((r,j)=>{
  node('polyline',{points:r.curve.map((v,i)=>[38+483*i/(r.curve.length-1),119-102*v*3.6/max].join(',')).join(' '),
   stroke:j?'#77ead2':'#99acc8','stroke-width':j?2.5:5,'stroke-dasharray':j?'none':'6 4',fill:'none'});
 });
 const table=$('kitNumbers');table.replaceChildren();
 for(const [key,label,unit,d,mult] of [['sprint','Первые 3 м',' с',3,1],['peak','Пиковая скорость',' км/ч',1,3.6],['braking','Тормозной путь',' м',2,1],
  ['rpm','Макс. обороты',' об/мин',0,1],['temperature','Мотор перед тестом',' °C',1,1],
  ['ohms','Полюс при 20 °C, оценка',' мОм',1,1000]]){
  if(!runs.some(run=>run[key]!=null)&&key==='ohms')continue;
  const row=document.createElement('div');row.append(label);
  for(const { [key]:value } of runs){
   const b=document.createElement('b');b.textContent=value?fmt(value*mult,d)+unit:'—';row.append(b);
  }
  table.append(row);
 }
}

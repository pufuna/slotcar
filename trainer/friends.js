import {dt} from './simulation.js';
import {online} from './online.js';
import {connection} from './link.js';
import {nickname,roster,validHeat,nextLane,applyInput,standings} from './heat.js';
import {laneColor,laneNumber} from './track.js';
const $=id=>document.getElementById(id);
const show=(id,on=true)=>$(id).hidden=!on;
const say=msg=>$('roomNotice').textContent=msg;
const room=$('room');
export function friends(ui){
 let host=false,links=[],pending,config,heat,local,ready,started=0,ended=false,net=false;
 let members=[],serial=0,timeout;
 const names=new Map();
 let mine='',cloud,joining=false;
 $('nickname').value=nickname(localStorage.pilotName);
 function saveName(){
  mine=nickname($('nickname').value);
  $('nickname').value=mine;
  localStorage.pilotName=mine;
 }
 const connected=()=>links.filter(p=>p.online);
 const send=(packet,except)=>{for(const peer of connected())if(net&&peer!==except)peer.pipe.send(packet)};
 function buttons(){
  const playing=!!heat;
  show('netIntro',!net);show('addPeer',host&&!cloud&&!playing&&!pending&&links.length<7);
  show('launch',host&&!playing&&!pending&&connected().length>0);
  show('backRace',playing&&!ended);
  $('leave').textContent=net?(host?'Закрыть комнату':'Выйти из комнаты'):'Назад';
  if(!pending||playing){show('codeOut',false);show('codeIn',false)}
 }
 function list(){
  const table=$('standings');table.replaceChildren();
  if(!net)return;
  const rows=heat?standings(heat):members.map(index=>({index}));
  for(const car of rows){
   const el=document.createElement('div'),chip=document.createElement('i'),b=document.createElement('b');
   chip.style.background=laneColor(car.index,config.course);
   const label=document.createElement('span'),name=names.get(car.index);
   const number=laneNumber(car.index,config.course);
   label.textContent=(name?number+' · '+name:'Дорожка '+number)+(car.index===local?' · ты':'');
   label.title=label.textContent;
   el.append(chip,label,b);
   b.textContent=heat?(car.finish!=null?car.finish.toFixed(3).replace('.',',')+' с':car.laps.length+' кр.')+'　·　Сходы '+car.offs:'В комнате';
   table.append(el);
  }
 }
 function close(msg=''){
  clearTimeout(timeout);serial++;$('linkUp').disabled=false;
  cloud?.close();cloud=null;$('requests').replaceChildren();
  for(const p of links)p.pipe.close();
  names.clear();links=[];pending=null;host=net=false;started=0;ended=false;members=[];
  if(heat){heat=null;ui.exit()}
  $('raceBar').hidden=true;$('reply').value=$('invite').value='';
  config=ui.options();local=config.lane;
  $('roomTitle').textContent='С друзьями';
  intro();say(msg);buttons();list();
  if(msg){if(!room.open)room.showModal()}else room.close();
 }
 function display(){
  if(!heat)return;
  const order=standings(heat),me=heat.find(s=>s.index===local);
  const position=order.indexOf(me)+1;
  const remain=started?Math.ceil((started-performance.now())/1000):0;
  $('raceBar').textContent=!started?'Подготовка…':remain>0?'Старт через '+remain:
   (me.finish!=null?'Финиш':config.laps?Math.min(config.laps,me.laps.length+1)+' / '+config.laps+' кр.':'Тренировка')+'　·　'+position+' из '+order.length+'　·　Esc';
  if(room.open)list();
  if(!ended&&order.every(car=>car.finish!=null)){
   ended=true;
   $('roomTitle').textContent='Финиш';say('Результат по времени от старта с учётом сходов.');
   buttons();list();if(!room.open)room.showModal();
  }
 }
 function prepare(opts,lane){
  if(heat||!validHeat(opts)||!opts.lanes.includes(lane))throw Error('heat');
  config=opts;local=lane;members=opts.lanes;
  heat=ui.setup(opts,lane);
  for(const el of [...$('requests').children])el.reject();
  $('roomTitle').textContent=opts.laps?'Гонка · '+opts.laps+' кругов':'Общая тренировка';
  $('roomConfig').textContent=ui.options().description;
  say('При открытом меню твой газ сброшен. Заезд продолжается у всех пилотов.');
  buttons();room.close();show('raceBar');display();
 }
 function start(){
  if(started||!heat)throw Error('start');
  started=performance.now()+3000;
  if(host)send({t:'start'});
 }
 function broadcast(){
  members=[local,...connected().map(p=>p.index)];
  for(const p of connected())p.pipe.send({t:'lobby',names:members.map(i=>names.get(i)),lanes:members,lane:p.index,course:config.course,model:config.model,tyres:config.tyres,laps:config.laps});
  list();
 }
 function incoming(p,packet){
  const {t}=packet;
  if(host&&t==='hello'&&!heat&&pending===p&&p.online&&!names.has(p.index)){
   names.set(p.index,nickname(packet.name));
   pending=null;clearTimeout(timeout);
   say('Друг подключился. Можно стартовать или пригласить ещё одного пилота.');
   broadcast();buttons();return;
  }
  if(host&&t==='ready'&&heat&&!started){
   ready.add(p);if(ready.size===links.length)start();return;
  }
  if(!host&&t==='lobby'&&!heat&&validHeat(packet)&&packet.lanes.includes(packet.lane)){
   const labels=roster(packet.lanes,packet.names);
   names.clear();
   for(const [lane,name] of labels)names.set(lane,name);
   config=packet;members=packet.lanes;local=packet.lane;
   $('roomConfig').textContent=ui.describe(packet);
   return list();
  }
  if(!host&&t==='heat'&&!heat&&local===packet.lane){
   prepare(packet,local);
   // Warm the new venue and model shaders before starting the countdown.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(heat&&links.includes(p))p.pipe.send({t:'ready'});
   }));
   return;
  }
  if(!host&&t==='start'&&heat&&!started)return start();
  if(t!=='input'||!started||!heat)throw Error('state');
  const lane=host?p.index:packet.lane;
  if(lane===local)throw Error('lane');
  const car=heat.find(s=>s.index===lane);
  // A slow frame can deliver start and the first inputs together.
  // Limit simulation work from the first observed batch on each lane.
  if(!car)throw Error('lane');
  car.receivedAt??=Math.min(performance.now(),started);
  if(!applyInput(car,packet.data,config.laps,(performance.now()-car.receivedAt)/1000+3))throw Error('input');
  if(host)send({t:'input',lane,data:packet.data},p);
 }
 function peer(){
  const p={index:host?nextLane(members):null};
  pending=p;links.push(p);
  p.pipe=connection($('connectionMode').value==='direct',data=>incoming(p,data),()=>{
   p.online=true;
   if(host)return; // Wait for this guest's display name before enabling Start.
   pending=null;
   p.pipe.send({t:'hello',name:mine});
   say('Подключено. Дождись старта у хозяина.');buttons();
  },()=>close('Связь прервалась. Создайте комнату заново. При строгом NAT прямое соединение может быть недоступно.'));
  return p;
 }
 async function processCode(task){
  const id=serial;
  $('linkUp').disabled=true;say('Готовим соединение…');
  try{
   const code=await task();
   if(id!==serial||!pending)return;
   if(code){
    $('invite').value=code;$('copyCode').textContent='Скопировать';
    $('inviteLabel').textContent=host?'Приглашение':'Ответ хозяину';
    show('codeOut');
    say((host?'Отправь приглашение одному другу и вставь его ответ ниже. ':'Отправь ответ хозяину комнаты. Оставь это окно открытым. ')+pending.pipe.addressStatus);
   }else{
    say('Проверяем прямое соединение…');
    timeout=setTimeout(()=>close('Соединение не установлено. Проверьте сеть и создайте новую пару кодов.'),30000);
   }
   show('codeIn',host&&!!code);
  }catch{if(id===serial)close('Не удалось соединиться. Проверьте код, версию игры и доступность сети. Нужна новая пара кодов.')}
  finally{if(id===serial)$('linkUp').disabled=false}
 }
 function invite(){
  show('codeOut',false);show('codeIn',false);
  $('replyLabel').textContent='Ответ друга';$('reply').value='';$('linkUp').textContent='Подключить';
  processCode(()=>peer().pipe.offer());buttons();
 }
 const automatic=()=>$('connectionMode').value==='online';
 function intro(){
  const auto=automatic();
  $('asHost').setAttribute('aria-pressed',!joining);
  $('asGuest').setAttribute('aria-pressed',joining);
  show('lengthField',!joining);show('ownerField',joining&&auto);
  show('host',!joining);show('join',joining);
  $('nameKeys').hidden=true;
  $('roomConfig').textContent=joining?'Трассу и класс выбирает хозяин.':ui.options().description;
  $('join').textContent=auto?'Запросить вход':'Войти по коду';
  $('netHelp').textContent=auto?
   (joining?'Укажи ник друга и дождись его подтверждения.':'Сообщи друзьям свой ник и принимай их заявки. До 8 пилотов.')+
    ' Связь через PeerJS и Google STUN. Сетевой адрес может быть виден другим участникам.':
   ($('connectionMode').value==='lan'?'Выберите этот способ на обоих ПК в одной сети.':'Поиск адреса через Google STUN. Прямое соединение доступно не во всех сетях.')+
    ' Коды содержат сетевые адреса. Передавай их только друзьям.';
  say('');
 }
 $('asGuest').onclick=()=>{joining=true;intro()};
 $('asHost').onclick=()=>{joining=false;intro()};
 $('connectionMode').onchange=intro;
 function autoRoom(){
  const owner=host?mine:nickname($('owner').value);
  if(!mine||!owner){
   host=net=false;
   say(mine?'Введи ник хозяина.':'Введи свой ник.');
   $(mine?'owner':'nickname').focus();return;
  }
  $('roomTitle').textContent=host?'Твоя комната':'Вход к '+owner;
  $('roomConfig').textContent=host?config.description:'Ждём параметры заезда';
  say('Соединяемся с PeerJS…');
  const asks=new Map();
  const byPipe=pipe=>links.find(p=>p.pipe===pipe);
  cloud=online({host,mine,owner},{
   fail:close,
   ready:()=>say('Комната открыта. Для входа друзья указывают твой ник «'+mine+'».'),
   connecting:()=>say('Ищем комнату «'+owner+'»…'),
   waiting:()=>say('Запрос отправлен. Дождись подтверждения хозяина.'),
   offline:()=>{if(!heat)say('Поиск комнат недоступен. Подключённые пилоты могут продолжать.')},
   canJoin:()=>host&&!heat&&members.length<8,
   ask(pipe,decide){
    const row=document.createElement('div'),label=document.createElement('span');
    label.textContent=pipe.name+' хочет войти';
    const yes=document.createElement('button'),no=document.createElement('button');
    yes.textContent='Принять';yes.className='primary';no.textContent='Отклонить';
    yes.onclick=()=>decide(true);row.reject=no.onclick=()=>decide(false);
    row.append(label,yes,no);asks.set(pipe,row);$('requests').append(row);
   },
   cancel(pipe){asks.get(pipe)?.remove();asks.delete(pipe)},
   admit(pipe,name){
    const p={pipe,online:true,index:host?nextLane(members):null};
    links.push(p);
    if(host){
     names.set(p.index,name);broadcast();
     say('Пилот в комнате. Можно стартовать или дождаться остальных.');
    }else{
     $('roomTitle').textContent='Комната · '+owner;
     say('Ты в комнате. Заезд запустит хозяин.');
    }
    buttons();
   },
   receive(pipe,packet){incoming(byPipe(pipe),packet)},
   left(pipe){
    if(heat)return close('Участник отключился. Создайте новый заезд.');
    const p=byPipe(pipe);
    if(!p)return;
    names.delete(p.index);links=links.filter(link=>link!==p);
    broadcast();buttons();say('Пилот вышел. Дорожка снова свободна.');
   }
  });
  buttons();list();
 }
 $('friends').onclick=()=>{
  config=ui.options();local=config.lane;
  intro();buttons();room.showModal();
 };
 $('host').onclick=()=>{
  saveName();if(automatic()&&!mine){say('Введи свой ник.');$('nickname').focus();return}
  names.set(local,mine);net=host=true;members=[local];config.laps=+$('raceLength').value;
  if(automatic())return autoRoom();
  $('roomTitle').textContent='Твоя комната';list();invite();
 };
 $('addPeer').onclick=invite;
 $('join').onclick=()=>{
  saveName();net=true;host=false;
  if(automatic())return autoRoom();
  buttons();say('Вставь приглашение от хозяина комнаты.');
  $('roomConfig').textContent='Прямое соединение · до 8 пилотов';
  $('replyLabel').textContent='Приглашение';$('reply').value='';
  $('linkUp').textContent='Создать ответ';$('linkUp').disabled=false;show('codeIn');$('reply').focus();
 };
 $('linkUp').onclick=()=>processCode(()=>host?pending.pipe.accept($('reply').value):peer().pipe.answer($('reply').value));
 $('copyCode').onclick=async()=>{
  $('invite').select();
  try{await navigator.clipboard.writeText($('invite').value);$('copyCode').textContent='Скопировано'}
  catch{$('copyCode').textContent='Нажми Ctrl+C'}
 };
 $('launch').onclick=()=>{
  if(pending||!connected().length)return;
  const opts={course:config.course,model:config.model,tyres:config.tyres,laps:config.laps,lanes:members};
  ready=new Set();prepare(opts,local);
  for(const p of links)p.pipe.send({...opts,t:'heat',lane:p.index});
 };
 $('leave').onclick=()=>close();
 $('backRace').onclick=()=>room.close();
 room.oncancel=e=>{e.preventDefault();if(heat&&!ended)room.close();else if(!net)close()};
 $('raceBar').onclick=()=>{list();if(!room.open)room.showModal()};
 return {
  get active(){return !!heat},
  get open(){return room.open},
  get driving(){return started>0&&performance.now()>=started&&!ended},
  menu:()=>$('raceBar').click(),display,
  step(car,gas,brake,choke,now=performance.now()){
   if(car.finish!=null||!this.driving)return 0;
   // Count the race from green, independent of frame rate. A stalled
   // renderer catches up with the trigger released, never on full power.
   // Keep the local view on the same animation timestamp as the camera.
   const elapsed=Math.max(0,(now-started)/1000);
   let due=Math.floor((elapsed-car.clock)/dt);
   for(let j=0;j<4&&due>0&&car.finish==null&&heat;j++){
    const n=Math.min(60,due),data=[n,due>60?0:gas,brake,choke];
    if(!applyInput(car,data,config.laps,elapsed))break;
    send({t:'input',lane:local,data});due-=n;
   }
   return elapsed-car.clock;
  }
 };
}

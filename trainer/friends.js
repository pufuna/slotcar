import {validOutfit,gridOutfits} from './driver-outfit.js';
import {brushlessInClubOnly} from './frame-family.js';
import {checkDesk,assignDesks,localDesk,presets} from './pit-parts.js';
import {tunedProfile} from './setup.js';
import {liveries} from './paint.js';
import {shareLayout,receiveLayout} from './library.js';
import {forgetLayout} from './track.js';
import {roomGarage} from './room-garage.js';
import {formats,limits,readCar,checkedGrid,sameGrid,details} from './grid.js';
import {HeatQueue} from './racing.js';
import {motorTenths} from './run-readings.js';
import {sprintJournal,journalTime,withRivals} from './lap-journal.js';
import {pilotTimes} from './lap-journal-ui.js';
import {RaceStart} from './race-start.js';
import {dt} from './simulation.js';
import {online} from './online.js';
import {connection} from './link.js';
import {nickname,roster,validHeat,nextLane,standings} from './heat.js';
import {laneColor,laneNumber,circuit} from './track.js';
const $=id=>document.getElementById(id);
const show=(id,on=true)=>$(id).hidden=!on;
const say=msg=>$('roomNotice').textContent=msg;
const room=$('room');
export function friends(ui){
 let guestTrack,queue,host=false,links=[],pending,config,heat,local,staging,started=0,ended=false,net=false;
 let desks=new Map(),members=[],serial=0,timeout,backup;
 let lastBrake=.55,lastChoke=0;
 const names=new Map(),entries=new Map(),outfits=new Map();
 const garage=roomGarage(ui,data=>{
  if(host){entries.set(local,data);broadcast();buttons()}
  else send({t:'car',data});
 },refreshDesks);
 const capacity=()=>circuit(config.course).lanes;
 const complete=()=>config.format==='stock'||members.every(i=>entries.has(i));
 function grid(){
  const {course,model,tyres,laps,format,limit}=config;
  return {course,layout:shareLayout(course),model,tyres,laps,format,limit,lanes:members,outfits:members.map(i=>outfits.get(i)??0),cars:members.map(i=>entries.get(i)??null)};
 }
 function formatText(opts){
  return [ui.describe(opts),formats[opts.format],opts.limit!=='any'?limits[opts.limit]:''].filter(Boolean).join(' · ');
 }
 let mine='',cloud,joining=false;
 $('nickname').value=nickname(localStorage.pilotName);
 function saveName(){
  mine=nickname($('nickname').value);
  $('nickname').value=mine;
  localStorage.pilotName=mine;
 }
 const connected=()=>links.filter(p=>p.online&&(!host||names.has(p.index)));
 const send=(packet,except)=>{for(const peer of connected())if(net&&peer!==except)peer.pipe.send(packet)};
 function buttons(){
  const playing=!!heat;
  show('netIntro',!net);show('addPeer',host&&!cloud&&!playing&&!pending&&links.length<capacity()-1);
  show('launch',host&&!playing&&!pending&&connected().length>0);
  $('launch').disabled=host&&!complete();
  show('backRace',playing&&!ended);show('roomPodium',playing&&ended);
  show('roomNav',playing);show('leave',!playing);
  if(playing)$('roomImpact').textContent=ended?'Сохраните нужные круги в CSV до выхода.':host?'Комната закроется для всех участников.':'Вы покинете комнату. Общий заезд завершится.';
  $('leave').textContent=net?(host?'Закрыть комнату':'Выйти из комнаты'):'Назад';
  if(!pending||playing){show('codeOut',false);show('codeIn',false)}
 }
 function refreshDesks(){
  if(!net||heat||!members.length)return;
  ui.pits.show(members.map(lane=>{
   const packed=entries.get(lane);
   const stock={profile:tunedProfile(config.model,config.tyres),paint:liveries[lane].id};
   const car=packed?readCar(config,packed):lane===local?garage.draft()??stock:stock;
   return {...car,lane,name:names.get(lane)||'Пилот',color:laneColor(lane,config.course),
    number:laneNumber(lane,config.course),data:desks.get(lane)??presets[0]};
  }),local,data=>{
   desks.set(local,data);
   send({t:'desk',lane:local,data});
  },circuit(config.course));
 }
 function list(){
  const table=$('standings');table.replaceChildren();
  const delay=queue?.inputDelay;
  show('roomInput',!!delay);
  if(delay){
   const note=$('roomInput');
   const message='При удержании газа кадр задерживался до '+Math.round(delay.peak*1000)+' мс. '+
    (delay.neutral?'Защита сбросила газ суммарно на '+Math.round(delay.neutral*dt*1000)+' мс.':'Удержание учтено.');
   if(note.textContent!==message)note.textContent=message;
   note.classList.toggle('cut',delay.neutral>0);
  }
  if(!net)return;
  refreshDesks();
  const rows=heat?standings(heat):members.map(index=>({index}));
  for(const car of rows){
   const el=document.createElement('div'),chip=document.createElement('i'),b=document.createElement('b');
   chip.style.background=laneColor(car.index,config.course);
   const label=document.createElement('span'),name=names.get(car.index);
   const number=laneNumber(car.index,config.course);
   label.textContent=(name?number+' · '+name:'Дорожка '+number)+(car.index===local?' · ты':'');
   label.title=label.textContent;
   if(heat&&ended){
    label.replaceChildren();
    pilotTimes(el,label,label.title,()=>withRivals(sprintJournal(car,name||'Дорожка '+number,true),
     car,heat,s=>names.get(s.index)||'Дорожка '+laneNumber(s.index,config.course)));
   }
   el.append(chip,label,b);
   b.textContent=heat?car.laps.length+' кр.'+(car.finish!=null?'　·　'+journalTime(Math.round(car.finish*1000))+' с':''):'В комнате';
   if(heat&&started){
    const temp=motorTenths(car);
    if(temp!=null)b.textContent+='　·　'+(temp/10).toFixed(1).replace('.',',')+' °C';
   }
   if(heat&&!started){
    b.textContent=staging.ready.has(car.index)||staging.checking?'Готов':
     host||car.index===local?'Загрузка трассы':'В комнате';
   }
   if(!heat&&config.format&&config.format!=='stock'){
    const packed=entries.get(car.index);
    b.textContent=packed?'Готов':'У стола';
    if(packed){
     const {profile}=readCar(config,packed);
     const small=document.createElement('small');small.textContent=details(profile);
     label.append(small);label.title+=' · '+small.textContent;
    }
   }
   table.append(el);
  }
 }
 $('roomPodium').onclick=()=>{
  if(heat&&ended)ui.podium(heat,car=>names.get(car.index)||'Дорожка '+laneNumber(car.index,config.course));
 };
 function disconnected(message,notify=false){
  // A background exchange can finish the race before display(). Once
  // all times are local, only this pilot can dismiss the result sheet.
  if(heat?.every(car=>car.finish!=null))return;
  close(message,notify);
 }
 function close(msg='',notify=false){
  if(heat&&$('podium').open)$('podium').close();
  if(heat&&$('lapBook').open)$('lapBook').close();
  clearTimeout(timeout);clearInterval(backup);serial++;$('linkUp').disabled=false;
  if(cloud)cloud.close(notify);
  else for(const p of links)p.pipe.close(notify&&p.online);
  cloud=null;$('requests').replaceChildren();
  ui.pits.hide();desks.clear();garage.reset();entries.clear();names.clear();outfits.clear();links=[];pending=null;host=net=false;started=0;ended=false;members=[];
  if(heat){queue=null;staging=null;heat=null;ui.exit()}
  if(guestTrack){forgetLayout(guestTrack);guestTrack=null}
  $('raceBar').hidden=true;$('reply').value=$('invite').value='';
  config=ui.options();local=config.lane;
  $('roomTitle').textContent='С друзьями';
  intro();say(msg);buttons();list();
  if(msg){if(!room.open)room.showModal()}else room.close();
 }
 function label(lane){
  return names.get(lane)||'Дорожка '+laneNumber(lane,config.course);
 }
 function beforeStart(){
  if(!staging.ready.has(local))return 'Подготовка трассы…';
  if(!host)return staging.checking?'Сверяем время старта…':'Ждём остальных пилотов…';
  if(staging.checking)return 'Сверяем время старта · '+staging.synced+' / '+members.length;
  return 'Готовы '+staging.ready.size+' / '+members.length+' · Ждём пилота «'+label(staging.waiting)+'»';
 }
 // Sample once per frame for both the race bar and the start tones.
 let remain=null,startOffset=0;
 function display(){
  if(!heat)return;
  const order=standings(heat),me=heat.find(s=>s.index===local);
  const position=order.indexOf(me)+1;
  const now=performance.now();
  remain=ended?null:staging.secondsLeft(now);
  // Keep the continuous countdown for the pose, from the very same
  // sample that controls the start tones. No extra network messages.
  startOffset=remain>0?(now-staging.green)/1000:0;
  const waiting=queue.waiting;
  $('raceBar').classList.toggle('lagging',!!waiting);
  $('raceBar').textContent=!started?beforeStart():remain>0?'Старт через '+remain:
   waiting?(waiting.seconds>9?'Ждём восстановления · ':'Нет сигнала · ')+label(waiting.lane)+' · '+Math.floor(waiting.seconds)+' с':
   (me.finish!=null?'Финиш':config.laps?Math.min(config.laps,me.laps.length+1)+' / '+config.laps+' кр.':'Тренировка')+'　·　'+position+' из '+order.length+'　·　Esc';
  // Keep the result buttons mounted for pointer release and gamepad focus.
  if(room.open&&!ended)list();
  if(!ended&&order.every(car=>car.finish!=null)){
   clearInterval(backup);ended=true;
   $('roomTitle').textContent='Финиш';say('Нажмите на имя пилота, чтобы увидеть время кругов, старт и замеры.');
   buttons();list();if(!room.open)room.showModal();
  }
 }
 function prepare(opts,lane){
  if(heat||!validHeat(opts)||!opts.lanes.includes(lane))throw Error('heat');
  const cars=checkedGrid(opts);
  if(!host&&!sameGrid(config,opts))throw Error('changed grid');
  if(opts.format!=='stock'&&!garage.matches(opts.cars[opts.lanes.indexOf(lane)]))throw Error('entry');
  ui.pits.hide(true);garage.reset();config=opts;local=lane;members=opts.lanes;
  remain=null;startOffset=0;
  heat=ui.setup(opts,lane,cars);
  // A cosmetic packet can never set a car parameter. All clients use the
  // same start list, even if a seat was vacated and assigned again.
  const outfitsByLane=gridOutfits(members,opts.outfits);
  for(const s of heat)s.outfit=outfitsByLane.get(s.index)||(s.index===local?ui.outfit():0);
  queue=new HeatQueue(heat,opts.laps);
  const line=staging=new RaceStart(host,local,members);
  lastBrake=.55;lastChoke=0;
  clearTimeout(timeout);
  timeout=setTimeout(()=>{
   if(staging===line&&!started)close('Подготовка заезда заняла больше 90 секунд. Проверьте связь и повторите старт.',true);
  },90000);
  // Wait for both the host and the guests to draw the new scene. A
  // callback from a room already left must not signal a subsequent heat.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(line===staging)deliver(line.loaded(performance.now()));
  }));
  for(const el of [...$('requests').children])el.reject();
  $('roomTitle').textContent=opts.laps?'Гонка · '+opts.laps+' кругов':'Общая тренировка';
  $('roomConfig').textContent=formatText(opts);
  say('При открытом меню твой газ сброшен. Заезд продолжается у всех пилотов.');
  buttons();room.close();show('raceBar');display();
 }
 function deliver(outbox){
  started=staging.green;
  if(started){
   queue.configure(staging);
   if(config.format==='stock'&&!staging.stockHeat)
    $('roomConfig').textContent=formatText(config)+' · Без нагрева для совместимости';
   clearTimeout(timeout);
   const active=queue;
   let neutralAt=0;
   backup=setInterval(()=>{
    if(active!==queue||ended)return;
    const now=performance.now(),elapsed=(now-started)/1000;
    const gap=elapsed-(queue.lastFrame??0);
    if(gap>=1&&now>=neutralAt){
     neutralAt=now+250;
     exchange(now,0,lastBrake,lastChoke,true);
    }else if(gap>=.08&&gap<=.25&&!room.open){
     const keys=ui.foregroundKeys();
     if(keys)queue.sampleKeys(local,elapsed,now,keys,lastBrake,lastChoke,sendInput,staging.late);
    }
   },50);
  }
  for(const [lane,packet] of outbox){
   if(!heat)return;
   const peer=host?links.find(p=>p.index===lane):links[0];
   peer.pipe.send(packet);
  }
 }
 function sendInput(data){
  send({t:'input',lane:local,data});return !!heat;
 }
 function exchange(now,gas,brake,choke,background=false){
  const elapsed=Math.max(0,(now-started)/1000);
  const keys=ui.foregroundKeys();
  const ok=queue.exchange(local,elapsed,gas,brake,choke,sendInput,staging.late,background,keys);
  if(!heat)return 0;
  if(!ok){
   close('Нет данных от пилота «'+label(queue.waiting.lane)+'» более 25 секунд. Создайте новый заезд.',true);
   return 0;
  }
  // Background exchanges can cross several gates before the next draw.
  ui.progress(heat.find(s=>s.index===local),heat,config.laps>0);
  return Math.max(0,elapsed-queue.tick*dt);
 }
 function broadcast(){
  members=[local,...connected().map(p=>p.index)];
  const opts=grid();
  for(const p of connected())p.pipe.send({...opts,t:'lobby',desks:members.map(i=>desks.get(i)??presets[0]),names:members.map(i=>names.get(i)),lane:p.index});
  list();
 }
 function freeSeat(p){
  desks.delete(p.index);entries.delete(p.index);names.delete(p.index);outfits.delete(p.index);links=links.filter(link=>link!==p);
  broadcast();buttons();say('Пилот вышел. Дорожка снова свободна.');
 }
 function incoming(p,packet){
  const {t}=packet;
  if(t==='leave'&&p.online){
   if(host&&cloud&&!heat){p.pipe.close();return freeSeat(p)}
   return disconnected(host?'Пилот вышел из комнаты. Создайте новый заезд.':'Хозяин закрыл комнату.',host);
  }
  if(t==='desk'){
   // An edit sent while the host presses Start must not abort the race.
   if(heat)return;
   const lane=host?p.index:packet.lane;
   if(!p.online||lane===local||!members.includes(lane))throw Error('seat');
   checkDesk(packet.data);
   desks.set(lane,packet.data);
   if(host)send({t:'desk',lane,data:packet.data},p);
   refreshDesks();return;
  }
  // A retry can overtake our lobby reply on a slow renderer. Never
  // allocate a second seat or reset a race for the same greeting.
  if(host&&!cloud&&t==='hello'&&p.online&&names.has(p.index)&&names.get(p.index)===nickname(packet.name))return;
  if(host&&t==='hello'&&!heat&&pending===p&&p.online&&!names.has(p.index)){
   names.set(p.index,nickname(packet.name));outfits.set(p.index,validOutfit(packet.outfit));
   pending=null;clearTimeout(timeout);
   say('Друг подключился.');
   broadcast();buttons();return;
  }
  if(host&&t==='car'&&!heat&&config.format!=='stock'&&p.online&&names.has(p.index)&&!entries.has(p.index)){
   readCar(config,packet.data);
   entries.set(p.index,packet.data);broadcast();buttons();return;
  }
  if(heat&&!started&&(host?t==='ready'||t==='echo':t==='clock'||t==='start')){
   try{deliver(staging.receive(p.index,packet,performance.now()))}
   catch(err){
    if(err.message!=='clock timeout')throw err;
    close('Не удалось согласовать время старта. Проверьте связь и повторите заезд.',true);
   }
   return;
  }
  if(!host&&t==='lobby'&&!heat){
   clearTimeout(timeout);
   if(config.format&&packet.course!==config.course)throw Error('track');
   guestTrack=receiveLayout(packet)??guestTrack;
   if(!validHeat(packet)||!packet.lanes.includes(packet.lane))throw Error('room');
   checkedGrid(packet,true);
   if(config.format&&['format','limit','model','course','lane','tyres','laps'].some(k=>config[k]!==packet[k]))throw Error('room');
   entries.clear();
   packet.lanes.forEach((lane,i)=>{
    const data=packet.cars[i];
    if(data!==null){
     if(lane===packet.lane&&!garage.matches(data))throw Error('entry');
     entries.set(lane,data);
    }
   });
   const labels=roster(packet.lanes,packet.names);
   names.clear();
   for(const [lane,name] of labels)names.set(lane,name);
   const first=!config.format;
   desks=assignDesks(packet.lanes,packet.desks);
   config=packet;members=packet.lanes;local=packet.lane;
   const data=localDesk();desks.set(local,data);
   if(first)send({t:'desk',lane:local,data});
   $('roomConfig').textContent=formatText(packet);
   garage.open(config);
   if(config.format!=='stock')say(entries.has(local)?'Готово. Заезд запустит хозяин.':'Проверь свою модель и нажми «Я готов».');
   return list();
  }
  if(!host&&t==='heat'&&!heat&&local===packet.lane){
   prepare(packet,local);
   return;
  }
  if(t!=='input'||!started||!heat)throw Error('state');
  const lane=host?p.index:packet.lane;
  if(lane===local)throw Error('lane');
  if(!queue.enqueue(lane,packet.data,Math.max(0,(performance.now()-started)/1000)))throw Error('input');
  if(host)send({t:'input',lane,data:packet.data},p);
 }
 function peer(){
  const p={index:host?nextLane(members,capacity()):null};
  pending=p;links.push(p);
  p.pipe=connection($('connectionMode').value==='direct',data=>incoming(p,data),()=>{
   p.online=true;
   if(host)return; // Wait for this guest's display name before enabling Start.
   pending=null;
   // The remote data channel may report open before the first send
   // reaches SCTP. Retry only the greeting, never a driving input.
   const greet=(attempt=0)=>{
    if(!links.includes(p)||config.format)return;
    if(attempt===8)return close('Хозяин не ответил. Создайте новую пару кодов.');
    timeout=setTimeout(()=>greet(attempt+1),Math.min(5000,800*2**attempt));
    p.pipe.send({t:'hello',name:mine,outfit:ui.outfit()});
   };
   say('Подключено. Дождись старта у хозяина.');buttons();greet();
  },()=>disconnected('Связь прервалась. Создайте комнату заново. При строгом NAT прямое соединение может быть недоступно.'));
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
  show('formatField',!joining);
  const own=$('netFormat').value!=='stock';
  show('motorField',!joining&&own);
  const forbid=brushlessInClubOnly(ui.options().model)&&$('netFormat').value==='ru';
  $('motorLimit').querySelector('[value=bldc]').disabled=forbid;
  if(forbid&&$('motorLimit').value==='bldc')$('motorLimit').value='dc';
  show('lengthField',!joining);show('ownerField',joining&&auto);
  show('host',!joining);show('join',joining);
  $('nameKeys').hidden=true;
  const current=ui.options();
  $('roomConfig').textContent=joining?'Трассу и класс выбирает хозяин.':
   own?ui.describe({...current,format:$('netFormat').value})+' · Дорожка '+laneNumber(current.lane,current.course):current.description;
  $('join').textContent=auto?'Запросить вход':'Войти по коду';
  $('netHelp').textContent=auto?
   (joining?'Укажи ник друга и дождись его подтверждения.':'Сообщи друзьям свой ник и принимай их заявки. До '+capacity()+' пилотов.')+
    ' Связь через PeerJS и Google STUN. Сетевой адрес может быть виден другим участникам.':
   ($('connectionMode').value==='lan'?'Выберите этот способ на обоих ПК в одной сети.':'Поиск адреса через Google STUN. Прямое соединение доступно не во всех сетях.')+
    ' Коды содержат сетевые адреса. Передавай их только друзьям.';
  say('');
 }
 $('asGuest').onclick=()=>{joining=true;intro()};
 $('asHost').onclick=()=>{joining=false;intro()};
 $('connectionMode').onchange=$('netFormat').onchange=intro;
 function autoRoom(){
  const owner=host?mine:nickname($('owner').value);
  if(!mine||!owner){
   host=net=false;
   say(mine?'Введи ник хозяина.':'Введи свой ник.');
   $(mine?'owner':'nickname').focus();return;
  }
  $('roomTitle').textContent=host?'Твоя комната':'Вход к '+owner;
  $('roomConfig').textContent=host?formatText(config):'Ждём параметры заезда';
  say('Соединяемся с PeerJS…');
  const asks=new Map();
  const byPipe=pipe=>links.find(p=>p.pipe===pipe);
  cloud=online({host,mine,owner,outfit:ui.outfit()},{
   fail:disconnected,
   ready:()=>say('Комната открыта. Для входа друзья указывают твой ник «'+mine+'».'),
   connecting:()=>say('Ищем комнату «'+owner+'»…'),
   waiting:()=>say('Запрос отправлен. Дождись подтверждения хозяина.'),
   offline:()=>{if(!heat)say('Поиск комнат недоступен. Подключённые пилоты могут продолжать.')},
   canJoin:()=>host&&!heat&&members.length<capacity(),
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
    const p={pipe,online:true,index:host?nextLane(members,capacity()):null};
    links.push(p);
    if(host){
     names.set(p.index,name);outfits.set(p.index,pipe.outfit);broadcast();
     say('Пилот в комнате.');
    }else{
     $('roomTitle').textContent='Комната · '+owner;
     say('Ты в комнате. Заезд запустит хозяин.');
    }
    buttons();
   },
   receive(pipe,packet){incoming(byPipe(pipe),packet)},
   left(pipe){
    if(heat)return disconnected('Участник отключился. Создайте новый заезд.');
    const p=byPipe(pipe);
    if(p)freeSeat(p);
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
  desks.set(local,localDesk());names.set(local,mine);outfits.set(local,ui.outfit());net=host=true;members=[local];config.laps=+$('raceLength').value;
  config.format=$('netFormat').value;
  config.limit=config.format==='stock'?'any':$('motorLimit').value;
  garage.open(config);
  $('roomConfig').textContent=formatText(config);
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
  if(!host||pending||!connected().length||!complete()||heat)return;
  const opts=grid();
  prepare(opts,local);
  for(const p of links)p.pipe.send({...opts,t:'heat',lane:p.index});
 };
 $('roomHome').onclick=$('leave').onclick=()=>close('',true);
 $('backRace').onclick=()=>room.close();
 room.oncancel=e=>{e.preventDefault();if(heat&&!ended)room.close();else if(!net)close()};
 $('raceBar').onclick=()=>{list();if(!room.open){
  room.showModal();
  if(!ended)$('backRace').focus({preventScroll:true});
  room.scrollTop=0;
 }};
 return {
  get active(){return !!heat},
  get countdown(){return remain},
  get startOffset(){return startOffset},
  get laps(){return heat?config.laps:0},
  get cars(){return heat},
  get networkPractice(){return !config.laps},
  pilotName(index){return names.get(index)},
  get open(){return room.open},
  get driving(){return started>0&&performance.now()>=started&&!ended},
  menu:()=>$('raceBar').click(),display,
  step(car,gas,brake,choke,now=performance.now()){
   if(!this.driving)return 0;
   // Keep timestamped keys, the local camera and the race clock on
   // the same animation timestamp, even if a frame was delayed.
   lastBrake=brake;lastChoke=choke;
   return exchange(now,gas,brake,choke);
  }
 };
}

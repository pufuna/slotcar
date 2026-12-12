'use strict';
const $=id=>document.getElementById(id);
const icons={
 flag:'M5 21V4m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0',
 route:'M3 16C1 11 7 3 12 4c4 1 1 5 6 6 6 2 3 11-2 10l-3-3c-3-3-7 5-10-1Z',
 pad:'M7 5h10c3 0 4 5 5 11 0 4-3 5-7 0H9c-4 5-7 4-7 0C3 10 4 5 7 5ZM6 10h4M8 8v4m7-1h.1m2-2h.1',
 sound:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 5q6 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m-5 0 5-5',
 gear:'M10 2h4l.7 2.4 2 .9 2.3-.9 2 3.5-1.8 1.8v4.6l1.8 1.8-2 3.5-2.3-.9-2 .9L14 22h-4l-.7-2.4-2-.9-2.3.9-2-3.5 1.8-1.8V9.7L3 7.9l2-3.5 2.3.9 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 full:'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5',
 down:'m6 9 6 6 6-6', close:'M6 6l12 12M6 18 18 6',
 timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 0v3m0 9 3-4m3-2 2-2',
 cup:'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v6m-4 1h8',
 play:'M6 4v16l13-8Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
 reset:'M4 10a8.4 8.4 0 1 1 1.4 7M4 4v6h6'
};
const icon=name=>`<i><svg viewBox="0 0 24 24" fill="${['play','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${icons[name]}"/></svg></i>`;
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
const read=(key,defaultValue)=>{try{return JSON.parse(localStorage.getItem('slot.'+key))??defaultValue}catch{return defaultValue}};
const save=(key,value)=>{try{localStorage.setItem('slot.'+key,JSON.stringify(value))}catch{}};
const names=['Сосновый бор','Лесная петля'];
const circuits=paths.map(points=>[new Circuit(points),new Circuit(points,true)]);
const format=t=>!t?'--:--.---':new Date(Math.round(t*1000)).toISOString().slice(14,23);
const settings=read('options',{index:0,type:'race',laps:5,brake:10,grip:30});
const solo=()=>settings.type==='solo';
const lengthLabel=i=>(circuits[i][0].length/10).toFixed(2).replace('.',',')+' м';
let player,bot,state,prior,count,record,key=false,pointer=null,gas=0,pressed=false;
let muted=read('mute',false),audio,osc,volume;
function soundInit(){
  if(!window.AudioContext||muted)return;
  if(!audio){
    audio=new AudioContext();
    osc=audio.createOscillator(); osc.type='triangle';
    volume=audio.createGain(); volume.gain.value=0;
    osc.connect(volume).connect(audio.destination);osc.start();
  }
  audio.resume();
}
function tone(hz,duration=.1){
  if(!audio||muted)return;
  const wave=audio.createOscillator(),gain=audio.createGain();
  wave.frequency.value=hz;
  gain.gain.setValueAtTime(.08,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);
  wave.connect(gain).connect(audio.destination);
  wave.start();wave.stop(audio.currentTime+duration);
}
function soundIcon(){
  $('sound').innerHTML=icon(muted?'mute':'sound');
  $('sound').title=muted?'Включить звук':'Выключить звук';
}
$('sound').onclick=()=>{muted=!muted;save('mute',muted);soundIcon();soundInit();tone(660)};
soundIcon();
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();

const ctx=$('cars').getContext('2d');
const sprites=['car','blue'].map(name=>{const img=new Image();img.src='assets/'+name+'.webp';return img});
function fit(){
  const w=$('scene').clientWidth,h=$('scene').clientHeight;
  const width=Math.min(w*1.107,h*(h<420?2.45:2.26));
  $('board').style.width=width+'px';
  $('cars').width=Math.round(width*devicePixelRatio);
  $('cars').height=Math.round(width*devicePixelRatio/1.8);
  const scale=$('cars').width/36;
  ctx.setTransform(scale,0,0,scale,18*scale,10*scale);
}
new ResizeObserver(fit).observe($('scene'));fit();
function draw(r,img){
  if(!img.naturalWidth)return;
  const p=r.track.at(r.distance);
  const skid=Math.min(1,(1.6-r.recovery)*4)*Math.sign(p.k);
  const drift=r.recovery?skid*.81:0;
  const heading=p.angle+drift*1.46+r.slip*.19;
  const frame=(Math.round(heading*32/Math.PI)%64+64)%64;
  const x=p.x+drift*Math.sin(p.angle),y=-.72*(p.y-drift*Math.cos(p.angle));
  ctx.save();
  ctx.translate(x,y);
  ctx.save();ctx.translate(.08,.069);ctx.scale(1,.72);ctx.rotate(-heading);
  ctx.fillStyle='#0009';ctx.beginPath();ctx.roundRect(-.9,-.47,1.81,.94,.25);ctx.fill();ctx.restore();
  ctx.drawImage(img,(frame%8)*192,(frame>>3)*192,192,192,-1.3,-1.3,2.6,2.6);
  ctx.restore();
}
function reset(){
  const i=settings.index;
  [player,bot]=circuits[i].map((c,j)=>new Racer(c,j===1));
  record=read('best'+i,0);
  key=false;pointer=null;count=0;
  $('trackName').textContent=names[i];$('length').textContent=lengthLabel(i);
  $('terrain').src='assets/'+i+'.webp';
  $('scene').style.setProperty('--back','url(assets/'+i+'.webp)');
  $('modeName').textContent=solo()?'Тренировка':'Гонка';
  $('maxLap').textContent=solo()?' / ∞':' / '+settings.laps;
  const start=player.track.at(player.distance);
  $('marker').style.left=(50+start.x/36*100)+'%';
  $('marker').style.top=(50-start.y*.72/20*100+3.3)+'%';
  change('ready');
}
function change(next){
  state=next;
  $('marker').hidden=next!=='ready';
  $('go').classList.toggle('running',['running','count'].includes(next));
  $('go').innerHTML=({ready:icon('play')+'Начать заезд',count:'Газ',running:'Газ',paused:icon('play')+'Продолжить',finished:icon('reset')+'Ещё заезд'})[next];
  $('race').innerHTML=(next==='running'||next==='count')?icon('pause')+'Пауза':icon('flag')+'Заезд';
}
function start(){
  soundInit();
  if(state==='paused'){change(prior);return}
  if(state==='finished')reset();
  if(state==='ready'){count=3;change('count');tone(490)}
}
function pause(){
  key=false;pointer=null;
  if(state==='running'||state==='count'){prior=state;change('paused')}
}
function toggle(){if(state==='paused')start();else pause()}
$('race').onclick=()=>state==='ready'||state==='finished'?start():toggle();
$('go').onpointerdown=e=>{
  if(e.button!==0)return;
  start();pointer=e.pointerId;$('go').setPointerCapture(e.pointerId);
};
$('go').onclick=e=>{if(e.detail===0)start()};
$('go').onlostpointercapture=()=>pointer=null;
$('scene').onpointerdown=e=>{
  if(!e.target.closest('button')&&state==='running'){
    pointer=e.pointerId;$('scene').setPointerCapture(pointer);
  }
};
window.onpointerup=window.onpointercancel=e=>{if(e.pointerId===pointer)pointer=null};
$('reset').onclick=reset;
window.addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();key=true}
  if(e.repeat||$('modal').open)return;
  if(e.code==='Space')start();
  if(e.code==='Escape')toggle();
  if(e.code==='KeyR')reset();
});
window.onkeyup=e=>{if(e.code==='Space')key=false};
window.onblur=pause;
document.onvisibilitychange=()=>{if(document.hidden)pause()};

function openPanel(id){
  pause();
  for(const el of $('modal').children)if(el.tagName==='DIV')el.hidden=el.id!==id;
  if(id==='settings'){
    for(const k of ['type','laps','brake','grip'])$(k).value=settings[k];
    $('type').onchange();$('brake').oninput();
  }
  if(id==='tracks')Array.from($('choices').children).forEach((el,i)=>el.classList.toggle('selected',i===settings.index));
  $('modal').showModal();
}
document.querySelectorAll('[data-panel]').forEach(el=>el.onclick=()=>openPanel(el.dataset.panel));
$('modal').onclick=e=>{if(e.target===$('modal')&&!e.target.matches(':hover'))$('modal').close()};
$('close').onclick=$('done').onclick=()=>$('modal').close();
$('modal').onclose=()=>{key=false;$('go').blur()};
$('type').onchange=()=>$('lapsRow').hidden=$('type').value==='solo';
$('brake').oninput=()=>$('brakeVal').textContent=5*$('brake').value+'%';
$('apply').onclick=()=>{
  Object.assign(settings,{type:$('type').value,grip:+$('grip').value,brake:+$('brake').value,laps:+$('laps').value});
  save('options',settings);$('modal').close();reset();
};
names.forEach((name,index)=>{
  const button=document.createElement('button');
  button.innerHTML=`<img src="assets/${index}.webp" alt="">${name} · ${lengthLabel(index)}`;
  button.onclick=()=>{
    if(index!==settings.index){settings.index=index;save('options',settings);reset()}
    $('modal').close();
  };
  $('choices').append(button);
});

let gamepad=null,calibration,zero;
const raw=()=>calibration.input[0]==='a'?gamepad.axes[+calibration.input.slice(1)]:gamepad.buttons[+calibration.input.slice(1)]?.value;
function defaults(input){
  calibration={input,min:0,max:1};zero=null;
  $('guide').textContent='Нажмите курок для проверки.';
}
function pollPad(){
  const pads=navigator.getGamepads?.();
  const next=pads&&Array.from(pads).find(p=>p?.connected&&(p.axes.length||p.buttons.length));
  if(gamepad?.id!==next?.id){
    if(gamepad)pause();
    gamepad=next;
    if(next){
      const select=$('channel');select.replaceChildren();
      next.axes.forEach((_,i)=>select.add(new Option('Ось '+(i+1),'a'+i)));
      next.buttons.forEach((_,i)=>select.add(new Option('Кнопка '+(i+1),'b'+i)));
      defaults(next.mapping==='standard'&&next.buttons.length>7?'b7':select.value);
      const saved=read('pad'+next.id,null);
      if(saved&&Array.from(select.options).some(o=>o.value===saved.input))calibration=saved;
      select.value=calibration.input;
    }
  }
  gamepad=next;
  let amount=0;
  if(gamepad){
    const value=(raw()-calibration.min)/(calibration.max-calibration.min);
    amount=Math.max(0,Math.min(1,(value-.025)/.95))||0;
    if(amount>.1&&!pressed&&state==='ready'&&!$('modal').open)start();
    pressed=amount>.1;
  }else pressed=false;
  if(!$('pad').hidden&&$('modal').open){
    $('config').hidden=!gamepad;
    $('device').textContent=gamepad?gamepad.id:!pads?'Gamepad API недоступен. Откройте игру в Chrome через localhost или HTTPS.':'Устройство пока не обнаружено. Подключите его и нажмите кнопку или курок.';
  }
  gas=key||pointer!==null?1:amount;
}
$('channel').onchange=()=>{defaults($('channel').value);save('pad'+gamepad.id,calibration)};
$('rest').onclick=()=>{zero=raw();$('guide').textContent='Ноль записан. Выжмите курок до упора.'};
$('pull').onclick=()=>{
  if(zero==null||Math.abs(raw()-zero)<.05){$('guide').textContent='Запишите ноль и проверьте выбранный вход.';return}
  calibration.min=zero;calibration.max=raw();save('pad'+gamepad.id,calibration);
  zero=null;$('guide').textContent='Калибровка сохранена.';
};
function finish(){
  change('finished');tone(880,.45);
  const won=bot.times.length<settings.laps||player.lapStart<bot.lapStart;
  $('outcome').textContent=won?'Победа!':'Финиш · 2-е место';
  $('summary').innerHTML=`<p>Общее время <b>${format(player.lapStart)}</b></p><p>Лучший круг заезда <b>${format(Math.min(...player.times))}</b></p><p>Сходы <b>${player.crashes}</b></p>`;
  openPanel('result');
}
$('again').onclick=()=>{$('modal').close();reset();start()};
function step(dt){
  if(state==='count'){
    const last=Math.ceil(count);count-=dt;
    if(count<=0){change('running');tone(980,.27)}
    else if(last!==Math.ceil(count))tone(490);
  }else if(state==='running'){
    const n=player.times.length,crashes=player.crashes;
    player.drive(dt,gas,settings.brake,settings.grip);
    if(!solo()&&bot.times.length<settings.laps)bot.automatic(dt);
    if(player.crashes>crashes)tone(87,.35);
    if(player.times.length>n){
      const lap=player.times[n];tone(740);
      if(!record||lap<record){record=lap;save('best'+settings.index,record)}
      if(!solo()&&n+1===settings.laps)finish();
    }
  }
}
function hud(){
  ctx.clearRect(-19,-11,38,22);
  if(!solo())draw(bot,sprites[1]);
  draw(player,sprites[0]);
  const level=Math.round(gas*100)+'%';
  $('speed').textContent=Math.round(player.speed*11.52);
  $('percent').textContent=$('padValue').textContent=level;
  $('bar').style.width=$('padBar').style.width=level;
  $('lap').textContent=player.times.length+(state==='finished'?0:1);
  $('timer').textContent=state==='finished'?format(player.times.at(-1)):player.elapsed===0?'00:00.000':format(player.elapsed-player.lapStart);
  $('best').textContent=format(record);
  const label=state==='paused'?'Пауза':state==='count'?String(Math.ceil(count)):player.recovery?'Сход!<small>Снизьте скорость перед поворотом</small>':'';
  $('status').hidden=!label;
  if($('status').innerHTML!==label)$('status').innerHTML=label;
  if(audio){
    osc.frequency.setTargetAtTime(58+player.speed*23,audio.currentTime,.045);
    volume.gain.setTargetAtTime(!muted&&state==='running'&&player.speed>.2?.022+.024*gas:0,audio.currentTime,.04);
  }
}
let last=performance.now(),accumulator=0;
function frame(now){
  pollPad();
  accumulator+=Math.min(.2,(now-last)/1000);last=now;
  while(accumulator>=1/120){step(1/120);accumulator-=1/120}
  hud();requestAnimationFrame(frame);
}
reset();requestAnimationFrame(frame);

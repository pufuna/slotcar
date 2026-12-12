import * as T from 'three';
import {motor} from './motor.js';
import {version} from './package.json';
import {joystick} from './joystick.js';
import {classes,recordKey} from './classes.js';
import {comparison} from './qualifying.js';
import {buildModel} from './model.js';
import {hall} from './room.js';
import {road,colors} from './track.js';
import {Session,dt,decode} from './simulation.js';
const $=id=>document.getElementById(id);
const engine=motor();
let volume=Math.min(100,Math.max(0,Number(localStorage.volume??65)));
$('volume').value=volume;$('vol').textContent=volume+'%';
$('volume').oninput=e=>{
 volume=Number(e.target.value);localStorage.volume=volume;$('vol').textContent=volume+'%';
};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.025,50);
function createRenderer(){
 try{return new T.WebGLRenderer({canvas:$('screen'),antialias:true,powerPreference:'high-performance'})}
 catch(error){
  $('message').textContent='Для 3D нужен WebGL 2. Проверьте драйвер видеокарты.';
  $('message').hidden=false;
  throw error;
 }
}
const renderer=createRenderer();
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
scene.background=new T.Color(0xdbe4ef);
hall(scene,()=>{snap=true});
const fleet=new Map();
let model=classes.find(c=>c.id===localStorage.model)||classes[0],car;
function mount(profile){
 if(car)scene.remove(car);
 model=profile;localStorage.model=model.id;
 if(!fleet.has(model.id))fleet.set(model.id,buildModel(model.id));
 car=fleet.get(model.id);scene.add(car);
 $('className').textContent=model.name;
 $('inspect').style.setProperty('--paint',model.color);
 for(const button of $('garage').children)button.setAttribute('aria-pressed',button.dataset.model===model.id);
}
for(const profile of classes){
 const button=document.createElement('button');
 button.dataset.model=profile.id;
 button.style.setProperty('--lane',profile.color);
 button.innerHTML='<i></i>'+profile.name;
 button.onclick=()=>{
  if(profile===model)return;
  mount(profile);reset();
 };
 $('garage').appendChild(button);
}
mount(model);
let inspect=false,angle=1.03,pitch=.36,drag=null;
const screen=$('screen'),map=$('plan').getContext('2d');
const view=new T.Vector3(),aim=new T.Vector3(),target=new T.Vector3();
let pilot=localStorage.view!=='all', game,running=false,paused=false,record=0,key=false,mouse=false;
let brake=.55,choke=0,controllerInput=0,autoStart=false;
function resize(){
 const w=screen.clientWidth,h=screen.clientHeight;
 renderer.setPixelRatio(Math.min(1.7,devicePixelRatio));renderer.setSize(w,h,false);
 camera.aspect=w/h;
 camera.updateProjectionMatrix();snap=true;
}
let graphicsLost=false;
screen.addEventListener('webglcontextlost',()=>{
 graphicsLost=true;
 if(running)change();
 engine(game,false,0,0);
 $('message').textContent='Восстанавливаем изображение…';$('message').hidden=false;
});
screen.addEventListener('webglcontextrestored',()=>{
 graphicsLost=false;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 resize();
});
let snap=true,zoom=T.MathUtils.clamp(Number(localStorage.zoom)||1,.8,2.1);
screen.addEventListener('wheel',e=>{
 if(inspect||!pilot)return;
 zoom=T.MathUtils.clamp(zoom*Math.exp(-.001*e.deltaY),.8,2.1);
 localStorage.zoom=zoom;
 snap=true;
});
new ResizeObserver(resize).observe(screen);resize();
function mode(next,showModel=false){
 if(showModel&&running)change();
 inspect=showModel;
 drag=null;
 if(inspect){
  angle=1.03;pitch=.36;
 }
 $('inspect').setAttribute('aria-pressed',inspect);
 $('garage').hidden=!inspect;
 $('help').hidden=inspect;$('rotate').hidden=!inspect;
 screen.style.cursor=inspect?'grab':'auto';
 if(next||inspect)camera.layers.enable(1);else camera.layers.disable(1);
 pilot=next;localStorage.view=next?'pilot':'all';snap=true;
 $('pilot').setAttribute('aria-pressed',next&&!inspect);$('overview').setAttribute('aria-pressed',!next&&!inspect);
 $('map').hidden=!next||inspect;
 $('zoomHelp').hidden=!next;
}
$('inspect').onclick=()=>mode(pilot,!inspect);
$('pilot').onclick=()=>mode(true);
$('overview').onclick=()=>mode(false);
function showQualification(){
 const result=comparison(model.id,game.laps.at(-1));
 $('qualifying').hidden=!result;
 if(!result)return;
 text('qualTime',result.best);
 $('gap').hidden=!result.gap;
 $('gap').classList.toggle('faster',result.faster);
 text('gap','Круг '+game.laps.length+' · '+result.gap);
}
function reset(index=game.index){
 game=new Session(index,model);running=paused=mouse=key=false;snap=true;
 showQualification();
 localStorage.lane=index;
 record=Number(localStorage[recordKey(model.id,index)])||0;
 $('laneButton').style.setProperty('--lane',colors[index]);
 $('laneButton').querySelector('span').textContent='Дорожка '+(index+1);
 [...$('options').children].forEach((el,i)=>el.setAttribute('aria-pressed',index===i));
}
function change(){
 if(graphicsLost&&!running)return;
 if(inspect)mode(pilot);
 if(running){paused=true;running=false;mouse=key=false}
 else if(!$('modal').open){paused=false;running=true}
}
function panel(which){
 if(running)change();
 $('releases').hidden=which!=='releases';
 $('controls').hidden=which!=='controls';$('lanes').hidden=which!=='lanes';$('modal').showModal();
}
colors.forEach((color,i)=>{
 const b=document.createElement('button');b.style.setProperty('--lane',color);
 b.innerHTML='<i></i>'+(i+1);
 b.onclick=()=>{if(i!==game.index)reset(i);$('modal').close()};
 $('options').append(b);
});
$('pad').onclick=()=>panel('controls');
$('version').textContent=version;
let offer='',busy=false;
const notices={
 empty:'Публичных выпусков на GitHub пока нет. Текущая версия доступна для тренировок.',
 current:'Установлена последняя версия.',
 invalid:'Не удалось подтвердить целостность выпуска. Установка отменена.',
 failed:'Не удалось получить обновление. Проверьте подключение к интернету и повторите попытку.',
 starting:'Запускается установка…',busy:'Идёт проверка…'
};
window.trainerUpdates?.progress(pct=>{
 $('download').hidden=false;$('download').value=pct;
 text('updateStatus','Загрузка обновления · '+pct+'%');
});
async function checkRelease(){
 if(busy)return;
 busy=true;$('updateAction').disabled=true;
 try{
  if(!window.trainerUpdates){
   text('updateStatus','Обновления доступны в приложении для Windows.');return;
  }
  if(offer){
   text('updateStatus','Подтвердите установку в открывшемся окне.');
   const status=await window.trainerUpdates.install();
   if(status!=='cancelled'){offer='';text('updateStatus',notices[status])}
  }else{
   text('updateStatus','Проверяем выпуски на GitHub…');
   const result=await window.trainerUpdates.check();
   if(result.status==='available')offer=result.version;
   else text('updateStatus',notices[result.status]);
  }
  if(offer)text('updateStatus','Доступна версия '+offer+'. После установки приложение перезапустится.');
 }catch{offer='';text('updateStatus',notices.failed)}
 finally{
  busy=false;$('download').hidden=true;$('updateAction').disabled=false;
  text('updateAction',offer?'Установить '+offer:'Проверить ещё раз');
 }
}
$('updates').onclick=()=>{
 panel('releases');
 if(!busy){offer='';checkRelease()}
};
$('updateAction').onclick=checkRelease;
$('laneButton').onclick=()=>panel('lanes');
$('close').onclick=$('done').onclick=()=>$('modal').close();
$('choke').oninput=e=>{choke=+e.target.value;$('cl').textContent=choke};
$('brake').oninput=e=>{brake=e.target.value/100;$('bl').textContent=e.target.value+'%'};
$('run').onclick=change;$('reset').onclick=()=>reset();
window.onkeydown=e=>{
 if($('modal').open||e.repeat)return;
 if(e.code==='KeyC')mode(inspect?pilot:!pilot);
 if(e.code==='KeyR')reset();
 if(e.code==='Escape'){
  if(inspect)mode(pilot);else if(paused||running)change();
 }
 if(e.code==='Space'){e.preventDefault();key=true;if(!running)change()}
};
window.onkeyup=e=>{if(e.code==='Space')key=false};
screen.onpointerdown=e=>{
 if(e.button)return;
 screen.setPointerCapture(e.pointerId);
 if(inspect){drag=[e.clientX,e.clientY,angle,pitch];screen.style.cursor='grabbing';return}
 mouse=true;if(!running)change();
};
screen.onpointermove=e=>{
 if(!inspect||!drag)return;
 angle=drag[2]+(e.clientX-drag[0])*.009;
 pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.006,.13,1.56);snap=true;
};
screen.onlostpointercapture=window.onpointerup=window.onpointercancel=()=>{
 mouse=false;drag=null;if(inspect)screen.style.cursor='grab';
};
window.onblur=()=>{if(running)change();mouse=key=false};
let port,reader,level=null,stamp=0,low=null,high=null;
function serialStatus(){
 const connected=Boolean(port);
 $('serial').textContent=connected?'Отключить адаптер':'Выбрать COM-порт';
 $('cal').hidden=!connected;
 $('connection').textContent=connected?'Отпустите курок и запишите ноль. Затем зажмите курок до упора и запишите максимум.':'';
}
$('idle').onclick=()=>{if(level!==null&&performance.now()-stamp<450){low=level;high=null;$('connection').textContent='Ноль записан. Нажмите курок до упора и запишите максимум.'}};
$('peak').onclick=()=>{
 if(low!==null&&level!==null&&Math.abs(level-low)>=5&&performance.now()-stamp<450){
  high=level;$('connection').textContent='Калибровка сохранена до отключения адаптера.';
 }else $('connection').textContent='Проверьте сигнал и повторите запись крайних положений.';
};
$('serial').onclick=async()=>{
 if(port){await reader?.cancel();return}
 if(!navigator.serial){$('connection').textContent='Последовательный порт недоступен.';return}
 $('serial').disabled=true;
 let failure=false;
 try{
  const p=await navigator.serial.requestPort();
  await p.open({baudRate:9600});port=p;reader=p.readable.getReader();serialStatus();$('serial').disabled=false;
  const decoder=new TextDecoder();let pending='';
  while(true){
   const {value,done}=await reader.read();if(done)break;
   const lines=(pending+decoder.decode(value,{stream:true})).split('\n');pending=lines.pop().slice(-48);
   for(const line of lines){
    const sample=decode(line);if(!sample)continue;
    level=sample.level;stamp=performance.now();$('raw').textContent=level;
   }
  }
 }catch{failure=true}
 finally{
  reader?.releaseLock();reader=null;if(port)await port.close().catch(()=>{});
  if(running)change();level=low=high=port=null;serialStatus();$('serial').disabled=false;
  if(failure)$('connection').textContent='Нет подключения. Проверьте порт и доступ к нему.';
 }
};
const getThrottle=joystick(()=>{if(running&&high===null)change()});
function input(now){
 const padGas=getThrottle();
 const fresh=now-stamp<450;
 if(port&&!fresh){$('raw').textContent='—';if(high!==null&&running)change()}
 controllerInput=high!==null&&fresh?T.MathUtils.clamp((level-low)/(high-low),0,1):port?0:padGas;
 if(!inspect&&!autoStart&&controllerInput>.08&&!running&&!paused&&!$('modal').open&&document.hasFocus())change();
 autoStart=controllerInput>.08;
 return (key||mouse)?1:controllerInput;
}
function render(delta){
 const {p,yaw,k,slope}=game.track.pose(inspect?-.24:game.s);
 const slide=game.out&&!inspect?Math.min(1,(1.5-game.out)*7)*Math.sign(k):0;
 car.position.set(p[0]-Math.sin(yaw)*slide*.102,p[1]+.00035,p[2]+Math.cos(yaw)*slide*.102);
 car.rotation.set(0,-yaw-slide*.85-(inspect?0:game.slide*.13),Math.atan(slope),'YXZ');
 target.copy(car.position);target.y+=.04;
 if(inspect){
  aim.copy(car.position);aim.y+=.014*model.scale;
  camera.fov=Math.max(26,2*Math.atan(.356/camera.aspect)*180/Math.PI);
  const dist=.316*model.scale, azimuth=angle+yaw;
  camera.position.set(Math.cos(azimuth)*Math.cos(pitch),Math.sin(pitch),Math.sin(azimuth)*Math.cos(pitch)).multiplyScalar(dist).add(aim);
 }else if(pilot){
  // The head turns, but the pilot stays in one place for the entire session.
  camera.position.set((game.index-3.5)*.51,1.02,3.23);
  const ahead=game.track.at(game.s+Math.min(.52,game.v*.084));
  view.set(...ahead).lerp(target,Math.min(.7,.3*zoom));
  view.y+=.056;
  aim.lerp(view,snap?1:1-Math.exp(-delta*19));
  const dist=camera.position.distanceTo(target);
  camera.fov=T.MathUtils.clamp(61-5*dist,24,55);
  camera.fov=Math.max(camera.fov,2*Math.atan(.76/camera.aspect)*180/Math.PI)/zoom;
 }else{
  camera.fov=35;
  const h=Math.max(screen.clientHeight<560?4.05:3.75,6.42/camera.aspect)/Math.tan(camera.fov*Math.PI/360);
  camera.position.set(0,h,.12*h);aim.set(0,.03,.08);
 }
 camera.lookAt(aim);camera.updateProjectionMatrix();snap=false;
 renderer.render(scene,camera);
 target.project(camera);
 $('target').style.left=((1+target.x)*50)+'%';
 $('target').style.top='calc('+((1-target.y)*50)+'% - '+(pilot?16:6)+'px)';
 $('target').hidden=inspect||pilot&&running&&game.v>0;
 map.clearRect(0,0,410,202);map.lineJoin='round';
 map.beginPath();for(let i=0;i<road.length;i+=6)map.lineTo(205+road[i].x*34,101+road[i].z*34);
 map.closePath();map.strokeStyle='#696e78';map.lineWidth=19;map.stroke();
 map.strokeStyle='#dee1e6';map.lineWidth=3;map.stroke();
 map.beginPath();map.arc(205+p[0]*34,101+p[2]*34,11,0,Math.PI*2);map.fillStyle='#ff3928';map.fill();map.strokeStyle='white';map.stroke();
}
function fmt(t){return new Date(Math.round(t*1000)).toISOString().slice(14,23)}
function text(id,str){const el=$(id);if(el.textContent!==String(str))el.textContent=str}
function hud(throttle){
 if($('run').dataset.live!==String(running))$('run').dataset.live=running;
 text('run',running?'Ⅱ Пауза':paused?'Продолжить':'Старт');
 text('lap',game.laps.length+1);text('offs',game.offs);
 text('speed',game.v.toFixed(1).replace('.',','));text('clock',fmt(game.lapTime));text('best',record?fmt(record):'—');
 text('pct',Math.round(throttle*100)+'%');$('fill').style.width=$('pct').textContent;
 const msg=inspect?'':paused?'Пауза':game.out?'Сход · возврат в паз':running&&!game.started&&game.v===0?'Удерживайте пробел для разгона':'';
 $('message').hidden=!msg;text('message',msg);
}
let changed=true;
let when=performance.now(),acc=0;
function frame(now){
 const delta=Math.min(.25,Math.max(0,(now-when)/1000));when=now;
 if(graphicsLost){requestAnimationFrame(frame);return}
 const gas=input(now);
 if(running){
  const n=game.laps.length;acc+=delta;
  while(acc>=dt){game.tick(gas,brake,choke);acc-=dt}
  if(n<game.laps.length){
   showQualification();
   const lap=game.laps.at(-1);
   if(lap.valid&&(!record||lap.time<record)){record=lap.time;localStorage[recordKey(model.id,game.index)]=record}
  }
 }
 engine(game,running,gas,volume/100);
 hud(gas);
 if(snap||running||changed)render(delta);
 changed=running;requestAnimationFrame(frame);
}
reset(Number(localStorage.lane??4));mode(pilot);requestAnimationFrame(frame);

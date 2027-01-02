import {ThrottleHistory} from './stages.js';

// Both centered sticks and throttles that travel from +1 to -1 use the same calibration.
export function readChannel(pad,channel){
 const n=Number(channel.slice(1));
 return channel[0]==='a'?pad.axes[n]:pad.buttons[n]?.value;
}
export function normalize(raw,zero,peak,dead=.025){
 if(![raw,zero,peak].every(Number.isFinite)||Math.abs(peak-zero)<.1)return 0;
 const ratio=(raw-zero)/(peak-zero);
 return Math.max(0,Math.min(1,(ratio-dead)/(.99-dead)));
}

import {learnTrigger} from './trigger-learn.js';
import {readPico} from './pico.js';
function validRange({zero,peak}){
 return Number.isFinite(zero)&&Number.isFinite(peak)&&Math.abs(peak-zero)>=.1;
}
function savedCalibration(raw,channels){
 try{
  const c=JSON.parse(raw);
  if(c&&Array.from(channels.options).some(o=>o.value===c.channel)&&
     (validRange(c)||c.zero==null&&c.peak==null))return c;
 }catch{}
}
export function joystick(disconnected,menus=()=>{},zone=()=>.025){
 const el=id=>document.getElementById(id);
 const devices=el('devices'),channels=el('channels'),note=el('padNote');
 // Gamepad objects can be updated in place. Keep the port layout from
 // binding time, independently of the object used for live samples.
 const layout=p=>[p.index,p.id,p.mapping,p.axes.length,p.buttons.length];
 let list='',active,bound,calibration={},selected=localStorage.padID;
 function detach(){
  stopSearch();
  active=bound=null;list='';
  disconnected();
 }
 // A controller may reconnect at the same index between two animation frames.
 window.addEventListener('gamepaddisconnected',({gamepad})=>{
  if(bound&&gamepad.index===bound[0]&&gamepad.id===bound[1])detach();
 });
 const key=()=>JSON.stringify([active.id,active.axes.length,active.buttons.length]);
 function status(){
  note.textContent=calibration.peak!=null?'Проверьте шкалу. Чтобы найти другой курок, отпустите его и нажмите «Найти газ».':
   calibration.zero!=null?'Дайте полный газ и нажмите «Максимум».':'Отпустите курок и нажмите «Найти газ». Для ручной настройки выберите ось и нажмите «Ноль».';
 }
 const find=el('padFind'),apply=el('padUse'),foot=el('saveInfo');
 const autosave=foot.textContent;
 const format=n=>Number.isFinite(n)?n.toFixed(2).replace('.',',').replace('-','−'):'—';
 let scan,trial;
 function stopSearch(message){
  if(!scan&&!trial)return;
  scan=trial=null;
  channels.value=calibration.channel;
  channels.disabled=el('padZero').hidden=el('padPeak').hidden=false;
  find.textContent='Найти газ';
  foot.textContent=autosave;
  apply.hidden=true;
  delete note.dataset.search;
  if(message)note.textContent=message;
  else status();
 }
 find.onclick=()=>{
  if(scan||trial){stopSearch();return}
  if(!active)return;
  scan=learnTrigger(active,performance.now());
  channels.disabled=el('padZero').hidden=el('padPeak').hidden=true;
  find.textContent='Отменить';
  foot.textContent='Поиск газа · до 15 секунд';
  note.dataset.search='';
  note.textContent='Нажмите курок до упора и отпустите. Не трогайте остальные регуляторы.';
 };
 apply.onclick=()=>{
  if(!trial||!active)return;
  calibration=trial;
  localStorage.setItem('pad:'+key(),JSON.stringify(calibration));
  stopSearch();
 };
 function search(now){
  if(!el('modal').open||el('devicesPage').hidden||el('settings').hidden||!document.hasFocus()){
   stopSearch();return;
  }
  if(!scan)return;
  const {target,returned,error}=scan(active,now);
  if(error){
   stopSearch(error==='ambiguous'?'Двигаются несколько осей или кнопок. Повторите поиск только с курком.':
    error==='timeout'?'За 15 секунд не удалось определить газ. Повторите поиск или выберите ось вручную.':
    'Потерян сигнал. Проверьте подключение и повторите поиск.');
   return;
  }
  if(!target)return;
  if(channels.value!==target.channel)channels.value=target.channel;
  if(!returned){
   if(note.dataset.search!=='moving'){
    note.dataset.search='moving';
    note.textContent='Дожмите курок до упора и отпустите его полностью.';
   }
   return;
  }
  trial=target;scan=null;
  apply.hidden=false;
  foot.textContent='Пробная настройка · ещё не сохранена';
  const title=channels.selectedOptions[0].textContent;
  note.textContent=title+' · '+format(trial.zero)+' → '+format(trial.peak)+
   '. Отпущено — 0%, полный газ — 100%. Проверьте шкалу и нажмите «Применить».';
 }
 window.addEventListener('blur',()=>stopSearch());
 el('modal').addEventListener('close',()=>stopSearch());
 el('modal').addEventListener('cancel',e=>{
  if(scan||trial){e.preventDefault();stopSearch()}
 });
 el('tabs').addEventListener('click',()=>{if(el('devicesPage').hidden)stopSearch()});
 function bind(pad){
  stopSearch();
  active=pad;bound=pad&&layout(pad);
  el('padMapping').hidden=!pad;
  if(!pad){el('picoStatus').hidden=true;return}
  const pico=readPico(pad)||pad.id.includes('Slotcar Pico');
  const preference=localStorage.getItem('menus:'+key());
  el('padMenus').checked=preference===null?!!pico||pad.mapping==='standard':preference==='true';
  channels.replaceChildren();
  pad.axes.forEach((v,i)=>channels.add(new Option('Ось '+(i+1),'a'+i)));
  pad.buttons.forEach((v,i)=>channels.add(new Option(pad.mapping==='standard'&&i===7?'Правый курок · RT / R2':'Кнопка '+(i+1),'b'+i)));
  const saved=savedCalibration(localStorage.getItem('pad:'+key()),channels);
  calibration=saved??(pico?{channel:'a2'}:pad.mapping==='standard'&&pad.buttons.length>7?
   {channel:'b7',zero:0,peak:1}:{channel:channels.value});
  channels.value=calibration.channel;
  status();
 }
 channels.onchange=()=>{
  calibration={channel:channels.value};
  if(channels.value[0]==='b')Object.assign(calibration,{zero:0,peak:1});
  localStorage.setItem('pad:'+key(),JSON.stringify(calibration));status();
 };
 el('padMenus').onchange=()=>{
  if(active)localStorage.setItem('menus:'+key(),String(el('padMenus').checked));
 };
 const raw=()=>readChannel(active,channels.value);
 el('padZero').onclick=()=>{
  if(!active||!Number.isFinite(raw()))return;
  calibration={channel:channels.value,zero:raw()};status();
 };
 el('padPeak').onclick=()=>{
  if(!active||calibration.zero==null){status();return}
  const peak=raw();
  if(!validRange({...calibration,peak})){note.textContent='Сигнал почти не меняется. Проверьте выбор оси или кнопки.';return}
  calibration={...calibration,peak};localStorage.setItem('pad:'+key(),JSON.stringify(calibration));status();
 };
 devices.onchange=()=>{
  const pad=navigator.getGamepads()[Number(devices.value)];
  if(pad){localStorage.padID=selected=pad.id;bind(pad)}
 };
 return (now,delta)=>{
  const pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected);
  const layouts=pads.map(layout);
  const descriptor=JSON.stringify(layouts);
  if(descriptor!==list){
   const current=bound&&pads.find((p,i)=>bound.every((v,n)=>v===layouts[i][n]));
   if(active&&!current)detach();
   list=descriptor;
   devices.replaceChildren(...pads.map(p=>{
    const twin=pads.some(q=>q.index!==p.index&&q.id===p.id);
    return new Option(twin?p.id+' · № '+(p.index+1):p.id,String(p.index));
   }));
   el('noPad').hidden=!!pads.length;devices.hidden=!pads.length;
   const pad=current||pads.find(p=>p.id===selected)||pads[0];
   if(pad)devices.value=String(pad.index);
   if(!current)bind(pad);
  }
  if(!active){menus(null,null,now,delta,null);return {gas:0,source:null}}
  active=pads.find(p=>p.index===bound[0]);
  const pico=readPico(active);
  if(scan||trial)search(now);
  const range=trial||calibration;
  const value=raw(),gas=scan?0:normalize(value,range.zero,range.peak,zone());
  el('picoStatus').hidden=!pico;
  if(pico&&el('modal').open){
   el('picoValues').textContent='Скорость '+Math.round(pico.speed*100)+'% · Тормоз '+Math.round(pico.brake*100)+'% · Чок '+Math.round(pico.trim*100)+'% · Ступень '+pico.step+' · '+pico.cartridge+' Ом · Турбо '+(pico.turbo?'вкл.':'выкл.');
  }
  if(el('modal').open){
   el('padRaw').textContent=format(value);
   if(scan)el('padGas').removeAttribute('value');
   else el('padGas').value=gas;
   el('padPct').textContent=scan?'…':Math.round(100*gas)+'%';
  }
  // The binding survives fresh Gamepad snapshots. Rebinding or calibrating
  // creates a new identity, even when both devices have the same model name.
  const source=!scan&&!trial&&Number.isFinite(value)&&validRange(calibration)?calibration:null;
  menus(!scan&&el('padMenus').checked?active:null,channels.value,now,delta,pico);
  return {gas,source,timestamp:active.timestamp};
 };
}

// An open COM port alone does not establish a throttle source.
export function throttleSource(pad,level,low,high,age){
 if(high===null)return {gas:pad,source:'pad'};
 if(age>=450||!Number.isFinite(level))return {gas:0,source:'lost'};
 return {gas:Math.max(0,Math.min(1,(level-low)/(high-low))),source:'vsc'};
}

// A missing sample must never count as a released trigger. Calibration and
// the curve display still receive live readings while drive is inhibited.
const released=gas=>gas<.04;
export function reportTime(now,from,stamp){
 return from!=null&&stamp>0&&stamp>=from&&stamp>=now-250&&stamp<=now?stamp:null;
}
export class TriggerGate{
 source=null;
 waiting=false;
 history=new ThrottleHistory();
 reset(){
  if(this.source)this.history.clear();
  this.source=null;this.waiting=false;this.opening=null;this.poll=null;this.timestamp=null;
 }
 // Keep the controller clock separate from the keyboard rise curve. A
 // Gamepad snapshot gives only the last change. Serial reads can preserve
 // several samples, including both edges of a tap between two paints.
 capture(now,source,gas,enabled,command,stamp,serial){
  const armed=this.source===source&&!this.waiting&&this.poll!=null;
  this.opening=null;
  if(!this.accept(source,gas,enabled))return false;
  const h=this.history,from=armed?this.poll:now;
  this.poll=now;
  const fresh=reportTime(now,from,stamp);
  // Never extrapolate an old, different command across a stalled frame.
  // Held triggers still work at green, even on a slow rendering machine.
  if(!fresh&&now-from>250&&(h.changes.at(-1)?.value??h.current)!==command)h.clear();
  if(armed&&serial)for(const sample of serial){
   if(sample.time<from||sample.time<now-250)continue;
   const t=Math.min(now,sample.time);
   if(this.opening==null&&sample.raw>.08&&sample.command>0)this.opening=t;
   h.record(t,sample.command);
  }
  // Old, missing and out-of-domain timestamps give no evidence of an
  // earlier edge. Treat them as observations at the current poll.
  const t=this.timestamp=fresh??now;
  if(this.opening==null&&gas>.08&&command>0)this.opening=t;
  h.record(t,command);
  // A muted clock (lobby, red lights, pause) may not consume samples.
  if(h.changes.length>256)h.at(now-250);
  return true;
 }
 accept(source,gas,enabled){
  if(!enabled||!source||!Number.isFinite(gas)){
   this.reset();return false;
  }
  if(source!==this.source){this.reset();this.waiting=true}
  this.source=source;
  if(released(gas))this.waiting=false;
  return !this.waiting;
 }
}

// A new squeeze can resume a paused session. Holding a trigger while
// changing settings, losing focus or disconnecting must not restart it.
export function triggerStart(){
 let armed=false;
 return (gas,ready)=>{
  if(!ready){armed=false;return false}
  if(released(gas))armed=true;
  if(!armed||gas<=.08)return false;
  armed=false;return true;
 };
}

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
 let list='',active,calibration={},selected=localStorage.padID;
 function detach(){
  active=null;list='';
  disconnected();
 }
 // A controller may reconnect at the same index between two animation frames.
 window.addEventListener('gamepaddisconnected',({gamepad})=>{
  if(active&&gamepad.index===active.index&&gamepad.id===active.id)detach();
 });
 const key=()=>JSON.stringify([active.id,active.axes.length,active.buttons.length]);
 function status(){
  note.textContent=calibration.peak!=null?'Газ настроен. Проверьте шкалу и отпустите газ.':
   calibration.zero!=null?'Дайте полный газ и нажмите «Максимум».':'Отпустите газ и нажмите «Ноль».';
 }
 function bind(pad){
  active=pad;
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
  calibration={channel:channels.value,zero:raw()};status();
 };
 el('padPeak').onclick=()=>{
  if(calibration.zero==null){status();return}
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
  const descriptor=JSON.stringify(pads.map(p=>[p.index,p.id,p.mapping,p.axes.length,p.buttons.length]));
  if(descriptor!==list){
   const current=pads.find(p=>p.id===active?.id&&p.index===active.index&&
    p.mapping===active.mapping&&p.axes.length===active.axes.length&&p.buttons.length===active.buttons.length);
   if(active&&!current)detach();
   list=descriptor;
   devices.replaceChildren(...pads.map(p=>new Option(p.id,String(p.index))));
   el('noPad').hidden=!!pads.length;devices.hidden=!pads.length;
   const pad=current||pads.find(p=>p.id===selected)||pads[0];
   if(pad)devices.value=String(pad.index);
   if(!current)bind(pad);
  }
  if(!active){menus(null,null,now,delta,null);return {gas:0,source:null}}
  active=pads.find(p=>p.index===active.index);
  const pico=readPico(active);
  const value=raw(),gas=normalize(value,calibration.zero,calibration.peak,zone());
  el('picoStatus').hidden=!pico;
  if(pico&&el('modal').open){
   el('picoValues').textContent='Скорость '+Math.round(pico.speed*100)+'% · Тормоз '+Math.round(pico.brake*100)+'% · Чок '+Math.round(pico.trim*100)+'% · Ступень '+pico.step+' · '+pico.cartridge+' Ом · Турбо '+(pico.turbo?'вкл.':'выкл.');
  }
  if(el('modal').open){
   el('padRaw').textContent=(value??0).toFixed(2);
   el('padGas').value=gas;el('padPct').textContent=Math.round(100*gas)+'%';
  }
  // The binding survives fresh Gamepad snapshots. Rebinding or calibrating
  // creates a new identity, even when both devices have the same model name.
  const source=Number.isFinite(value)&&validRange(calibration)?calibration:null;
  menus(el('padMenus').checked?active:null,channels.value,now,delta,pico);
  return {gas,source};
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
export class TriggerGate{
 source=null;
 waiting=false;
 reset(){
  this.source=null;this.waiting=false;
 }
 accept(source,gas,enabled){
  if(!enabled||!source||!Number.isFinite(gas)){
   this.reset();return false;
  }
  if(source!==this.source)this.waiting=true;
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

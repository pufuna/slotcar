// Both centered sticks and throttles that travel from +1 to -1 use the same calibration.
export function readChannel(pad,channel){
 const n=Number(channel.slice(1));
 return channel[0]==='a'?pad.axes[n]:pad.buttons[n]?.value;
}
export function normalize(raw,zero,peak){
 if(![raw,zero,peak].every(Number.isFinite)||Math.abs(peak-zero)<.1)return 0;
 const ratio=(raw-zero)/(peak-zero);
 return Math.max(0,Math.min(1,(ratio-.025)/.965));
}

export function joystick(disconnected){
 const el=id=>document.getElementById(id);
 const devices=el('devices'),channels=el('channels'),note=el('padNote');
 let list='',active,calibration={},wasConnected=false,selected=localStorage.padID;
 const key=()=>JSON.stringify([active.id,active.axes.length,active.buttons.length]);
 function status(){
  note.textContent=calibration.peak!=null?'Газ настроен. Проверьте шкалу и отпустите газ.':
   calibration.zero!=null?'Дайте полный газ и нажмите «Максимум».':'Отпустите газ и нажмите «Ноль».';
 }
 function bind(pad){
  active=pad;
  el('padMapping').hidden=!pad;
  if(!pad)return;
  channels.replaceChildren();
  pad.axes.forEach((v,i)=>channels.add(new Option('Ось '+(i+1),'a'+i)));
  pad.buttons.forEach((v,i)=>channels.add(new Option(pad.mapping==='standard'&&i===7?'Правый курок · RT / R2':'Кнопка '+(i+1),'b'+i)));
  const saved=localStorage.getItem('pad:'+key());
  calibration=saved?JSON.parse(saved):pad.mapping==='standard'&&pad.buttons.length>7?
   {channel:'b7',zero:0,peak:1}:{channel:channels.value};
  channels.value=calibration.channel;
  status();
 }
 channels.onchange=()=>{
  calibration={channel:channels.value};
  if(channels.value[0]==='b')Object.assign(calibration,{zero:0,peak:1});
  localStorage.setItem('pad:'+key(),JSON.stringify(calibration));status();
 };
 const raw=()=>readChannel(active,channels.value);
 el('padZero').onclick=()=>{
  calibration={channel:channels.value,zero:raw()};status();
 };
 el('padPeak').onclick=()=>{
  if(calibration.zero==null){status();return}
  const peak=raw();
  if(Math.abs(peak-calibration.zero)<.1){note.textContent='Сигнал почти не меняется. Проверьте выбор оси или кнопки.';return}
  calibration.peak=peak;localStorage.setItem('pad:'+key(),JSON.stringify(calibration));status();
 };
 devices.onchange=()=>{
  const pad=navigator.getGamepads()[Number(devices.value)];
  if(pad){localStorage.padID=selected=pad.id;bind(pad)}
 };
 return ()=>{
  const pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected);
  const descriptor=JSON.stringify(pads.map(p=>[p.index,p.id]));
  if(descriptor!==list){
   const current=pads.find(p=>p.id===active?.id&&p.index===active?.index);
   if(wasConnected&&!current)disconnected();
   list=descriptor;wasConnected=!!pads.length;
   devices.replaceChildren(...pads.map(p=>new Option(p.id,String(p.index))));
   el('noPad').hidden=!!pads.length;devices.hidden=!pads.length;
   const pad=current||pads.find(p=>p.id===selected)||pads[0];
   if(pad)devices.value=String(pad.index);
   if(!current)bind(pad);
  }
  if(!active)return 0;
  active=pads.find(p=>p.index===active.index);
  const value=raw(),gas=normalize(value,calibration.zero,calibration.peak);
  if(el('modal').open){
   el('padRaw').textContent=(value??0).toFixed(2);
   el('padGas').value=gas;el('padPct').textContent=Math.round(100*gas)+'%';
  }
  return gas;
 };
}

// An open COM port alone does not establish a throttle source.
export function throttleSource(pad,level,low,high,age){
 if(high===null)return {gas:pad,source:'pad'};
 if(age>=450||!Number.isFinite(level))return {gas:0,source:'lost'};
 return {gas:Math.max(0,Math.min(1,(level-low)/(high-low))),source:'vsc'};
}

// A new squeeze can resume a paused session. Holding a trigger while
// changing settings, losing focus or disconnecting must not restart it.
export function triggerStart(){
 let armed=false;
 return (gas,ready)=>{
  if(!ready){armed=false;return false}
  if(gas<.04)armed=true;
  if(!armed||gas<=.08)return false;
  armed=false;return true;
 };
}

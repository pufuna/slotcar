import {response} from './motion.js';
// HID reports carry the physical settings independently from the gas axis.
// Windows sometimes exposes a generic device name, so verify the marker
// and one-hot switch before enabling a custom profile.
export function readPico(pad){
 if(!pad||pad.axes.length<6||pad.buttons.length<26||!pad.buttons[25].pressed)return null;
 const steps=pad.buttons.slice(16,23).map(b=>b.pressed);
 if(steps.filter(Boolean).length!==1||!pad.axes.slice(0,6).every(Number.isFinite))return null;
 const knob=i=>Math.max(0,Math.min(1,(pad.axes[i]+1)/2));
 return {speed:knob(3),brake:knob(4),trim:knob(5),step:steps.indexOf(true),
  turbo:pad.buttons[23].pressed,cartridge:pad.buttons[24].pressed?100:25};
}
export function picoGas(raw,p){
 // Provisional curves, not electrical resistance in the motor circuit.
 const x=response(raw,p.speed);
 const curve=p.cartridge===100?x*(.58+.42*x):x;
 const bypass=p.turbo?Math.min(1,Math.max(0,(raw-.94)/.06)):0;
 return curve*(1-.18*p.trim*curve*curve*(1-bypass));
}
// Hold the stick button to orbit in the garage, add A for zoom.
export function picoPad(pad,inspect){
 const buttons=pad.buttons.slice(0,16);
 const [x,y]=pad.axes;
 const orbit=inspect&&buttons[10].pressed;
 buttons[10]={value:0};
 const zoom=orbit&&buttons[0].pressed;
 if(orbit)buttons[0]={value:0};
 if(zoom){buttons[7]={value:Math.max(0,-y)};buttons[6]={value:Math.max(0,y)}}
 return {id:pad.id,index:pad.index,buttons,axes:orbit?[0,0,zoom?0:x,zoom?0:y]:[x,y,0,0]};
}

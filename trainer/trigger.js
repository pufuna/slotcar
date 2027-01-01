import {response} from './motion.js';
import {picoGas} from './pico.js';

// Three percentages at 1/4, 1/2 and 3/4 stroke. A corrupt set must
// not silently load an inverted or wide-open throttle on launch.
export function readKnots(saved){
 try{
  const p=JSON.parse(saved);
  if(Array.isArray(p)&&p.length===3&&p.every((y,i)=>Number.isInteger(y)&&y>=0&&y<=100&&(!i||p[i-1]<=y)))return p;
 }catch{}
 return [25,50,75];
}

export function setKnot(points,i,y){
 points[i]=Math.max(points[i-1]??0,Math.min(points[i+1]??100,Math.round(y)));
}

// Map calibrated travel to the throttle command before the series choke.
// Keep the real controller's transfer function separate from software profiles.
export function triggerGas(raw,mode,sensitivity,points,pico,maximum=100){
 if(!Number.isFinite(raw))return 0;
 const x=Math.min(1,Math.max(0,raw));
 // The physical Pico already sets trim and bypass on the controller.
 if(pico)return picoGas(x,pico);
 const stop=maximum/100;
 if(mode==='custom'){
  const t=x*4,i=Math.min(3,Math.floor(t));
  const a=points[i-1]??0,b=points[i]??100;
  return Math.min(stop,(a+(b-a)*(t-i))/100);
 }
 const base=mode==='square'?x*x:mode==='root'?Math.sqrt(x):x;
 return Math.min(stop,response(base,sensitivity));
}

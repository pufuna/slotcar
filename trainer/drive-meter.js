import {driveAngle} from './exit-lens.js';

// The recording stores contact speed in m/s before converting distance
// to shaft rotation. Do not apply a second worn-radius correction here.
// Subtract the displayed tenths so that all three readings agree.
export function driveReadings(speed,wheel,loose){
 const body=Math.round(speed*10),tread=Math.round(wheel*36);
 return [body,tread,loose?null:Math.max(0,tread-body)];
}
export function driveMeter(id,angle,speed,wheel,loose){
 const meter=document.getElementById(id);
 if(angle!==driveAngle){
  if(!meter.hidden)meter.hidden=true;
  return;
 }
 const values=driveReadings(speed,wheel,loose);
 meter.hidden=false;
 for(let i=0;i<values.length;i++){
  const n=values[i],node=meter.children[i].lastElementChild;
  const text=n==null?'—':(i===2&&n>0?'+':'')+(n/10).toFixed(1).replace('.',',');
  if(node.textContent!==text)node.textContent=text;
 }
 meter.classList.toggle('slipping',values[2]>0);
}

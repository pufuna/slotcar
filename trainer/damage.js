import {displaceShell} from './shell-fit.js';

export function straighten(d){
 d.body=0;
 delete d.shift;delete d.foldL;delete d.foldR;
}
// A torn pin hole stays on the removed shell. Straightening a fold or
// reseating a pin cannot replace the missing material.
export function reinforce(d){
 delete d.tearL;delete d.tearR;
}
export function adjust(d){straighten(d);d.brush=0}

// Provisional response to a single impact. The normal component determines
// the energy lost. Front/rear split is measured in the car's local frame.
export const intact=()=>({brush:0,axle:0,body:0});
export const worst=d=>Math.max(d.brush,d.axle,d.body);
export function impact(session,normal,front,side=0){
 if(!session.car.damageEnabled||normal<=1.6)return;
 const d=session.damage;
 const energy=Math.min(.48,(normal-1.6)**2*.012);
 const point=Math.min(1,Math.max(-1,front));
 d.body=Math.min(1,d.body+energy*(1-.4*Math.abs(point)));
 displaceShell(session.car.id,d,energy,normal,point,side);
 if(session.shells){
  // Provisional shear model for registered bodies. Use the same signed
  // impulse as the folds. A glancing scrape does not elongate a hole.
  const excess=Math.max(0,normal*Math.min(1,Math.abs(side))-5);
  if(excess){
   const key=side>0?'tearL':'tearR';
   d[key]=Math.min(1,(d[key]??0)+.03*excess**2);
  }
 }
 d.brush=Math.min(1,d.brush+energy*Math.max(0,point));
 d.axle=Math.min(1,d.axle+energy*Math.max(0,-point)*(1-(session.car.kit?.brace?.protection??0)));
}
export const parts={brush:'Щётки',axle:'Задняя ось',body:'Кузов'};
export function assessment(d){
 return Object.entries(parts).map(([k,name])=>name+' '+Math.round(d[k]*100)+'%').join('　');
}

// Pin play affects grip even after straightening the shell. Its loss
// rises with road speed, while a bent axle affects even slow corners.
export function damageGrip({damage:d,shells},speed){
 const loose=shells?Math.min(1,d.body+.3*((d.tearL??0)+(d.tearR??0))):d.body;
 return 1-.14*d.axle-.12*loose*Math.min(1,speed*speed/144);
}

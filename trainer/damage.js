import {displaceShell} from './shell-fit.js';

export function straighten(d){
 d.body=0;
 delete d.shift;delete d.foldL;delete d.foldR;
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
 d.brush=Math.min(1,d.brush+energy*Math.max(0,point));
 d.axle=Math.min(1,d.axle+energy*Math.max(0,-point)*(1-(session.car.kit?.brace?.protection??0)));
}
export const parts={brush:'Щётки',axle:'Задняя ось',body:'Кузов'};
export function assessment(d){
 return Object.entries(parts).map(([k,name])=>name+' '+Math.round(d[k]*100)+'%').join('　');
}

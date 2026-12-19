import * as T from 'three';
import {stamping} from './frame.js';

// Open strap motor. Z runs from the brush end towards the pinion.
// The live brush boxes sit above and below the commutator on insulating
// spacers, with the springs and lead tabs on opposite sides of the shaft.
export function openBell({id,shaft,half,coverR,driveR,steel,brass,ink,copper,metal,rod,part,motor,mbox}){
 const tau=2*Math.PI,compact=id!=='es24'&&id!=='g7';
 const circle=(r,x=0,y=0)=>Array.from({length:28},(_,i)=>[x+r*Math.cos(i*tau/28),y+r*Math.sin(i*tau/28)]);
 const ring=(r,t,z,m)=>motor(m,new T.TorusGeometry(r,t,8,32),0,0,z);
 const cheek=metal(0x80776e,.58,.29);
 const gold=metal(0xe4aa51,.59,.22);
 const tabX=compact?5.35:5.86;
 const outline=[[-6.3,-3.6],[-4.7,-5.24],[-2.8,-5.24],[-1.85,-4.18],[1.85,-4.18],[2.8,-5.24],
  [4.7,-5.24],[6.3,-3.6],[6.3,3.6],[4.7,5.24],[2.8,5.24],[1.85,4.18],[-1.85,4.18],[-2.8,5.24],[-4.7,5.24],[-6.3,3.6]];
 // The drive end is a pressed bearing carrier. The opposite end is a
 // narrow plate behind the exposed copper commutator.
 const driveHole=Math.max(3.13,driveR+.055),coverHole=Math.max(2.62,coverR+.055);
 const front=stamping(outline,[circle(driveHole)],.63,.045).rotateX(-Math.PI/2);
 part(shaft,'drive-plate',front,steel).position.z=half+.31;
 const bell=stamping(outline,[circle(coverHole)],.91,.042).rotateX(-Math.PI/2);
 part(shaft,'brush-plate',bell,cheek).position.z=-half-3.1;
 ring(driveHole+.18,.17,half+.39,brass);ring(coverHole+.16,.14,-half-4.1,steel);
 const terminal=s=>new T.Vector3(s*tabX,3.62,-half-3.82);
 for(const s of [-1,1]){
  const z=-half-1.6;
  // Four narrow bent fingers, fastened to the removable endbell.
  for(const a of [-1,1]){
   mbox(steel,5.48*a,3.72*s,-half-1.4,1.97,.45,3.7);
   motor(steel,rod(.83,1.08),a*4.49,s*3.02,-half-3.83);
   motor(ink,new T.BoxGeometry(1.06,.17,.12).rotateZ(.6*s),4.49*a,3.02*s,-half-4.35);
  }
  mbox(gold,tabX*s,1.71,-half-3.86,1.8,4.7,.45);
  mbox(copper,(tabX+2.6)*s/2,3.34,-half-3.9,tabX-2.5,.9,.42);
  if(s<0)mbox(copper,s*tabX,-1.51,-half-3.94,1.8,3.1,.42);
 }
 return terminal;
}

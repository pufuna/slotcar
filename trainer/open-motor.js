import * as T from 'three';
import {stamping} from './frame.js';

// Open strap motor. Z runs from the brush end towards the pinion.
// The live brush boxes sit above and below the commutator on insulating
// spacers, with the springs and lead tabs on opposite sides of the shaft.
export function openBell({id,shaft,half,steel,brass,ink,copper,metal,rod,part,motor,mbox}){
 const tau=2*Math.PI,compact=id!=='es24';
 const circle=(r,x=0,y=0)=>Array.from({length:28},(_,i)=>[x+r*Math.cos(i*tau/28),y+r*Math.sin(i*tau/28)]);
 const ring=(r,t,z,m)=>motor(m,new T.TorusGeometry(r,t,8,32),0,0,z);
 const cheek=metal(0x80776e,.58,.29);
 const gold=metal(0xe4aa51,.59,.22);
 const spring=metal(0x76604a,.56,.27);
 const tabX=compact?5.35:5.86;
 const outline=[[-6.3,-3.6],[-4.7,-5.24],[-2.8,-5.24],[-1.85,-4.18],[1.85,-4.18],[2.8,-5.24],
  [4.7,-5.24],[6.3,-3.6],[6.3,3.6],[4.7,5.24],[2.8,5.24],[1.85,4.18],[-1.85,4.18],[-2.8,5.24],[-4.7,5.24],[-6.3,3.6]];
 // The drive end is a pressed bearing carrier. The opposite end is a
 // narrow plate behind the exposed copper commutator.
 const front=stamping(outline,[circle(3.13)],.63,.045).rotateX(-Math.PI/2);
 part(shaft,'drive-plate',front,steel).position.z=half+.31;
 const bell=stamping(outline,[circle(2.62)],.91,.042).rotateX(-Math.PI/2);
 part(shaft,'brush-plate',bell,cheek).position.z=-half-3.1;
 ring(3.17,.23,half+.39,brass);ring(2.45,.17,-half-4.1,steel);
 const terminal=s=>new T.Vector3(s*tabX,3.62,-half-3.82);
 for(const s of [-1,1]){
  const z=-half-1.6;
  // Four narrow bent fingers, fastened to the removable endbell.
  for(const a of [-1,1]){
   mbox(steel,5.48*a,3.72*s,-half-1.4,1.97,.45,3.7);
   motor(steel,rod(.83,1.08),a*4.49,s*3.02,-half-3.83);
   motor(ink,new T.BoxGeometry(1.06,.17,.12).rotateZ(.6*s),4.49*a,3.02*s,-half-4.35);
  }
  mbox(ink,0,s*3.82,z,2.4,2.84,2.24);
  // Folded, open-topped brass brush holder and its two flanges.
  for(const a of [-1,1]){
   mbox(gold,1.47*a,s*4.15,z,.31,3.37,2.74);
   mbox(gold,2.47*a,s*3.1,z,1.97,.41,2.7);
  }
  mbox(gold,0,s*4.17,z+1.31,3.21,3.26,.27);
  mbox(gold,0,s*4.17,z-1.31,3.21,3.26,.27);
  const postX=-4.5*s,postY=2.79*s;
  const cup=metal(s>0?0xa02220:0x233d71,.54,.27);
  motor(cup,rod(1.28,3.22),postX,postY,z+.05);
  motor(cup,rod(1.55,.29),postX,postY,z+1.64);
  motor(steel,rod(.76,.44),postX,postY,z+1.95);
  const turns=compact?3:5;
  const wire=Array.from({length:turns*14+1},(_,i)=>{
   const a=tau*i/14;
   return new T.Vector3(postX+1.46*Math.cos(a),postY+s*1.46*Math.sin(a),z-1.01+2.06*i/(turns*14));
  });
  wire.push(new T.Vector3(-2.87*s,4.9*s,z+.63),new T.Vector3(-1.3*s,5.54*s,z+.08),new T.Vector3(.6*s,5.26*s,z));
  const coil=new T.TubeGeometry(new T.CatmullRomCurve3(wire),wire.length,.135,6);
  part(shaft,'brush-spring',coil,spring).userData.turns=turns;
  mbox(gold,tabX*s,1.71,-half-3.86,1.8,4.7,.45);
  mbox(copper,(tabX+2.6)*s/2,3.34,-half-3.9,tabX-2.5,.9,.42);
  if(s<0)mbox(copper,s*tabX,-1.51,-half-3.94,1.8,3.1,.42);
 }
 return terminal;
}

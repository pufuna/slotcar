import * as T from 'three';
import {stamping} from './frame.js';

// Open strap motor. Z runs from the brush end towards the pinion.
// The live brush boxes sit above and below the commutator on insulating
// spacers, with the springs and lead tabs on opposite sides of the shaft.
export function openBell({id,shaft,half,coverR,driveR,wing,cover,steel,brass,ink,copper,metal,rod,part,motor,mbox}){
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
 // The G7 web narrows to the bearing seat between two open windows.
 // Allow for the inward bevel and chord error of the 28-sided holes.
 const driveHole=Math.max(3.13,driveR+.055),coverHole=Math.max(2.62,coverR+(wing?.095:.055));
 const web=[[0,-5.24],[4.92,-5.24],[6.36,-4.04],[6.36,-3.18],[4.28,-3.18],[3.01,-2.36],
  [3.58,-1.34],[3.85,0],[3.58,1.34],[3.01,2.36],[4.28,3.18],[6.36,3.18],[6.36,4.04],[4.92,5.24]];
 const edges=wing?[...web,...web.map(([x,y])=>[-x,-y])]:outline;
 const ports=[circle(driveHole)];
 if(wing)for(const y of [-4.26,4.26])ports.push(circle(.49,0,y));
 const front=stamping(edges,ports,.63,.045).rotateX(-Math.PI/2);
 const plate=part(shaft,'drive-plate',front,wing?brass:steel);
 plate.position.z=half+.31;
 // Approximate the asymmetric shoulder of the M287-TA cover from
 // Koford's bare endbell photo. The hardware pattern is drilled to fit.
 const tower=wing==='M735';
 const back=tower?[[-6.3,-4.75],[6.3,-4.75],[6.3,1.4],[5.69,1.4],[5.69,4.22],
  [5.21,4.75],[-5.93,4.75],[-6.3,4.38]]:outline;
 const bell=stamping(back,[circle(coverHole)],.91,.042).rotateX(-Math.PI/2);
 const cap=part(shaft,'brush-plate',bell,tower?gold:cheek);
 cap.position.z=-half-3.1;
 ring(driveHole+.18,.17,half+.39,brass);ring(coverHole+.16,.14,-half-4.1,tower?gold:steel);
 if(tower){
  // The thrust datum does not move. Stop short of the exposed race
  // and leave room for the flange on the 2 mm shaft variant.
  const length=cover.width-(cover.flange?.32:.12)-.78;
  if(length>.1){
   const boss=stamping(circle(coverR+.38),[circle(coverR+.09)],length,.025).rotateX(-Math.PI/2);
   const sleeve=part(shaft,'cover-tower',boss,gold);
   sleeve.position.z=-half-3.49-.78;
   ring(coverR+.24,.077,sleeve.position.z-length,gold);
  }
  cap.userData.reference='M287-TA';
 }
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

import * as T from 'three';
import {stamping} from './frame.js';
import {wingSeat,wingFoot} from './wing-spec.js';
import {eCom} from './esc-view.js';
import {bracketFace,productionMount} from './production-mount.js';
import {bldc,bellSpec} from './equipment.js';
const tau=2*Math.PI;
const wire=(points,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(points),28,r,7,false);
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);

// Nine electrical turns around one 0.8 × 5 mm tooth. The thicker
// wire returns on a second layer. With AWG 31 each turn has a parallel
// neighbour radially above it on the tooth, not another series turn.
function specifiedLoops(spec,mm){
 const {wire,turns,strands}=spec;
 const loops=[],r=wire/2,n=6,sides=8,segments=4*(n+1);
 for(let i=0;i<turns;i++)for(let strand=0;strand<strands;strand++){
  const wrap=spec.nine&&spec.gauge===28&&i>=7;
  // 4T × 2 on the ZHUK uses adjacent strands in each of four turns.
  // The wider 9T production coils use two layers instead.
  const layer=spec.custom?0:wrap?1:strand;
  const at=spec.custom?2.43+(i*strands+strand)*(wire+.016):
   (strands===2?2.67:2.36)+(wrap?13-i:i)*(wire+.016);
  const g=new T.TorusGeometry(1,1,sides,segments);
  const {position,normal}=g.attributes;
  for(let k=0;k<position.count;k++){
   const j=k%(segments+1)%segments,corner=Math.floor(j/(n+1));
   const a=(corner+(j%(n+1))/n)*Math.PI/2,b=tau*Math.floor(k/(segments+1))/sides;
   const d=.016+r+layer*(wire+.016)+r*Math.cos(b);
   const y=(corner===0||corner===3?.4:-.4)+d*Math.cos(a);
   const z=(corner<2?.5:-.5)*spec.depth+d*Math.sin(a);
   position.setXYZ(k,(at+r*Math.sin(b))*mm,y*mm,z*mm);
   normal.setXYZ(k,Math.sin(b),Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a));
  }
  loops.push(g);
 }
 return loops;
}

// ZHUK & BSR 1105. Three radiused arms on the dark end of a ground
// steel bell. The contour and recesses are estimates from the shop views.
function endWeb(mm,r){
 const path=new T.Shape(),tip=r/mm-.28;
 path.moveTo(1.58,-1.38);
 path.quadraticCurveTo(2.57,-.76,3.41,-.92);
 path.lineTo(tip-.43,-1.14);
 path.quadraticCurveTo(tip,-1.18,tip,-.78);
 path.lineTo(tip,.78);
 path.quadraticCurveTo(tip,1.18,tip-.43,1.14);
 path.lineTo(3.41,.92);
 path.quadraticCurveTo(2.57,.76,1.58,1.38);
 path.closePath();
 const slot=new T.Path();
 slot.absarc(3.89,0,.36,Math.PI/2,Math.PI*1.5);
 slot.absarc(tip-.64,0,.36,-Math.PI/2,Math.PI/2);
 slot.closePath();
 path.holes.push(slot);
 return new T.ExtrudeGeometry(path,{depth:.62,bevelThickness:.048,bevelSize:.047,bevelSegments:2,curveSegments:6})
  .translate(0,0,-.31).scale(mm,mm,mm);
}

// Shaft-local Z points to the pinion. Only the bell and its magnets spin.
// The motor bracket, nine stator teeth, phase leads and ESC stay on the pan.
export function outrunner({id,setup,rearX,shaft,armature,pinionZ,faceWidth,seat,frame,rod,part,combine,metal,steel,titanium,copper,ink,add,collar}){
 const f=id==='f132',spec=bellSpec(setup.unit,setup.wire9);
 const c95=setup.frame==='c95';
 const [,title,kv,poles]=bldc[id].find(r=>r[0]===setup.unit);
 // The motor seat compensates for non-uniform chassis scaling. All
 // dimensioned parts use the same local-to-mm conversion as its shaft.
 const mm=.001/seat.parent.parent.scale.y,r=spec.bell*mm/2,depth=spec.depth*mm;
 const rear=-depth*.5-1.25*mm,front=depth*.5+1.1*mm;
 const black=metal(0x171b23,.56,.27),enamel=metal(0xbb4717,.41,.26);
 const finish=metal(spec.parma?0xb63016:spec.custom?0x17181c:0x313641,.57,.28);
 const mesh=(parent,key,material,geos)=>part(parent,key,combine(geos),material);
 const rotor=[],magnets=[],stator=[],wind=[];
 const ring=(radius,z,t)=>new T.TorusGeometry(radius,t,7,48).translate(0,0,z);
 const spin=(g,rad,z,a)=>g.translate(rad,0,z).rotateZ(a);
 const tip=pinionZ+faceWidth/2+.045;
 const stepped=spec.bore!==spec.shaft;
 const start=rear-(stepped?1.25*mm:.76),end=start+spec.length*mm;
 const shoulder=pinionZ-faceWidth/2-.04*mm;
 const lathe=(points,n=48,a=0,arc=tau)=>new T.LatheGeometry(
  points.map(([radius,z])=>new T.Vector2(radius,z)),n,a,arc).rotateX(Math.PI/2);
 const bore=spec.bore*mm/2,seatR=spec.shaft*mm/2;
 const e=.048*mm;
 // Additional edge loops preserve a flat ground face at either end.
 const spindle=lathe([[0,start],[bore-e,start],[bore,start+e],[bore,start+2*e],
  ...(stepped?[[bore,shoulder-2*e],[bore,shoulder-e],[bore-e,shoulder],
   [seatR,shoulder],[seatR,shoulder+e]]:[]),
  [seatR,tip-2*e],[seatR,tip-e],[seatR-e,tip],[0,tip]]);
 part(shaft,'motor-spindle',spindle,steel).userData={bore:spec.bore,seat:spec.shaft,shoulder};
 if(stepped){
  // Standard 2 x 3 mm spacers and a thin shim. Leave running clearance
  // at the shoulder, never widen the 1.5 mm pinion seat.
  const stack=[],widths=[];
  let z=end;
  for(const length of [3,2.5,1.5]){
   while(z+length*mm<=shoulder){
    stack.push(collar(1.5*mm,bore+.008*mm,length*mm).translate(0,0,z+length*mm/2));
    widths.push(length);z+=length*mm;
   }
  }
  const shim=shoulder-z-.025*mm;
  if(shim>.08*mm)stack.push(collar(1.48*mm,bore+.008*mm,shim,.012*mm).translate(0,0,z+shim/2));
  if(stack.length)mesh(shaft,'shaft-spacer',steel,stack).userData.widths=widths;
 }
 // The printing is part of the bell surface, so it rotates with the pinion.
 const barrel=spec.custom?metal(0xb1b5b7,.63,.36):metal(0xffffff,.34,.36);
 if(!spec.custom){
  const paint=document.createElement('canvas');paint.width=1024;paint.height=192;
  const ctx=paint.getContext('2d');
  ctx.fillStyle='#21232a';ctx.fillRect(0,0,1024,192);
  ctx.fillStyle='#e4ddc9';ctx.font='bold 54px sans-serif';ctx.textAlign='center';
  const mark=spec.parma?({p12:'0805',p9:'1105',p20:'1106'})[setup.unit]+' · '+kv+' KV':
   setup.unit==='ru9'?'9T · 12P':kv+' KV · '+poles+'P';
  for(const x of [256,768])ctx.fillText(mark,x,113,459);
  const surface=new T.CanvasTexture(paint);surface.colorSpace=T.SRGBColorSpace;
  barrel.map=surface;
 }
 const sleeve=(radius,z,length,n=64,start=0,arc=tau)=>new T.CylinderGeometry(radius,radius,length,n,1,true,start,arc)
   .rotateX(Math.PI/2).translate(0,0,z);
 part(armature,'rotor-bell',sleeve(r,(front+rear)/2,front-rear),barrel);
 // The inside of the cup seats the backs of the magnets. Keep the
 // printed outer wall separate so the lettering never appears inside.
 const inside=r-.52*mm;
 rotor.push(lathe([[r,front],[inside,front],[inside,rear],[r,rear]],64),
  ring(r-.16*mm,front,.16*mm),ring(r-.18*mm,rear,.18*mm),
  collar(2.4*mm,bore+.01*mm,1.04*mm).translate(0,0,rear));
 const webs=spec.custom?3:spec.parma?4:5;
 const web=spec.custom?endWeb(mm,r):box(r-2*mm,1.27*mm,.53*mm).translate(r/2+.9*mm,0,0);
 for(let j=0;j<webs;j++)rotor.push(spin(web.clone(),0,rear,tau*j/webs));
 mesh(armature,'bell-trim',finish,rotor).userData.webs=webs;
 for(let j=0;j<poles;j++){
  const a=tau*j/poles;
  const ro=r-.52*mm,ri=Math.max(r-1.12*mm,spec.stator*mm/2+.17*mm),h=spec.magnetLength*mm/2;
  const lip=.028*mm,edge=a+tau/poles-.04;
  const segment=new T.Shape();
  segment.absarc(0,0,ro-lip,a,edge,false);
  segment.absarc(0,0,ri+lip,edge,a,true);
  segment.closePath();
  magnets.push(new T.ExtrudeGeometry(segment,{depth:2*(h-lip),curveSegments:10,
   bevelSize:lip,bevelThickness:lip,bevelSegments:1}).translate(0,0,lip-h));
 }
 mesh(armature,'bell-magnets',titanium,magnets).userData.poles=poles;
 const factor=spec.stator/11*mm,core=2.15*factor;
 stator.push(collar(core,bore+.05,depth));
 // Curved pole shoe with solid ends, not a single floating outer skin.
 const outline=new T.Shape();
 outline.moveTo(2.06,-.4);outline.lineTo(4.91,-.4);outline.lineTo(5.13,-1.12);
 outline.absarc(0,0,5.5,-.224,.224,false);
 outline.lineTo(5.13,1.12);outline.lineTo(4.91,.4);outline.lineTo(2.06,.4);outline.closePath();
 const tooth=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:6})
  .scale(factor,factor,1).translate(0,0,-depth/2);
 // Parallel strands follow the same tooth. They do not add electrical turns.
 const layers=spec.nine||spec.custom?specifiedLoops(spec,mm):null;
 const turns=spec.turns,runs=turns*spec.strands,pitch=(4.78-2.36)*factor/(runs-1);
 const radius=spec.wire?spec.wire/2*mm:pitch*.42;
 const loop=new T.TorusGeometry(1,radius,6,16).rotateY(Math.PI/2);
 const p=loop.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=tau*(i%17)/16,y=Math.sin(a),z=-Math.cos(a);
  p.setXYZ(i,p.getX(i),p.getY(i)-y+(.43*factor+radius)*Math.tanh(y*3),
   p.getZ(i)-z+(depth/2+radius)*Math.tanh(z*4));
 }
 loop.computeVertexNormals();
 for(let j=0;j<spec.teeth;j++){
  const a=tau*j/spec.teeth;
  stator.push(tooth.clone().rotateZ(a));
  if(layers)for(const turn of layers)wind.push(turn.clone().rotateZ(a));
  else for(let n=0;n<runs;n++)wind.push(spin(loop.clone(),2.36*factor+n*pitch,0,a));
 }
 mesh(shaft,'stator',titanium,stator).userData.teeth=spec.teeth;
 mesh(shaft,'stator-windings',enamel,wind).userData={turns,strands:spec.strands,gauge:spec.gauge};
 armature.userData.motor=title;
 const mount=c95?bracketFace:front+1.9;
 if(c95){
  productionMount({shaft,part,combine,rod,steel,titanium,ink,seat,rearX});
  const flange=new T.Shape();
  flange.absarc(0,0,6.53,0,tau);
  for(const [x,y,r] of [[0,0,2.77],[-3.64,-3.58,1.02],[3.64,3.58,1.02],[3.64,-3.58,1.02],[-3.64,3.58,1.02]]){
   const hole=new T.Path();hole.absarc(x,y,r,0,tau);flange.holes.push(hole);
  }
  const cap=new T.ExtrudeGeometry(flange,{depth:1.55,bevelThickness:.05,bevelSize:.02,bevelSegments:1});
  mesh(shaft,'stator-hub',finish,[cap.translate(0,0,mount-1.99),
   collar(2.77,2.51,4.03).translate(0,0,mount-.8)]);
 }else{
  // Leave the shaft and front bearing free through the fork.
  const centres=3*mm+1.06;
  const sole=id==='g7'?wingSeat(setup.frame)-seat.position.y:-7.43;
  const foot=sole+.62;
  const tab=id==='g7'?stamping(wingFoot(seat,shaft.rotation.y,12,mount-.9),[],.62,0).translate(0,sole,0):
   box(12,.62,5.6).translate(0,sole+.31,mount+1.9);
  mesh(shaft,'outrunner-bracket',steel,[box(2*(centres+.96),-5.35-foot,.87).translate(0,(foot-5.35)/2,mount),
   ...[-1,1].map(side=>box(1.92,6.6,.87).translate(side*centres,-2.05,mount)),
   tab]);
  for(const sign of [-1,1])part(shaft,'stator-screw',rod(.77,1.2).translate(sign*centres,0,mount+.44),ink);
  mesh(shaft,'stator-hub',finish,[collar(4.85,2.52*mm,1.1).translate(0,0,mount-1),
   collar(3*mm,2.51*mm,mount-front+2.42).translate(0,0,mount-.7)]);
 }
 for(const z of stepped?[rear+1*mm,end-.75*mm]:[rear-.4,mount+.78]){
  const races=[collar(spec.bearing/2*mm,2.18*mm,1.5*mm),collar(bore+.37*mm,bore,1.5*mm)];
  mesh(shaft,'motor-bearing',steel,races.map(g=>g.translate(0,0,z))).userData.bore=spec.bore;
  part(shaft,'bearing-shield',collar(2.18*mm,bore+.37*mm,1.29*mm).translate(0,0,z),ink);
 }
 if(setup.board&&setup.board!=='club'){
  const pcb=eCom({id,setup,frame,part,combine,metal});
  for(let j=-1;j<=1;j++){
   const start=new T.Vector3(3.21*j,3.98,mount+.13).applyEuler(shaft.rotation).multiply(seat.scale).add(seat.position);
   const end=pcb.phase(j);
   const exit=start.clone().add(new T.Vector3(2,1.65,0));
   const arc=new T.Vector3((start.x+end.x)/2,Math.max(start.y,end.y)+2,j*4.52);
   add(ink,wire([start,exit,arc,end.clone().add(new T.Vector3(-2,1.1,0)),end],.49),0,0,0);
   add(steel,new T.SphereGeometry(.83,10,8),end.x,end.y,end.z);
  }
  return pcb.power;
 }
 const x=f?9:5,h=3.56;
 const board=new T.Group();board.name='esc';frame.add(board);board.position.set(x,h,0);
 part(board,'pcb',box(16,.73,10.6),metal(0x0b4139,.15,.45));
 const pads=[],chips=[],traces=[],gold=metal(0xebaf54,.52);
 for(const side of [-1,1]){
  pads.push(box(2.7,.35,2.85).translate(6.41,.49,side*3.1));
  for(let j=0;j<3;j++){
   chips.push(box(2.52,.98,2.42).translate(-3.43+3.1*j,.84,side*3.08));
   for(let p=0;p<3;p++)for(const row of [-1,1])
    pads.push(box(.28,.26,.54).translate(-4.15+3.1*j+.68*p,.49,side*3.08+row*1.35));
  }
 }
 for(let j=-1;j<=1;j++){
  pads.push(box(2.29,.35,2.4).translate(-6.48,.5,j*3.36));
  traces.push(box(10,.064,.21).translate(.2,.37,1.24*j));
  const start=new T.Vector3(3.21*j,3.98,mount+.13).applyEuler(shaft.rotation).multiply(seat.scale).add(seat.position);
  const end=new T.Vector3(x-6.48,h+1.03,j*3.36);
  const points=[start,start.clone().add(new T.Vector3(2,1.65,0)),new T.Vector3(-11,7.36,j*2.35),end];
  add(ink,wire(points,.57),0,0,0);
  add(steel,new T.SphereGeometry(.97,9,7),end.x,end.y-.37,end.z);
 }
 mesh(board,'solder-pads',gold,pads);mesh(board,'mosfets',black,chips);mesh(board,'traces',copper,traces);
 return sign=>new T.Vector3(x+6.41,h+.91,sign*3.1);
}

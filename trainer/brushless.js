import * as T from 'three';
import {bldc} from './equipment.js';
const tau=2*Math.PI;
const wire=(points,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(points),28,r,7,false);
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);

// Shaft-local Z points to the pinion. Only the bell and its magnets spin.
// The motor bracket, nine stator teeth, phase leads and ESC stay on the pan.
export function outrunner({id,setup,shaft,armature,pinionZ,faceWidth,seat,frame,rod,part,combine,metal,steel,titanium,copper,ink,add}){
 const small=setup.unit==='f32',f=id==='f132';
 const [,title,,poles]=bldc[id].find(r=>r[0]===setup.unit);
 const r=(small?6.55:7)/seat.parent.parent.scale.y*.001;
 const depth=(small?3:5)/seat.parent.parent.scale.y*.001;
 const rear=-depth*.5-1.15,front=depth*.5+1;
 const black=metal(0x171b23,.56,.27),enamel=metal(0xbb4717,.41,.26),gold=metal(0xebaf54,.52);
 const mesh=(parent,key,material,geos)=>part(parent,key,combine(geos),material);
 const rotor=[],magnets=[],stator=[],wind=[];
 const ring=(radius,z,t)=>new T.TorusGeometry(radius,t,7,48).translate(0,0,z);
 const spin=(g,rad,z,a)=>g.translate(rad,0,z).rotateZ(a);
 const tip=pinionZ+faceWidth/2+.045;
 part(shaft,'motor-spindle',rod(.81,tip-rear+.76).translate(0,0,(tip+rear-.76)/2),steel);
 // Open-ended sleeve and five webs with vent windows.
 rotor.push(new T.CylinderGeometry(r,r,front-rear,52,1,true).rotateX(Math.PI/2).translate(0,0,(front+rear)/2),
  ring(r-.18,front,.18),ring(r-.2,rear,.2),rod(2.4,1.04).translate(0,0,rear));
 for(let j=0;j<5;j++)rotor.push(spin(box(r-2,1.27,.53),r/2+.9,rear,tau*j/5));
 for(let j=0;j<poles;j++){
  const a=tau*j/poles;
  magnets.push(new T.CylinderGeometry(r-.52,r-.52,depth,12,1,true,a,tau/poles-.04).rotateX(Math.PI/2));
 }
 mesh(armature,'rotor-bell',black,rotor);
 mesh(armature,'bell-magnets',titanium,magnets).userData.poles=poles;
 mesh(armature,'bell-trim',gold,[ring(r,rear+.44,.119),ring(r,front-.43,.119),rod(1.47,.35).translate(0,0,rear-.53)]);
 // Fine index marks on the rim make rotation visible from above.
 mesh(armature,'rotor-index',steel,[0,.15,.3].map(a=>spin(box(.1,.32,depth*.77),r,0,a)));
 stator.push(rod(2.7,depth+.2));
 for(let j=0;j<9;j++){
  const a=tau*j/9;
  stator.push(spin(box(r-3.5,.87,depth),r/2+.53,0,a),spin(box(.55,2.1,depth),r-1.15,0,a));
  for(let n=0;n<6;n++)wind.push(spin(new T.TorusGeometry(1,.15,6,16).scale(1,1,depth/2+.51)
   .rotateY(Math.PI/2).scale(1,1,depth/2+.47),2.79+n*(r-4.42)/5,0,a));
 }
 mesh(shaft,'stator',titanium,stator).userData.teeth=9;
 mesh(shaft,'stator-windings',enamel,wind);
 armature.userData.motor=title;
 const mount=front+1.9;
 mesh(shaft,'outrunner-bracket',steel,[rod(4.85,1.1).translate(0,0,mount),
  box(11.6,8.5,.87).translate(0,-3.14,mount),box(12,.62,5.6).translate(0,-7.12,mount+1.9),
  rod(2.35,mount-front+2.42).translate(0,0,mount-.7)]);
 for(const sign of [-1,1])part(shaft,'stator-screw',rod(.77,1.2).translate(sign*3.47,0,mount+.44),ink);
 const x=f?9:5,h=3.56;
 const board=new T.Group();board.name='esc';frame.add(board);board.position.set(x,h,0);
 part(board,'pcb',box(16,.73,10.6),metal(0x0b4139,.15,.45));
 const pads=[],chips=[],traces=[];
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

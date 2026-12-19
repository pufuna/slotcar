import * as T from 'three';
import {bldc,bellSpec} from './equipment.js';
const tau=2*Math.PI;
const wire=(points,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(points),28,r,7,false);
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);

// Shaft-local Z points to the pinion. Only the bell and its magnets spin.
// The motor bracket, nine stator teeth, phase leads and ESC stay on the pan.
export function outrunner({id,setup,shaft,armature,pinionZ,faceWidth,seat,frame,rod,part,combine,metal,steel,titanium,copper,ink,add}){
 const f=id==='f132',spec=bellSpec(setup.unit);
 const [,title,kv,poles]=bldc[id].find(r=>r[0]===setup.unit);
 // The motor seat compensates for non-uniform chassis scaling. All
 // dimensioned parts use the same local-to-mm conversion as its shaft.
 const mm=.001/seat.parent.parent.scale.y,r=spec.bell*mm/2,depth=spec.depth*mm;
 const rear=-depth*.5-1.25*mm,front=depth*.5+1.1*mm;
 const black=metal(0x171b23,.56,.27),enamel=metal(0xbb4717,.41,.26);
 const finish=metal(spec.parma?0xb63016:0x313641,.57,.28);
 const mesh=(parent,key,material,geos)=>part(parent,key,combine(geos),material);
 const rotor=[],magnets=[],stator=[],wind=[];
 const ring=(radius,z,t)=>new T.TorusGeometry(radius,t,7,48).translate(0,0,z);
 const spin=(g,rad,z,a)=>g.translate(rad,0,z).rotateZ(a);
 const tip=pinionZ+faceWidth/2+.045;
 part(shaft,'motor-spindle',rod(spec.shaft*mm/2,tip-rear+.76).translate(0,0,(tip+rear-.76)/2),steel);
 // The printing is part of the bell surface, so it rotates with the pinion.
 const paint=document.createElement('canvas');paint.width=1024;paint.height=192;
 const ctx=paint.getContext('2d');
 ctx.fillStyle='#21232a';ctx.fillRect(0,0,1024,192);
 ctx.fillStyle='#e4ddc9';ctx.font='bold 54px sans-serif';ctx.textAlign='center';
 const mark=spec.parma?({p12:'0805',p9:'1105',p20:'1106'})[setup.unit]+' · '+kv+' KV':
  setup.unit==='ru9'?'9T · 12P':kv+' KV · '+poles+'P';
 for(const x of [256,768])ctx.fillText(mark,x,113,459);
 const surface=new T.CanvasTexture(paint);surface.colorSpace=T.SRGBColorSpace;
 const barrel=metal(0xffffff,.34,.36);barrel.map=surface;
 const sleeve=(radius,z,length,n=64,start=0,arc=tau)=>new T.CylinderGeometry(radius,radius,length,n,1,true,start,arc)
   .rotateX(Math.PI/2).translate(0,0,z);
 part(armature,'rotor-bell',sleeve(r,(front+rear)/2,front-rear),barrel);
 rotor.push(ring(r-.18,front,.18),ring(r-.2,rear,.2),rod(2.4,1.04).translate(0,0,rear));
 const webs=spec.parma?4:5;
 for(let j=0;j<webs;j++)rotor.push(spin(box(r-2,1.27,.53),r/2+.9,rear,tau*j/webs));
 mesh(armature,'bell-trim',finish,rotor);
 for(let j=0;j<poles;j++){
  const a=tau*j/poles;
  magnets.push(sleeve(r-.52*mm,0,depth,12,a,tau/poles-.04));
 }
 mesh(armature,'bell-magnets',titanium,magnets).userData.poles=poles;
 const factor=spec.stator/11*mm,core=2.15*factor;
 stator.push(rod(core,depth));
 // A 0.29 mm wire on the nine-turn option, with each turn following
 // the corners of the lamination stack. Keep the cross-section round.
 const turns=spec.turns,pitch=(4.78-2.36)*factor/(turns-1);
 const radius=turns===9?.145*mm:pitch*.42;
 const loop=new T.TorusGeometry(1,radius,6,16).rotateY(Math.PI/2);
 const p=loop.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=tau*(i%17)/16,y=Math.sin(a),z=-Math.cos(a);
  p.setXYZ(i,p.getX(i),p.getY(i)-y+(.43*factor+radius)*Math.tanh(y*3),
   p.getZ(i)-z+(depth/2+radius)*Math.tanh(z*4));
 }
 loop.computeVertexNormals();
 for(let j=0;j<9;j++){
  const a=tau*j/9;
  stator.push(spin(box(3*factor,.8*factor,depth),3.55*factor,0,a),
   spin(sleeve(5.5*factor,0,depth,6,Math.PI/2-.224,.448),0,0,a),
   spin(box(.35*factor,2*factor,depth),5.18*factor,0,a));
  for(let n=0;n<turns;n++)wind.push(spin(loop.clone(),2.36*factor+n*pitch,0,a));
 }
 mesh(shaft,'stator',titanium,stator).userData.teeth=9;
 mesh(shaft,'stator-windings',enamel,wind).userData.turns=turns;
 armature.userData.motor=title;
 const mount=front+1.9;
 mesh(shaft,'outrunner-bracket',steel,[box(11.6,8.5,.87).translate(0,-3.14,mount),
  box(12,.62,5.6).translate(0,-7.12,mount+1.9)]);
 mesh(shaft,'stator-hub',finish,[rod(4.85,1.1).translate(0,0,mount),rod(2.35,mount-front+2.42).translate(0,0,mount-.7)]);
 for(const z of [rear-.4,mount+.78]){
  const bearing=part(shaft,'motor-bearing',ring((spec.shaft+5)*mm/4,z,(5-spec.shaft)*mm/4),steel);
  bearing.userData.bore=spec.shaft;
 }
 for(const sign of [-1,1])part(shaft,'stator-screw',rod(.77,1.2).translate(sign*3.47,0,mount+.44),ink);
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

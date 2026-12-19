import * as T from 'three';

// Approximate the fork, four slotted holes and round rear eye of the
// BSR JK 1/24 mount. Shaft-local +Z faces the pinion. Keep screw heads
// inboard of the C95 folded ear and preserve the pitch centre.
export const bracketFace=6.15;
export function c95PinionZ(gearZ,angle){
 return bracketFace+1.62+(gearZ-14.4+5.6*Math.abs(Math.sin(angle)))/Math.cos(angle);
}
const tau=2*Math.PI;
function slot(x,y){
 const path=new T.Path();
 path.absarc(x+.58,y,1.08,-Math.PI/2,Math.PI/2,false);
 path.absarc(x-.58,y,1.08,Math.PI/2,1.5*Math.PI,false);
 path.closePath();
 return path;
}
function screwHead(){
 // M2 x 3, 1.5 mm socket. A real recessed hexagon, open at the top.
 const head=new T.Shape();
 head.absarc(0,0,1.63,0,tau);
 const socket=new T.Path();
 for(let i=0;i<6;i++){
  const a=i*tau/6;
  socket[i?'lineTo':'moveTo'](.866*Math.cos(a),.866*Math.sin(a));
 }
 socket.closePath();head.holes.push(socket);
 return new T.ExtrudeGeometry(head,{depth:.8,bevelThickness:.14,bevelSize:.12,bevelSegments:3});
}

export function productionMount({shaft,part,combine,rod,steel,titanium,ink,seat,rearX}){
 const z=bracketFace;
 // Intersection of the rear axle with the plane of the stamped bracket.
 const offset=seat.position.x-rearX;
 const angle=shaft.rotation.y;
 const eye=-(offset+z*Math.sin(angle))/Math.cos(angle);
 const shape=new T.Shape();
 shape.moveTo(5.55,3.8);
 shape.quadraticCurveTo(5.55,5.48,3.85,5.48);
 shape.lineTo(-5.65,5.48);
 shape.lineTo(-6.48,4.55);
 shape.lineTo(eye+.72,4.55);
 shape.quadraticCurveTo(eye-2.94,4.55,eye-2.94,.42);
 shape.lineTo(eye-2.94,-7.03);
 shape.lineTo(-2.01,-7.03);shape.lineTo(-2.01,-5.51);
 shape.lineTo(5.55,-5.51);shape.lineTo(5.55,-3.93);
 shape.quadraticCurveTo(5.55,-1.7,3.42,-1.7);
 shape.lineTo(2.42,-1.7);
 const mouth=Math.asin(1.7/2.95);
 shape.absarc(0,0,2.95,-mouth,mouth,true);
 shape.lineTo(3.42,1.7);
 shape.quadraticCurveTo(5.55,1.7,5.55,3.8);shape.closePath();
 const hole=new T.Path();
 hole.absarc(eye,0,2.37,0,tau);
 shape.holes.push(hole);
 const fasteners=[],hex=[];
 for(const a of [-1,1])for(const b of [-1,1]){
  const x=3.64*a,y=3.58*b;
  shape.holes.push(slot(x,y));
  // Opposite screws retain the motor. Show the empty adjustment slots.
  if(a!==b)continue;
  fasteners.push(rod(.99,3).translate(x,y,z-1.11),screwHead().translate(x,y,z+.54));
  hex.push(rod(.89,.08).translate(x,y,z+.66));
 }
 const plate=new T.ExtrudeGeometry(shape,{depth:.7,bevelThickness:.04,bevelSize:.035,bevelSegments:2});
 const metal=part(shaft,'outrunner-bracket',plate.translate(0,0,z-.35),steel);
 metal.userData={eye,z,slots:4,opening:5.9};
 part(shaft,'stator-screw',combine(fasteners),titanium);
 part(shaft,'stator-hex',combine(hex),ink);
 const joints=[];
 for(const [x,w] of [[eye-1.25,1.13],[-3.63,1.8]]){
  joints.push(new T.SphereGeometry(1,18,10).scale(w,.48,.71).translate(x,-6.93,z));
 }
 // The C95 centre strip runs at z ≈ 6.5 mm. A flat return reaches
 // from the foot of the fork across the window to the top of the strip.
 const origin=new T.Vector3(-3.8,-6.8,z).applyEuler(shaft.rotation).add(seat.position);
 const tab=new T.BoxGeometry(3,.45,origin.z-5.8).translate(origin.x,1.76,(origin.z+5.8)/2);
 const pool=new T.SphereGeometry(1,20,10).scale(1.7,.39,.85).translate(origin.x,1.89,6.45);
 for(const g of [tab,pool])joints.push(g.translate(-seat.position.x,-seat.position.y,-seat.position.z).rotateY(-angle));
 part(shaft,'mount-solder',combine(joints),steel);
}

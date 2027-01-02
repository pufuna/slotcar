import * as T from 'three';
import {solder} from './joint-finish.js';
import {socketHead} from './production-mount.js';

// Approximate the two-ear brushless conversion in the BSCRA ES-32
// photos. Clock the stationary flange and the fork together. The
// rotating assembly and the shaft centre are independent of this angle.
export const forkAngle=-.52;
const tau=Math.PI*2;
const gauge=.56,bend=.94,half=3.25;
const extrude=(shape,depth)=>new T.ExtrudeGeometry(shape,{depth:depth-.06,
 bevelThickness:.03,bevelSize:.026,bevelSegments:1,curveSegments:8});

function upright(y,back,holes){
 const shape=new T.Shape();
 const [[x,h]]=holes;
 shape.moveTo(-half,y);
 shape.bezierCurveTo(-4.25,y+1,x-1.91,h-1.29,x-1.19,h);
 shape.absarc(x,h,1.19,Math.PI,forkAngle,true);
 shape.absarc(0,0,2.86,Math.PI+forkAngle,tau+forkAngle);
 shape.absarc(-x,-h,1.19,Math.PI+forkAngle,0,true);
 shape.bezierCurveTo(-x+1.19,-h-1.29,4.01,y+.78,half,y);
 shape.closePath();
 for(const [a,b] of holes){
  const hole=new T.Path();
  hole.absarc(a,b,.76,0,tau);
  shape.holes.push(hole);
 }
 return extrude(shape,gauge).translate(0,0,back+.03);
}

function elbow(y,z){
 // Quarter round seen from the side. The inside and outside radii
 // share a centre so the stock has constant thickness through the bend.
 const arc=new T.Shape();
 arc.absarc(0,0,bend,Math.PI,Math.PI*1.5);
 arc.absarc(0,0,bend-gauge,Math.PI*1.5,Math.PI,true);
 arc.closePath();
 return new T.ExtrudeGeometry(arc,{depth:2*half,curveSegments:7,bevelEnabled:false})
  .rotateY(-Math.PI/2).translate(half,y,z);
}

function foot(z,y,tips){
 // The two toes return over the open motor window, with a round-ended
 // notch between them. The forming line is square to the motor, but
 // the ends lie on the chassis rail, independently of gear choice.
 const plate=new T.Shape();
 plate.moveTo(-half,z);
 for(const side of [-1,1]){
  const tip=tips[side<0?0:1],r=.79;
  const from=side<0?-half:1.04,to=side<0?-1.04:half;
  const x=tip.x,t=tip.z;
  const join=z+.42;
  plate.bezierCurveTo(from,join+(t-join)*.4,x-r,t-(t-join)*.36,x-r,t);
  plate.absarc(x,t,r,Math.PI,0,true);
  plate.bezierCurveTo(x+r,t-(t-z)*.36,to,join+(t-join)*.4,to,side<0?join:z);
  if(side<0)plate.quadraticCurveTo(0,z-.12,1.04,join);
 }
 plate.closePath();
 return extrude(plate,gauge).rotateX(Math.PI/2).translate(0,y+gauge-.03,0);
}

function tin(){
 // A flared wetting edge, concave flanks and a low crown on the toe.
 const profile=[[1.54,0],[1.46,.035],[1.34,.1],[1.16,.19],[1.06,.38],[.98,.52],[.86,.63],[.58,.72],[.28,.75],[0,.76]];
 const pool=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),24);
 const p=pool.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
  const k=1+.046*Math.sin(4*x-1.6*z)+.03*Math.sin(x+4*z);
  p.setXYZ(i,k*x-.12*h,h*(1+.043*Math.sin(3*x+z)),z*k-.23*h);
 }
 pool.computeVertexNormals();
 return solder(pool);
}

export function euroMount({shaft,seat,mount,mm,part,combine,rod,steel,titanium,ink}){
 // Model the sheet in physical mm. The ES-32 frame is non-uniformly
 // scaled, so transform rail coordinates back to the motor's axes.
 const a=shaft.rotation.y;
 const local=(x,z)=>new T.Vector3(x,1.825,z).sub(seat.position).divide(seat.scale)
  .applyAxisAngle(new T.Vector3(0,1,0),-a).divideScalar(mm);
 const lands=[[-41.25,14.53],[-35.75,14.53]];
 const tips=lands.map(([x,z])=>local(x,z));
 const y=tips[0].y,back=(mount-.435)/mm-.04;
 const holes=[-4.05,4.05].map(d=>[d*Math.cos(forkAngle),d*Math.sin(forkAngle)]);
 const stock=[upright(y+bend,back,holes),elbow(y+bend,back+bend),foot(back+bend,y,tips)];
 for(const tip of tips){
  stock.push(tin().scale(1/(seat.scale.x*mm),1,.80/(seat.scale.z*mm)).rotateY(-a)
   .translate(tip.x,y,tip.z));
 }
 const metal=part(shaft,'outrunner-bracket',combine(stock).scale(mm,mm,mm),steel);
 metal.userData={lands,holes,back};
 const screws=[],recess=[];
 for(const [x,h] of holes){
  screws.push(rod(.68,1.50).translate(x,h,back+gauge-.75),
   socketHead().scale(.63,.63,.64).translate(x,h,back+gauge+.64*.14));
  recess.push(rod(.58,.05).translate(x,h,back+gauge+.27));
 }
 part(shaft,'stator-screw',combine(screws).scale(mm,mm,mm),titanium);
 part(shaft,'stator-hex',combine(recess).scale(mm,mm,mm),ink);
}

import * as T from 'three';
import {solder} from './joint-finish.js';
import {formulaClock} from './formula-spec.js';
import {socketHead} from './production-mount.js';

// Approximate the two-ear brushless conversion in the BSCRA ES-32
// photos. Clock the stationary flange and the fork together. The
// rotating assembly and the shaft centre are independent of this angle.
export const forkAngle=-.52;
const tau=Math.PI*2;
const gauge=.56,bend=.94,half=3.25;
const extrude=(shape,depth,curveSegments=8)=>new T.ExtrudeGeometry(shape,{depth:depth-.06,
 bevelThickness:.03,bevelSize:.026,bevelSegments:1,curveSegments});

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

function elbow(y,z,span=half){
 // Quarter round seen from the side. The inside and outside radii
 // share a centre so the stock has constant thickness through the bend.
 const arc=new T.Shape();
 arc.absarc(0,0,bend,Math.PI,Math.PI*1.5);
 arc.absarc(0,0,bend-gauge,Math.PI*1.5,Math.PI,true);
 arc.closePath();
 return new T.ExtrudeGeometry(arc,{depth:2*span,curveSegments:7,bevelEnabled:false})
  .rotateY(-Math.PI/2).translate(span,y,z);
}

function foot(z,y,tips,r,rivet){
 // The two toes return over the open motor window, with a round-ended
 // notch between them. The forming line is square to the motor, but
 // the ends lie on the chassis rail, independently of gear choice.
 const plate=new T.Shape();
 plate.moveTo(-half,z);
 for(const side of [-1,1]){
  const tip=tips[side<0?0:1];
  const from=side<0?-half:1.04,to=side<0?-1.04:half;
  const x=tip.x,t=tip.z;
  if(rivet){
   const bore=new T.Path();
   bore.absarc(x,t,.64,0,tau);
   plate.holes.push(bore);
  }
  const join=z+.42;
  plate.bezierCurveTo(from,join+(t-join)*.4,x-r,t-(t-join)*.36,x-r,t);
  plate.absarc(x,t,r,Math.PI,0,true);
  plate.bezierCurveTo(x+r,t-(t-z)*.36,to,join+(t-join)*.4,to,side<0?join:z);
  if(side<0)plate.quadraticCurveTo(0,z-.12,1.04,join);
 }
 plate.closePath();
 return extrude(plate,gauge).rotateX(Math.PI/2).translate(0,y+gauge-.03,0);
}

// Hollow clinch fastener, in mm above the frame. The lower lip
// expands into the bevel in the chassis, with no washer below.
function eyelet(thickness){
 const h=-thickness;
 const section=[[.33,h+.04],[.40,h],[.90,h],[.86,h+.018],[.58,h+.075],
  [.58,gauge],[.94,gauge],[.99,gauge+.065],[.96,gauge+.16],[.85,gauge+.245],
  [.69,gauge+.285],[.49,gauge+.27],[.33,gauge+.16],[.33,h+.04]];
 return new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),24);
}

function tin(compact,side){
 // A flared wetting edge, concave flanks and a low crown on the toe.
 // On the narrower club rail the solder must climb the edge of the
 // toe before rolling over its face. A scaled ES bead would stop short.
 const profile=compact?
  [[1.54,0],[1.49,.045],[1.45,.12],[1.405,.20],[1.39,.38],[1.38,.54],[1.31,.62],[1.08,.72],[.64,.78],[0,.8]]:
  [[1.54,0],[1.46,.035],[1.34,.1],[1.16,.19],[1.06,.38],[.98,.52],[.86,.63],[.58,.72],[.28,.75],[0,.76]];
 const pool=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),24);
 const p=pool.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
  if(compact){
   const f=1+.032*Math.sin(3*x+side*z)+.019*Math.cos(4*z-side*x);
   p.setXYZ(i,f*x+side*.083*h,h*(1+.061*Math.cos(3*x+side*z)),z*f+.072*h);
   continue;
  }
  const k=1+.046*Math.sin(4*x-1.6*z)+.03*Math.sin(x+4*z);
  p.setXYZ(i,k*x-.12*h,h*(1+.043*Math.sin(3*x+z)),z*k-.23*h);
 }
 pool.computeVertexNormals();
 return solder(pool);
}

const euroRail={top:1.825,lands:[[-41.25,14.53],[-35.75,14.53]]};
export function foldedMount({shaft,seat,mount,mm,part,combine,rod,steel,titanium,ink,rail=euroRail}){
 const {top,lands,toe=.79,wetX=1,wetZ=.80,rivet}=rail;
 // Model the sheet in physical mm. The ES-32 frame is non-uniformly
 // scaled, so transform rail coordinates back to the motor's axes.
 const a=shaft.rotation.y;
 const local=(x,z)=>new T.Vector3(x,top,z).sub(seat.position).divide(seat.scale)
  .applyAxisAngle(new T.Vector3(0,1,0),-a).divideScalar(mm);
 const tips=lands.map(([x,z])=>local(x,z));
 const y=tips[0].y,back=(mount-.435)/mm-.04;
 const holes=[-4.05,4.05].map(d=>[d*Math.cos(forkAngle),d*Math.sin(forkAngle)]);
 // Stop the tabs just short of the outer edge of the thin M531R
 // pillar. The bead flows over each tab onto the exposed steel.
 const ends=rail.inset?lands.map(([x,z])=>local(x,z-rail.inset)):tips;
 const stock=[upright(y+bend,back,holes),elbow(y+bend,back+bend),foot(back+bend,y,ends,toe,rivet)];
 for(const [i,tip] of tips.entries()){
  if(rivet)stock.push(eyelet(rivet).translate(tip.x,y,tip.z));
  else stock.push(tin(rail.compact,i===0?-1:1).scale(wetX/(seat.scale.x*mm),1,wetZ/(seat.scale.z*mm)).rotateY(-a)
   .translate(tip.x,y,tip.z));
 }
 const metal=part(shaft,'outrunner-bracket',combine(stock).scale(mm,mm,mm),steel);
 metal.userData={lands,holes,back};
 fasteners({shaft,part,combine,rod,titanium,ink},holes,back,mm);
}

function fasteners({shaft,part,combine,rod,titanium,ink},holes,back,mm){
 const screws=[],recess=[];
 for(const [x,h] of holes){
  screws.push(rod(.68,1.50).translate(x,h,back+gauge-.75),
   socketHead().scale(.63,.63,.64).translate(x,h,back+gauge+.64*.14));
  recess.push(rod(.58,.05).translate(x,h,back+gauge+.27));
 }
 part(shaft,'stator-screw',combine(screws).scale(mm,mm,mm),titanium);
 part(shaft,'stator-hex',combine(recess).scale(mm,mm,mm),ink);
}

// F12026 has a closed eye, four round ears and two short returns.
// Coordinates in the inline motor frame are already in mm. The cut
// between the feet and the pinched sides follow the bare Dubick part.
export function formulaMount(parts){
 const {shaft,seat,mount,part,combine,steel}=parts;
 const back=mount-.475,y=1.815-seat.position.y,h=y+bend;
 const a=4.05*Math.cos(formulaClock),r=1.32,w=1.06;
 const plate=new T.Shape();
 plate.moveTo(-a-w,h);
 plate.lineTo(-a-r,-a);
 plate.bezierCurveTo(-3.13,-1.45,-3.13,1.45,-a-r,a);
 plate.absarc(-a,a,r,Math.PI,Math.PI/2,true);
 plate.bezierCurveTo(-1.45,3.13,1.45,3.13,a,a+r);
 plate.absarc(a,a,r,Math.PI/2,0,true);
 plate.bezierCurveTo(3.13,1.45,3.13,-1.45,a+r,-a);
 plate.lineTo(a+w,h);plate.lineTo(a-w,h);
 plate.bezierCurveTo(a-w,-2.83,-a+w,-2.83,-a+w,h);
 plate.closePath();
 const holes=[[-a,a],[a,-a],[-a,-a],[a,a]];
 for(const [x,b,d] of [[0,0,2.86],...holes]){
  const hole=new T.Path();
  hole.absarc(x,b,d??.76,0,tau);
  plate.holes.push(hole);
 }
 const stock=[extrude(plate,gauge,16).translate(0,0,back+.03)],lands=[];
 for(const sign of [-1,1]){
  const x=sign*a,z=back+bend,t=z+1.15;
  const toe=new T.Shape();
  toe.moveTo(-w,z);toe.lineTo(-.91,t);toe.absarc(0,t,.91,Math.PI,0,true);
  toe.lineTo(w,z);toe.closePath();
  stock.push(elbow(h,z,w).translate(x,0,0),
   extrude(toe,gauge).rotateX(Math.PI/2).translate(x,y+gauge-.03,0),
   tin(true,sign).scale(.75,1,.75).translate(x,y,t+.12));
  lands.push([seat.position.x-t-.12,x]);
 }
 const metal=part(shaft,'outrunner-bracket',combine(stock),steel);
 metal.userData={lands,holes,back,inline:true};
 fasteners(parts,holes.slice(0,2),back,1);
}

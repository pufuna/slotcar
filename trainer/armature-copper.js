import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {varnishTag} from './joint-finish.js';

const sector=2*Math.PI/3,axis=new T.Vector3(0,0,1);
const radial=(a,r,z)=>new T.Vector3(-Math.sin(a)*r,Math.cos(a)*r,z);

// Share the inter-pole clearance equally between neighbouring windings.
// Enamel, packing pitch, end turn height and lead dress are approximate.
// Only the macro model draws one conductor per turn.
function pack(s,coil,shoulder){
 if(coil?.illustrative){
  // The Hawk/S16D winding is not specified here. Fill the space with
  // finer bundles without reporting a measured gauge or turn count.
  const cells=[];
  for(let row=0;row<4;row++)for(let i=0;i<8;i++){
   const x=(1.15+.292*i+.135*(row%2))*s,y=(1.92+.277*row)*s;
   if(x<1.73*y-.31*s&&Math.hypot(x,y)<4.25*s&&
    (Math.hypot(x,y)<3.05*s||Math.atan2(x,y)>.54))cells.push({x,y});
  }
  return {pitch:.294*s,cells};
 }
 if(!coil){
  const pitch=.370*s;
  return {pitch,cells:Array.from({length:6},(_,i)=>({x:(1.47+.336*i)*s,y:(2.59-.046*i)*s}))};
 }
 const cells=[],r=4.5*s;
 let pitch=coil.wire;
 for(;pitch>.1;pitch*=.98){
  cells.length=0;
  let row=0;
  for(let y=1.38*s;y<r;y+=pitch*.88,row++){
   for(let x=.96*s+pitch*(.5+.5*(row%2));x<r;x+=pitch){
    const d=Math.hypot(x,y);
    if(d<2.2+pitch/2||d>r-pitch*.65||x>Math.sqrt(3)*y-pitch*1.05)continue;
    if(d>3.24*s-pitch/2&&Math.atan2(x,y)<shoulder+pitch*.6/d)continue;
    cells.push({x,y});
   }
  }
  if(cells.length>=coil.turns)break;
 }
 const order=c=>c.x+.27*Math.abs(c.y-2.45*s);
 cells.sort((a,b)=>order(a)-order(b));
 return {pitch,cells:cells.slice(0,coil.turns)};
}

// Tint inside faces instead of baking a shadow in a fixed viewing direction.
// The highlights stay attached to the round enamel as the armature turns.
function wire(curve,r,detail,closed=false){
 const tube=new T.TubeGeometry(curve,closed?(detail?64:28):(detail?20:6),r,detail?8:6,closed);
 const {normal:n,uv,position:p}=tube.attributes;
 for(let i=0;i<uv.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const lit=(x*n.getX(i)+y*n.getY(i)+z*n.getZ(i))/Math.hypot(x,y,z);
  uv.setXY(i,varnishTag,.44+.58*Math.max(0,lit));
 }
 return tube;
}

export function armatureCopper({radius,stack,z,phase,coil,x12}){
 const s=radius/4.5,h=stack/2;
 const {pitch,cells}=pack(s,coil,x12?.68:.47),r=.475*pitch;
 const detail=!!coil,loops=[],leads=[];
 const span=Math.max(...cells.map(c=>c.x))-.86*s;
 const room=-z-h-r-1.21;
 const rise=Math.min(1.25,(room-pitch*.68)/span);
 let end,best=-Infinity;
 for(const {x,y} of cells){
  const points=[],anchors=[];
  for(const sign of [1,-1]){
   // Hold the long side straight. A single spline span between both
   // ends of the stack can bulge into the air gap on a long blank.
   points.push(new T.Vector3(x*sign,y,-sign*(h-.15)),new T.Vector3(x*sign,y,sign*(h-.15)));
   for(let k=0;k<=12;k++){
    const a=k*Math.PI/12,b=Math.sin(a);
    // The end turns fold slightly towards the spindle.
    const cross=x*sign*Math.cos(a);
    const length=h+pitch*.68+(x-.86*s)*rise*b;
    const point=new T.Vector3(cross,y*(1-.10*b)+.036*cross*sign*b,sign*length);
    if(sign<0&&(k===4||k===8))anchors.push(point);
    points.push(point);
   }
  }
  loops.push(wire(new T.CatmullRomCurve3(points,true),r,detail,true));
  const score=x-.6*Math.abs(y-2.5*s);
  if(score>best){
   best=score;
   // Two actual end-turn control points, one on either side of the crown.
   end=anchors;
  }
 }
 const pole=mergeGeometries(loops);
 const coils=[0,1,2].map(i=>pole.clone().rotateZ((i+.5)*sector));
 // Each tab sits halfway between collector slits. Run two tails from
 // its folded edge to the adjacent poles. The tie is over the straight
 // section, before the leads fan out to their respective conductors.
 const root=2.43;
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
  const a=i*sector,tab=a+phase;
  const anchor=end[sign<0?0:1].clone().applyAxisAngle(axis,a+sign*sector/2);
  const fan=radial(tab+sign*.13,root,z+.96);
  const bend=fan.clone().lerp(anchor,.54);
  const factor=(root+.20)/Math.hypot(bend.x,bend.y);
  bend.x*=factor;bend.y*=factor;
  const points=[radial(tab+sign*.046,2.52,z+.27),radial(tab+sign*.10,root,z+.56),
   fan,bend,anchor];
  leads.push(wire(new T.CatmullRomCurve3(points),r,detail));
 }
 return {coils,leads,tie:root+r,turns:cells.length};
}

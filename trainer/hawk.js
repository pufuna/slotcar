import {carbonBlock,foldedHood,screwHead,shuntBraid,slidingPart} from './brush-view.js';
import * as T from 'three';
import {stamping} from './frame.js';

// Brush end in motor-local coordinates. The two covers share the M3S
// register, commutator and bearing axis. Shapes estimated from parts photos.
export function hawkBell({shaft,half,shaftR,steel,ink,brass,copper,resin,metal,rod,part,combine,sleeve,socketR,spec,brushes}){
 const bell=new T.Group();
 bell.name='hawk-endbell';bell.position.z=-half;shaft.add(bell);
 bell.userData={...spec};
 const mould=[],hoods=[],posts=[],carbon=[],spring=[],braid=[],tabs=[];
 const box=(x,y,z,dx,dy,dz)=>new T.BoxGeometry(dx,dy,dz).translate(x,y,z);
 const face=(points,depth,hole=[])=>stamping(points,hole,depth,.045).rotateX(-Math.PI/2);
 const round=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/18)*2.68,Math.sin(i*Math.PI/18)*2.68]);
 const base=[[4.6,6.12],[6.68,4.2],[6.68,-3.72],[4.4,-5.95],[-4.4,-5.95],[-6.68,-3.72],[-6.68,4.2],[-4.6,6.12]];
 mould.push(face(base,.52,[round]));
 const socket=sleeve(socketR+(spec.ps?.47:.33),socketR+.02,1.46).translate(0,0,-4.19);
 part(bell,'hawk-bushing',socket,resin);
 for(const side of [-1,1]){
  const x=side*4.62,y=3.51;
  // Two cast webs carry the oilite bushing beyond the rotating collector.
  const brace=spec.ps?[[1.98,-4.67],[3,-4.67],[5.87,-1.47],[5.87,-.46],[2.65,-.46],[2.25,-3.23]]:
    [[1.94,-4.64],[2.86,-4.64],[5.72,-.48],[3.56,-.48],[2.18,-3.24]];
  // Extrude the side elevation (Y,Z) across the centre of the cover.
  const w=spec.ps?2.54:1.88;
  mould.push(stamping(brace,[],w,.05).rotateZ(Math.PI/2).translate(w/2,0,0).rotateZ(side>0?0:Math.PI));
  mould.push(rod(1.34,2.1).translate(x,y,-1.51));
  // Flat tinned terminals continue into the bent-up solder lugs.
  tabs.push(box(side*4.72,1.45,-.66,3.8,5.08,.24),
   box(side*5.98,4.97,-1.92,1.30,.21,2.62),
   box(side*5.98,4.77,-3.31,1.30,.58,.21));
  if(spec.ps)tabs.push(box(side*6.57,4.62,-3.34,1.06,.95,.24));
  // Copper hoods leave both inner ends open for the two sliding brushes.
  hoods.push(foldedHood(6.54,.87).translate(0,0,-1.86).rotateZ(side<0?Math.PI:0));
  for(const s of [-1,1]){
   const cy=s*1.49,cx=side*3.86;
   hoods.push(box(cx,cy,-.91,2.29,1.14,.18));
   posts.push(rod(.41,.14).translate(cx,cy,-1.07),...screwHead(cx,cy,-1.13,.37,side*.44+s*.2));
  }
  carbon.push(carbonBlock(6.54,.8,2.02,brushes.groove).rotateY(side<0?Math.PI:0).translate(0,0,-1.86));
  posts.push(rod(.63,1.07).translate(x,y,-3.07),...screwHead(x,y,-3.59,.48,side*.52));
  part(bell,'hawk-screw',sleeve(.88,.58,.41),spec.ps?steel:metal(side<0?0x9e181f:0x28282a,.36))
   .position.set(x,y,-3.81);
  posts.push(rod(.23,2.38).translate(x-side*1.04,y+.57,-1.75));
  const helix=[new T.Vector3(x-side*1.36,y+.31,-2.62),new T.Vector3(x-side*1.34,y+.91,-2.62)];
  for(let j=0;j<=42;j++){
   const a=(1-j/42*(4*brushes.turns+1))*Math.PI/2;
   helix.push(new T.Vector3(x+side*.91*Math.cos(a),y+.91*Math.sin(a),-2.65-j*.017));
  }
  helix.push(new T.Vector3(side*6.64,1,-2.71),new T.Vector3(side*6.64,.07,-2.28),new T.Vector3(side*6.63,.07,-1.74));
  spring.push(new T.TubeGeometry(new T.CatmullRomCurve3(helix),68,brushes.spring==='fx'?.096:.083,6));
  if(spec.shunts){
   tabs.push(box(side*5.25,-1.34,-.67,1.22,1.38,.24),
    new T.SphereGeometry(.35,16,10).translate(side*5.42,-1.73,-.93));
   braid.push(...shuntBraid([[brushes.groove?6.28:6.54,-.39,-2.36],[6.88,-.65,-2.71],
    [6.9,-1.76,-3.21],[5.53,-1.84,-2.54],[5.42,-1.73,-.95]]
    .map(([a,b,c])=>[side*a,b,c])));
  }
 }
 for(const [name,parts,finish] of [['resin',mould,resin],['terminal',tabs,steel],['hoods',hoods,brass],
  ['posts',posts,ink],['brushes',carbon,ink],['springs',spring,metal(0x5c5350,.56,.26)],['shunts',braid,brushes.shunts==='silver'?steel:copper]]){
  if(!parts.length)continue;
  const item=part(bell,'hawk-'+name,combine(parts),finish);
  const moving={brushes:'carbon',springs:'spring',shunts:'shunt'}[name];
  if(moving)slidingPart(item,6.54,moving);
 }
 return side=>new T.Vector3(side*5.98,4.77,-half-3.51);
}

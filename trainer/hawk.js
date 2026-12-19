import {carbonBlock} from './brush-view.js';
import * as T from 'three';
import {stamping} from './frame.js';

// Brush end in motor-local coordinates. The two covers share the M3S
// register, commutator and bearing axis. Shapes estimated from parts photos.
export function hawkBell({shaft,half,shaftR,steel,ink,brass,copper,resin,metal,rod,part,combine,sleeve,spec,brushes}){
 const bell=new T.Group();
 bell.name='hawk-endbell';bell.position.z=-half;shaft.add(bell);
 bell.userData={...spec};
 const mould=[],hoods=[],posts=[],carbon=[],spring=[],braid=[],tabs=[];
 const box=(x,y,z,dx,dy,dz)=>new T.BoxGeometry(dx,dy,dz).translate(x,y,z);
 const face=(points,depth,hole=[])=>stamping(points,hole,depth,.045).rotateX(-Math.PI/2);
 const round=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/18)*2.68,Math.sin(i*Math.PI/18)*2.68]);
 const base=[[4.6,6.12],[6.68,4.2],[6.68,-3.72],[4.4,-5.95],[-4.4,-5.95],[-6.68,-3.72],[-6.68,4.2],[-4.6,6.12]];
 mould.push(face(base,.52,[round]),sleeve(spec.ps?2.89:2.6,shaftR+.5,1.52).translate(0,0,-4));
 const bearing=sleeve(shaftR+.53,shaftR+.018,1.66).translate(0,0,-4.08);
 part(bell,'hawk-bushing',bearing,spec.ps?steel:brass);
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
  for(const s of [-1,1])hoods.push(box(side*4.49,s*.97,-1.89,3.47,.22,2.29));
  hoods.push(box(side*4.49,0,-3.09,3.47,2.13,.22));
  carbon.push(carbonBlock(6.54,.8,2.02,brushes.groove).rotateY(side<0?Math.PI:0).translate(0,0,-1.86));
  posts.push(rod(.56,1.16).translate(x,y,-3.11));
  part(bell,'hawk-screw',rod(.73,.51),spec.ps?steel:metal(side<0?0x9e181f:0x28282a,.36))
   .position.set(x,y,-3.66);
  posts.push(box(0,0,0,1.26,.17,.08).rotateZ(side*.52).translate(x,y,-3.93));
  const helix=[new T.Vector3(x-side*1.6,y+.87,-2.62)];
  for(let j=0;j<=42;j++){
   const a=(1-j/42*(4*brushes.turns+1))*Math.PI/2;
   helix.push(new T.Vector3(x+side*.91*Math.cos(a),y+.91*Math.sin(a),-2.65-j*.017));
  }
  helix.push(new T.Vector3(side*6.64,1,-2.71),new T.Vector3(side*6.64,.07,-2.28),new T.Vector3(side*6.52,.07,-1.74));
  spring.push(new T.TubeGeometry(new T.CatmullRomCurve3(helix),68,brushes.spring==='fx'?.096:.083,6));
  if(spec.shunts)tabs.push(box(side*4.17,-1.25,-.67,.88,1.05,.24));
  if(spec.shunts)for(let i=-1;i<=1;i++){
   const path=[[brushes.groove?6.24:6.54,-.39,-1.95],[6.88,-1.52,-2.71],[5.5,-1.88,-3.57],[4.17,-1.49,-3.31],[4.17,-1.62,-.69],[4.17,-.99,-.67]]
    .map(([a,b,c])=>new T.Vector3(side*a,b+i*.135,c));
   braid.push(new T.TubeGeometry(new T.CatmullRomCurve3(path),14,.075,6));
  }
 }
 for(const [name,parts,finish] of [['resin',mould,resin],['terminal',tabs,steel],['hoods',hoods,brass],
  ['posts',posts,ink],['brushes',carbon,ink],['springs',spring,metal(0x5c5350,.56,.26)],['shunts',braid,brushes.shunts==='silver'?steel:copper]]){
  if(parts.length)part(bell,'hawk-'+name,combine(parts),finish);
 }
 return side=>new T.Vector3(side*5.98,4.77,-half-3.51);
}

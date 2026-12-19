import * as T from 'three';
import {laminate} from './fr4.js';

// The only large through cut in the centre carries the D-can. Side
// plates and rails are solid. The thin copper skin follows the board.
const reflect=path=>path.map(([x,z])=>[x,-z]);
const both=half=>[...half,...reflect(half).reverse()];
const rect=(x,z,dx,dz)=>[[x-dx,z-dz],[x+dx,z-dz],[x+dx,z+dz],[x-dx,z+dz]];
function circle(x,z,r){
 return Array.from({length:40},(_,i)=>[x+r*Math.cos(i*Math.PI/20),z+r*Math.sin(i*Math.PI/20)]);
}
export function boardPlans(key){
 const {parts,gauge,bridges}=laminate(key);
 const out=[];
 const panel=(name,outline,holes=[],base=.8)=>out.push({name,outline,holes,base,gauge});
 const split=parts===3;
 const centre=both([[-57.6,13],[-55.6,16.3],[-40.5,16.3],[-39,18.6],[-14,18.6],
  [36,split?13.5:15],[52,split?11.8:13],[61,7.2],[67,6],[69.5,3.8]]);
 const window=both([[-49,11],[-47,13.3],[-41,13.3],[-39.5,16.5],[-19.8,16.5],[-18,14.4]]);
 panel('centre',centre,[circle(64,0,2.38),window]);
 const pan=[[-39.2,20.2],[-38.8,37.4],[-36.5,39.6],[48,39.6]];
 if(split){
  const half=[...pan,[54,36],[54,14],[36,14.8],[-14,19.8]];
  panel('right',half);panel('left',reflect(half));
  for(const {x,width} of bridges)panel('strap',rect(x,0,width/2,27.5),[],.8+gauge+.12);
 }else{
  // Continuous U around the guide, a full-width unbroken front bridge.
  const {x,width}=bridges[0];
  const half=[...pan,[65,36],[x+width/2,28],[x+width/2,0],[x-width/2,0],
   [x-width/2,17],[60,14.5],[51,14.5],[36,16.35],[-14,19.8]];
  const outside=half.slice(0,6),inside=half.slice(8);
  panel('wrap',[...outside,...reflect(outside).reverse(),...reflect(inside).reverse(),...inside]);
 }
 return out;
}

export function laminateFrame(key,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,rear,xs,edge,y}){
 const {gauge,foil,bridges,parts}=laminate(key);
 const stock=new T.MeshStandardMaterial({color:foil?0xb5b76d:0x9ca570,roughness:.55,metalness:.04});
 const copper=new T.MeshStandardMaterial({color:0xb67743,roughness:.41,metalness:.68});
 const top=.8+gauge;
 for(const p of boardPlans(key)){
  const skin=foil?.035:0;
  // sheet() adds .075 bevel on both faces. Keep the end faces at
  // exactly the specified clearance and total laminate thickness.
  sheet(stock,p.outline,p.holes,p.base+.075,gauge-.15-skin);
  if(foil)add(copper,stamping(p.outline,p.holes,skin-.01,.005),0,p.base+gauge-skin+.005,0);
 }
 function screw(x,z,h){
  add(steel,new T.CylinderGeometry(1.46,1.58,.51,20),x,h+.245,z);
  add(ink,new T.CylinderGeometry(.82,.82,.075,6),x,h+.52,z);
  add(steel,new T.CylinderGeometry(1.18,1.79,.15,18),x,.875,z);
  box(ink,x,.81,z,2,.02,.28);
 }
 for(const s of [-1,1]){
  // Angle bracket, bearing shell, visible races and a dark dust shield.
  const z=s*14.79;
  const outline=[[-4.7,top],[-4.7,4.55],[-3.97,rear.y]];
  for(let i=1;i<=24;i++)outline.push([-3.97*Math.cos(i*Math.PI/24),rear.y+3.97*Math.sin(i*Math.PI/24)]);
  outline.push([4.7,4.55],[4.7,top]);
  const lug=stamping(outline,[circle(0,rear.y,3.02)],.94,.035).rotateX(-Math.PI/2);
  add(titanium,lug,rear.x,0,z+.47);
  box(titanium,rear.x,top+.4,z-s*2.85,9.4,.8,6.65);
  screw(rear.x-2.6,s*10.4,top+.8);
  for(const [a,b,d,m] of [[2.98,2.54,2.06,steel],[2.53,1.62,1.94,ink],[1.61,1.2,2.18,steel]]){
   const ring=stamping(circle(0,0,a),[circle(0,0,b)],d,.016).rotateX(-Math.PI/2);
   add(m,ring,rear.x,rear.y,z+d/2);
  }
  if(parts===3)for(const {x} of bridges){
   box(brass,x,top+.06,s*23.75,4.84,.12,7.35);
   screw(x,s*24,top+gauge+.12);
  }
  // Body tubes on flat solder pads and two short retaining straps.
  for(const x of xs){
   const centre=s*(edge-6.2);
   box(brass,x,top+.1,centre,4.2,.2,9.9);
   add(brass,rod(.84,10.8),x,y,centre);
   add(ink,rod(.53,.19),x,y,s*(edge-.75));
   for(const a of [-1,1]){
    const bead=new T.SphereGeometry(1,14,8).scale(.76,.6,3.65);
    add(steel,bead,x+a*.83,top+.62,centre);
   }
  }
  // Limiting tabs allow the centre to float relative to the pans.
  for(const x of [-5,37]){
   const u=x<0?17.1:12;
   box(brass,x,top+.43,s*(u+1),4.8,.52,9.5);
   screw(x,s*(u+3.95),top+.69);
  }
 }
}

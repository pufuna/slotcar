import {solder} from './joint-finish.js';
import * as T from 'three';
import {drillEyelets} from './eyelet.js';
import {wingFrame,wingPivot,railAt,frontDisc,wingRail,postBevel} from './wing-spec.js';

import {wingCut,wingFittings} from './wing-plate.js';
export {wingCut};
const ring=(x,y,r,n=36)=>Array.from({length:n},(_,i)=>
 [x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)]);

export function wingChassis(key,{sheet,stamping,add,box,rod,metal,steel,brass,titanium,ink,rear,xs,edge,y,brushless}){
 const f=wingFrame(key),p=wingPivot(key),top=.8+f.thickness;
 const narrow=key==='narrow',cut=wingCut(key);
 const alu=metal(narrow?0xa9adb1:0x9ea0a3,.51,.36);
 const mount=brushless&&wingRail(key);
 const holes=mount?.rivet?drillEyelets(cut.holes,mount.lands):null;
 sheet(alu,cut.shape,cut.holes,.875,f.thickness-.15,holes);
 const bearing=rear.y,ax=rear.x;
 const omo=key==='m531r';
 const fittings=wingFittings(key,bearing);
 for(const brace of fittings.braces)sheet(omo?steel:titanium,brace,[],top+.05,.72);
 for(const side of [-1,1]){
  const z=side*14;
  const post=fittings.posts[side>0?1:0];
  const lug=stamping(post.shape,[post.bore],post.gauge,postBevel).rotateX(-Math.PI/2);
  add(omo?steel:alu,lug,ax,0,z+post.gauge/2);
  if(!omo)box(alu,ax,top-.69,z,6,1.42,1.08);
  // Annular carrier on the stock pillow block. Keep the plate and its
  // mass calculation intact. The bearing itself is installed separately.
  const sleeve=stamping(ring(0,0,3.075,48),[ring(0,0,2.435,48)],1.19,.022).rotateX(-Math.PI/2);
  add(titanium,sleeve,ax,bearing,z+1.19/2);
  // Body pin sockets clipped to short outriggers, capillary solder
  // fillets on the tube, and the exposed retaining screw.
  for(const x of xs){
   const a=railAt(f,x),span=edge-a+1;
   if(!omo)box(alu,x,top-.43,side*(a+37.8)/2,3.6,.86,37.8-a);
   add(brass,rod(.77,span),x,y,side*(edge-.68-span/2));
   add(ink,rod(.45,.16),x,y,side*(edge-.65));
   for(const t of [-1,1])add(steel,solder(new T.SphereGeometry(1,14,8)).scale(.72,.42,2.27),
    x+t*.79,top+.39,side*(a+2.28));
  }
  // G-7 §4.11.2 permits the two front discs in a horizontal plane.
  // Three spokes are joined to an annulus and held by the centre clip.
  const x=omo?46.07:p-(narrow?13.5:18.5),v=side*(omo?23.36:20.8),h=top+.96;
  box(alu,x,top+.29,side*(omo?29.34:26.6),1.27,.52,omo?12.96:13.18);
  const hoop=stamping(ring(0,0,frontDisc/2,48),[ring(0,0,5.75,48)],.36,.018);
  add(ink,hoop,x,h,v);
  for(let j=0;j<3;j++){
   const a=j*Math.PI*2/3+side*.17;
   add(ink,new T.BoxGeometry(5.4,.32,.82).translate(3.13,0,0).rotateY(a),x,h+.18,v);
  }
  add(ink,new T.CylinderGeometry(1.69,1.69,.55,20),x,h+.25,v);
  add(brass,new T.CylinderGeometry(.82,.82,1.33,16),x,h-.02,v);
  add(ink,new T.CylinderGeometry(.39,.39,.2,6),x,h+.59,v);
 }
 if(!omo)box(titanium,ax-5.25,top+.42,0,1.45,.78,1.05);
}

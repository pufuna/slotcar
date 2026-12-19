import * as T from 'three';
import {wingFrame,wingPivot,railAt,frontDisc} from './wing-spec.js';

// The G7 chassis is a single aluminium blank with two long windows.
// Coordinates from Koford's Wide Rail Xtra and M736F photographs.
// The V joints and front ears are part of the continuous cut, not bars
// superimposed on a solid floor. Local +x points towards the guide.
const other=path=>path.map(([x,z])=>[x,-z]);
const both=half=>[...half,...other(half).reverse()];
const ring=(x,y,r,n=36)=>Array.from({length:n},(_,i)=>
 [x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)]);

export function wingCut(key){
 const narrow=key==='narrow',f=wingFrame(key),p=wingPivot(key);
 const spine=narrow?1.24:2.08;
 const outside=x=>railAt(f,x)+f.rail/2,inside=x=>railAt(f,x)-f.rail/2;
 const front=narrow?p-7:p+1.6,rear=narrow?-18.6:-22.3;
 const half=[[rear-.8,.46],[-32,12.41],[-54.9,12.41],[-54.9,13.43],
  [-48,13.43],[-48,14.57],[-54.9,14.57],[-54.9,15.59],[-32.5,15.59],
  [-30,28.6],[-30,37.4],[-26.65,37.4],[-26.65,outside(-26.65)]];
 if(narrow)half.push([-1,outside(-1)],[-1,36.3],[1,36.3],[1,outside(1)]);
 half.push([front-2,outside(front-2)],[front-2,37.7],[front+1.55,37.7],
  [front+1.55,27.7],[front-8.3,8.4],[front-8.4,6.6],[p-.5,5.5]);
 for(let i=0;i<10;i++){
  const a=(10-i)*Math.PI/20;
  half.push([p+5.1*Math.cos(a),5.1*Math.sin(a)]);
 }
 const cut=[[rear+3.1,spine+1],[rear+1,4.55],[-28.3,13.1],[-28.25,15],
  [-25.7,inside(-25.7)-1.4],[-24.5,inside(-24.5)],[front-3.85,inside(front-3.85)],
  [front-3.31,inside(front-3.31)-1.9],[front-12.5,6.05],[front-15.5,spine+1],
  [front-17,spine],[rear+5.8,spine]];
 const holes=[ring(p,0,2.52),cut,other(cut)];
 if(!narrow)holes.push(both([[p-5.8,.58],[p-8,2.32],[p-9.4,2.08],[p-10.4,.62]]));
 return {shape:both(half),holes};
}
export function wingChassis(key,{sheet,stamping,add,box,rod,metal,steel,brass,titanium,ink,rear,xs,edge,y}){
 const f=wingFrame(key),p=wingPivot(key),top=.8+f.thickness;
 const narrow=key==='narrow',cut=wingCut(key);
 const alu=metal(narrow?0xa9adb1:0x9ea0a3,.51,.36);
 sheet(alu,cut.shape,cut.holes,.875,f.thickness-.15);
 const bearing=rear.y,ax=rear.x;
 // A thin bent brace around the back of the motor opening.
 const brace=both([[ax-6,.45],[ax-4.8,11.8],[ax-3.3,13.75],[ax+.8,13.75],
  [ax+.8,12.55],[ax-2.95,12.55],[ax-3.62,11.6],[ax-4.65,.45]]);
 // Two halves leave a relief in the very centre of the rail.
 for(const side of [-1,1]){
  const z=side*14;
  const half=brace.slice(0,brace.length/2);
  sheet(titanium,side>0?half:other(half),[],top+.05,.72);
  const post=[[-4.36,top],[-4.36,bearing]];
  for(let i=1;i<=28;i++)post.push([-4.36*Math.cos(i*Math.PI/28),bearing+4.36*Math.sin(i*Math.PI/28)]);
  post.push([4.36,top]);
  const lug=stamping(post,[ring(0,bearing,3.14)],1.06,.04).rotateX(-Math.PI/2);
  add(alu,lug,ax,0,z+.53);
  box(alu,ax,top-.69,z,6,1.42,1.08);
  for(const [a,b,w,mat] of [[3.09,2.55,2.23,steel],[2.54,1.64,2.13,ink],[1.63,1.19,2.39,steel]]){
   const race=stamping(ring(0,0,a),[ring(0,0,b)],w,.012).rotateX(-Math.PI/2);
   add(mat,race,ax,bearing,z+w/2);
  }
  // Body pin sockets clipped to short outriggers, capillary solder
  // fillets on the tube, and the exposed retaining screw.
  for(const x of xs){
   const a=railAt(f,x),span=edge-a+1;
   box(alu,x,top-.43,side*(a+37.8)/2,3.6,.86,37.8-a);
   add(brass,rod(.77,span),x,y,side*(edge-.68-span/2));
   add(ink,rod(.45,.16),x,y,side*(edge-.65));
   for(const t of [-1,1])add(steel,new T.SphereGeometry(1,14,8).scale(.72,.42,2.27),
    x+t*.79,top+.39,side*(a+2.28));
  }
  // G-7 §4.11.2 permits the two front discs in a horizontal plane.
  // Three spokes are joined to an annulus and held by the centre clip.
  const x=p-(narrow?13.5:18.5),v=side*20.8,h=top+.96;
  box(alu,x,top+.29,side*26.6,1.27,.52,13.18);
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
 box(titanium,ax-5.25,top+.42,0,1.45,.78,1.05);
}

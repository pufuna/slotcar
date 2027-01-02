import * as T from 'three';
import {registerTurns} from './shell-detail.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

import {gearTag} from './joint-finish.js';

const tau=2*Math.PI;
function finish(geo,tint){
 const {position:p,uv}=geo.attributes;
 for(let i=0;i<p.count;i++){
  const radius=Math.hypot(p.getX(i),p.getY(i));
  uv.setXY(i,gearTag,tint(radius,p.getZ(i)));
 }
 return geo;
}
function turn(points,sides=48){
 return new T.LatheGeometry(points.map(([r,z])=>new T.Vector2(r,z)),sides).rotateX(Math.PI/2);
}

// Each pitch shares a root with its neighbours. Approximate a 20°
// involute above the base circle, blending to the fillet below it.
// This profile also defines the cutter used to shape the motor pinion.
function profile(count,pitch,root,tip){
 const step=tau/count,base=pitch*Math.cos(Math.PI/9);
 function inv(r){
  const u=Math.sqrt(Math.max(0,(r/base)**2-1));
  return u-Math.atan(u);
 }
 const half=.227*step+inv(pitch);
 const crest=Math.max(.067*step,half-inv(tip));
 const mid=(pitch+tip)*.5;
 const side=[[crest*.86,tip],[crest,tip-.034*(tip-root)],
  [Math.max(crest*1.12,half-inv(mid)),mid],[.227*step,pitch],
  [.316*step,root+.14*(pitch-root)],[.36*step,root]];
 return [[-.5*step,root],...side.slice().reverse().map(([a,r])=>[-a,r]),[0,tip],...side];
}

// One indexed perimeter. Follow the same cone down to the valleys.
// Separate the flat end normals from the polished edges and flanks.
function ring(count,pitch,root,tip,bore,width,slope=0,phase=0,path=profile(count,pitch,root,tip)){
 const points=[];
 for(let i=0;i<count;i++)for(const [a,r] of path){
  const angle=a+i*tau/count+phase;
  points.push([Math.cos(angle),Math.sin(angle),r]);
 }
 const n=points.length,pos=[],index=[],uv=[],h=width/2;
 const edge=Math.min(.024,(root-bore)*.28);
 function row(z,inside,bevel,join){
  const start=pos.length/3;
  for(let i=0;i<n;i++){
   const [x,y,r]=points[i],radius=inside?bore:r-z*slope-bevel;
   pos.push(x*radius,y*radius,z);
   const land=(r-root)/(tip-root);
   uv.push(gearTag,inside?(join?.62:.54):.79+.31*land+(bevel?.08:0));
   if(join){
    const a=start+i,b=start+(i+1)%n;
    index.push(a-n,b-n,b,a-n,b,a);
   }
  }
 }
 row(-h,true,0,false);row(-h,false,edge,true);
 row(-h,false,edge,false);row(-h+edge,false,0,true);
 row(h-edge,false,0,true);row(h,false,edge,true);
 row(h,false,edge,false);row(h,true,0,true);
 row(h,true,0,false);row(-h,true,0,true);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);g.computeVertexNormals();
 // Pitch stations in profile() order for the middle-distance view.
 // Keep both roots, both pitch points and the complete three-point tip.
 g.userData.toothRing={pitch:path.length,keep:[0,1,3,6,7,8,11,13]};
 return g;
}

// The shaft crosses the axle at an angle. At the close edge of a
// straight spur the tip used to pass right through the pinion bore.
// Seat the rim further inboard on its boss, then relieve just the tips
// if a small pinion runs out of space before the edge of the bearing.
// Dimensions here are physical millimetres, independent of body scale.
function rimSeat(pair,rake,inset,land,limit,overhang){
 const c=Math.cos(rake),s=Math.sin(rake),h=pair.width/2;
 const approach=s-c*pair.slope;
 const need=land+.018-(pair.pinion-pair.pitch)*c+inset*s;
 // Keep the full rim outside the flange whenever possible. On very
 // small pinions the wide tip needs extra room as well. Only the
 // hollow perimeter can pass over the flange, never the metal hub.
 const wide=(need-h*approach)/s;
 const stop=Math.min(limit+overhang,Math.max(limit,wide));
 const offset=Math.min(stop,Math.max(0,(need+h*approach)/s));
 const trim=Math.max(0,(need+h*approach-offset*s)/c);
 return {offset,trim};
}

// Test one pitch of the spur as a rotating cutter. At radius h on
// the motor, a station on the spur (angle a, radius r) can reach ±y.
// Solve h² = y² + (d - x cos(rake))² with x² + y² = r².
// The two shafts rotate through different angles to get there.
function sideLimit(h,sections,c,ratio,step){
 let half=.38*step;
 for(const {d,r,a} of sections){
  if(h<d-r*c)continue;
  const u=d*d+r*r-h*h,v=d*c;
  const x=u/(v+Math.sqrt(v*v+(1-c*c)*u));
  const y=Math.sqrt(Math.max(0,r*r-x*x));
  const delta=Math.atan2(y,d-x*c)-ratio*Math.atan2(y,x);
  half=Math.min(half,step/2-a*ratio-Math.abs(delta));
 }
 // Tangential room for rocking the armature on the hand gauge.
 return half-.04/h;
}
function sidePath(pair,count,spur,rake,offset,inset,trim,land,unit){
 const c=Math.cos(rake),s=Math.sin(rake),ratio=spur/count,step=tau/count;
 const m=pair.pitch,p=pair.gear-trim/2;
 // The same positive half-pitch as the rim, in physical mm. Include
 // both full flanks and the two long chords of the reduced ring.
 const path=profile(spur,p,p-1.32*m,p+m).slice(7);
 const slope=pair.slope+trim/pair.width;
 const sections=[];
 let top=pair.pinion+m;
 for(const z of [-pair.width/2,pair.width/2]){
  const d=pair.center*c+(offset-inset-z)*s;
  top=Math.min(top,d-(p-1.32*m-z*slope)*c-.05);
  for(const [l,u] of [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[1,4],[4,6]]){
   const [a0,r0]=path[l],[a1,r1]=path[u];
   for(let j=0;j<=8;j++){
    const t=j/8,a=a0+(a1-a0)*t,r=r0+(r1-r0)*t-z*slope;
    sections.push({a,r,d});
   }
  }
 }
 // Stop short of the valley and truncate a pointed tip. Limit the
 // two longer chords of the reduced pinion between their ends too.
 const half=h=>sideLimit(h,sections,c,ratio,step);
 while(top>land+m*.8&&half(top)<.067*step)top-=m*.04;
 const flank=[0,.1,.48,.74,.96,1].map(t=>{
  const h=land+t*(top-land);
  return [half(h),h];
 });
 for(const [l,u] of [[0,2],[2,5]]){
  const [a,r]=flank[l],[b,v]=flank[u];
  let relief=0;
  for(let i=1;i<8;i++){
   const t=i/8;
   relief=Math.max(relief,a+(b-a)*t-half(r+(v-r)*t));
  }
  flank[l][0]-=relief;flank[u][0]-=relief;
 }
 // Width in the tangent direction must decrease too. Decreasing
 // polar angles alone can still leave a neck halfway up the flank.
 let width=Infinity;
 for(const station of flank){
  const [a,r]=station;
  width=Math.min(width,r*Math.sin(a));
  station[0]=Math.asin(width/r);
  station[1]/=unit;
 }
 flank[5][0]-=.012/top;
 return {top,path:[[-step/2,land/unit],...flank.map(([a,h])=>[-a,h]),[0,top/unit],...flank.reverse()]};
}

export function runningPair({pair,count,spur,rake,inset,shaft,faceWidth,unit,motorUnit,zUnit,prod}){
 const m=pair.pitch;
 const land=Math.max(shaft*motorUnit+.048,pair.pinion-1.42*m);
 // At 1:32 the full-size B1300 flange ends at 16.225 in frame
 // coordinates. Allow 0.1 mm axial clearance on standard pairs.
 const face=pair.width/zUnit;
 const small=prod&&unit<1;
 const limit=(prod?(small?1.59:1.5):1.63)*zUnit-pair.width/2;
 const {offset,trim}=rimSeat(pair,rake,inset,land,limit,small?.53*zUnit:0);
 const pitch=pair.gear/unit,slope=(pair.slope+trim/pair.width)*zUnit/unit;
 const tip=(pair.gear+m-trim/2)/unit;
 const root=(pair.gear-1.32*m-trim/2)/unit;
 const {top,path}=sidePath(pair,count,spur,rake,offset,inset,trim,land,motorUnit);
 const pinion=ring(count,pair.pinion/motorUnit,land/motorUnit,top/motorUnit,
  shaft+.006,faceWidth,0,Math.PI+Math.PI/count,path);
 const inner=root-.5*face*slope-.39;
 const rim=ring(spur,pitch-trim/(2*unit),root,tip,inner,face,slope);
 const hubZ=prod?-.25:.16,mid=hubZ+offset/zUnit;
 const rib=pair.slope?.32:.24;
 const web=turn([[2.46,mid-.42],[3.25,mid-.42],[3.34,mid-.36],[3.4,mid-rib],
  [inner-.21,-rib],[inner-.1,-rib-.09],[inner-.05,-face/2+.055],[inner+.03,-face/2+.025],
  [inner+.03,face/2-.025],[inner-.05,face/2-.055],[inner-.1,rib+.09],[inner-.21,rib],
  [3.4,mid+rib],[3.34,mid+.36],[3.25,mid+.42],[2.46,mid+.42]]);
 finish(web,r=>r<3.36?.68:r>inner-.12?.58:r>inner-.25?.79:.97);
 const parts=[rim,web];
 if(!pair.slope){
  // Low moulded ribs on the straight JK-style web. Their ends follow
  // the offset between the metal flange and the toothed band.
  const length=inner-3.34;
  const strip=new T.BoxGeometry(length,.46,2*rib+.29).translate(3.35+length/2,0,0);
  const a=strip.attributes.position;
  for(let i=0;i<a.count;i++)a.setZ(i,a.getZ(i)+mid*(inner-.21-a.getX(i))/(inner-.21-3.4));
  strip.computeVertexNormals();
  finish(strip,()=>1.08);
  for(let i=0;i<6;i++)parts.push(strip.clone().rotateZ(i*tau/6+Math.PI/6));
 }
 const teeth=registerTurns(mergeGeometries(parts),parts);
 return {teeth,offset:-offset/zUnit,pinion};
}

// Turn the hub and its flanges as one piece. Leave the stop faces in
// the exact same planes as the axle shims. The hex is a recess inside
// the round screw, not a hexagonal cap on top of the wheel.
export function gearHub(bore,start,end,prod){
 const mid=prod?-.25:.16,a=mid-.43,b=mid+.43;
 const collar=turn([[bore+.055,start],[2.22,start],[2.31,start+.08],[2.31,a-.11],
  [2.4,a-.04],[2.58,a-.04],[2.62,a],[3.08,a],[3.14,a+.045],[3.14,b-.045],
  [3.08,b],[2.62,b],[2.58,b+.04],[2.4,b+.04],[2.31,b+.11],[2.31,end-.08],
  [2.22,end],[bore+.055,end],[bore,end-.055],[bore,start+.055],[bore+.055,start]],64);
 // At race distance the 6.28 mm flange needs only sixteen sectors.
 collar.userData.turnStep=4;
 finish(collar,(r,z)=>r<bore+.025?.42:r>3.1?.65:Math.abs(z-mid)<.51?.91:1.04);
 const head=turn([[.56,2.13],[.59,2.18],[.59,2.34],[.54,2.4],[.38,2.4],[.36,2.38]],32);
 const socket=turn([[.44,2.38],[.36,2.4],[.31,2.37],[.31,2.32],[.001,2.32]],6);
 finish(socket,(r,z)=>z<2.35?.04:.41);
 const grub=mergeGeometries([head,socket]).rotateX(-Math.PI/2).translate(0,0,prod?1.13:-1.02);
 return {collar,grub};
}

// The inline Formula has perpendicular, intersecting axes. The pinion
// turns one half-pitch out of phase with the teeth on the face wheel.
// All dimensions are in the unscaled F1 bearing frame, in mm.
export const crownRadius=5.88,crownPlane=2.45;

// Find the nearest edge of the rotating cutter at height z above the
// shaft. A flank point (angle a, radius h) can meet this plane at ±y.
// The two rotations to reach y are different away from the pitch radius.
// Keep the more restrictive of the two, including between flank stations.
function faceLimit(r,z,flank,ratio,step){
 let half=step/2;
 for(let i=1;i<flank.length;i++){
  const [a0,h0]=flank[i-1],[a1,h1]=flank[i];
  if(h1<z)continue;
  for(let j=0;j<=6;j++){
   const h=h1-(h1-Math.max(z,h0))*j/6;
   const a=a0+(a1-a0)*(h-h0)/(h1-h0);
   const y=Math.sqrt(Math.max(0,h*h-z*z));
   const delta=Math.atan2(y,z)/ratio-Math.asin(y/r);
   half=Math.min(half,step/2-a/ratio-Math.abs(delta));
  }
 }
 // Leave room for rocking the armature on the gauge. At the inside
 // edge the angular error of a straight chord is largest.
 return half-(.05+.021*Math.max(0,crownRadius-r))/r;
}

function faceRim(spur,ratio,flank,root,tip){
 const pos=[],uv=[],indices=[],step=tau/spur;
 const top=root+.06,depth=tip-top,bed=tip+.085;
 const levels=[top,top+.026,top+.3*depth,top+.63*depth,tip-.045,tip+.032,bed];
 // Compute only one pitch at each radius, then repeat around the axle.
 function section(r){
  const half=levels.map(z=>faceLimit(r,Math.min(z,tip-.008),flank,ratio,step));
  // A small radius on the crest, a wider one between the teeth. Avoid
  // undercuts in the plastic even on the shortest five-tooth setups.
  // The diagonal of the last sloped quad spans both a change in
  // pitch and the fillet at the root. Relieve the inner corner.
  half[4]-=.032*Math.max(0,crownRadius-r)/r;
  half[6]=half[5]+.058/r;
  for(let i=5;i>=0;i--)half[i]=Math.min(half[i],half[i+1]-.009/r);
  half[0]-=.021/r;
  const side=half.map((angle,i)=>[angle,levels[i]]);
  return [[-step/2,bed],...side.slice().reverse().map(([a,h])=>[-a,h]),[0,top],...side];
 }
 const inner=section(5.1),outer=section(6.47),pitch=inner.length,n=spur*pitch;
 function row(r,path,join,side=false){
  const start=pos.length/3;
  for(let i=0;i<spur;i++)for(const [a,z] of path){
   const angle=a+i*step,k=pos.length/3,next=start+(k-start+1)%n;
   pos.push(r*Math.cos(angle),r*Math.sin(angle),(side?bed+.18:z)-crownPlane);
   uv.push(gearTag,side?.74:.62+.5*(bed-z)/(bed-top));
   if(join)indices.push(k-n,next-n,next,k-n,next,k);
  }
 }
 row(5.1,inner,false,true);
 row(5.1,inner,true);
 row(5.1,inner,false);
 row(crownRadius,section(crownRadius),true);
 row(6.47,outer,true);
 row(6.47,outer,false);
 row(6.47,outer,true,true);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();
 g.userData.toothRing={pitch,keep:[0,1,3,4,5,7,9,11,12,13,15]};
 return g;
}

// Low moulded tooth count, readable from the motor side. Limit the
// relief to the annulus between the metal flange and the inner fillet.
function crownMark(spur){
 const outline={
  2:[[0,8],[1.5,10],[4.5,10],[6,8.5],[6,6.1],[1.3,1],[6,1],[6,0],[0,0],[0,1.4],[5,6.5],[5,8],[4,9],[2,9],[.9,7.6]],
  5:[[.4,10],[6,10],[6,9],[1.4,9],[1.4,6],[4.5,6],[6,4.5],[6,1.5],[4.5,0],[1.5,0],[0,1.5],[.8,2.1],[2,1],[4,1],[5,2],[5,4],[4,5],[.4,5]],
  6:[[0,8],[2,10],[4.5,10],[6,8.5],[5.2,7.9],[4,9],[2.5,9],[1,7.5],[1,5],[2,5.7],[4.5,5.7],[6,4.2],[6,1.5],[4.5,0],[1.5,0],[0,1.5]],
  7:[[0,10],[6,10],[6,9],[2,0],[.9,0],[4.9,9],[0,9]],
  8:[[0,8.5],[1.5,10],[4.5,10],[6,8.5],[6,6.3],[4.8,5],[6,3.8],[6,1.5],[4.5,0],[1.5,0],[0,1.5],[0,3.8],[1.2,5],[0,6.3]]
 };
 function digit(n,offset){
  const path=xy=>xy.map(([x,y])=>new T.Vector2((x-3)*.1,(y-5)*.1));
  const shape=new T.Shape(path(outline[n===9?6:n]));
  if(n===6||n===8||n===9){
   const h=n===8?4.5:4.7;
   const hole=path([[1,2],[2,1],[4,1],[5,2],[5,h-1],[4,h],[2,h],[1,h-1]]);
   shape.holes.push(new T.Path(hole));
   if(n===8)shape.holes.push(new T.Path(hole.map(v=>v.clone().multiplyScalar(-1))));
  }
  const g=new T.ExtrudeGeometry(shape,{depth:.036,bevelThickness:.014,bevelSize:.012,bevelSegments:1});
  if(n===9)g.rotateZ(Math.PI);
  g.rotateY(Math.PI).translate(offset,0,-.309);
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
  return finish(g,(_,z)=>z<-.34?1.13:.77);
 }
 const digits=[digit(2,.41),digit(spur%10,-.41)];
 return [...digits.map(g=>g.clone().translate(0,4.04,0)),...digits.map(g=>g.translate(0,-4.04,0))];
}

export function crownPair({count,spur,shaft,faceWidth}){
 const ratio=spur/count,pitch=crownRadius/ratio,m=2*crownRadius/spur;
 // Preserve a wall around a 2 mm Falcon shaft even with just five teeth.
 const root=Math.max(shaft+.064,pitch-.94*m),tip=pitch+.78*m;
 const flank=[[.37,0],[.312,.067],[.228,.45],[.18,.69],[.098,.962],[.082,1]]
  .map(([a,h])=>[a*tau/count,root+(tip-root)*h]);
 const path=[[-Math.PI/count,root],...flank.map(([a,h])=>[-a,h]),[0,tip],...flank.slice().reverse()];
 const pinion=ring(count,pitch,root,tip,shaft+.006,faceWidth,0,Math.PI/count,path);
 const rim=faceRim(spur,ratio,flank,root,tip);
 const z=tip+.13-crownPlane;
 const web=turn([[2.77,.56],[2.77,-.227],[3.12,-.227],[3.21,-.312],[4.92,-.312],
  [5.055,z],[6.49,z],[6.55,z+.055],[6.55,.47],[6.49,.53],[5.16,.53],[5.03,.45],[3.28,.45],
  [3.19,.56],[2.77,.56]],48);
 finish(web,r=>r<3.25?.74:r>5?.67:.98);
 const marks=crownMark(spur);
 for(const mark of marks)mark.userData.macroOnly=true;
 const parts=[rim,web,...marks];
 return {teeth:registerTurns(mergeGeometries(parts),parts),pinion,offset:0};
}

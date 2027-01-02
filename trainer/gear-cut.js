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
// The few teeth on a motor shaft need a truncated tip and a solid land
// around the bore, even on a 2 mm shaft running the fine pitch.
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
function ring(count,pitch,root,tip,bore,width,slope=0,phase=0){
 const path=profile(count,pitch,root,tip),points=[];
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

export function runningPair({pair,count,spur,rake,inset,shaft,faceWidth,unit,motorUnit,zUnit,prod}){
 const m=pair.pitch;
 const land=Math.max(shaft*motorUnit+.048,pair.pinion-1.42*m);
 const pinion=ring(count,pair.pinion/motorUnit,land/motorUnit,(pair.pinion+m)/motorUnit,
  shaft+.006,faceWidth,0,Math.PI+Math.PI/count);
 // At 1:32 the full-size B1300 flange ends at 16.225 in frame
 // coordinates. Allow 0.1 mm axial clearance on standard pairs.
 const face=pair.width/zUnit;
 const small=prod&&unit<1;
 const limit=(prod?(small?1.59:1.5):1.63)*zUnit-pair.width/2;
 const {offset,trim}=rimSeat(pair,rake,inset,land,limit,small?.53*zUnit:0);
 const pitch=pair.gear/unit,slope=(pair.slope+trim/pair.width)*zUnit/unit;
 const tip=(pair.gear+m-trim/2)/unit;
 const root=(pair.gear-1.32*m-trim/2)/unit;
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
 finish(collar,(r,z)=>r<bore+.025?.42:r>3.1?.65:Math.abs(z-mid)<.51?.91:1.04);
 const head=turn([[.56,2.13],[.59,2.18],[.59,2.34],[.54,2.4],[.38,2.4],[.36,2.38]],32);
 const socket=turn([[.44,2.38],[.36,2.4],[.31,2.37],[.31,2.32],[.001,2.32]],6);
 finish(socket,(r,z)=>z<2.35?.04:.41);
 const grub=mergeGeometries([head,socket]).rotateX(-Math.PI/2).translate(0,0,prod?1.13:-1.02);
 return {collar,grub};
}

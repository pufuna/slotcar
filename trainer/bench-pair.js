import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {finishVertices,toolFinish} from './bench-finish.js';

// A removable wheel tray in millimetres. Keep its one draw call separate
// from the static bench so a tyre change never rebuilds the cabinet.
export function pairTray({tyres,profile}){
 const {rim,axle}=tyres.wheels;
 const h=rim.width,b=rim.diameter/2,s=axle/2,depth=h*(rim.offset?.48:.28);
 const metal=['magnesium','dural'].includes(rim.material);
 const alloy=rim.material==='carbon'?0x58616b:rim.material==='magnesium'?0xa0a6a6:metal?0xc1c6cb:0x88939c;
 const parts=[];
 function add(g,x,y,z,color,roughness,metalness=0,pattern){
  finishVertices(g,{color:new T.Color(color),roughness,metalness,pattern});
  parts.push(g.translate(x,y,z));
 }
 const center=-61,z=221;
 add(new RoundedBoxGeometry(62,3.8,34,2,1.8),center,5.65,z,0x899aa5,.35,.68);
 add(new RoundedBoxGeometry(59,1.2,31,1,.6),center,7.85,z,0x29343e,.71);
 for(const side of [-1,1]){
  const x=center+side*14;
  const r=tyres.freshRadius-(side<0?tyres.leftLoss:tyres.rightLoss);
  // Bake contact shading into the pad and the bottom of the sponge.
  // Keep the entire footprint with the tray when a well is lifted.
  const pad=new T.RingGeometry(r-.5,r+2.65,48,5).rotateX(-Math.PI/2);
  const pos=pad.attributes.position,ao=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++){
   const d=Math.hypot(pos.getX(i),pos.getZ(i))-r;
   ao[i]=.11+.89*T.MathUtils.smoothstep(d,-.45,2.65);
  }
  pad.setAttribute('occlusion',new T.BufferAttribute(ao,1));
  add(pad,x,8.48,z,0x29343e,.71);
  const turned=profile=>{
   const g=new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),48);
   const shading=Float32Array.from({length:g.attributes.position.count},(_,i)=>profile[i%profile.length][2]??1);
   return g.setAttribute('occlusion',new T.BufferAttribute(shading,1));
  };
  add(turned([[0,b],[0,r-.36,.16],[.36,r,.42],[2,r,.88],[h-.5,r],[h-.12,r-.14],[h,r-.48],[h,b],[0,b]]),
   x,8.45,z,profile.tyres==='colour'?0xe36936:0x292a2d,.87,0,'sponge');
  // Conical web and open axle bore, with no shaft when the wheel is off.
  add(turned([[0,s],[0,b],[h,b],[h,b-.3],[h-depth+.6,b-.7],[h-depth,s+1],[h-depth+.6,s+.9],
    [h-depth+.6,s],[0,s]]),x,8.45,z,metal?0xa9b1b9:0x191c23,.3,metal?.73:.09);
  const hub=h-depth+.6;
  add(turned([[hub+.03,b-.68,.29],[hub-.53,s+1.05,.63],[hub+.14,s+.85,.81],[hub+.14,s,.47],
   [hub,s],[hub,s+.85],[hub-.6,s+1],[hub,b-.68]]),
   x,8.45,z,alloy,.29,metal?.69:.36);
  add(new T.TorusGeometry(s+.32,.065,6,32).rotateX(-Math.PI/2),x,8.45+hub+.14,z,0x15181f,.46,.17);
  add(new T.TorusGeometry(b-.24,.11,6,48).rotateX(-Math.PI/2),x,h+8.45,z,alloy,.24,.64);
  const mark=new T.TorusGeometry(b+(r-b)*.53,.145,6,10,.31).scale(1,1,.09).rotateX(-Math.PI/2);
  add(mark,x,h+8.47,z,0xf6c868,.72);
  add(new RoundedBoxGeometry(10,.25,2,1,.1),x,8.46,z+13,side<0?0xef4432:0xecf0ed,.56);
 }
 const tray=new T.Group();
 const mesh=new T.Mesh(mergeGeometries(parts),toolFinish());
 mesh.castShadow=mesh.receiveShadow=true;
 tray.add(mesh);
 return tray;
}

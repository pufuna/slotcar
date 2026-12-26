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
 const parts=[];
 function add(shape,x,y,z,color,roughness,metalness=0,pattern){
  const g=shape.index?shape.toNonIndexed():shape;
  finishVertices(g,{color:new T.Color(color),roughness,metalness,pattern});
  parts.push(g.translate(x,y,z));
 }
 const center=-61,z=221;
 add(new RoundedBoxGeometry(62,3.8,34,2,1.8),center,5.65,z,0x899aa5,.35,.68);
 add(new RoundedBoxGeometry(59,1.2,31,1,.6),center,7.85,z,0x29343e,.71);
 for(const side of [-1,1]){
  const x=center+side*14;
  const r=tyres.freshRadius-(side<0?tyres.leftLoss:tyres.rightLoss);
  const turned=profile=>new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),32);
  add(turned([[0,b],[0,r-.36],[.36,r],[h-.5,r],[h-.12,r-.14],[h,r-.48],[h,b],[0,b]]),
   x,8.45,z,profile.tyres==='colour'?0xe36936:0x292a2d,.87,0,'sponge');
  // Conical web and open axle bore, with no shaft when the wheel is off.
  add(turned([[0,s],[0,b],[h,b],[h,b-.3],[h-depth+.6,b-.7],[h-depth,s+1],[h-depth+.6,s+.9],
    [h-depth+.6,s],[0,s]]),x,8.45,z,metal?0xa9b1b9:0x191c23,.3,metal?.73:.09);
  add(new T.TorusGeometry(b-.24,.12,6,32).rotateX(-Math.PI/2),x,h+8.45,z,0xbec5ce,.24,.64);
  add(new RoundedBoxGeometry(10,.25,2,1,.1),x,8.46,z+13,side<0?0xef4432:0xecf0ed,.56);
 }
 const tray=new T.Group();
 const mesh=new T.Mesh(mergeGeometries(parts),toolFinish());
 mesh.castShadow=mesh.receiveShadow=true;
 tray.add(mesh);
 return tray;
}

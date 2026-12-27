import * as T from 'three';
import {wideFittings} from './bench-rings.js';
import {benchDetail} from './race-detail.js';

// Only limit rendering to the row and its illumination if
// all four corner rays reach the same opaque tabletop, inside the bevel.
// In row space the top is 978 × 710 mm, centred at z = -15 mm.
const clipToBench=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3();
export function coversView(camera,row,x){
 clipToBench.copy(row.matrixWorld).invert().multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
 for(const u of [-1,1])for(const v of [-1,1]){
  a.set(u,v,-1).applyMatrix4(clipToBench);
  b.set(u,v,1).applyMatrix4(clipToBench);
  if(!(a.y>0&&b.y<0))return false;
  a.lerp(b,a.y/(a.y-b.y));
  if(!(Math.abs(a.x-x)<479&&Math.abs(a.z+15)<345))return false;
 }
 return true;
}

const centre=new T.Vector3();
export function benchPixels(model,camera,height){
 centre.setFromMatrixPosition(model.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
 if(centre.z>=0)return Infinity;
 const span=170*model.scale.x*.001;
 return span*height*.5*camera.projectionMatrix.elements[5]/(camera.isOrthographicCamera?1:-centre.z);
}

// A pilot's active model always keeps its complete workings. The drawer
// and covered cars in other seats use the size of the actual render target.
export function benchPass(seats,drawer,camera,height,focus,draw){
 const active=[],wide=[];
 function show(model,open=false){
  if(!model?.visible||!model.setWear)return;
  const px=benchPixels(model,camera,height);
  const state=benchDetail(model,px<185?2:px<405?1:0,open);
  if(state)active.push(state);
 }
 try{
  for(const seat of seats.values()){
   wideFittings(seat.bench,camera,height,wide);
   if(seat!==focus||drawer)show(seat.main,seat.main?.getObjectByName('frame-contact')?.visible);
   show(seat.spare);
  }
  if(drawer)for(const model of drawer.children)if(model.userData.well)show(model,true);
  return draw();
 }finally{
  for(const mesh of wide)mesh.geometry.setDrawRange(0,mesh.userData.rings.count);
  for(const state of active)state.restore();
 }
}

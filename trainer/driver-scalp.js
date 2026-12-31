import {Vector3,MathUtils} from 'three';
import {inflateSync} from 'fflate';
import encoded from './driver-scalp-data.js';

let profiles;
// Sample in the same angular coordinates as the crown. Store the distance
// from the centre of the head, not a second copy of the face geometry.
export const around=56,steps=32,pitch=Math.PI/44;
export function scalpDirection(unit,a,phi,width){
 const r=Math.sin(phi);
 return unit.set(86*width*Math.sin(a)*r,95*Math.cos(phi),114*Math.cos(a)*r).normalize();
}

export function scalpPoint(p,id,a,phi,width){
 profiles??=inflateSync(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
 const depth=profiles,base=id*around*(steps+1);
 const aroundAngle=(a/(2*Math.PI)%1+1)%1*around;
 const left=Math.floor(aroundAngle),right=(left+1)%around;
 const step=Math.min(phi/pitch,steps-.00001),row=Math.floor(step);
 const i=base+row*around+left,j=base+row*around+right;
 const r=MathUtils.lerp(MathUtils.lerp(depth[i],depth[j],aroundAngle-left),
  MathUtils.lerp(depth[around+i],depth[around+j],aroundAngle-left),step-row);
 return scalpDirection(p,a,phi,width).multiplyScalar(56+r*.25);
}

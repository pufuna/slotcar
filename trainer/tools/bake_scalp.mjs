// Run node tools/bake_scalp.mjs after changing the head data or shape keys.
// Read exactly the same unposed vertices the race renderer uses.
import {steward} from '../marshal-model.js';
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'fflate';
import {Ray,Vector3,MathUtils} from 'three';

import {around,steps,pitch,scalpDirection} from '../driver-scalp.js';
import {haircut} from '../driver-hair.js';

const bin=y=>MathUtils.clamp(Math.floor((y+1)*20),0,39);
const unit=new Vector3();

function scalpProfile(points,faces,width){
 const rows=Array.from({length:40},()=>[]);
 const origin=new Vector3(.001,110,-9),ray=new Ray(origin,unit),hit=new Vector3();
 const bins=points.map(p=>bin((p.y-110)/p.distanceTo(origin)));
 for(let j=0;j<faces.length;j+=3){
  const i=faces[j],k=faces[j+1],l=faces[j+2];
  const a=points[i],b=points[k],c=points[l];
  if(Math.max(a.y,b.y,c.y)<18)continue;
  const lo=Math.min(bins[i],bins[k],bins[l]),hi=Math.min(39,1+Math.max(bins[i],bins[k],bins[l]));
  for(let n=lo;n<=hi;n++)rows[n].push(a,b,c);
 }
 const depth=new Float32Array(around*(steps+1));
 for(let k=0;k<=steps;k++)for(let i=0;i<around;i++){
  const a=2*Math.PI*i/around;
  const row=rows[bin(scalpDirection(unit,a,k*pitch,width).y)];
  // First intersection seen from inside the skull. The outside of the
  // ear is not the surface from which the hair grows.
  let distance=Infinity;
  for(let j=0;j<row.length;j+=3){
   if(ray.intersectTriangle(row[j],row[j+1],row[j+2],false,hit))
    distance=Math.min(distance,origin.distanceTo(hit));
  }
  depth[k*around+i]=Number.isFinite(distance)?distance:0;
 }
 return depth;
}


const data=new Uint8Array(48*around*(steps+1));
for(let id=0;id<48;id++){
 const {mesh,nearCount}=steward(id,true);
 const {index,attributes:{position,finish}}=mesh.geometry;
 const faces=index.array.subarray(0,nearCount).filter(i=>finish.getZ(i)===-6);
 const start=Math.min(...faces),end=Math.max(...faces);
 const points=Array.from({length:end-start+1},(_,i)=>
  new Vector3().fromBufferAttribute(position,start+i).multiplyScalar(1000));
 const depth=scalpProfile(points,faces.map(i=>i-start),haircut('short',id).x);
 for(let k=0;k<depth.length;k++){
  // The bottom of the chart under the face is outside the hair region.
  const r=k>=20*around&&Math.cos(2*Math.PI*k/around)>.47?90:depth[k];
  if(!(r>=56&&r<120))throw Error('Missing scalp at '+[id,k,r]);
  data[depth.length*id+k]=Math.round((r-56)*4);
 }
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
}
const encoded=Buffer.from(deflateSync(data,{level:9})).toString('base64');
const header='// CC0 MakeHuman HM08 head profiles. See docs/pilots-01420/ASSETS.md and tools/bake_scalp.mjs.';
writeFileSync(new URL('../driver-scalp-data.js',import.meta.url),header+"\nexport default '"+encoded+"';\n");
console.log('Scalp profiles',data.length,encoded.length);

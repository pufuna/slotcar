import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Two pressed ribbons. The section arches over each sphere and returns
// to the rivet land between pockets. r and z are measured from the pitch
// circle and the bearing midplane respectively, in millimetres.
export function ribbonCage({k,pitch,ball},count,detail){
 const pitchAngle=2*Math.PI/count,width=.273*k,eye=.207*k;
 const top=ball+.03*k,clear=.012*k,stock=.052*k;
 const segments=detail?12:6,steps=detail?6:3;
 const columns=[];
 // Distance to a radial plane is pitch*sin(theta). Parameterising the
 // arch by that distance keeps the inside clear of the rolling element.
 const edge=Math.asin(eye/top),land=Math.acos(clear/top);
 for(let i=0;i<=steps;i++){
  const a=edge+(land-edge)*i/steps;
  columns.push([Math.asin(top*Math.sin(a)/pitch),0,top*Math.cos(a)]);
 }
 columns.push([columns.at(-1)[0]+.047*k/pitch,0,clear]);
 const half=columns.slice();
 columns.unshift(...half.reverse().map(([a,d,z])=>[-a,d,z]));
 for(let i=1;i<segments;i++){
  const a=Math.PI*(i/segments-.5),u=eye*Math.sin(a);
  columns.push([Math.asin(u/pitch),eye*Math.cos(a),Math.sqrt(top*top-u*u)]);
 }
 columns.sort((a,b)=>a[0]-b[0]);
 const rows=[];
 for(let i=0;i<count;i++){
  for(const [a,d,z] of columns){
   const t=i*pitchAngle+a;
   rows.push({c:Math.cos(t),s:Math.sin(t),d,z});
  }
 }
 const pos=[],index=[];
 // A separate strip per face keeps a sharp edge around each aperture.
 for(const side of [1,-1]){
  function strip(a,b,hole=false){
   let first=-1,last=-1;
   for(let j=0;j<=rows.length;j++){
    const row=rows[j%rows.length];
    if(hole&&!row.d&&!rows[(j+1)%rows.length].d&&!rows[(j+rows.length-1)%rows.length].d){
     last=-1;continue;
    }
    const p=j===rows.length?first:pos.length/3;
    if(j<rows.length){
     if(!j)first=p;
     for(const f of [a,b]){
      const [r,z]=f(row);
      pos.push((pitch+r)*row.c,(pitch+r)*row.s,side*z);
     }
    }
    if(last>=0){
     if(side>0)index.push(last,last+1,p,p,last+1,p+1);
     else index.push(last,p,last+1,p,p+1,last+1);
    }
    last=p;
   }
  }
  for(const sign of [-1,1]){
   const inner=({d})=>sign<0?-width:d,outer=({d})=>sign<0?-d:width;
   const lo=f=>r=>[f(r),r.z],hi=f=>r=>[f(r),r.z+stock];
   strip(hi(inner),hi(outer));
   strip(lo(outer),lo(inner));
   strip(lo(inner),hi(inner),sign>0);
   strip(hi(outer),lo(outer),sign<0);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(index);
 g.computeVertexNormals();
 g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2));
 const pieces=[g];
 const rivet=new T.LatheGeometry([[0,-.106],[.079,-.096],[.097,-.071],[.097,.071],[.079,.096],[0,.106]]
  .map(([r,z])=>new T.Vector2(r*k,z*k)),detail?16:8).rotateX(Math.PI/2);
 // A lathe has a duplicate triangle on the axis at each end of a
 // closed blank. Keep only the real fan triangles at the two poles.
 const valid=[];
 for(let i=0;i<rivet.index.count;i+=3){
  const a=rivet.index.getX(i),b=rivet.index.getX(i+1),c=rivet.index.getX(i+2);
  if([a,b,c].filter(v=>v%6===0||v%6===5).length<2)valid.push(a,b,c);
 }
 rivet.setIndex(valid);
 for(let i=0;i<count;i++){
  const a=(i+.5)*pitchAngle;
  pieces.push(rivet.clone().translate(pitch,0,0).rotateZ(a));
 }
 return mergeGeometries(pieces);
}

import * as T from 'three';
import {count,edge} from './track.js';
import {stopLines} from './stop-zones.js';

// The 10 mm paint crosses the board, then folds over the guard rail.
// Keep the slot and the copper clear. The dark keyline helps on pale wood.
export const stopWidth=.010,unpainted=.012;
export function stopPaint(course){
 const lines=stopLines(course),vertices=[],colours=[],indices=[];
 const {mid,pitch,halfDeck,rail,road}=course;
 const ink=new T.Color(0x392914),yellow=new T.Color(0xffc307);
 const bands=[[-.007,ink],[-stopWidth/2,yellow],[stopWidth/2,ink],[.007]];
 function point(u,offset,h){
  const t=u*count,i=Math.floor(t);
  const a=edge(i,offset,h,road),b=edge(i+1,offset,h,road);
  return a.map((v,k)=>v+(b[k]-v)*(t-i));
 }
 // Make one batch per circuit. Follow the actual tessellated road on
 // inclines, including when a bridge edge crosses the slots obliquely.
 function strip(path){
  let last;
  const centres=path.map(([u,x,h])=>new T.Vector3(...point(u,x,h)));
  for(const [step,[u,x,h]] of path.entries()){
   // The same change of UV covers a different length on an inside
   // slot, outside slot or ramp. Measure the component perpendicular
   // to the stripe on the actual mesh, not on the centreline.
   const before=centres[Math.max(0,step-1)],after=centres[Math.min(path.length-1,step+1)];
   const across=after.clone().sub(before).normalize();
   let du=1/course.length;
   for(let iteration=0;iteration<3;iteration++){
    const delta=du*stopWidth/2;
    const tangent=new T.Vector3(...point(u+delta,x,h)).sub(new T.Vector3(...point(u-delta,x,h)));
    du*=stopWidth/tangent.cross(across).length();
   }
   const row=vertices.length/3;
   for(let j=0;j<3;j++){
    const colour=bands[j][1];
    for(const k of [j,j+1]){
     vertices.push(...point(u+bands[k][0]*du,x,h));
     colours.push(colour.r,colour.g,colour.b);
    }
    if(last!=null){
     const n=2*j,p=last+n,q=row+n;
     indices.push(p,p+1,q,q,p+1,q+1);
    }
   }
   last=row;
  }
 }
 for(const [i,marks] of lines.entries())for(const mark of marks){
  const x=(i-mid)*pitch,u=mark.u;
  for(const sign of [-1,1]){
   const adjacent=lines[i+sign];
   if(!adjacent){
    strip([[u,x+sign*unpainted,.0004],[u,sign*(rail-.0003),.0004],
     [u,sign*(rail-.0003),.0323],[u,sign*(halfDeck+.0003),.0323],
     [u,sign*(halfDeck+.0003),-.024]]);
    continue;
   }
   // Join homologous edges halfway between slots. On SYuT a second
   // overhanging lip only covers the outside lane. End that stripe locally.
   const other=adjacent.filter(p=>p.entry===mark.entry&&p.zone===mark.zone)
    .sort((a,b)=>Math.abs(a.u-u)-Math.abs(b.u-u))[0];
   const diff=other&&(Math.abs(other.u-u)*course.length<.4)?other.u-u:0;
   const steps=Math.max(1,Math.ceil(Math.abs(diff)*count*2));
   const path=[];
   for(let j=0;j<=steps;j++){
    const distance=unpainted+(.5*pitch-unpainted)*j/steps;
    path.push([u+diff*distance/pitch,x+sign*distance,.0004]);
   }
   strip(path);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.7,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const mesh=new T.Mesh(geometry,material);
 mesh.name='marshal-stop-lines';mesh.receiveShadow=true;
 return mesh;
}

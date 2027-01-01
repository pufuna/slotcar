import {BufferGeometry,Float32BufferAttribute} from 'three';
import {caseTag} from './joint-finish.js';

// Each row goes around the thin section of the rolled sheet, including
// the four chamfers. Share vertices along a face but never across its
// cut edges. The caps have their own normals, as do the exposed ends.
export function rolledCheek(side,rows){
 const position=[],uv=[],index=[];
 function vertex(point,shade){
  position.push(...point);uv.push(caseTag,shade);
 }
 function triangle(a,b,c){
  if(side>0)index.push(a,b,c);
  else index.push(a,c,b);
 }
 const shade=[1,1.08,.88,.68,.48,.68,.88,1.08];
 for(let k=0;k<8;k++){
  const j=(k+1)%8;
  for(let i=0;i<rows.length;i++){
   const a=position.length/3;
   vertex(rows[i][k],shade[k]);vertex(rows[i][j],shade[k]);
   if(i){
    triangle(a-2,a,a+1);
    triangle(a-2,a+1,a-1);
   }
  }
 }
 for(const i of [0,rows.length-1]){
  const a=position.length/3;
  for(const p of rows[i])vertex(p,.89);
  for(let k=1;k<7;k++){
   if(i===0)triangle(a,a+k,a+k+1);
   else triangle(a,a+k+1,a+k);
  }
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(position,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(index);
 g.computeVertexNormals();
 return g;
}

// X-12. Preserve the existing elliptical ferrite seat and solder lands.
// Estimated cuts from the Cahoza 230, 231 and 232 photos. The drive end
// has a small half round. On the light cans the brush end also opens up.
export function x12Cheek(side,width,height,half,code){
 const rows=[],b=.035,r=1.55,arc=Math.asin(r/height);
 const back=code==='ul'?2.54:code==='u'?2.19:0;
 const round=(y,r)=>Math.sqrt(Math.max(0,1-(y/r)**2));
 const point=(a,t,z)=>[side*(width-3+(3-.58*t)*Math.cos(a)),(height-.48*t)*Math.sin(a),z-half];
 function row(a){
  const y=height*Math.sin(a);
  const lip=half-r*round(y,r);
  const base=-half+back*round(y,code==='ul'?5.46:4.83);
  const inset=b/.58;
  rows.push([point(a,0,base+b),point(a,0,lip-b),point(a,inset,lip),
   point(a,1-inset,lip),point(a,1,lip-b),point(a,1,base+b),
   point(a,1-inset,base),point(a,inset,base)]);
 }
 const sweep=Math.PI/2-arc;
 for(let i=0;i<11;i++)row(-Math.PI/2+sweep*i/11);
 // Sample by polar angle so the notch stays round right up to the edge.
 for(let i=0;i<=14;i++)row(Math.asin(r*Math.sin(Math.PI*(i/14-.5))/height));
 for(let i=1;i<=11;i++)row(arc+sweep*i/11);
 return rolledCheek(side,rows);
}

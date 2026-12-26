import {BufferGeometry} from 'three';

// Index a subset of the original vertices. A distant car still uses the
// painted shell's UVs, its normal field and the current deformed arches.
const distant=new WeakMap();
function samples(last,stride,keep=()=>false){
 const out=[0];
 for(let i=1;i<last;i++)if(i%stride===0||keep(i))out.push(i);
 out.push(last);
 return out;
}
function grid(width,rows,cols,emit){
 for(let y=1;y<rows.length;y++)for(let x=1;x<cols.length;x++){
  const a=rows[y-1]*width,b=rows[y]*width;
  emit(a+cols[x-1],a+cols[x],b+cols[x-1],b+cols[x],y);
 }
}
function simplified(g,push){
 const p=g.parameters;
 if(g.type==='SphereGeometry'&&p.widthSegments>=24){
  const rows=samples(p.heightSegments,3),cols=samples(p.widthSegments,4);
  grid(p.widthSegments+1,rows,cols,(a,b,c,d,y)=>{
   if(y!==1||p.thetaStart>0)push(b,a,d);
   if(y!==rows.length-1||p.thetaStart+p.thetaLength<Math.PI)push(a,c,d);
  });
 }else if(g.type==='TubeGeometry'&&p.tubularSegments>=18){
  grid(p.radialSegments+1,samples(p.tubularSegments,3),samples(p.radialSegments,2),
   (a,b,c,d)=>{push(a,c,b);push(c,d,b)});
 }else if(g.userData.loft){
  const {width,arch,glass}=g.userData.loft,pos=g.attributes.position;
  // Retain every arch station, rolled edge and skirt fold. Align the
  // window pass with the same triangles as the opaque paint mask.
  const rows=samples(pos.count/width-1,3,i=>Math.abs(pos.getX(i*width)-arch)<14);
  const cols=samples(width-1,3,i=>i<=6||i>=width-7);
  grid(width,rows,cols,(a,b,c,d)=>{
   if(glass&&(pos.getX(a)>33||pos.getX(d)<-53||pos.getZ(a)>30||pos.getZ(d)<-30))return;
   push(a,b,d);push(a,d,c);
  });
 }else return false;
 return true;
}

export function prepareShell(mesh,parts){
 const original=mesh.geometry,indices=[];
 let base=0;
 const push=(a,b,c)=>indices.push(base+a,base+b,base+c);
 for(const part of parts){
  if(!simplified(part,push))for(const i of part.index.array)indices.push(base+i);
  base+=part.attributes.position.count;
 }
 if(indices.length>=original.index.count)return;
 const low=new BufferGeometry();
 for(const [name,attr] of Object.entries(original.attributes))low.setAttribute(name,attr);
 low.setIndex(indices);
 // The original owns the alternate index, including on context loss.
 original.addEventListener('dispose',()=>low.dispose());
 distant.set(mesh,{mesh,original,low});
}
export function shellParts(car){
 const parts=[];
 car.traverse(o=>{const part=distant.get(o);if(part)parts.push(part)});
 return parts;
}

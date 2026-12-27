import * as T from 'three';

// Each full turn has one copy of each vertex per meridian. Keep the end
// meridian at the UV seam. At desk distance, stride over every second
// meridian, preserving the original profile, normals and material channels.
// Threaded gears have a different topology and must keep every tooth.
export function fittingRanges(mesh,parts){
 const geometry=mesh.geometry,full=geometry.index;
 let saved=0;
 const columns=parts.map(g=>{
  if(g.type!=='LatheGeometry')return 0;
  const {segments,points,phiLength}=g.parameters;
  if(segments<20||segments>36||segments%2||phiLength!==Math.PI*2)return 0;
  saved+=g.index.count/2;
  return points.length;
 });
 if(saved<full.count*.15)return;
 // One immutable GPU index buffer. Both passes share the same vertices.
 const count=full.count,indices=new full.array.constructor(count*2-saved);
 indices.set(full.array);
 let offset=0,i=count;
 for(const [j,g] of parts.entries()){
  const stride=columns[j];
  if(!stride){
   for(const k of g.index.array)indices[i++]=offset+k;
  }else{
   for(let m=0;m<g.parameters.segments;m+=2)for(let k=0;k<stride-1;k++){
    const a=offset+m*stride+k,b=a+2*stride;
    indices[i++]=a;indices[i++]=b;indices[i++]=a+1;
    indices[i++]=b+1;indices[i++]=a+1;indices[i++]=b;
   }
  }
  offset+=g.attributes.position.count;
 }
 geometry.setIndex(new T.BufferAttribute(indices,1));
 geometry.setDrawRange(0,count);
 geometry.computeBoundingSphere();
 mesh.userData.rings={count,wide:count-saved};
}

const centre=new T.Vector3();
// Change ranges only for the render pass. Picking always sees the full
// indexed surface, even after an interrupted render or a camera switch.
export function wideFittings(bench,camera,height,changed){
 if(!bench?.fittings?.length||!(height>0))return;
 const scale=camera.projectionMatrix.elements[5]*height*.0005;
 for(const mesh of bench.fittings){
  const g=mesh.geometry,s=g.boundingSphere;
  centre.copy(s.center).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  const nearest=camera.isOrthographicCamera?1:-centre.z-s.radius*.001;
  // A 24 mm bottle projects to under 37 pixels at this distance.
  if(nearest<=0||scale/nearest>1.5)continue;
  const {count,wide}=mesh.userData.rings;
  g.setDrawRange(count,wide);changed.push(mesh);
 }
}

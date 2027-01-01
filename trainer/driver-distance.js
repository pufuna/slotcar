import {BufferAttribute} from 'three';

// Index a coarser shell on the same rings. Leave the wrist open for the
// anatomical hand. Both forearm resolutions have an even ring size.
// All joints, weights, colours and normals still come from the original mesh.
export function distanceRings(out,base,rows,n,around,step=1,openBase=false){
 const last=rows-1;
 let prev=base;
 for(let row=1;row<=last;row++){
  if(row%step&&row<last)continue;
  const cur=base+row*n;
  for(let i=0;i<around;i++){
   const j=Math.round(i*n/around),k=Math.round((i+1)*n/around)%n;
   out.push(prev+j,prev+k,cur+j,cur+j,prev+k,cur+k);
  }
  prev=cur;
 }
 for(let i=2;i<around;i++){
  const j=Math.round(i*n/around),k=Math.round((i-1)*n/around);
  if(!openBase)out.push(base,base+j,base+k,prev,prev+k,prev+j);
  else if(i%2===0)out.push(prev,prev+k,prev+j,prev,prev+j,prev+Math.round((i+1)*n/around));
 }
}

export function distantPart(out,part,base,rings,n,surface){
 const rows=rings.length,panel=part==='handle';
 // Preserve only the grip and trigger contact surfaces on the controller.
 // Skipping rings flattens the lever, and a four-sided handle pulls the
 // plastic several millimetres away from the curled fingers.
 if(surface===-21||surface===-22)return distanceRings(out,base,rows,n,n);
 // Keep facial features, the shirt outline and the narrow bands at their
 // original resolution. Skip the tiny countersinks on the controller.
 if(panel&&rows<4&&rings[0][1]<4)return;
 const outline=part==='head'||part==='eyes'||part.startsWith('iris')||part==='torso'||part.startsWith('arm');
 const sides=Math.max(4,Math.round(n/(panel||part.endsWith('Knob')?3:2)));
 distanceRings(out,base,rows,n,outline?n:sides,outline||rows<4?1:2);
}

// Two ranges, one index buffer and one draw. Ignore the second topology
// when averaging normals or the highlights would change even up close.
export function driverRanges(geometry,main,reduced){
 const Type=geometry.attributes.position.count<65535?Uint16Array:Uint32Array;
 const joined=new Type(main.length+reduced.length);
 joined.set(main);joined.set(reduced,main.length);
 geometry.setIndex(new BufferAttribute(joined.subarray(0,main.length),1));
 geometry.computeVertexNormals();
 geometry.setIndex(new BufferAttribute(joined,1));
 geometry.setDrawRange(0,main.length);
 return main.length;
}

// Project the 120 mm face plate at the resting grip depth, ignoring hand
// tremor. Keep close lenses sharp on small displays and use the actual
// drawing buffer for high DPI and supersampled views.
export function driverDetail(rig,camera,centre,height,selected=false){
 const {mesh,nearCount}=rig,g=mesh.geometry;
 const e=camera.matrixWorldInverse.elements;
 const depth=camera.isOrthographicCamera?1:-(e[2]*centre.x+e[6]*centre.y+e[10]*centre.z+e[14]);
 const px=.12*mesh.scale.x*camera.projectionMatrix.elements[5]*Math.max(1080,height)/(2*Math.max(.01,depth));
 const far=g.drawRange.start!==0;
 // The full-length view is for inspecting the stance. The remote
 // controller would otherwise switch off details on the nearer legs.
 const reduce=!selected&&px<(far?84:74);
 if(rig.lenses)rig.lenses.visible=!reduce;
 // The fine edge hairs contribute less than a fraction of a pixel
 // in the distant row. Keep the opaque locks in both topologies.
 if(rig.strands)rig.strands.visible=!reduce;
 if(far!==reduce)g.setDrawRange(reduce?nearCount:0,reduce?g.index.count-nearCount:nearCount);
}

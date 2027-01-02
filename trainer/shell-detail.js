import {BufferAttribute,BufferGeometry} from 'three';

// Index a subset of the original vertices. A distant car still uses the
// painted shell's UVs, its normal field and the current deformed arches.
const distant=new WeakMap();
function indexView(original,indices){
 const low=new BufferGeometry();
 for(const [name,attr] of Object.entries(original.attributes))low.setAttribute(name,attr);
 low.setIndex(indices);
 original.addEventListener('dispose',()=>low.dispose());
 return low;
}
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
 // Keep the full painted body and its matching glass at middle distance.
 distant.set(mesh,{mesh,original,low:indexView(original,indices),panel:parts.some(p=>p.userData.loft)});
}
export function shellParts(car){
 const parts=[];
 car.traverse(o=>{const part=distant.get(o);if(part)parts.push(part)});
 return parts;
}

// Preserve the turned cross-section, both end rings and the UV seam.
// The shorter index skips angular stations only. In particular the
// tread, the hub and the conical rim still meet at the same angles.
// Motor and pickup cables use the same grid order. They can also skip
// alternate sides of each section, retaining the seam and the two ends.
// Keep just the ranges until a model actually enters the middle view.
const turns=new WeakMap();
// A single-step stamped sheet has two flat caps and three strips
// per edge (bevel, wall, bevel). Only use this layout for intact,
// indexed Three.js extrusions with small, symmetric edge radii.
function sheetWall(g){
 const p=g.parameters.options,wall=g.groups[1];
 return p.bevelSegments===1&&p.bevelEnabled!==false&&!p.extrudePath&&!p.bevelOffset&&
  (p.steps??1)===1&&p.bevelSize>0&&p.bevelSize<=.08&&p.bevelThickness>0&&p.bevelThickness<=.08&&
  g.groups.length===2&&wall.materialIndex===1&&wall.count>0&&wall.count%18===0&&
  g.index?.count===g.attributes.position.count&&wall.start+wall.count===g.index.count;
}
function reducible(g){
 if(g.userData.toothRing)return true;
 if(g.type==='ExtrudeGeometry')return sheetWall(g);
 if(g.type==='TorusGeometry'){
  const p=g.parameters;
  // Only full rings, not the deformed loops used for copper windings.
  return p.radius>2*p.tube&&p.arc===2*Math.PI&&p.tubularSegments>=32&&p.tubularSegments%2===0;
 }
 if(g.type==='CylinderGeometry'){
  const p=g.parameters;
  return p.radiusTop>0&&p.radiusBottom>0&&p.heightSegments===1&&p.thetaLength===2*Math.PI&&
   p.radialSegments>=20&&p.radialSegments%2===0&&g.index?.count===p.radialSegments*(p.openEnded?6:12);
 }
 if(g.type==='TubeGeometry')return g.userData.lead||g.userData.phaseLead;
 return g.type==='LatheGeometry'&&g.parameters.segments>=24&&g.parameters.segments%2===0;
}
export function registerTurns(geometry,parts){
 if(!parts.some(reducible))return geometry;
 let index=0,base=0;
 const ranges=[];
 for(const part of parts){
  if(part.userData.macroOnly){
   // Moulded numerals are part of the near batch. Omit their complete
   // relief without cutting a hole in the web beneath them.
   ranges.push({index,omit:part.index.count,saved:part.index.count});
  }else if(part.userData.toothRing){
   const {pitch,keep}=part.userData.toothRing;
   const length=part.index.count;
   ranges.push({index,length,pitch,keep,saved:length/pitch*(pitch-keep.length)});
  }else if(part.type==='ExtrudeGeometry'&&sheetWall(part)){
   const wall=part.groups[1];
   ranges.push({index:index+wall.start,wall:wall.count,saved:wall.count/3*2});
  }else if(part.type==='CylinderGeometry'&&reducible(part)){
   const length=part.index.count;
   ranges.push({index,length,sides:part.parameters.radialSegments,saved:length/2});
  }else if(part.type==='TorusGeometry'&&reducible(part)){
   const {radialSegments:rows,tubularSegments:cols}=part.parameters;
   ranges.push({index,base,rows,cols,ring:true,saved:3*rows*cols});
  }else if(part.type!=='ExtrudeGeometry'&&reducible(part)){
   const p=part.parameters,wire=part.type==='TubeGeometry';
   const rows=wire?p.tubularSegments:p.segments;
   const cols=wire?p.radialSegments:p.points.length-1;
   const stride=wire?2:1,turnStep=part.userData.turnStep??2;
   const saved=6*(rows*cols-Math.ceil(rows/turnStep)*Math.ceil(cols/stride));
   ranges.push({index,base,rows,cols,stride,turnStep,saved});
  }
  index+=part.index.count;
  base+=part.attributes.position.count;
 }
 turns.set(geometry,{ranges});
 return geometry;
}

function alternate(original,ranges){
 const source=original.index.array;
 const saved=ranges.reduce((n,r)=>n+r.saved,0);
 const index=new source.constructor(source.length-saved);
 let from=0,to=0;
 for(const {index:start,base,rows,cols,stride,turnStep,omit,wall,length,pitch,keep,sides,ring} of ranges){
  // Preserve every unrelated part in the batch.
  index.set(source.subarray(from,start),to);
  to+=start-from;
  if(omit){from=start+omit;continue}
  if(sides){
   // Pair adjacent side quads. Each cap has a separate centre for
   // every triangle and opposite winding on the bottom face.
   const cap=start+6*sides;
   from=start+length;
   for(let i=start;i<cap;i+=12){
    index[to++]=source[i];index[to++]=source[i+1];index[to++]=source[i+8];
    index[to++]=source[i+1];index[to++]=source[i+10];index[to++]=source[i+8];
   }
   for(let i=cap;i<from;i+=6){
    const lower=i>=cap+3*sides;
    index[to++]=source[lower?i+3:i];index[to++]=source[lower?i+1:i+4];index[to++]=source[i+2];
   }
   continue;
  }
  if(ring){
   // Torus rows run around the wire, columns around its main axis.
   // Preserve the entire small cross-section and its normals.
   for(let i=0;i<rows;i++)for(let j=0;j<cols;j+=2){
    const b=base+i*(cols+1)+j,a=b+cols+1;
    index[to++]=a;index[to++]=b;index[to++]=a+2;
    index[to++]=b;index[to++]=b+2;index[to++]=a+2;
   }
   from=start+6*rows*cols;
   continue;
  }
  if(keep){
   // Each strip on the rim has one indexed quad per angular step.
   // Read the two outer edges of each run, including the closing seam.
   from=start+length;
   for(let i=start;i<from;i+=6*pitch)for(let k=0;k<keep.length;k++){
    const a=i+6*keep[k],b=i+6*((keep[k+1]??pitch)-1);
    index[to++]=source[a];index[to++]=source[b+1];index[to++]=source[b+2];
    index[to++]=source[a];index[to++]=source[b+2];index[to++]=source[a+5];
   }
   continue;
  }
  if(wall){
   // Keep the entire front and back faces. Connect their original rim
   // vertices directly, including every hole and the countersinks.
   // Each strip stores (a,b,d), (b,c,d) in the extrusion's winding.
   from=start+wall;
   for(let i=start;i<from;i+=18){
    index[to++]=source[i];index[to++]=source[i+1];index[to++]=source[i+14];
    index[to++]=source[i+1];index[to++]=source[i+16];index[to++]=source[i+14];
   }
   continue;
  }
  for(let i=0;i<rows;i+=turnStep){
   const advance=Math.min(turnStep,rows-i)*(cols+1);
   for(let j=0;j<cols;j+=stride){
    const a=base+i*(cols+1)+j,b=a+advance,step=Math.min(stride,cols-j);
    index[to++]=a;index[to++]=b;index[to++]=a+step;
    index[to++]=b+step;index[to++]=a+step;index[to++]=b;
   }
  }
  from=start+6*rows*cols;
 }
 index.set(source.subarray(from),to);
 return indexView(original,new BufferAttribute(index,1));
}
export function runningParts(car){
 const parts=[];
 car.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const original=mesh.geometry;
  if(reducible(original)&&!turns.has(original))registerTurns(original,[original]);
  const plan=turns.get(original);
  if(!plan)return;
  const low=plan.low??=alternate(original,plan.ranges);
  parts.push({mesh,original,low});
 });
 return parts;
}

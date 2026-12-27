import {Box3,Frustum,Matrix4,Vector3} from 'three';

// Short longitudinal blocks keep bends tight. Never split the deck across
// lanes. All strips, both rails and the underside share one visibility test.
const step=12,maxRuns=4;
const decks=new WeakMap();

// The strips are in local hall coordinates. Repack only triangle order,
// once, before upload. Original normals, UVs and vertex buffers stay intact.
export function indexDeck(room,segments,strips){
 const boxes=Array.from({length:Math.ceil(segments/step)},()=>new Box3());
 const point=new Vector3();
 const parts=strips.map(([mesh,paths])=>{
  const {index,attributes:{position}}=mesh.geometry;
  const stride=index.count/segments,perPath=stride/paths;
  const source=index.array.slice();
  for(let i=0;i<boxes.length;i++){
   const first=i*step,n=Math.min(step,segments-first);
   let k=first*stride;
   for(let p=0;p<paths;p++){
    const start=(p*segments+first)*perPath;
    index.array.set(source.subarray(start,start+n*perPath),k);
    k+=n*perPath;
   }
   for(let j=first*stride;j<k;j++){
    boxes[i].expandByPoint(point.fromBufferAttribute(position,index.array[j]));
   }
  }
  const ranges=Array.from({length:maxRuns},()=>({start:0,count:0,materialIndex:0}));
  return {mesh,stride,materials:[mesh.material],original:mesh.geometry.groups,
   groups:Array.from({length:maxRuns+1},(_,n)=>ranges.slice(0,n))};
 });
 for(const box of boxes)box.expandByScalar(.001);
 decks.set(room,{segments,boxes,parts,projection:new Matrix4(),frustum:new Frustum(),
  runs:Array.from({length:maxRuns},()=>({first:0,end:0}))});
}

// Called with the race camera after updateMatrixWorld. Keep off-screen
// casters whenever the light is rendering its own view of the table.
export function drawDeck(room,camera,shadows,draw){
 const deck=decks.get(room);
 if(!deck||shadows.enabled&&(shadows.autoUpdate||shadows.needsUpdate))return draw();
 const {segments,boxes,parts,projection,frustum,runs}=deck;
 room.updateWorldMatrix(true,false);
 projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(room.matrixWorld);
 frustum.setFromProjectionMatrix(projection);
 let size=0;
 for(let i=0;i<boxes.length;i++){
  if(!frustum.intersectsBox(boxes[i]))continue;
  const first=i*step;
  // Bridge small gaps and cap draw calls even on a winding custom track.
  if(!size||size<maxRuns&&first>runs[size-1].end+step)runs[size++].first=first;
  runs[size-1].end=Math.min(segments,first+step);
 }
 let visible=0;
 for(let i=0;i<size;i++)visible+=runs[i].end-runs[i].first;
 if(visible>=segments*.9)return draw();
 try{
  for(const {mesh,stride,groups,materials} of parts){
   const ranges=groups[size];
   for(let i=0;i<size;i++){
    const {first,end}=runs[i];
    ranges[i].start=first*stride;
    ranges[i].count=(end-first)*stride;
   }
   mesh.geometry.groups=ranges;
   mesh.material=materials;
  }
  return draw();
 }finally{
  for(const {mesh,materials,original} of parts){
   mesh.material=materials[0];
   mesh.geometry.groups=original;
  }
 }
}

// Count actual buffer payloads, with both indexed and plain geometry.
// Does not include textures, WebGL driver allocations or the cars.
import {bench} from './pit-bench.js';
import {presets,checkDesk} from './pit-parts.js';
import {createHash} from 'node:crypto';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

console.log('box,mode,meshes,triangles,vertices,attribute_bytes,index_bytes,total_bytes,largest_index,wide_triangles');
for(const [id,p] of presets.entries())for(const active of [true,false]){
 const b=bench(checkDesk(p),'Пилот',2,'blue',active);
 let meshes=0,tris=0,wide=0,vertices=0,attributes=0,indices=0,largest=0;
 const hash=process.argv.includes('--ordered')?createHash('sha256'):null;
 b.traverse(m=>{
  if(!m.isMesh)return;
  const {attributes:a,index}=m.geometry;
  meshes++;vertices+=a.position.count;
  const count=m.userData.rings?.count??index?.count??a.position.count;
  tris+=count/3;
  wide+=(m.userData.rings?.wide??count)/3;
  if(index){
   indices+=index.array.byteLength;
   for(const i of index.array)largest=Math.max(largest,i);
  }
  for(const [key,attr] of Object.entries(a)){
   attributes+=attr.array.byteLength;
   if(!hash)continue;
   const expanded=new Float32Array(count*attr.itemSize);
   for(let j=0;j<count;j++){
    const i=index?index.getX(j):j;
    for(let k=0;k<attr.itemSize;k++)expanded[j*attr.itemSize+k]=attr.getComponent(i,k);
   }
   hash.update(key).update(expanded);
  }
 });
 console.log([id,active?'desk':'room',meshes,tris,vertices,attributes,indices,attributes+indices,largest,wide].join(','));
 if(hash)console.error(id,active,hash.digest('hex'));
}

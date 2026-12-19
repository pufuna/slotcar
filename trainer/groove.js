import * as T from 'three';
import {section} from './lanes.js';
import {edge,count} from './track.js';

// Russian rules §5.1.3, dimensions in metres. The braid starts 2 mm either side of centre.
export const slotWidth=.004,slotDepth=.009;

// Disconnected running surfaces. Do not triangulate the mouth of a slot.
// U stays continuous across the gaps for lane markings, light maps and rubber.
export function groovedDeck(road,material,{halfDeck,mid,lanes,pitch}=section()){
 const deck=new T.Group();
 function strips(name,pairs,mat){
  const n=2*(count+1)*pairs.length;
  const pos=new Float32Array(n*3),uv=new Float32Array(n*2);
  const indices=new (n>65535?Uint32Array:Uint16Array)(pairs.length*count*6);
  let p=0,k=0;
  for(const pair of pairs)for(let i=0;i<=count;i++){
   if(i<count){
    indices[k++]=p;indices[k++]=p+1;indices[k++]=p+2;
    indices[k++]=p+1;indices[k++]=p+3;indices[k++]=p+2;
   }
   for(const [off,h] of pair){
    pos.set(edge(i,off,h,road),p*3);
    uv[2*p]=.5+off/(2*halfDeck);uv[2*p+1]=i/count*72;p++;
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setIndex(new T.BufferAttribute(indices,1));geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mat);mesh.name=name;deck.add(mesh);
  mesh.receiveShadow=mesh.castShadow=name==='running-surface';
 }
 const top=[],inside=[];
 let left=-halfDeck;
 for(let i=0;i<lanes;i++){
  const center=(i-mid)*pitch,a=center-slotWidth/2,b=center+slotWidth/2;
  top.push([[left,0],[a,0]]);
  inside.push([[a,0],[a,-slotDepth]],[[a,-slotDepth],[b,-slotDepth]],[[b,-slotDepth],[b,0]]);
  left=b;
 }
 top.push([[left,0],[halfDeck,0]]);
 strips('running-surface',top,material);
 strips('slot-lining',inside,new T.MeshStandardMaterial({color:0x241914,roughness:.96,side:T.DoubleSide}));
 return deck;
}

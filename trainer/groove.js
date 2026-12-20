import * as T from 'three';
import {section} from './lanes.js';
import {edge,count} from './track.js';

// Russian rules §5.1.3, dimensions in metres. The braid starts 2 mm either side of centre.
export const slotWidth=.004,slotDepth=.009;

// The physics paths still have all 2,400 steps. Only skip equally spaced
// sections on a straight with constant grade and constant lateral offset.
// Keep the original neighbours on both ends for vertex normals and use
// exactly the same stations for the deck, grooves, underside and rails.
export function deckStations(road){
 const straight=new Uint8Array(count+1),keep=[0];
 for(let i=1;i<count;i++){
  const a=road[i-1],p=road[i],b=road[(i+1)%count];
  straight[i]=Math.abs(a.x+b.x-2*p.x)<1e-12&&Math.abs(a.y+b.y-2*p.y)<1e-12&&
   Math.abs(a.z+b.z-2*p.z)<1e-12&&Math.abs(a.nx-b.nx)<1e-12&&Math.abs(a.nz-b.nz)<1e-12&&
   Math.abs(a.nx-p.nx)<1e-12&&Math.abs(a.nz-p.nz)<1e-12;
 }
 for(let i=1;i<count;i++){
  if(i-keep.at(-1)<32&&straight[i-1]&&straight[i]&&straight[i+1])continue;
  keep.push(i);
 }
 keep.push(count);
 return keep;
}

// One path per independent strip. Keep the top edges of adjacent strips
// separate to leave an opening for the guide. The lining uses a single
// U section per lane, with shared bottom corners and baked cavity shading.
export function deckStrip(road,stations,paths,halfDeck,lining=false){
 const step=paths[0].length,n=step*stations.length*paths.length;
 const pos=new Float32Array(n*3);
 const uv=halfDeck&&!lining?new Float32Array(n*2):null;
 const tint=lining?new Uint8Array(n*3):null;
 const size=paths.length*(stations.length-1)*(step-1)*6;
 const indices=new (n>65535?Uint32Array:Uint16Array)(size);
 let p=0,k=0;
 for(const path of paths)for(const i of stations){
  for(let j=0;j<step;j++){
   const [off,h]=path[j];
   pos.set(edge(i,off,h,road),p*3);
   if(lining)tint.fill(h===0?255:24,p*3,p*3+3);
   else if(uv){
    uv[2*p]=.5+off/(2*halfDeck);
    // Keep the distance markings, light maps and rubber atlas registered
    // to the original centreline station, including the lap seam.
    uv[2*p+1]=i/count*72;
   }
   if(i<count&&j<step-1){
    indices[k++]=p;indices[k++]=p+1;indices[k++]=p+step;
    indices[k++]=p+1;indices[k++]=p+1+step;indices[k++]=p+step;
   }
   p++;
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(pos,3));
 geo.setIndex(new T.BufferAttribute(indices,1));
 if(lining)geo.setAttribute('color',new T.BufferAttribute(tint,3,true));
 else{
  if(uv)geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.computeVertexNormals();
 }
 return geo;
}

export function groovedDeck(road,material,{halfDeck,mid,lanes,pitch}=section(),stations=deckStations(road)){
 const deck=new T.Group(),top=[],inside=[];
 let left=-halfDeck;
 for(let i=0;i<lanes;i++){
  const center=(i-mid)*pitch,a=center-slotWidth/2,b=center+slotWidth/2;
  top.push([[left,0],[a,0]]);
  inside.push([[a,0],[a,-slotDepth],[b,-slotDepth],[b,0]]);
  left=b;
 }
 top.push([[left,0],[halfDeck,0]]);
 const surface=new T.Mesh(deckStrip(road,stations,top,halfDeck),material);
 surface.name='running-surface';surface.receiveShadow=surface.castShadow=true;
 const slot=new T.Mesh(deckStrip(road,stations,inside,halfDeck,true),
  new T.MeshBasicMaterial({color:0x332820,vertexColors:true,side:T.DoubleSide}));
 slot.name='slot-lining';
 deck.add(surface,slot);
 return deck;
}

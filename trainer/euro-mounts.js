import {solder,tubeFinish} from './joint-finish.js';
import * as T from 'three';
import {skirtEdge} from './mould-profile.js';

// Plan coordinates from the catalogue views in EQUIPMENT.md. Rear first.
// [station X, cut length in mm, Z of each solder joint on the side pan].
// On the open ES-24 front blade the inboard end is cantilevered.
const seats={
 es24:{
  h16:[[-33.5,7.2,38.4,33.6],[32,6.4,38.4]],
  horky:[[-35,6.6,38.4,34.2],[29,6.8,38.4]],
  dubick:[[-33,8.7,38.4],[42,6.5,38.4]]
 },
 es32:{
  horky:[[-33,7.1,38,32],[32,6.6,38,32.5]],
  dubick:[[-32,7.6,38,31.5],[30,7,38]],
  salon:[[-31.5,8.1,37.36,32],[23.25,8.7,37.35,32]],
  genesis:[[-35,6.3,36.5,32.8],[18.5,6.5,36,32.8]]
 }
};

export const pinViews=['pinAll','pinFront','pinRear','pinFrontOpen','pinRearOpen'];
export function euroMounts(id,frame){
 const layout=seats[id];
 if(!layout)return null;
 const [sx,sy,sz]=id==='es32'?[.81,.89,.77]:[1,1,1];
 const radius=.65,bore=.36,wire=.29,end=39.75,y=1.815+radius/sy;
 const stations=(layout[frame]??layout.horky).map(([x,length,...joints])=>{
  // Same lower skirt as loftShell. Leave the point inside the inner lip.
  const edge=skirtEdge(x);
  const depth=length-.35,shaft=depth+(edge-end)*sz;
  return {x,length,joints,edge,depth,shaft};
 });
 return {sx,sy,sz,radius,bore,wire,end,y,stations};
}

// Turn in physical mm before mapping back to the stretched shell grid.
function turn(k,side,path){
 return new T.LatheGeometry(path.map(([r,z])=>new T.Vector2(r,z)),28)
  .rotateX(side*Math.PI/2).scale(1/k.sx,1/k.sy,1/k.sz);
}
export function bodyPin(k,p,side){
 const r=k.wire,a=-p.shaft;
 return turn(k,side,[[0,a],[.06,a+.08],[r,a+1.05],[r,-.11],[.36,-.04],
  [.72,-.04],[.8,.01],[.83,.08],[.8,.16],[.68,.23],[.44,.28],[0,.3]])
  .translate(p.x,k.y,side*p.edge);
}

function fillet(k,sign){
 // A wetting curve on either side of the tube. Each ellipse becomes
 // narrower towards the crown so even its inner edge clears the bore.
 const rings=[[.08,-.71],[.7,-.69],[.76,-.65],[.7,-.615],[.48,-.57],
  [.31,-.49],[.21,-.39],[.15,-.28],[.115,-.14],[.09,-.06],[0,-.055]];
 const g=new T.LatheGeometry(rings.map(([x,y])=>new T.Vector2(x,y)),20);
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++){
  const r=rings[i%rings.length][0];
  if(r)pos.setZ(i,pos.getZ(i)*(.34+.53*r)/r);
 }
 g.computeVertexNormals();
 return solder(g).translate(.56,0,0).rotateY(sign<0?Math.PI:0).scale(1/k.sx,1/k.sy,1/k.sz);
}
export function fitEuroMounts(k,{add,brass,steel,ink}){
 const {radius:r,bore:b}=k;
 for(const p of k.stations)for(const side of [-1,1]){
  const a=-p.length;
  const rings=p.joints.flatMap(z=>[-1.42,-.75,-.29,0,.29,.75,1.42].map(d=>(z-k.end)*k.sz+d))
   .filter(z=>z>a+.06&&z<-.06).sort((a,b)=>a-b).map(z=>[r,z]);
  const tube=turn(k,side,[[b,a+.05],[b+.05,a],[r-.06,a],[r,a+.06],
   ...rings,[r,-.06],[r-.06,0],[b+.05,0],[b,-.05]]);
  add(brass,tubeFinish(tube,k,p,side),p.x,k.y,side*k.end);
  // The inside of the bore receives very little room light.
  add(ink,turn(k,side,[[b,-.05],[b,a+.05]]),p.x,k.y,side*k.end);
  for(const z of p.joints)for(const sign of [-1,1])add(steel,fillet(k,sign),p.x,k.y,side*z);
 }
}

// The pin geometry is batched for racing. Only one pin is isolated on
// the bench. Keep the extraction distance and camera on the same axis.
export function inspectPin(car,view){
 if(!pinViews.includes(view))return null;
 const mesh=car.getObjectByName('sill-pins');
 const k=mesh?.userData.mounts;
 if(!k)return null;
 if(view==='pinAll')return {mesh,shift:0};
 const i=view.startsWith('pinFront')?1:0,p=k.stations[i];
 const open=view.endsWith('Open'),shift=open?p.shaft+2.5:0;
 const z=(k.end*k.sz-p.length+p.edge*k.sz+shift)/2;
 return {mesh,p,z,open,shift:shift/k.sz,group:mesh.geometry.groups[2*i+1]};
}

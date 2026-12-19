// node lead-fit.mjs > lead-fit.csv
// Probe both sides with the body in place. All tests are in the local
// unscaled mm system of one strip. The 6 g stack encloses smaller cuts.
import {Box3,Matrix4,Triangle,Vector3} from 'three';
import assert from 'node:assert/strict';
import {buildModel} from './model.js';
import {frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

function sample(car,p,side){
 const {width:w,angle,x,z,sx,sy,sz,cuts,seat,thickness}=p;
 const l=cuts[0].length,h=cuts.at(-1).bottom+thickness;
 const lo=new Vector3(-l/2,seat+.012,-w/2),hi=new Vector3(l/2,h,w/2);
 const box=new Box3(lo,hi),triangle=new Triangle();
 const frame=car.getObjectByName('chassis');
 const inverse=new Matrix4().makeRotationY(side*angle)
  .multiply(new Matrix4().makeTranslation(-x,0,-z*side))
  .multiply(new Matrix4().makeScale(sx,sy,sz))
  .multiply(frame.matrixWorld.clone().invert());
 const cols=Math.ceil(l*6),rows=Math.ceil(w*6),support=new Uint8Array(cols*rows);
 const clashes=new Set(),bounds=new Box3();
 const points=[];
 car.getObjectByName('ballast').visible=false;
 frame.parent.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,mat=inverse.clone().multiply(o.matrixWorld);
  const pos=g.attributes.position;
  if(!g.boundingBox)g.computeBoundingBox();
  bounds.copy(g.boundingBox).applyMatrix4(mat);
  if(bounds.max.y<seat-.01||bounds.min.y>hi.y||bounds.max.x<lo.x||bounds.min.x>hi.x||bounds.max.z<lo.z||bounds.min.z>hi.z)return;
  for(let i=0;i<pos.count;i++){
   points[i]??=new Vector3();
   points[i].fromBufferAttribute(pos,i).applyMatrix4(mat);
  }
  const at=i=>points[g.index?g.index.getX(i):i];
  for(let i=0;i<(g.index?.count??pos.count);i+=3){
   const a=at(i),b=at(i+1),c=at(i+2);
   const maxY=Math.max(a.y,b.y,c.y),minY=Math.min(a.y,b.y,c.y);
   if(maxY<seat-.005||minY>hi.y||Math.min(a.x,b.x,c.x)>hi.x||Math.max(a.x,b.x,c.x)<lo.x||
    Math.min(a.z,b.z,c.z)>hi.z||Math.max(a.z,b.z,c.z)<lo.z)continue;
   if(maxY>lo.y&&box.intersectsTriangle(triangle.set(a,b,c))){
    clashes.add((o.name||o.parent.name||'body')+'-'+(o.material.color?.getHexString()||''));continue;
   }
   if(minY<seat-.005||maxY>seat+.005||!o.userData.frameCount||i>=o.userData.frameCount)continue;
   // Count contact only on coplanar top faces of the actual stamping.
   const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-ex*dz;
   if(Math.abs(det)<.00001)continue;
   for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const u=((k+.5)/cols-.5)*l-a.x,v=((j+.5)/rows-.5)*w-a.z;
    const r=(u*ez-v*ex)/det,s=(v*dx-u*dz)/det;
    if(r>=-1e-6&&s>=-1e-6&&r+s<=1.000001)support[j*cols+k]=1;
   }
  }
 });
 car.getObjectByName('ballast').visible=true;
 return {area:support.reduce((s,n)=>s+n,0)/support.length,clashes:[...clashes]};
}
console.log('model,frame,drive,shape,position,grams,lead_mm,strip_mm,width_mm,side1_pct,side2_pct,contacts');
let failed=0;
for(const id of ['prod24','prod32','es24','es32','f132'])for(const [frame] of frameList(id)){
 for(const drive of id==='prod32'?['dc','bldc']:[undefined])for(const shape of [0,1,2]){
  for(const position of ['front','middle','rear']){
   const p=tunedProfile(id,null,{frame,drive,ballast:6,position,frontBar:1.3,rearBar:1.3,torsion:1.4,brace:1.6},shape);
   const b=p.kit.lead;
   const car=buildModel(id,shape?'s'+shape+':mint':'mint',false,null,false,p.setup);
   car.updateMatrixWorld(true);
   const a=sample(car,b,-1),c=sample(car,b,1);
   console.log([id,frame,p.setup.drive,shape,position,b.grams,b.thickness,b.cuts[0].length.toFixed(3),b.width.toFixed(3),
    (100*a.area).toFixed(2),(100*c.area).toFixed(2),[...new Set([...a.clashes,...c.clashes])].join('|')].join(','));
   if(a.clashes.length+c.clashes.length>0||Math.min(a.area,c.area)<.8)failed++;
  }
 }
}
assert.equal(failed,0);

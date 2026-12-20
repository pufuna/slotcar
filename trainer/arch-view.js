import {archRadius,archFit,rearStation} from './shell-fit.js';
import {drives} from './drive.js';

// Keep an undeformed copy of only the cut and shoulder around each rear
// arch. The painted skin and dark return must follow the same crease.
function patches(id,body){
 const radius=drives[id].radius,well=archRadius(radius);
 const stretch=id==='es32'?.89/.81:1;
 const out=[];
 for(const mesh of body){
  if(mesh.name!==id+'-lexan'&&mesh.name!=='shell-liner')continue;
  const g=mesh.geometry,pos=g.attributes.position,points=[];
  for(let i=0;i<pos.count;i++){
   const x=(pos.getX(i)-rearStation)/stretch,y=pos.getY(i),z=pos.getZ(i);
   if(Math.abs(x)>8||Math.abs(z)<38)continue;
   const h=y-radius-Math.sqrt(well*well-x*x);
   if(h<-.16||h>=6)continue;
   const along=Math.cos(x*Math.PI/16)**2;
   const weight=along*(1-Math.max(0,h)/6)**2;
   points.push({i,y,z,weight});
  }
  if(points.length)out.push({g,pos,points});
 }
 return out;
}

export function archView(id,body,car){
 const sy=car.scale.y*1000,sz=car.scale.z*1000;
 const tyres={wheels:car.getObjectByName('rear-wheels').userData.kit,leftLoss:0,rightLoss:0};
 let stock,lastL=0,lastR=0,dropL=0,dropR=0;
 return d=>{
  if(!lastL&&!lastR&&!(d.foldL||d.foldR))return;
  tyres.leftLoss=car.userData.leftLoss??0;
  tyres.rightLoss=car.userData.rightLoss??0;
  const l=archFit(id,d,tyres,-1),r=archFit(id,d,tyres,1);
  if(lastL===l.fold&&lastR===r.fold&&dropL===l.drop&&dropR===r.drop)return;
  lastL=l.fold;lastR=r.fold;dropL=l.drop;dropR=r.drop;
  stock??=patches(id,body);
  for(const {g,pos,points} of stock){
   for(const {i,y,z,weight} of points){
    const fit=z<0?l:r;
    pos.setY(i,y-weight*fit.drop/sy);
    pos.setZ(i,z-Math.sign(z)*weight*fit.inward/sz);
   }
   pos.needsUpdate=true;
   g.computeVertexNormals();
  }
 };
}

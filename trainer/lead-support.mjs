import {Box3,Matrix4,Triangle,Vector3} from 'three';

// Subtract a top-face triangle from each remaining convex polygon.
// Any residual area is unsupported, even a thin slot between sample points.
// Test the full bounding rectangle, including the stock removed at the
// rounded corners. Short and half-gram cuts lie inside this same rectangle.
function area(poly){
 let sum=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length];
  sum+=a.x*b.z-a.z*b.x;
 }
 return Math.abs(sum)*.5;
}
function subtract(open,a,b,c){
 const edge=(u,v,p)=>(v.x-u.x)*(p.z-u.z)-(v.z-u.z)*(p.x-u.x);
 const orient=Math.sign(edge(a,b,c));
 if(!orient)return open;
 const rest=[];
 for(let polygon of open){
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const keep=[],clip=[];
   let p=polygon.at(-1),d=orient*edge(u,v,p);
   for(const q of polygon){
    const e=orient*edge(u,v,q);
    if((d<0)!==(e<0)){
     const t=d/(d-e);
     const mid={x:p.x+t*(q.x-p.x),z:p.z+t*(q.z-p.z)};
     keep.push(mid);clip.push(mid);
    }
    (e<0?keep:clip).push(q);
    p=q;d=e;
   }
   if(area(keep)>1e-12)rest.push(keep);
   polygon=clip;
   if(polygon.length<3)break;
  }
 }
 return rest;
}

export function leadSupport(car,p,side){
 const {width:w,angle,x,z,sx,sy,sz,cuts,seat,thickness}=p;
 const l=cuts[0].length,h=cuts.at(-1).bottom+thickness;
 const lo=new Vector3(-l/2,seat+.012,-w/2),hi=new Vector3(l/2,h,w/2);
 const box=new Box3(lo,hi),triangle=new Triangle();
 const frame=car.getObjectByName('chassis');
 const inverse=new Matrix4().makeRotationY(side*angle)
  .multiply(new Matrix4().makeTranslation(-x,0,-z*side))
  .multiply(new Matrix4().makeScale(sx,sy,sz))
  .multiply(frame.matrixWorld.clone().invert());
 let open=[[lo,{x:lo.x,z:hi.z},hi,{x:hi.x,z:lo.z}]];
 const clashes=new Set(),bounds=new Box3();
 const points=[];
 const group=car.getObjectByName('ballast'),visible=group.visible;
 group.visible=false;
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
   if(open.length)open=subtract(open,a,b,c);
  }
 });
 group.visible=visible;
 return {area:1-open.reduce((s,poly)=>s+area(poly),0)/(w*l),clashes:[...clashes]};
}

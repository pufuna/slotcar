// Plan views in mm, x towards the guide. The two halves of each flexure
// are mirrored about the spine. Windows are open all the way through.
import * as T from 'three';
import {euroFrame} from './euro-frame.js';
import {formulaFrame} from './formula-frame.js';
import {productionFrame} from './production.js';

export function stamping(outline,windows=[],thickness=.82,bevel=.075){
 const points=path=>path.map(([x,z])=>new T.Vector2(x,z));
 const shape=new T.Shape(points(outline));
 for(const hole of windows)shape.holes.push(new T.Path(points(hole)));
 return new T.ExtrudeGeometry(shape,{depth:thickness,bevelThickness:bevel,bevelSize:bevel,
  bevelSegments:1}).rotateX(Math.PI/2).translate(0,thickness,0);
}

export function buildFrame(id,{setup,add,box,steel,brass,titanium,ink,rod,xs,edge,y,rear,ctx}){
 const formula=id==='f132',production=id.startsWith('prod'),open=id==='es24';
 const design=setup?.frame;
 const spring=new T.MeshStandardMaterial({color:0x544d42,metalness:.24,roughness:.36});
 function sheet(material,outline,holes=[],base=.92,h=.82){
  add(material,stamping(outline,holes,h),0,base,0);
  ctx.beginPath();
  for(const path of [outline,...holes]){
   ctx.moveTo(...path[0]);
   for(const p of path.slice(1))ctx.lineTo(...p);
   ctx.closePath();
  }
  ctx.fill('evenodd');
 }
 if(formula)return formulaFrame(design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,xs,edge,y,rear});
 if(!production)euroFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,rear});
 else{
  const tongue=64;
  // Neck under the guide nut, with a fork cut down its centre.
  sheet(steel,[[tongue-21,-4],[tongue-15,-6],[tongue-6,-3.3],[tongue,-5],
   [tongue+5,-2],[tongue+5,2],[tongue,5],[tongue-6,3.3],[tongue-15,6],[tongue-21,4]],
   [[[tongue-19,-.6],[tongue-6,-.6],[tongue-6,.6],[tongue-19,.6]]],2,.65);
  productionFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,spring});
 }
 for(const s of [-1,1]){
  // Body tubes, soldered ends and transverse stops on the floating side pans.
  for(const x of xs){
   const length=open?(x>0?6.8:8.7):10.2;
   if(open&&x>0)box(titanium,x,1.35,s*35.4,4,.83,6.6);
   add(brass,rod(.82,length),x,y,s*(edge-1-length/2));
   add(ink,rod(.46,.19),x,y,s*(edge-.98));
   for(const a of [2.4,length-.62]){
    const bead=new T.SphereGeometry(1,16,10);
    if(open){
     const p=bead.attributes.position;
     for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      const pool=1+.1*Math.sin(7*u+4*w+x)*Math.cos(6*v+a);
      p.setXYZ(i,u*pool*(1-.38*v),v*pool,w*pool);
     }
     bead.computeVertexNormals();
    }
    add(steel,bead.scale(1.73,1.15,1.15),x,y-.5,s*(edge-a));
   }
  }
  if(!production)continue;
  // Rear cradle and folded cheeks. Bearings are flush with the axle holes.
  const z=s*15;
  const foot=[[rear.x-4,12],[rear.x+3,12],[-25,10],[-19,7],[-19,16],[rear.x-4,16]];
  sheet(steel,foot.map(([x,z])=>[x,z*s]));
  const cheek=stamping([[-4,1],[9,1],[7,4],[4,rear.y-1],[3,rear.y+2.5],
   [1,rear.y+3.45],[-2,rear.y+3.45],[-4,rear.y+1]],[],1);
  add(steel,cheek.rotateX(-Math.PI/2),rear.x,0,z+.5);
  add(brass,rod(3.13,3.8),rear.x,rear.y,z);
  add(ink,rod(2.07,4),rear.x,rear.y,z);
 }
 if(production)box(steel,rear.x-4,2,0,1.15,2,31);
}

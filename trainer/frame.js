import {hawkClass,productionFrameClass} from './frame-family.js';
// Plan views in mm, x towards the guide. The two halves of each flexure
// are mirrored about the spine. Windows are open all the way through.
import * as T from 'three';
import {wingChassis} from './wing-frame.js';
import {laminateFrame} from './laminate-frame.js';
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

export function buildFrame(id,{setup,add,box,metal,steel,brass,titanium,ink,rod,xs,edge,y,rear,ctx}){
 const formula=id==='f132',production=productionFrameClass(id),open=id==='es24';
 const design=setup?.frame;
 const spring=new T.MeshStandardMaterial({color:0x544d42,metalness:.24,roughness:.36});
 function sheet(material,outline,holes=[],base=.92,h=.82,form){
  const g=stamping(outline,holes,h);
  add(material,form?form(g):g,0,base,0);
  ctx.beginPath();
  for(const path of [outline,...holes]){
   ctx.moveTo(...path[0]);
   for(const p of path.slice(1))ctx.lineTo(...p);
   ctx.closePath();
  }
  ctx.fill('evenodd');
 }
 if(id==='g7')return wingChassis(design,{sheet,stamping,add,box,rod,metal,steel,brass,titanium,ink,rear,xs,edge,y});
 if(id==='junior24')return laminateFrame(design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,rear,xs,edge,y});
 if(formula)return formulaFrame(design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,xs,edge,y,rear});
 if(production)return productionFrame(id,design??(hawkClass(id)?'c1':'c26'),
  {sheet,stamping,add,box,rod,steel,brass,titanium,spring,rear,xs,edge,y,brace:setup?.brace,torsion:setup?.torsion,frontBar:setup?.frontBar,rearBar:setup?.rearBar});
 euroFrame(id,design,{sheet,stamping,add,box,rod,steel,brass,titanium,ink,spring,rear});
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
 }
}

import {euroMounts,fitEuroMounts} from './euro-mounts.js';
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
 const formula=id==='f132',production=productionFrameClass(id);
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
 fitEuroMounts(euroMounts(id,design),{add,brass,steel,ink});
}

import * as T from 'three';
import {cutLip} from './shell-fit.js';

// Sweep a row across a cut. All positions are in mould units, so the
// existing wing, trim length, arch damage and ride transforms still apply.
function strip(rows){
 const p=[],index=[],width=rows[0].length;
 for(const row of rows)for(let j=0;j<width;j++){
  const i=p.length/3;
  p.push(...row[j]);
  if(j&&i>=width)index.push(i-width-1,i-1,i,i-width-1,i,i-width);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));
 g.setIndex(index);
 g.computeVertexNormals();
 return g;
}

// The skirt cut rolls into the unpainted underside. Keep the extreme
// inner edge at exactly the same location used in the rubbing test.
export function skirtCut(path,rival){
 return strip(path.map(([x,y,z])=>{
  const side=Math.sign(z);
  const end=[x,y-cutLip,z-side*cutLip];
  return rival?[[x,y,z],end]:[[x,y,z],[x,y-cutLip*.83,z-side*cutLip*.28],end];
 }));
}

export function splitterCut(outline){
 return strip(outline.map(([x,z])=>{
  const y=1.18+(x-82)*.031;
  return [[x,y,z],[x,y-.12,z]];
 }));
}

// Cut the opening below the wing with two radiused corners. The pinstripe
// is a band in the sheet, sharing the boundary of the paint on both sides.
// No coincident colour decal, separate panel or cap across the open back.
export function rearCut(add,paint,accent,edge,rival){
 const sill=1.35,z=38.425,y=28.72,r=3.55;
 const nodes=[];
 for(const sign of [-1,1]){
  const side=[];
  for(const height of [sill,4.2,14,20,y-r]){
   side.push([sign*z,height,sign,0,40.95-z]);
  }
  const steps=rival?6:15;
  for(let i=1;i<=steps;i++){
   const a=Math.PI*.5*i/steps,c=Math.cos(a),s=Math.sin(a);
   // The aperture is circular at the corners, the moulded outside has a
   // tighter shoulder. Intersect each radial with its rounded rectangle.
   const width=((c/(r+40.95-z))**8+(s/(r+34.35-y))**8)**(-1/8);
   side.push([sign*(z-r+r*c),y-r+r*s,sign*c,s,width-r]);
  }
  nodes.push(...(sign<0?side:side.reverse()));
 }
 function at([z,y,nz,ny,w],t){
  const u=t/w;
  // Shallow formed return, tucked inside the existing rear envelope.
  return [-85+.39*(1-u)**3,y+ny*t,z+nz*t];
 }
 const band=p=>.18+.41*p[3];
 add(paint,strip(nodes.map(p=>[at(p,0),at(p,.24)])));
 add(accent,strip(nodes.map(p=>[at(p,.24),at(p,.24+band(p))])));
 add(paint,strip(nodes.map(p=>[at(p,.24+band(p)),at(p,p[4]*.6),at(p,p[4])])));
 add(edge,strip(nodes.map(p=>{
  const [x,y,z]=at(p,0);
  return [[x,y,z],[x+.072,y-.09*p[3],z-.09*p[2]],[x+.22,y-.1*p[3],z-.1*p[2]]];
 })));
}

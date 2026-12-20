import {BufferGeometry,Float32BufferAttribute} from 'three';
import {stamping} from './frame.js';
import {euroHousing} from './euro-field.js';

// Physical mm in the motor's own axial section. The two faces have
// different radii but share the same horizontal limits at each seam.
function sector(side,inside,outside,low,high,length,bevel,mm){
 const shape=[];
 for(const sign of [1,-1]){
  const r=sign>0?outside-bevel:inside+bevel;
  const from=Math.asin((low+bevel)/r),to=Math.asin((high-bevel)/r);
  const steps=Math.max(2,Math.ceil((to-from)/.029));
  for(let i=0;i<=steps;i++){
   const a=from+(to-from)*(sign>0?i:steps-i)/steps;
   shape.push([side*r*Math.cos(a),r*Math.sin(a)]);
  }
 }
 const depth=length-2*bevel;
 return stamping(shape,[],depth,bevel).rotateX(-Math.PI/2)
  .translate(0,0,depth/2).scale(1/mm,1/mm,1/mm);
}

// Join the two radii at each height. A single triangulated end cap
// would bridge the curved axle notch when the lip is drawn back.
function curvedStrap(side,{inside,outside,height},half,relief,mm){
 const data=[],b=.018,steps=80;
 function triangle(a,b,c){
  if(side>0)data.push(...a,...b,...c);
  else data.push(...a,...c,...b);
 }
 let prev;
 for(let i=0;i<=steps;i++){
  const y=height*(i/steps-.5);
  const lip=half-relief*Math.max(0,1-(y/2.1)**2)**2;
  const point=(r,z)=>[side*Math.sqrt(r*r-y*y)/mm,y/mm,z/mm];
  const row=[point(outside,b-half),point(outside,lip-b),point(outside-b,lip),point(inside+b,lip),
   point(inside,lip-b),point(inside,b-half),point(inside+b,-half),point(outside-b,-half)];
  if(prev)for(let k=0;k<8;k++){
   const j=(k+1)%8;
   triangle(prev[k],row[k],row[j]);triangle(prev[k],row[j],prev[j]);
  }
  if(i===0||i===steps)for(let k=1;k<7;k++){
   if(i===0)triangle(row[0],row[k],row[k+1]);else triangle(row[0],row[k+1],row[k]);
  }
  prev=row;
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(data,3));
 g.computeVertexNormals();
 return g;
}

export function fitEuroField({pack,shaft,mm,half,pinionZ,bore,pair,axle,part,combine,field,strap,mbox}){
 const can=euroHousing(pack),radius=can.outside;
 // The shaft axis intersects the gear plane at the pitch centre.
 // Relieve only the drive end of the rear cheek. The rotor, pinion,
 // mesh and performance calculations stay at the same locations.
 const angle=-shaft.rotation.y;
 const limit=pinionZ*mm+(pair.center-radius*Math.cos(angle)-axle/2-.16)/Math.sin(angle);
 const relief=Math.max(0,half*mm-limit);
 const edge=pack.height/2;
 for(const side of [-1,1]){
  let cursor=-edge;
  const seams=[];
  const sections=pack.shares.map((share,i)=>{
   const from=cursor;
   if(i){
    const inner=Math.sqrt(bore*bore-from*from),outer=Math.sqrt((can.inside-.023)**2-from*from);
    seams.push([side*(outer+inner)/2,from,-pack.length/2,outer-inner]);
   }
   cursor+=share*pack.height;
   return sector(side,bore,can.inside-.023,from+(i?.011:0),
    cursor-(i===pack.shares.length-1?0:.011),pack.length,.012,mm);
  });
  const pole=part(shaft,'field-segments',combine(sections),field);
  pole.userData={side,count:sections.length,code:pack.code,seams};
  const sheet=curvedStrap(side,can,half*mm,side<0?relief:0,mm);
  const cheek=part(shaft,'field-strap',sheet,strap);
  cheek.userData={side,can:pack.can,relief:side<0?relief:0,radius,inside:can.inside};
  // Narrow solder lands at the ends of the open straps meet the
  // pressed drive plate and brush-end fingers, outside the winding.
  for(const sign of [-1,1])for(const end of [-1,1]){
   const y=sign*3.65,from=5.56,to=(Math.sqrt(can.inside**2-(y*mm)**2)+.07)/mm;
   mbox(strap,side*(from+to)/2,y,end*(half-.24),to-from,.46,.54);
  }
 }
}

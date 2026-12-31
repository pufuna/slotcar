import {MathUtils} from 'three';
const {smoothstep}=MathUtils;

// Relax the helix and the lower corner of the ear on the deformed
// head. Keep the original vertex order and all facial motion keys.
let neighbourhood;
function rings(faces,points){
 const list=new Map();
 for(let i=0;i<points.byteLength/31;i++){
  const x=Math.abs(points.getInt16(i*31,true))/128;
  const y=points.getInt16(i*31+2,true)/128,z=points.getInt16(i*31+4,true)/128;
  if(x>65&&z<3&&z> -36&&y>53&&y<116)list.set(i,new Set());
 }
 for(let k=0;k<faces.length;k+=3){
  for(let n=0;n<3;n++){
   const row=list.get(faces[k+n]);
   if(row)row.add(faces[k+(n+1)%3]).add(faces[k+(n+2)%3]);
  }
 }
 return [...list].map(([i,s])=>[i,[...s]]);
}
export function fitEar(data,start,{faces,points},id){
 const rows=neighbourhood??=rings(faces,points);
 const delta=new Float32Array(rows.length*3);
 for(const gain of [.58,.39]){
  let j=0;
  for(const [i,adjacent] of rows){
   const base=3*(i+start);
   const x=Math.abs(data[base])*1000,y=data[base+1]*1000,z=data[base+2]*1000;
   const w=smoothstep(x,67,76)*(1-smoothstep(z,-7,4))*smoothstep(z,-36,-29);
   const rim=.38+.61*Math.max(smoothstep(x,78,83),smoothstep(y,95,107),1-smoothstep(y,60,74));
   for(let axis=0;axis<3;axis++){
    let sum=0;
    for(const n of adjacent)sum+=data[3*(start+n)+axis];
    delta[j++]=gain*w*rim*(sum/adjacent.length-data[base+axis]);
   }
  }
  j=0;
  for(const [i] of rows){
   const p=3*(i+start);
   for(let axis=0;axis<3;axis++)data[p+axis]+=delta[j++];
  }
 }
 // Sculpt in ear-local millimetres. Positive u runs towards the back
 // of the head. Move the free rim more than the attached skull behind
 // it, without creating a separate piece along the cheek.
 const hang=3.45+1.15*Math.sin(.82+1.45*id);
 const flare=.84*Math.sin(id*1.72+.65);
 for(const [i] of rows){
  const k=3*(i+start);
  const x=Math.abs(data[k])*1000,y=data[k+1]*1000,u=-data[k+2]*1000;
  const cover=smoothstep(x,65,73)*smoothstep(u,0,6)*(1-smoothstep(u,29,34))*
    smoothstep(y,54,63)*(1-smoothstep(y,105,114));
  if(!cover)continue;
  const pulse=(a,b,w,h)=>Math.exp(-(((u-a)/w)**2+((y-b)/h)**2));
  // Root of the helix, tragus, antitragus and notch. The tragus folds
  // back over the canal. The opposite lip turns up from the lobule.
  const tragus=pulse(6.6,80.8,3.8,4.2);
  const notch=pulse(8.35,76.4,2.4,2.1);
  const lower=pulse(13.3,74,3.95,2.85);
  const crus=pulse(9.2,89.8-.17*(u-9),5.5,2.24);
  const ridge=pulse(21.3+.16*(y-86),85.5,3.28,8.2);
  const hollow=pulse(25.1+.05*(y-87),89,2.18,10.8);
  const branch=pulse(16.4+.22*(y-95),96,2.53,6.1);
  const lobe=pulse(11,63,8.6,8.3);
  const free=smoothstep(x,69,79);
  const lift=2.64*tragus-.61*notch+1.88*lower+1.6*crus+
    free*(ridge*1.31-hollow*1.82+branch*1.32+flare);
  data[k]+=Math.sign(data[k])*.001*cover*lift;
  data[k+1]+=.001*cover*(1.15*lower+.54*tragus-.38*notch-hang*lobe+free*smoothstep(y,93,106));
  data[k+2]+=.001*cover*(-1.65*tragus+1.03*ridge-.82*lobe-.65*free);
 }
 let top=103;
 for(const [i] of rows){
  const k=3*(i+start);
  if(Math.abs(data[k])>.077&&data[k+2]<-.006&&data[k+2]>-.031)top=Math.max(top,data[k+1]*1000);
 }
 return top;
}


// One local subdivision step at the helix, tragus and free lobe. Compute
// connectivity only once. Adjacent triangles share the same new vertex
// even where this patch meets the original head.
let patch;
function rimPatch({faces,points},offset){
 const active=new Set();
 for(const [i] of neighbourhood){
  const x=Math.abs(points.getInt16(31*i,true))/128;
  const h=points.getInt16(31*i+2,true)/128,u=-points.getInt16(31*i+4,true)/128;
  const rim=x>78&&u>4&&(h>98||u>23||h<71);
  const root=x>70&&h>102&&h<111&&u>12&&u<27;
  const bowl=x>66&&h<85&&u>4&&u<14;
  if(rim||root||bowl)active.add(i);
 }
 const indices=[],splits=new Map(),edges=[];
 function split(a,b){
  const key=Math.min(a,b)*offset+Math.max(a,b);
  let edge=splits.get(key);
  if(!edge){
   edge={a,b,index:offset+edges.length};
   edges.push(edge);splits.set(key,edge);
  }
  return edge.index;
 }
 for(let i=0;i<faces.length;i+=3){
  let a=faces[i],b=faces[i+1],c=faces[i+2];
  if(!active.has(a)){
   if(active.has(b))[a,b,c]=[b,c,a];
   else if(active.has(c))[a,b,c]=[c,a,b];
   else{indices.push(a,b,c);continue}
  }
  const ab=split(a,b),ca=split(c,a);
  indices.push(a,ab,ca);
  if(active.has(b)||active.has(c)){
   const bc=split(b,c);
   indices.push(b,bc,ab,c,ca,bc,ab,bc,ca);
  }else indices.push(ab,b,c,c,ca,ab);
 }
 const rings=new Map();
 for(const i of active)rings.set(i,new Set());
 for(const e of edges)rings.set(e.index,new Set());
 for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
  const ring=rings.get(indices[i+k]);
  if(ring)ring.add(indices[i+(k+1)%3]).add(indices[i+(k+2)%3]);
 }
 const rows=[...rings].map(([i,s])=>[i,[...s]]);
 return {indices:new Uint16Array(indices),edges,rows};
}

export function roundEars(tools,start,head){
 const {indices,edges,rows}=patch??=rimPatch(head,tools.count()-start);
 const data=tools.positions();
 tools.finish(0,0,-6);
 for(const {a,b} of edges){
  const i=3*(a+start),j=3*(b+start);
  tools.vertex(500*(data[i]+data[j]),500*(data[i+1]+data[j+1]),500*(data[i+2]+data[j+2]),0,1);
  const ink=tools.pigments();
  for(let k=0;k<3;k++)ink[3*(tools.count()-1)+k]=.5*(ink[i+k]+ink[j+k]);
 }
 // Fair the refined patch with its boundary fixed to the cheek.
 const next=new Float32Array(rows.length*3);
 const points=tools.positions();
 for(const factor of [.72,.61,.52,.33]){
  let n=0;
  for(const [i,ring] of rows){
   const k=3*(start+i);
   for(let axis=0;axis<3;axis++){
    let total=0;
    for(const j of ring)total+=points[3*(start+j)+axis];
    next[n++]=points[k+axis]+factor*(total/ring.length-points[k+axis]);
   }
  }
  n=0;
  for(const [i] of rows){
   for(let axis=0;axis<3;axis++)points[3*(start+i)+axis]=next[n++];
  }
 }
 tools.finish();
 return indices;
}

// A continuous relief field on the visible surface, in millimetres. The
// lower fork crosses the concha. The taller branch follows the outer rim.
// Keep this field in the same rest coordinates as the actual cartilage.
export const earMaterial=`
 float earHeight=0.;
 vec3 pinna(vec3 skin,vec3 p,float nearby){
  float x=abs(p.x),u=-p.z,h=p.y;
  float ear=smoothstep(63.,71.,x)*smoothstep(-2.,5.,u)*(1.-smoothstep(29.,36.,u))
     *smoothstep(50.,61.,h)*(1.-smoothstep(104.,112.,h));
  float rise=h-87.;
  float bowl=spot(vec2((u-13.)/8.2,(h-82.)/6.4));
  float canal=spot(vec2((u-10.7+.23*(h-81.))/3.42,(h-81.3)/4.32));
  float front=spot(vec2((u-6.55)/2.96,(h-80.1)/3.3));
  float notch=spot(vec2((u-8.6)/1.9,(h-75.8)/2.1));
  float lip=spot(vec2((u-13.35)/3.27,(h-74.)/2.39));
  float path=u-21.42-.156*rise+.026*rise*rise;
  float ridge=spot(vec2(path/2.69,(h-83.)/9.9));
  float root=spot(vec2((u-10.4)/6.7,(h-89.+.39*(u-9.))/1.86));
  float high=spot(vec2((u-18.7-.41*(95.-h))/2.17,(h-96.)/6.));
  float low=spot(vec2((u-16.7)/5.5,(h-92.7+.21*(u-16.7))/1.63));
  float fossa=spot(vec2((u-14.2)/2.36,(h-96.7)/2.05));
  float rim=length(vec2((u-16.95-.17*rise)/11.54,(h-90.)/16.1));
  float arc=smoothstep(74.,94.,h+min(8.,u-12.));
  float edge=spot(vec2((rim-.969)/.16,0.))*arc;
  float groove=spot(vec2((rim-.695)/.136,0.))*arc;
  float scapha=spot(vec2((u-24.76-.12*rise+.007*rise*rise)/1.47,(h-87.)/10.2));
  float lobe=spot(vec2((u-11.)/6.4,(h-65.)/6.3));
  float fold=max(groove,scapha);
  float relief=1.15*ridge+.85*root+.85*high+.62*low-.61*fossa+1.12*edge-.89*fold;
  earHeight=ear*nearby*(relief+.92*front+.78*lip-.54*notch-.81*canal);
  vec3 warm=vec3(.044,-.052,-.049)+vec3(.082,-.025,-.03)*(edge+front+lobe);
  float shade=.29*bowl+.53*canal+.23*notch+.15*fossa+.34*fold;
  return skin*(1.+ear*(warm-shade+nearby*(.085*relief+.16*front+.15*lip+.13*lobe)));
 }
`;

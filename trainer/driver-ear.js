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
export function fitEar(data,start,{faces,points}){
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
 let top=103;
 for(const [i] of rows){
  const k=3*(i+start);
  if(Math.abs(data[k])>.077&&data[k+2]<-.006&&data[k+2]>-.031)top=Math.max(top,data[k+1]*1000);
 }
 return top;
}

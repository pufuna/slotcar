// node marshal-sweep.mjs > zones.csv
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {circuit,venues,count,edge,laneNumber} from './track.js';
import {stopPaint,stopWidth} from './stop-paint.js';
import {stopLines} from './stop-zones.js';
import {checkMarshal} from './marshal.js';
import {Session} from './simulation.js';

function stopsAt(s,distance){
 s.s=distance;s.deslot();s.out=1.36;
 const heat={grids:[[s]],active:0,contacts:[{touching:new Set()}],stops:[[]],tick:37};
 checkMarshal(heat);
 return !!heat.stoppage;
}

function measure(course,lines){
 const paint=stopPaint(course),g=paint.geometry;
 const at=i=>new Vector3().fromBufferAttribute(g.attributes.position,i);
 const paths=lines.map((_,i)=>course.road.map((p,j)=>new Vector3(...edge(j,(i-course.mid)*course.pitch,0,course.road))));
 let min=Infinity,max=0,distance=Infinity;
 const delta=new Vector3(),p=new Vector3();
 // Check both outer edges of each stripe against the nearest 3D slot
 // segment, including the other deck at a crossing.
 for(let i=0;i<g.attributes.position.count;i+=6){
  const ends=[at(i),at(i+5)];
  for(const path of paths)for(let j=0;j<count;j++){
   const start=path[j];
   if(start.distanceToSquared(ends[0])>.015)continue;
   delta.copy(path[(j+1)%count]).sub(start);
   for(const t of ends){
    const k=Math.max(0,Math.min(1,p.copy(t).sub(start).dot(delta)/delta.lengthSq()));
    distance=Math.min(distance,p.copy(start).addScaledVector(delta,k).distanceTo(t));
   }
  }
 }
 for(let k=6;k<g.index.count;k+=18){
  const i=g.index.array[k],j=g.index.array[k+2];
  const dir=at(j).sub(at(i)).add(at(j+1).sub(at(i+1))).normalize();
  for(const m of [i,j]){
   const w=at(m+1).sub(at(m)).cross(dir).length();
   min=Math.min(min,w);max=Math.max(max,w);
  }
 }
 paint.material.dispose();g.dispose();
 assert.ok(min>stopWidth-.00025&&max<stopWidth+.00025&&distance>.0119);
 const mm=m=>(m*1000).toFixed(3);
 console.error(course.id,lines.flat().length,'limits / width (mm)',mm(min),mm(max),'/ nearest groove (mm)',mm(distance));
}

console.log('course,lane,entry_or_exit,zone,m,deck_position');
for(const {id} of venues.filter(v=>!v.plan)){
 const course=circuit(id),lines=stopLines(course);
 measure(course,lines);
 for(const [index,list] of lines.entries()){
  const s=new Session(index,undefined,course);
  for(const {s:at,entry,zone,u} of list){
   assert.equal(stopsAt(s,at-.0002),!entry);
   assert.equal(stopsAt(s,at+.0002),entry);
   console.log([id,laneNumber(index,course),entry?'in':'out',zone,at.toFixed(5),u.toFixed(6)].join(','));
  }
 }
}

import * as T from 'three';
import fs from 'node:fs';
import {hall} from '../room.js';
import {apron,hallScale,roomSide,sunDirection} from '../hall-plan.js';
import {circuit} from '../track.js';
const scene=new T.Scene();
const course=circuit(process.argv[2]);
const {road,id,halfWidth,halfDepth,halfDeck}=course;
hall(scene,undefined,course);
const meshes=[],lamps=[];
const {sx,sz}=hallScale(course),facing=roomSide(course);
scene.updateMatrixWorld(true);
scene.traverse(o=>{
 if(!o.isMesh||o.material.transparent)return;
 const emitter=o.material.name==='ceiling-emitter';
 if(o.layers.mask===2&&!emitter)return;
 const m=o.material;
 const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
 g.applyMatrix4(o.matrixWorld);
 const vertices=g.getAttribute('position').array;
 if(emitter){
  // One non-indexed box per light, already in world space. Sample just
  // below its louvres. The acoustic ceiling is not a shadow caster.
  if(vertices.length%108)throw new Error('Expected batched lamp boxes');
  for(let i=0;i<vertices.length;i+=108){
   const b=new T.Box3().setFromArray(vertices.subarray(i,i+108));
   lamps.push([b.getCenter(new T.Vector3()).toArray(),b.getSize(new T.Vector3()).toArray()]);
  }
  return;
 }
 meshes.push({glass:m.name==='courtyard',color:m.color.getHexString(),vertices:[...vertices]});
});
const data=JSON.stringify({road,meshes,lamps,id,halfWidth,halfDepth,sx,sz,facing,apron,halfDeck,sun:sunDirection(id)});
if(process.argv.includes('--stdout'))process.stdout.write(data);
else fs.writeFileSync('/tmp/slotcar-'+id+'.json',data);

import * as T from 'three';
import fs from 'node:fs';
import {hall} from '../room.js';
import {circuit} from '../track.js';
const scene=new T.Scene();
const course=circuit(process.argv[2]);
const {road,id,halfWidth,halfDepth}=course;
hall(scene,undefined,course);
const meshes=[];
scene.updateMatrixWorld(true);
scene.traverse(o=>{
 if(!o.isMesh||o.material.transparent||o.layers.mask===2)return;
 const m=o.material;
 const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
 g.applyMatrix4(o.matrixWorld);
 meshes.push({color:m.color.getHexString(),lit:m.isMeshBasicMaterial,vertices:[...g.getAttribute('position').array]});
});
fs.writeFileSync('/tmp/slotcar-'+id+'.json',JSON.stringify({road,meshes,id,halfWidth,halfDepth}));

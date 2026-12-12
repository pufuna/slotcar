import * as T from 'three';
import fs from 'node:fs';
import {hall} from '../room.js';
import {road} from '../track.js';
const scene=new T.Scene();
hall(scene);
const meshes=[];
scene.traverse(o=>{
 if(!o.isMesh||o.material.transparent||o.layers.mask===2)return;
 const m=o.material;
 const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
 meshes.push({color:m.color.getHexString(),lit:m.isMeshBasicMaterial,vertices:[...g.getAttribute('position').array]});
});
fs.writeFileSync('/tmp/ufa.json',JSON.stringify({road,meshes}));

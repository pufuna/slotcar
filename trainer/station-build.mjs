// Compare the cost of constructing the same eight skinned drivers, excluding
// module imports, disposal and graphics driver uploads. Pass the trainer
// directory from a trusted checkout of 0.136.0 with dependencies installed.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {steward} from './marshal-model.js';

if(!process.argv[2])throw Error('node station-build.mjs path/to/previous/trainer');
const baseline=await import(pathToFileURL(resolve(process.argv[2],'marshal-model.js')));
function sample(builder,start){
 const now=performance.now();
 const group=Array.from({length:8},(_,n)=>builder(start+n,true));
 const elapsed=performance.now()-now;
 for(const {mesh} of group){
  mesh.skeleton.dispose();mesh.geometry.dispose();mesh.material.dispose();
 }
 return elapsed;
}
function compare(id,driver){
 const a=baseline.steward(id,driver).mesh;
 const {mesh:b,nearCount}=steward(id,driver);
 const g=a.geometry,h=b.geometry;
 assert.deepEqual(Object.keys(g.attributes),Object.keys(h.attributes));
 for(const name in g.attributes)assert.deepEqual(g.attributes[name].array,h.attributes[name].array,name);
 assert.equal(g.index.count,nearCount??h.index.count);
 assert.deepEqual(g.index.array,h.index.array.subarray(0,g.index.count));
 for(const mesh of [a,b]){
  mesh.geometry.dispose();mesh.skeleton.dispose();mesh.material.dispose();
 }
 return g.attributes.position.count;
}
let vertices=0;
for(let i=0;i<48;i++)vertices+=compare(i,true);
for(let i=0;i<8;i++)vertices+=compare(i,false);
console.error('Matching full-detail vertices:',vertices);
console.log('trial,firstDriver,firstBuild,previousMs,currentMs');
const before=[],after=[];
for(let i=0;i<36;i++){
 const start=(i%6)*8;
 // Each group goes first in alternate blocks of six.
 const reverse=Math.floor(i/6)%2===1;
 if(reverse)after.push(sample(steward,start));
 before.push(sample(baseline.steward,start));
 if(!reverse)after.push(sample(steward,start));
 console.log([i+1,start,reverse?'current':'previous',before[i].toFixed(3),after[i].toFixed(3)].join(','));
}
function median(times){
 const sorted=[...times].sort((a,b)=>a-b);
 return ((sorted[sorted.length/2-1]+sorted[sorted.length/2])/2).toFixed(2);
}
console.error('Median ms per group:',median(before),median(after));

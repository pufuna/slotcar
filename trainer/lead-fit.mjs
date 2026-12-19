// node lead-fit.mjs > lead-fit.csv
// Probe both sides with the body in place. All tests are in the local
// unscaled mm system of one strip. The 6 g stack encloses smaller cuts.
import {leadSupport} from './lead-support.mjs';
import assert from 'node:assert/strict';
import {buildModel} from './model.js';
import {frameList} from './equipment.js';
import {tunedProfile} from './setup.js';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

console.log('model,frame,drive,shape,position,grams,lead_mm,strip_mm,width_mm,side1_pct,side2_pct,contacts');
let failed=0;
for(const id of ['prod24','prod32','es24','es32','f132','junior32','junior24','g7'])for(const [frame] of frameList(id)){
 for(const drive of ['prod32','junior32','junior24','g7'].includes(id)?['dc','bldc']:[undefined])for(const shape of [0,1,2]){
  for(const position of ['front','middle','rear']){
   const p=tunedProfile(id,null,{frame,drive,ballast:6,position,frontBar:1.3,rearBar:1.3,torsion:1.4,brace:1.6},shape);
   const b=p.kit.lead;
   const car=buildModel(id,shape?'s'+shape+':mint':'mint',false,null,false,p.setup);
   car.updateMatrixWorld(true);
   const a=leadSupport(car,b,-1),c=leadSupport(car,b,1);
   console.log([id,frame,p.setup.drive,shape,position,b.grams,b.thickness,b.cuts[0].length.toFixed(3),b.width.toFixed(3),
    (100*a.area).toFixed(2),(100*c.area).toFixed(2),[...new Set([...a.clashes,...c.clashes])].join('|')].join(','));
   if(a.clashes.length+c.clashes.length>0||Math.min(a.area,c.area)<1-1e-9)failed++;
  }
 }
}
assert.equal(failed,0);

// Run from trainer with node shell-sweep.mjs > shell.csv.
// Each row compares two independent free rolls on the same flat bench.
import assert from 'node:assert/strict';
import {impact,straighten} from './damage.js';
import {archFit,closedArch,shellDrag} from './shell-fit.js';
import {classes} from './classes.js';
import {shellCoast} from './bench.js';
import {Session} from './simulation.js';
import {cuts,rims} from './wheel-kit.js';
import {TyreSet} from './wear.js';
import {tunedProfile} from './setup.js';

console.log('model,side,speed_m_s,wear_s,diameter_mm,shift_mm,fold_mm,interference_mm,extra_decel_m_s2,before_m,after_m');
let checks=0;
for(const {id} of classes){
 if(!closedArch(id))continue;
 const profile=tunedProfile(id);
 for(const side of [-1,1])for(const speed of [7,8,9]){
  const s=new Session(3,profile);
  impact(s,speed,-.65,-side);
  for(const seconds of [0,1800]){
   s.tyres.advance(seconds);
   const fit=archFit(id,s.damage,s.tyres,side);
   const drag=shellDrag(s,5);
   const {before,after}=shellCoast(profile,s,s.damage,s.tyres);
   assert.ok(drag>0?before<after:before===after,id);
   const values=[s.tyres.diameter,s.damage.shift,fit.fold,fit.compression,drag,before,after];
   console.log([id,side<0?'left':'right',speed,seconds,...values.map(v=>v.toFixed(4))].join(','));
  }
  for(const {code} of rims[id])for(const clearance of cuts){
   s.tyres=new TyreSet(id,{rim:code,clearance});
   const initial=shellDrag(s,5);
   assert.ok(Number.isFinite(initial)&&initial>=0);
   s.tyres.advance(1800);
   assert.ok(shellDrag(s,5)<=initial+1e-8);
   s.tyres.replace();
   assert.equal(shellDrag(s,5),initial);
   checks++;
  }
  straighten(s.damage);
  assert.equal(shellDrag(s,5),0);
 }
}
console.error('Tyre configurations checked, including wear and replacement:',checks);

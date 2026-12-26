// node clearance-sweep.mjs. Check physical contact just before and after
// the advertised time using the same tyre advance as a running car.
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {tunedProfile} from './setup.js';
import {TyreSet} from './wear.js';
import {gearChoices} from './gearing.js';
import {rims,cuts} from './wheel-kit.js';

let checks=0,spurs=0,touching=0,reversed=0;
for(const {id} of classes){
 const base=tunedProfile(id).setup;
 const from=checks;
 for(const module of gearChoices(id,base).module?.[1]??[null]){
  for(const cut of gearChoices(id,{...base,module}).cut?.[1]??[0]){
   for(const spur of gearChoices(id,{...base,module,cut}).spur[1]){
    const setup=tunedProfile(id,'black',{...base,module,cut,spur}).setup;
    assert.equal(setup.spur,spur);
    for(const rim of rims[id])for(const clearance of cuts)for(const compound of ['stock','soft','hard']){
     const t=new TyreSet(id,{...setup,rim:rim.code,clearance,compound});
     assert.ok(Math.abs(t.gearSide)<1);
     const life=clearance*(2*t.freshRadius-clearance)/t.areaRate;
     for(const skew of [0,-.8,-.25,.25,.8]){
      t.replace();
      const elapsed=skew?life*.54:0;
      t.advance(elapsed,elapsed,skew);
      const before=t.seconds;
      const {gear,seconds}=t.firstContact;
      assert.equal(t.seconds,before);
      assert.ok(Number.isFinite(seconds)&&seconds>=0);
      checks++;
      if(t.gearGap!==null&&t.gearGap<=0){
       assert.ok(gear&&seconds===0);
       touching++;continue;
      }
      if(gear)spurs++;
      if(gear!==(t.gearGap!==null&&t.gearGap<t.clearance))reversed++;
      const step=Math.min(seconds,.001);
      t.advance(seconds-step);
      assert.ok(t.clearance>0&&(t.gearGap===null||t.gearGap>0),id+' early');
      t.advance(step+.001);
      assert.ok(gear?t.gearGap!==null&&t.gearGap<=0:t.clearance===0,id+' late');
      assert.equal(t.reserve,0);
     }
    }
   }
  }
 }
 console.log(id,checks-from);
}
console.log({checks,spurs,touching,reversed});

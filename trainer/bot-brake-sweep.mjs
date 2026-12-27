// node bot-brake-sweep.mjs > points.csv
// Feed the driver the same speed and position on a surveyed straight.
// A 350 mm radius bend starts at 20 m. Record the first zero command
// as we move the probe closer. This isolates planning from actual motion.
import assert from 'node:assert/strict';
import {Session} from './simulation.js';
import {classes} from './classes.js';
import {driver} from './racing.js';
import {tunedProfile} from './setup.js';

function release(car,mode){
 const s=new Session(1,car);
 s.track={length:60,pose:x=>({slope:0,k:x>=20&&x<22?1/.35:0})};
 s.clock=4;s.v=s.wheelSpeed=10;
 if(mode==='hot'||mode==='combined')s.motorTemp=45;
 if(mode==='pickup'||mode==='combined')s.damage.brush=.35;
 if(mode==='contact'||mode==='combined')
  Object.assign(s.mechanics,{carbon:.74,collector:.67,gear:.7});
 if(mode==='tyres')s.tyres.advance(2550);
 const control=driver(s,2,()=>.999);
 for(let j=0;j<=180;j++){
  s.s=14+j/30;
  if(!control(960+j*4))return 20-s.s;
 }
 throw Error('Missing lift for '+car.id);
}
console.log('class,fresh_m,hot_m,pickup_m,contact_m,combined_m,tyres_m');
for(const {id} of classes){
 const car=tunedProfile(id);
 const distances=['fresh','hot','pickup','contact','combined','tyres'].map(m=>release(car,m));
 assert.ok(distances.every(x=>x>0&&x<6));
 console.log([id,...distances.map(x=>x.toFixed(3))].join(','));
}

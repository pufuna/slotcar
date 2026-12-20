// node rival-parts-sweep.mjs > parts.csv
import assert from 'node:assert/strict';
import {classes} from './classes.js';
import {frameDrive,frameList} from './equipment.js';
import {rivalParts,partsRival} from './rival-parts.js';
import {tunedProfile} from './setup.js';
import {packCar,readCar} from './grid.js';

const fields={
 frame:['frame','frontBar','rearBar','torsion'],
 motor:['unit','wire9','measuredKv','segments','timing','airGap','motor','rotor','can','arm','arm12'],
 contacts:['carbon','spring','preload','shunts'],
 esc:['board','program','esc','escBrake','escAuto'],
 pinion:['pinion'],spur:['spur'],rims:['rim'],rubber:['compound','treatment'],lead:['ballast','bias']
};
console.log('model,frame,drive,format,available_groups,masks,entries,distinct_cars');
for(const {id} of classes)for(const [frame] of frameList(id)){
 const fixed=frameDrive(id,frame);
 for(const drive of fixed?[fixed]:['dc','bldc']){
  const p=tunedProfile(id,'black',{frame,drive});
  assert.equal(p.setup.frame,frame);
  for(const ru of [false,true]){
   if(ru&&p.kit.issues.length)continue;
   const opts={model:id,format:ru?'ru':'club',limit:drive};
   const groups=rivalParts(p,ru),unique=new Set();
   assert.equal(groups.length,8);
   for(let mask=0;mask<256;mask++){
    const active=groups.filter((g,i)=>mask&(1<<i));
    const selected=active.map(g=>g.code);
    const changed=active.some(g=>g.variants.length);
    const allowed=new Set(selected.flatMap(k=>fields[k]));
    for(let i=0;i<7;i++){
     const {profile:q,changes}=partsRival(p,i,selected,ru);
     assert.equal(changes.length>0,changed,[id,frame,drive,opts.format,i,selected].join('/'));
     assert.equal(q.shell,p.shell);
     if(!selected.includes('rubber'))assert.equal(p.tyres,q.tyres);
     for(const k of new Set([...Object.keys(p.setup),...Object.keys(q.setup)])){
      if(!allowed.has(k))assert.equal(p.setup[k],q.setup[k],k);
     }
     if(ru)assert.deepEqual(q.kit.issues,[]);
     const record=JSON.stringify([q.setup,q.tyres]);
     if(!unique.has(record)){
      unique.add(record);
      const peer=readCar(opts,packCar(q,'mint')).profile;
      assert.deepEqual(peer.setup,q.setup);assert.equal(peer.tyres,q.tyres);
     }
    }
   }
   console.log([id,frame,drive,opts.format,groups.filter(g=>g.variants.length).length,256,256*7,unique.size].join(','));
  }
 }
}

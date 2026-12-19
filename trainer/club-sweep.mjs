// Exercise every template, both driving directions, the two width limits
// and 120 mm nominal spacing. One row per guide slot and chassis class.
import assert from 'node:assert/strict';
import {template,templates,design} from './layout.js';
import {circuit,venues,forgetLayout,laneNumber} from './track.js';
import {classes} from './classes.js';
import {Session} from './simulation.js';
import {driver} from './racing.js';
import {tunedProfile} from './setup.js';
import {distanceTable} from './light.js';
console.log('template,lanes,spacing_mm,reverse,track_id,lane,length_m,model,lap1_s,lap2_s,deslots,max_tick_error_mm');
for(let i=0;i<templates.length;i++)for(let n=4;n<=8;n++){
 for(const pitch of [104,120,130])for(const reverse of [false,true]){
  const v=design({...template(i,n,pitch),reverse});
  venues.push(v);
  try{
   const c=circuit(v.id),table=distanceTable(c),k=c.road.length;
   for(let j=0;j<n;j++){
    let maxError=0;
    for(const {id} of classes){
     const s=new Session(j,tunedProfile(id),c);
     const {length}=s.track;
     const drive=driver(s,2,()=>.999);
     for(let step=0;step<14400&&s.laps.length<2;step++)s.tick(drive(step),.55);
     assert.equal(s.laps.length,2,[v.id,id,j].join(' '));
     for(let m=1;m<100;m++){
      const target=m*length/100,u=s.track.roadUV(target)*k,index=Math.floor(u);
      const a=2*((k+1)*j+index);
      const read=table[a]+(u-index)*(table[a+2]-table[a]);
      maxError=Math.max(maxError,Math.abs(read-target)*1000);
     }
     assert.ok(maxError<3,[v.id,id,j,maxError].join(' '));
     console.log([i+1,n,pitch,+reverse,c.id,laneNumber(j,c.id),length.toFixed(5),id,
      ...s.laps.map(l=>l.time.toFixed(4)),s.offs,maxError.toFixed(4)].join(','));
    }
   }
  }finally{forgetLayout(v.id)}
 }
}

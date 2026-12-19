// node ballast-corner.mjs > corner.csv
// Matched entry into the two tight Ufa turns from the guide-release test.
// A grid of inputs, not an estimate of incident frequency among drivers.
import assert from 'node:assert/strict';
import {tunedProfile} from './setup.js';
import {Session} from './simulation.js';
import {laneNumber,circuit} from './track.js';
const venue=circuit('ufa');
console.log('model,frame,lane,at_m,entry_mps,position,grams,input_pct,step_deslot,ramp_deslot,step_min_guide_pct,step_peak_spin_mps');
for(const id of ['prod24','prod32','es24','es32','f132']){
 for(const [index,at] of [[0,7.3],[7,28]])for(const position of ['front','middle','rear']){
  const p=tunedProfile(id,null,{frame:id==='prod24'?'c95':undefined,ballast:6,position});
  for(let a=35;a<=100;a++){
   function exit(gradual){
    const s=new Session(index,p,venue);
    s.s=at;s.v=s.wheelSpeed=2.2;
    s.turn=s.slide=s.v**2*s.track.pose(at).k/p.grip;
    let load=s.guideShare,spin=0;
    for(let i=0;i<20&&!s.out;i++){
     s.tick(a/100*(gradual?(i+1)/20:1),.55,0);
     load=Math.min(load,s.guideLoad);spin=Math.max(spin,s.spin);
    }
    assert.ok(load>0&&Number.isFinite(spin));
    return {offs:s.offs,load,spin};
   }
   const step=exit(false),ramp=exit(true);
   console.log([id,p.setup.frame,laneNumber(index,venue.id),at,2.2,position,6,a,step.offs,ramp.offs,
    (100*step.load).toFixed(3),step.spin.toFixed(5)].join(','));
  }
 }
}

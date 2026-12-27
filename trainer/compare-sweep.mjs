// node compare-sweep.mjs > comparison.csv
import assert from 'node:assert/strict';
import {venues,circuit,lane,laneIndex} from './track.js';
import {intervals} from './practice-trace.js';
import {matchDistance} from './compare-trace.js';

console.log('course,from,to,samples,max_offset_vs_equal_progress_m,max_groove_spacing_error_mm,max_inverse_error_m');
for(const venue of venues.filter(v=>!v.plan)){
 const course=circuit(venue.id);
 const slots=Array.from({length:course.lanes},(_,i)=>lane(laneIndex(i+1,course),course));
 for(const [a,source] of slots.entries())for(const [b,target] of slots.entries()){
  if(a===b)continue;
  const forward=matchDistance(course,a+1,b+1),back=matchDistance(course,b+1,a+1);
  const width=course.pitch*Math.abs(a-b);
  let progress=0,spacing=0,inverse=0,last=-1;
  for(let i=0;i<=intervals;i++){
   const distance=source.length*i/intervals,aligned=forward(distance);
   assert.ok(aligned>last);
   last=aligned;
   const p=source.groove(distance),q=target.groove(aligned);
   spacing=Math.max(spacing,Math.abs(width-Math.hypot(...p.map((x,j)=>x-q[j]))));
   inverse=Math.max(inverse,Math.abs(back(aligned)-distance));
   progress=Math.max(progress,Math.abs(aligned-target.length*i/intervals));
  }
  assert.ok(inverse<1e-8&&spacing<.002);
  console.log([course.id,a+1,b+1,intervals+1,progress.toFixed(5),(spacing*1000).toFixed(6),inverse.toExponential(3)].join(','));
 }
}

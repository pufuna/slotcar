// From trainer, run npx electron portrait-check.cjs --sweepkey --out frames
// then node tools/check_driver_light.mjs frames. This offline check requires
// FFmpeg to decode the captured PNG files. The game has no such dependency.
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const width=384,height=480,count=96;
const size=width*height;
const images=execFileSync('ffmpeg',['-v','error','-start_number','0','-i',
 join(process.argv[2]??'frames','%03d.png'),'-frames:v',String(count),'-pix_fmt','gray',
 '-f','rawvideo','-'],{maxBuffer:size*(count+1)});
assert.equal(images.length,size*count);

// Areas stay fixed in this test. Reject a missing model, a light that
// fails to follow the source, or a discontinuity at the end of the loop.
function readings(x,y){
 return Array.from({length:count},(_,i)=>{
  let sum=0;
  for(let dy=-9;dy<=9;dy++)for(let dx=-9;dx<=9;dx++){
   sum+=images[i*size+(y+dy)*width+x+dx];
  }
  return sum/(19*19);
 });
}
for(const [area,left,right,y] of [['hair',112,251,103],['cheeks',106,232,258],['jersey',66,312,447]]){
 const a=readings(left,y),b=readings(right,y);
 assert.ok(a[0]>a[48]&&b[0]<b[48],area+' did not follow the key');
 for(const [side,data] of [['left',a],['right',b]]){
  const swing=Math.max(...data)-Math.min(...data);
  const delta=Math.max(...data.map((n,i)=>Math.abs(n-data[(i+1)%count])));
  console.log(area,side,{swing:swing.toFixed(2),maxStep:delta.toFixed(2)});
  assert.ok(swing>10&&delta<swing*.23,area+' '+side);
 }
}

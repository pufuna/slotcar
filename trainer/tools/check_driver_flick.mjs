// After electron portrait-check.cjs --flick --out frames, run
// node tools/check_driver_flick.mjs frames from trainer. FFmpeg
// decodes the original frames. Never measure the compressed replay.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const width=480,height=464,count=120,bytes=3*width*height;
const images=execFileSync('ffmpeg',['-threads','2','-v','error','-start_number','0','-i',
 join(process.argv[2]??'frames','%03d.png'),'-frames:v',String(count),'-pix_fmt','rgb24',
 '-f','rawvideo','-'],{maxBuffer:bytes*(count+1)});
assert.equal(images.length,bytes*count);

// The studio has a blue backdrop, a green shirt and a navy collar.
// Follow the brown locks as they sweep over all three backgrounds.
// The last solid band is less sensitive to AA than isolated flyaways.
function read(i){
 const frame=images.subarray(i*bytes,(i+1)*bytes);
 let area=0,sum=0,bottom=0,fringe=0;
 for(let y=320;y<height;y++){
  let n=0;
  for(let x=0;x<width;x++){
   const k=(y*width+x)*3;
   const r=frame[k],g=frame[k+1],b=frame[k+2];
   if(r<157&&r-g>10&&r-b>19&&g>b){
    n++;
    sum+=x;
   }
  }
  area+=n;
  if(n>=8)bottom=y;
  if(n>=2)fringe=y;
 }
 return {area,x:sum/area,bottom,fringe};
}
const path=Array.from({length:count},(_,i)=>read(i));
const x=path.map(p=>p.x),extent=path.map(p=>p.fringe-p.bottom);
const jumps=x.slice(1).map((v,i)=>Math.abs(v-x[i]));
const maxStep=Math.max(...jumps),settled=Math.abs(x.at(-1)-x[0]);
const sorted=extent.slice().sort((a,b)=>a-b);
console.log({frames:count,maxStep,settled,medianFringe:sorted[count/2]});

// Allow small differences in rasterisation. Reject missing or frozen
// hair, sudden lateral snaps, or an end that collapses to a blunt point
// in the straight-on resting view. Motion is sampled at 30 Hz.
assert.ok(path.every(p=>p.area>300&&p.bottom>330&&p.fringe<405));
assert.ok(x[23]>350&&x[63]<145);
assert.ok(maxStep<40&&settled<3);
assert.ok(extent[0]>=6&&extent.at(-1)>=6);

// Run from trainer after: electron portrait-check.cjs --turn --out turn.
// Offline analysis only. The first pixel of the plain studio background
// is a colour reference. Distances below are in 8-bit RGB levels.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const width=384,height=432,count=80,size=width*height;
const frames=execFileSync('ffmpeg',['-threads','2','-v','error','-start_number','0','-i',
 join(process.argv[2]??'turn','%03d.png'),'-frames:v',String(count),'-pix_fmt','rgb24',
 '-f','rawvideo','-'],{maxBuffer:3*size*(count+1)});
assert.equal(frames.length,size*3*count);
const mask=new Uint8Array(size),todo=new Uint32Array(size);
function inspect(i,threshold){
 const frame=frames.subarray(i*3*size,(i+1)*3*size);
 for(let j=0;j<size;j++){
  const p=j*3;
  mask[j]=Math.max(Math.abs(frame[p]-frame[0]),Math.abs(frame[p+1]-frame[1]),Math.abs(frame[p+2]-frame[2]))>=threshold?1:0;
 }
 // Flood-fill from inside the head, keeping diagonal connections.
 const seed=width*143+192;
 assert.equal(mask[seed],1);
 let start=0,end=0;
 todo[end++]=seed;
 mask[seed]=0;
 while(start<end){
  const at=todo[start++],x=at%width;
  for(let dy=-width;dy<=width;dy+=width)for(let dx=-1;dx<=1;dx++){
   const neighbour=at+dy+dx;
   if(x+dx>=0&&x+dx<width&&mask[neighbour]){
    mask[neighbour]=0;
    todo[end++]=neighbour;
   }
  }
 }
 assert.ok(end>20000&&end<size*.8);
 // Count just the upper 153 scanlines of this fixed camera.
 let loose=0;
 for(let j=0;j<width*153;j++)loose+=mask[j];
 return loose;
}
for(const threshold of [1,4,8,16]){
 const counts=Array.from({length:count},(_,i)=>inspect(i,threshold));
 console.log({threshold,frames:counts.filter(n=>n>0).length,
  pixels:counts.reduce((s,n)=>s+n,0),peak:Math.max(...counts),at:counts.indexOf(Math.max(...counts))});
}

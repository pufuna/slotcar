// Compare --fibres views at their actual pixel size to the same poses
// rendered at twice the resolution. Use original PNGs, not the replay.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const [reference,standard,single]=process.argv.slice(2);
assert.ok(reference&&standard&&single,
 'Usage: node tools/check_driver_fibres.mjs double normal no-aa');
const stride=480*464*3;
function frames(dir,scale){
 const bytes=stride*scale*scale;
 const data=execFileSync('ffmpeg',['-threads','2','-v','error','-start_number','0',
  '-i',join(dir,'%03d.png'),'-frames:v','6','-pix_fmt','rgb24','-f','rawvideo','-'],
  {maxBuffer:7*bytes});
 assert.equal(data.length,6*bytes);
 return Array.from({length:6},(_,i)=>data.subarray(i*bytes,(i+1)*bytes));
}
const high=frames(reference,2),normal=frames(standard,1),off=frames(single,1);
let sections=0,missed=0,noAA=0;
// The grey backdrop beside the tilted ponytail is visible in four
// of the six views. Exclude the head, shirt and wide areas of hair.
for(const i of [1,2,4,5]){
 const [left,right]=i<=2?[320,475]:[5,160];
 const image=high[i],[red,green,blue]=image.subarray(0,3);
 function brown(rgb,x,y,width){
  const k=3*(y*width+x);
  return rgb[k]<red-5&&rgb[k+1]<green-10&&rgb[k+2]<blue-14&&rgb[k]>rgb[k+1]-6;
 }
 function sky(x,y){
  const k=6*(y*960+x);
  return image[k]===red&&image[k+1]===green&&image[k+2]===blue;
 }
 function covered(x,y){
  const a=2*x,b=2*y;
  return brown(image,a,b,960)||brown(image,a+1,b,960)||
   brown(image,a,b+1,960)||brown(image,a+1,b+1,960);
 }
 const rows=[];
 for(let y=235;y<363;y++){
  let first=0;
  for(let x=left;x<right;x++){
   if(covered(x,y)){
    if(!first)first=x;
   }else if(first){
    // Retain narrow spans with clear space on each side.
    if(x-first<=2&&sky(first-2,y)&&sky(x+1,y))rows.push({first,end:x,y});
    first=0;
   }
  }
 }
 for(const {first,end,y} of rows){
  // Ignore speckles that are not part of a continuous filament.
  if(![-1,1].every(dy=>rows.some(r=>r.y===y+dy&&Math.abs(r.first-first)<=1)))continue;
  const absent=img=>{
   for(let x=first;x<end;x++)if(brown(img,x,y,480))return false;
   return true;
  };
  sections++;
  if(absent(normal[i]))missed++;
  if(absent(off[i]))noAA++;
 }
}
console.log({sections,missed,noAA});
assert.ok(sections>250,'Missing thin hairs on the reference images');
assert.ok(missed/sections<.15&&noAA/sections<.25,'Too many gaps in fine hairs');

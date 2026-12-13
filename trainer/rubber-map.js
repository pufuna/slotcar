import * as T from 'three';
import {RubberLane,columns,rows} from './rubber.js';

// The app owns the surface for the duration of a practice session. Only
// one compact, single-channel GPU texture is needed across venue changes.
export class RubberMap{
 constructor(){
  this.courses=new Map();
  this.bytes=new Uint8Array(8*columns*rows);
  this.texture=new T.DataTexture(this.bytes,8*columns,rows,T.RedFormat);
  this.texture.wrapT=T.RepeatWrapping;
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;
  this.lastUpload=0;
 }
 select(id){
  if(!this.courses.has(id))this.courses.set(id,Array.from({length:8},()=>new RubberLane()));
  this.lanes=this.courses.get(id);
  this.revisions=Array(8).fill(-1);
  this.sync();
 }
 sync(now=0){
  if(now&&now-this.lastUpload<100)return;
  let changed=false;
  this.lanes.forEach((lane,i)=>{
   if(lane.revision===this.revisions[i])return;
   lane.writeImage(this.bytes,i);
   this.revisions[i]=lane.revision;changed=true;
  });
  if(changed)this.texture.needsUpdate=true;
  this.lastUpload=now;
 }
}

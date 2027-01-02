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
 // An exercise can use a historical or freshly cleaned lane. Invalidate
 // both sides of each swap even when the revision numbers happen to match.
 sync(now=0,index=-1,preview=null){
  if(this.preview!==preview||this.index!==index){
   if(this.index>=0)this.revisions[this.index]=-1;
   if(index>=0)this.revisions[index]=-1;
   this.preview=preview;this.index=index;
  }else if(now&&now-this.lastUpload<100)return;
  let changed=false;
  this.lanes.forEach((road,i)=>{
   const lane=i===index?preview:road;
   if(lane.revision===this.revisions[i])return;
   lane.writeImage(this.bytes,i);
   this.revisions[i]=lane.revision;changed=true;
  });
  if(changed)this.texture.needsUpdate=true;
  this.lastUpload=now;
 }
}

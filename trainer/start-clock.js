import {dt} from './simulation.js';
const second=Math.round(1/dt),ready=Math.round(1.05/dt);

// Only intervals with track power off may use the wall clock. The regular
// race loop still owns every tick that can move a driver under power.
export const redTicks=heat=>heat?.stoppage?.left??(heat?.tick<0?-heat.tick:0);

export class StartClock{
 constructor(){this.reset()}
 reset(){
  this.key=null;this.last=null;this.fraction=0;this.next=null;this.unseen=0;
 }
 pause(now=this.last){
  // The key press may fall between two timer callbacks with no video
  // frame in between. Carry only the part before the pause into resume.
  if(this.last!==null)this.unseen+=Math.max(0,now-this.last);
  this.last=this.next=null;
 }
 advance(heat,now){
  const count=redTicks(heat);
  if(!count){this.reset();return false}
  // Rotating a group keeps its heat object but changes the player.
  const key=heat.stoppage??heat.player;
  if(this.key!==key){this.reset();this.key=key}
  const elapsed=this.unseen+Math.max(0,now-(this.last??now));
  this.unseen=0;
  this.last=Math.max(now,this.last??now);
  const due=this.fraction+elapsed/(dt*1000);
  const steps=Math.min(count,Math.floor(due+1e-8));
  for(let i=0;i<steps;i++)heat.step(0,.55,0);
  if(steps===count){
   // Discard all overshoot. No car may use a stale trigger at green.
   this.reset();
   return true;
  }
  this.fraction=Math.max(0,due-steps);
  // Wake at the next tone even when the compositor has not sent a frame.
  // On a marshal cut the judge says "ready" with 1.05 seconds to go.
  const left=count-steps;
  const target=heat.stoppage?(left>ready?ready:0):Math.floor((left-1)/second)*second;
  this.next=this.last+(left-target-this.fraction)*dt*1000;
  return false;
 }
}

// Submitting the WebGL commands does not mean the driver has drawn the
// grid. Poll a single fence on later frames without blocking JS on finish().
export class GridFrame{
 constructor(gl){this.gl=gl;this.reset()}
 reset(){
  if(this.fence)this.gl.deleteSync(this.fence);
  this.fence=null;this.pending=this.ready=false;
 }
 submit(){
  this.reset();
  const gl=this.gl;
  this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  this.pending=true;
  gl.flush();
 }
 poll(){
  if(!this.pending||this.gl.isContextLost())return;
  const gl=this.gl;
  if(this.fence&&gl.clientWaitSync(this.fence,0,0)===gl.TIMEOUT_EXPIRED)return;
  // A driver refusing a fence should still allow the next frame to start.
  this.reset();this.ready=true;
 }
}

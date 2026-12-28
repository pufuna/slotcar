// A window on the full perspective frustum. Fractions stay independent of
// the canvas resolution, DPI and render scale. The eye stays in place, so
// the entire pick ray (including tools at different depths) stays aligned.
const clamp=(v,max=1)=>Math.max(0,Math.min(v,max));
export class BenchZoom{
 constructor(){this.reset()}
 reset(){this.left=this.top=0;this.span=1;this.u=this.v=.5}
 get active(){return this.span<1}
 get factor(){return 1/this.span}
 place(x,y){
  this.left=clamp(x,1-this.span);
  this.top=clamp(y,1-this.span);
 }
 scale(ratio,u=.5,v=.5,centre=false){
  const before=this.span;
  this.span=Math.max(1/8,Math.min(1,before/ratio));
  if(this.span>1-1e-8){this.reset();return}
  const x=clamp(u),y=clamp(v);
  const aimX=this.left+x*before,aimY=this.top+y*before;
  this.place(aimX-(centre?.5:x)*this.span,aimY-(centre?.5:y)*this.span);
  this.u=clamp((aimX-this.left)/this.span);
  this.v=clamp((aimY-this.top)/this.span);
 }
 pan(dx,dy){
  this.place(this.left+dx*this.span,this.top+dy*this.span);
  this.u=this.v=.5;
 }
 apply(camera,w,h){
  if(this.active)camera.setViewOffset(w,h,this.left*w,this.top*h,this.span*w,this.span*h);
  else camera.clearViewOffset();
 }
}

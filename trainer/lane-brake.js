// Keep the existing controller value as the fallback for every track.
// Overrides use the public lane number, never the mesh index or camera.
function read(value,fallback){
 return value!=null&&/^(?:0|[1-9]\d?|100)$/.test(value)?Number(value):fallback;
}
export class LaneBrake{
 constructor(storage){
  this.storage=storage;
  this.common=read(storage.getItem('control-brake'),55);
  this.percent=this.common;
 }
 select(course,lane){
  this.key='lane-brake-'+course+'-'+lane;
  this.lane=lane;
  const saved=read(this.storage.getItem(this.key),null);
  this.local=saved!==null;this.percent=saved??this.common;
 }
 set(value){
  if(!this.key||!Number.isFinite(value))return;
  this.percent=Math.max(0,Math.min(100,Math.round(value)));
  this.local=this.percent!==this.common;
  if(this.local)this.storage.setItem(this.key,String(this.percent));
  else this.storage.removeItem(this.key);
 }
 promote(){
  if(!this.local)return;
  this.common=this.percent;
  this.storage.setItem('control-brake',String(this.common));
  this.set(this.common);
 }
 fraction(pico){return pico?.brake??this.percent/100}
}

// A chord is armed by a fresh B press during driving only. Never carry
// it across a pause, a focus change or a change of the assigned slot.
export class BrakeKeys{
 clear(){this.held=false}
 press(e,enabled){
  if(!enabled){this.clear();return}
  if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(e.code==='KeyB'){
   if(!e.repeat)this.held=true;
   return this.held?0:undefined;
  }
  if(this.held&&(e.code==='ArrowLeft'||e.code==='ArrowRight'))
   return e.repeat?0:e.code==='ArrowRight'?'chokeUp':'chokeDown';
  if(this.held&&(e.code==='ArrowUp'||e.code==='ArrowDown'))
   return e.repeat?0:e.code==='ArrowUp'?5:-5;
 }
 release(code){if(code==='KeyB')this.clear()}
}

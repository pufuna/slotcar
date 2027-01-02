// Use the public lane number, including reversed layouts. A held key
// releases independently, so lifting the strongest drops to the next.
export const stageCodes=['KeyZ','KeyX','KeyV'];
const initial=[30,55,80];
// A tick midpoint can fall exactly on a key event. Allow for floating
// point roundoff when the same instant is reached from different frames.
const tolerance=1e-7;
// Keep both edges of a tap, including one entirely between two frames.
// Pointer, keyboard and animation timestamps share the same time origin.
export class ThrottleHistory{
 current=0;
 changes=[];
 clear(){this.current=0;this.changes=[]}
 record(time,value){
  const last=this.changes.at(-1);
  if(value===(last?.value??this.current))return;
  this.changes.push({time:Math.max(time,last?.time??0),value});
 }
 at(time){
  while(this.changes.length&&this.changes[0].time<=time+tolerance)this.current=this.changes.shift().value;
  return this.current;
 }
}
// Both dials travel together in a Pico report. Keyboard changes can also
// land between frames. The first reading belongs to the whole new run.
class DialHistory{
 current=null;
 changes=[];
 clear(){this.current=null;this.changes.length=0}
 record(time,brake,step){
  const last=this.changes.at(-1)??this.current;
  if(!last){this.current={time,brake,step};return}
  if(last.brake===brake&&last.step===step)return;
  this.changes.push({time:Math.max(last.time,time),brake,step});
 }
 at(time){
  while(this.changes.length&&this.changes[0].time<=time+tolerance)this.current=this.changes.shift();
  return this.current;
 }
}
export class StagedThrottle extends ThrottleHistory{
 dials=new DialHistory();
 constructor(storage){
  super();
  this.storage=storage;
  this.held=new Set();this.rise=0;this.start=0;this.maximum=100;this.clear();
 }
 select(course,lane){
  this.clear();
  this.key='key-gas-'+course+'-'+lane;
  let values;
  try{values=JSON.parse(this.storage[this.key])}catch{}
  this.values=initial.map((n,i)=>Number.isInteger(values?.[i])&&values[i]>0&&values[i]<=100?values[i]:n);
  const rise=values?.[3];
  this.rise=Number.isInteger(rise)&&rise>=0&&rise<=1000&&rise%25===0?rise:0;
  const start=values?.[4];
  this.start=this.rise&&Number.isInteger(start)&&start>=0&&start<=90&&start%5===0?start:0;
 }
 // The end stop travels with the class, independently of the lane's
 // key positions. Changing it never rewrites those positions.
 selectClass(id){
  this.clear();
  this.maxKey='control-maximum-'+id;
  const n=Number(this.storage[this.maxKey]);
  this.maximum=Number.isInteger(n)&&n>=50&&n<=100?n:100;
 }
 setMaximum(percent){
  if(!this.maxKey||!Number.isInteger(percent)||percent<50||percent>100)return;
  this.clear();this.maximum=percent;
  this.storage[this.maxKey]=String(percent);
 }
 save(){this.storage[this.key]=JSON.stringify([...this.values,this.rise,this.start])}
 set(i,value){this.values[i]=value;this.save()}
 setRise(ms,start=this.start){
  this.rise=ms;this.start=ms?start:0;this.save();
 }
 // Time from rest to any key stop. No key may exceed its own setting.
 timeTo(percent){return this.rise*Math.max(0,Math.min(percent,this.maximum)-this.start)/(100-this.start)}
 clear(){
  // A new list also ends the foreground input history. The network
  // queue must never bridge a blur, menu visit or controller reset.
  super.clear();this.dials.clear();this.held.clear();this.level=0;
 }
 record(time){super.record(time,this.gas)}
 // A network sample can represent several physics ticks. Cut it short at
 // the next throttle edge so the peer applies the same pulse duration.
 packet(time,limit,tick,trigger,steps=false){
  // A calibrated trigger can change inside the same four-tick packet.
  // Both streams use the midpoint of the first due tick as their clock.
  const target=this.at(time),dials=this.dials.at(time);
  // One brake and choke pair per wire packet, including for older peers.
  let edge=Math.min(this.changes[0]?.time??Infinity,this.dials.changes[0]?.time??Infinity);
  if(trigger instanceof ThrottleHistory){
   const history=trigger;
   trigger=history.at(time);
   edge=Math.min(edge,history.changes[0]?.time??Infinity);
  }
  let ticks=1;
  while(ticks<limit&&time+ticks*tick*1000+tolerance<edge)ticks++;
  // Four ticks can span most of a short trigger movement. Preserve
  // each value inside the same packet when the whole room supports it.
  let gas;
  if(steps&&ticks>1&&this.rise&&target>this.level&&target>this.start/100){
   gas=[];
   for(let i=0;i<ticks;i++)gas.push(Math.max(trigger,this.sample(target,tick)));
  }else gas=Math.max(trigger,this.sample(target,ticks*tick));
  return dials?[ticks,gas,dials.brake,dials.step]:[ticks,gas];
 }
 // Take up the initial travel immediately, then move at constant
 // speed above that point. A lower key or release always wins.
 sample(target,seconds){
  target=Math.min(target,this.maximum/100);
  const first=this.start/100;
  this.level=this.rise?Math.min(target,Math.max(this.level,first)+seconds*1000*(1-first)/this.rise):target;
  if(target-this.level<1e-10)this.level=target;
  return this.level;
 }
 press(code,time=performance.now()){
  if(code!=='Space'&&code!=='Pointer'&&!stageCodes.includes(code))return;
  this.held.add(code);this.record(time);
 }
 release(code,time=performance.now()){
  if(this.held.delete(code))this.record(time);
 }
 get gas(){
  if(this.held.has('Space')||this.held.has('Pointer'))return this.maximum/100;
  let maximum=0;
  for(const key of this.held)maximum=Math.max(maximum,this.values[stageCodes.indexOf(key)]);
  return Math.min(maximum,this.maximum)/100;
 }
}

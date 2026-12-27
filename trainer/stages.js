// Use the public lane number, including reversed layouts. A held key
// releases independently, so lifting the strongest drops to the next.
export const stageCodes=['KeyZ','KeyX','KeyV'];
const initial=[30,55,80];
// A tick midpoint can fall exactly on a key event. Allow for floating
// point roundoff when the same instant is reached from different frames.
const tolerance=1e-7;
export class StagedThrottle{
 constructor(storage){
  this.storage=storage;
  this.held=new Set();this.rise=0;this.clear();
 }
 select(course,lane){
  this.clear();
  this.key='key-gas-'+course+'-'+lane;
  let values;
  try{values=JSON.parse(this.storage[this.key])}catch{}
  this.values=initial.map((n,i)=>Number.isInteger(values?.[i])&&values[i]>0&&values[i]<=100?values[i]:n);
  const rise=values?.[3];
  this.rise=Number.isInteger(rise)&&rise>=0&&rise<=1000&&rise%25===0?rise:0;
 }
 save(){this.storage[this.key]=JSON.stringify([...this.values,this.rise])}
 set(i,value){this.values[i]=value;this.save()}
 setRise(ms){this.rise=ms;this.save()}
 clear(){
  // A new list also ends the foreground input history. The network
  // queue must never bridge a blur, menu visit or controller reset.
  this.held.clear();this.level=0;this.current=0;this.changes=[];
 }
 // Keep both edges of a tap, including one entirely between two frames.
 // Pointer, keyboard and animation timestamps share the same time origin.
 record(time){
  const value=this.gas,last=this.changes.at(-1);
  if(value===(last?.value??this.current))return;
  this.changes.push({time:Math.max(time,last?.time??0),value});
 }
 at(time){
  while(this.changes.length&&this.changes[0].time<=time+tolerance)this.current=this.changes.shift().value;
  return this.current;
 }
 // A network sample can represent several physics ticks. Cut it short at
 // the next throttle edge so the peer applies the same pulse duration.
 packet(time,limit,tick,trigger){
  const target=this.at(time),next=this.changes[0];
  let ticks=1;
  while(ticks<limit&&(!next||time+ticks*tick*1000+tolerance<next.time))ticks++;
  return [ticks,Math.max(trigger,this.sample(target,ticks*tick))];
 }
 // Linear travel of the virtual trigger. A lower key or a release
 // takes effect immediately, independently of the motor's own ESC.
 sample(target,seconds){
  this.level=this.rise?Math.min(target,this.level+seconds*1000/this.rise):target;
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
  if(this.held.has('Space')||this.held.has('Pointer'))return 1;
  let maximum=0;
  for(const key of this.held)maximum=Math.max(maximum,this.values[stageCodes.indexOf(key)]);
  return maximum/100;
 }
}

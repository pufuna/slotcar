// Use the public lane number, including reversed layouts. A held key
// releases independently, so lifting the strongest drops to the next.
export const stageCodes=['KeyZ','KeyX','KeyV'];
const initial=[30,55,80];
export class StagedThrottle{
 constructor(storage){
  this.storage=storage;
  this.held=new Set();this.rise=0;this.level=0;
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
 clear(){this.held.clear();this.level=0}
 // Linear travel of the virtual trigger. A lower key or a release
 // takes effect immediately, independently of the motor's own ESC.
 sample(target,seconds){
  this.level=this.rise?Math.min(target,this.level+seconds*1000/this.rise):target;
  if(target-this.level<1e-10)this.level=target;
  return this.level;
 }
 press(code){if(stageCodes.includes(code))this.held.add(code)}
 release(code){this.held.delete(code)}
 get gas(){
  let maximum=0;
  for(const key of this.held)maximum=Math.max(maximum,this.values[stageCodes.indexOf(key)]);
  return maximum/100;
 }
}

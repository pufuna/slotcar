// Use the public lane number, including reversed layouts. A held key
// releases independently, so lifting the strongest drops to the next.
export const stageCodes=['KeyZ','KeyX','KeyV'];
const initial=[30,55,80];
export class StagedThrottle{
 constructor(storage){
  this.storage=storage;
  this.held=new Set();
 }
 select(course,lane){
  this.clear();
  this.key='key-gas-'+course+'-'+lane;
  let values;
  try{values=JSON.parse(this.storage[this.key])}catch{}
  this.values=initial.map((n,i)=>Number.isInteger(values?.[i])&&values[i]>0&&values[i]<=100?values[i]:n);
 }
 set(i,value){
  this.values[i]=value;this.storage[this.key]=JSON.stringify(this.values);
 }
 clear(){this.held.clear()}
 press(code){if(stageCodes.includes(code))this.held.add(code)}
 release(code){this.held.delete(code)}
 get gas(){
  let maximum=0;
  for(const key of this.held)maximum=Math.max(maximum,this.values[stageCodes.indexOf(key)]);
  return maximum/100;
 }
}

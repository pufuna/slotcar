// From the outer sidewall to the running surface. These are the actual
// five facets of the lathe, in mm at full thickness. The wheel is trued
// radially towards the fixed bead, so wear only scales the vertical relief.
export const outerShoulder=Array.from({length:6},(_,i)=>{
 const a=i*Math.PI/10;
 return [.94*(1-Math.cos(a)),.94*(1-Math.sin(a))];
});
export const shoulderBand=(wall,unit)=>Math.min(1,wall/(2.4*unit));

export function shoulderRelief(depth,band,remaining){
 if(depth>=outerShoulder.at(-1)[0]*band)return 0;
 const x=Math.max(0,depth)/band;
 for(let i=1;i<outerShoulder.length;i++){
  const [a,h]=outerShoulder[i-1],[b,k]=outerShoulder[i];
  if(x<=b)return (h+(k-h)*(x-a)/(b-a))*band*remaining;
 }
 return 0;
}

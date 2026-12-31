// All instrument stops and gauge stacks use micrometres. The simulation
// retains its full precision. Only a readout is rounded to the nearest µm.
export const leafStep=50;
export const opening=25000;
export function diameters(t){
 const left=Math.round(2000*(t.freshRadius-t.leftLoss));
 const right=Math.round(2000*(t.freshRadius-t.rightLoss));
 return {left,right,delta:Math.abs(left-right)};
}
export function measureAt(t,station,requested,insert=false){
 const sizes=diameters(t);
 if(station==='left'||station==='right'){
  const diameter=sizes[station];
  const value=Math.min(opening,Math.max(diameter,Math.round(requested??diameter)));
  return {station,side:station==='left'?-1:1,diameter,value,contact:value===diameter};
 }
 const gear=station==='gear';
 if(gear&&t.gearGap==null)return null;
 const gap=gear?t.gearGap:t.clearance;
 // Choose a blade by the actual gap, never by its rounded label. Limit
 // the thickness to five mm even on a very small driven gear.
 const fit=Math.min(5000,leafStep*Math.floor((1000*gap+1e-6)/leafStep));
 const best=Math.max(0,fit);
 const value=leafStep*Math.min(100,Math.max(1,Math.round((requested??best)/leafStep)));
 const side=gear?0:t.rightLoss>t.leftLoss?1:-1;
 return {station,side,gap,best,value,insert,pass:value<=best};
}

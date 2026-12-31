// Distances in metres. Slot numbers face the pilots, while mesh indices
// increase along the normal of the original centre trace.
export const deckThickness=.093;
export const colors=['#e52a30','#fcfcf7','#1baf7c','#ff8212','#2382df','#ffd322','#9d3bb5','#1b1b20'];
const schemes={
 4:[0,1,4,7],5:[0,1,2,4,7],6:[0,1,2,3,4,7],7:[0,1,2,3,4,5,7],8:[0,1,2,3,4,5,6,7]
};
export const paletteIndex=(number,n)=>schemes[n][number-1];
export const stripeColor=(number,n)=>colors[paletteIndex(number,n)];
export const slots=venue=>venue?.plan?.lanes??8;
// Station panels are placed in physical slot order. Use the same
// coordinates for the label, camera and the listener in every room.
export const pilotStation=({stationX=0,station=2.745,mid=3.5},index)=>({
 x:stationX+(index-mid)*.51,z:station,eyeZ:station+.485
});
export const lanesText=n=>n+(n===4?' дорожки':' дорожек');
// Retain the original 1080 mm deck, its light maps and record keys on
// the five club tracks and on unedited version 1 plans.
export function section(plan){
 const lanes=plan?.lanes??8,pitch=(plan?.spacing??120)/1000,mid=(lanes-1)/2;
 const rail=plan?.version===2?mid*pitch+.15:.53;
 return {lanes,pitch,mid,rail,halfDeck:rail+.01};
}
// Assign the best seed closest to the centre, then alternate sides.
// Count down the even slots after moving up the odd slots.
export function sequence(n){
 const all=Array.from({length:n},(_,i)=>i+1);
 return [...all.filter(x=>x%2),...all.filter(x=>!(x%2)).reverse()];
}
export function centreOut(n){
 const centre=(n+1)/2;
 return Array.from({length:n},(_,i)=>i+1)
  .sort((a,b)=>Math.abs(a-centre)-Math.abs(b-centre)||a-b);
}

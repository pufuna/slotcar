// Radial and axial dimensions in millimetres. Keep the same mouth,
// cone and hub position as the race camera changes detail level.
// The web depth and fillets are visual estimates.
export function rimProfile({rim,axle}){
 const b=rim.diameter/2,w=rim.width,tip=axle/2;
 const depth=w*(rim.offset?.48:.28),hub=tip+.98;
 return {b,w,tip,depth,hub,throat:[b-.82,depth-.98],boss:[hub+.37,depth+.32]};
}

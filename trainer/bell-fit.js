// Distances in mm from the middle of the stack. Positive Z faces the
// pinion. Keep the outside length independent of the two projecting tips.
// Only the two DoSlot body lengths are published. The dome, air gap,
// magnet wall and bearing seats are estimates from the disassembled parts.
export function bellFit(spec){
 const h=spec.depth/2,flat=spec.doslot&&spec.depth===3;
 const rise=flat?1.18:spec.doslot?.32:spec.parma?.51:0;
 const rear=-h-1.25,lip=h+.04,back=rear-rise-.52;
 const end=spec.doslot?back+spec.length:h+5.5;
 const tail=flat?3.5:spec.parma&&spec.stator===8?3.65:spec.doslot?.28:spec.custom?.73:.45;
 const magnetOuter=spec.bell/2-.52;
 const magnetInner=Math.max(spec.bell/2-1.12,spec.stator/2+.17);
 return {rear,lip,rise,back,start:back-tail,end,magnetOuter,magnetInner,
  gap:magnetInner-spec.stator/2,
  // Both races sit inside the stationary pinion-side boss. Leave air
  // between the first shield and even the two-layer 9T end turns.
  bearings:[h+1.78,end-.75]};
}

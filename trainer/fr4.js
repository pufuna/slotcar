// ES-24U §4.9.4. Workshop-built laminates. Dimensions in mm. The three
// plates in the split version are linked by two additional straps.
export const laminates={
 one:{name:'Стеклотекстолит · 2 детали',parts:2,gauge:1.6,foil:true,bridges:[{x:73.3,width:5.6}],mounts:[-31,32]},
 split:{name:'Стеклотекстолит · 3 детали',parts:3,gauge:2,foil:false,bridges:[{x:47,width:5},{x:-14,width:5}],mounts:[-31,32]}
};
export const laminate=frame=>laminates[frame]??laminates.one;

// ProSlot motor specifications, D-can, rows PS-2001 and PS-2000.
// The complete motors have 30° advance. Do not mix in the separate
// replacement armature's advance. The magnetic dimensions are estimates.
export const sixteen=[
 ['ps16','ProSlot SpeedFX S16D · 2001',60,28],
 ['d16','ProSlot 16D · 2000',70,30]
];
export function group16(code){
 const [id,name,turns,gauge]=sixteen.find(x=>x[0]===code)??sixteen[0];
 const wireRatio=92**((28-gauge)/39),lengthRatio=turns/60;
 const resistance=lengthRatio/(wireRatio**2);
 const copperRatio=lengthRatio*wireRatio**2;
 return {code:id,name,group:16,turns,gauge,timing:30,diameter:13,stack:10.4,
  magnet:{material:'ferrite',segments:2,length:12.7,height:13.97,thickness:3.81},
  grams:2.8*(copperRatio-1),cooling:.88,turnRatio:lengthRatio,
  resistance,copperShare:.65*resistance/(.35+.65*resistance),
  circuit:.35+.65*resistance,inertiaRatio:1+.14*(copperRatio-1)};
}

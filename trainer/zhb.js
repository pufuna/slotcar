// SlotRacingShop #1043, ZHB ES32 12M. The other two .485 x .300
// arms are sold separately. Their fit in this can is provisional.
// 25− and 24− do not specify a bare diameter. Use the nearest whole
// AWG for the calculation and preserve the actual markings in the UI.
export const zhbArms=[
 {key:'z25',name:'VALIKO 25/25−',turns:25,gauge:25,lead:25,slotted:true},
 {key:'z19',name:'VALIKO 19/24−',turns:19,gauge:24,lead:28,slotted:true},
 {key:'z26',name:'ProSlot 26/26',turns:26,gauge:26,lead:25,slotted:false}
];
export const zhbArm=(id,key)=>id==='es32'?zhbArms.find(a=>a.key===key):undefined;
export function zhbAngles(arm){
 // The custom VALIKO S-arm listing gives 15–28°. The ProSlot
 // listing only specifies the rebalanced 25° version.
 const range=Array.from({length:14},(_,i)=>15+i);
 return arm.slotted?[arm.lead,...range.filter(a=>a!==arm.lead)]:[arm.lead];
}
export function zhbNote(arm){
 return arm.key==='z25'?'ZHB 12M · 25° по каталогу. Длина пакета принята 7,62 мм.':
  'ZHB 12M · '+arm.lead+'° по каталогу якоря. Посадка в рубашку расчётная.';
}

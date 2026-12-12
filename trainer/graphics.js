// Display-only settings. Keep the 240 Hz simulation independent of the GPU.
export const profiles=[
 {id:'low',label:'Низкое',hint:'Лёгкая нагрузка',scale:.75,cap:1,filter:1,shadow:0,level:0},
 {id:'medium',label:'Среднее',hint:'Мягкие тени',scale:1,cap:1.25,filter:4,shadow:1024,level:1},
 {id:'high',label:'Высокое',hint:'Детальные материалы',scale:1,cap:1.7,filter:8,shadow:2048,level:2},
 {id:'ultra',label:'Ультра',hint:'Повышенная чёткость',scale:1.25,cap:2,filter:16,shadow:4096,level:3}
];
export const qualityFor=id=>profiles.find(p=>p.id===id)??profiles[2];
export function pixelScale(profile,w,h,dpr,maxSize){
 return Math.min(profile.cap,dpr*profile.scale,maxSize/w,maxSize/h,Math.sqrt(8294400/(w*h)));
}
export function configureScene(root,profile,renderer){
 const filter=Math.min(profile.filter,renderer.capabilities.getMaxAnisotropy());
 root.traverse(obj=>{
  const tex=obj.material?.map;
  if(tex&&tex.anisotropy!==filter){tex.anisotropy=filter;tex.needsUpdate=true}
  if(!obj.isDirectionalLight)return;
  obj.castShadow=!!profile.shadow;
  const size=Math.min(profile.shadow,renderer.capabilities.maxTextureSize);
  if(obj.shadow.mapSize.x!==size){
   obj.shadow.map?.dispose();
   obj.shadow.map=null;
   obj.shadow.mapSize.set(size,size);
  }
 });
}

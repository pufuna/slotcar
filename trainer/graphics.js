// Display-only settings. Keep the 240 Hz simulation independent of the GPU.
// Dedicated light and mesh channel when the desk fills the camera view.
export const benchLayer=5;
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

// Disconnect Three's disposal listeners while their original WebGL context
// is still lost. Otherwise changing venues later deletes buffers through a
// stale context. Keep all scene nodes, geometry attributes and map sources.
export function releaseContext(root){
 const assets=new Set(),materials=new Set();
 root.traverse(o=>{
  if(o.geometry)assets.add(o.geometry);
  if(o.isInstancedMesh)assets.add(o);
  if(o.shadow){
   o.shadow.dispose();
   o.shadow.map=o.shadow.mapPass=null;
  }
  if(Array.isArray(o.material))for(const m of o.material)materials.add(m);
  else if(o.material)materials.add(o.material);
 });
 for(const material of materials){
  for(const tex of Object.values(material)){
   if(tex?.isTexture&&!tex.isRenderTargetTexture)assets.add(tex);
  }
  if(material.userData.lightMapTexture)assets.add(material.userData.lightMapTexture);
  material.dispose();
 }
 for(const asset of assets)asset.dispose();
}

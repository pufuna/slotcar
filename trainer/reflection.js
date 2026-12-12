import * as T from 'three';

// Project only the car into the local tangent plane. The room is already
// accounted for by the track shader. No recursive render or history buffer.
export const reflection={
 modelImage:{value:null},reflectionMatrix:{value:new T.Matrix4()},footprint:{value:new T.Vector3()}
};
export function makeReflection(renderer){
 const mirror=new T.PerspectiveCamera(),normal=new T.Vector3(),forward=new T.Vector3();
 const buffer=new T.Vector2();
 let target;
 function release(){
  target?.dispose();target=null;reflection.modelImage.value=null;
 }
 function draw(scene,camera,car,level){
  if(level<2){release();return}
  renderer.getDrawingBufferSize(buffer);
  const k=Math.min(.65,(level===3?1152:768)/buffer.x);
  const w=Math.ceil(k*buffer.x),h=Math.ceil(k*buffer.y);
  if(!target)target=new T.WebGLRenderTarget(w,h,{
   generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  target.setSize(w,h);
  mirror.copy(camera);
  mirror.layers.set(2);
  normal.set(0,1,0).applyQuaternion(car.quaternion);
  mirror.position.sub(car.position).reflect(normal).add(car.position);
  mirror.up.copy(camera.up).reflect(normal);
  camera.getWorldDirection(forward);
  mirror.lookAt(forward.reflect(normal).add(mirror.position));
  mirror.updateMatrixWorld();
  reflection.reflectionMatrix.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  reflection.footprint.value.copy(car.position);
  // Only mechanics and body meshes, never artificial tyre contact patches.
  const background=scene.background,previous=renderer.getRenderTarget();
  const shadows=renderer.shadowMap.enabled;
  try{
   renderer.shadowMap.enabled=false;
   scene.background=null;
   renderer.setRenderTarget(target);
   renderer.render(scene,mirror);
   reflection.modelImage.value=target.texture;
  }finally{
   renderer.setRenderTarget(previous);
   renderer.shadowMap.enabled=shadows;
   scene.background=background;
  }
 }
 return {draw,release};
}

// Ultra inspection samples the actual club room in all six directions.
// Refresh after travelling a fraction of a metre, never in the racing loop.
export const clubImage={value:null};
export function makeProbe(renderer){
 let cube,probe;
 const last=new T.Vector3();
 function release(){
  cube?.dispose();cube=probe=clubImage.value=null;
 }
 function draw(scene,car,level){
  if(level<3){release();return}
  if(!probe){
   cube=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
   probe=new T.CubeCamera(.008,40,cube);
   probe.layers.enable(1);
  }else if(last.distanceToSquared(car.position)<.09)return;
  const visible=car.visible;
  try{
   car.visible=false;
   probe.position.copy(car.position);probe.position.y+=.038;
   probe.update(renderer,scene);
   clubImage.value=cube.texture;
   last.copy(car.position);
  }finally{car.visible=visible}
 }
 return {draw,release};
}

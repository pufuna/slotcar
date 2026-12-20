import * as T from 'three';

// Project only the car into the local tangent plane. The room is already
// accounted for by the track shader. No recursive render or history buffer.
// The depth-of-field setting only controls the lens. Bind each reflection
// when its own target is complete, including with a pin-sharp background.
const modelImage={value:null};
export const reflection={
 modelImage,mirrorReady:{get value(){return !!modelImage.value}},
 reflectionMatrix:{value:new T.Matrix4()},footprint:{value:new T.Vector3()}
};
export function makeReflection(renderer){
 const mirror=new T.PerspectiveCamera(),normal=new T.Vector3(),forward=new T.Vector3();
 const buffer=new T.Vector2(),clear=new T.Color();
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
  const shadows=renderer.shadowMap.enabled,alpha=renderer.getClearAlpha();
  renderer.getClearColor(clear);
  try{
   renderer.shadowMap.enabled=false;
   scene.background=null;
   // Empty texels must contribute neither colour nor coverage when the
   // reflection is filtered. The main canvas clears to opaque black.
   renderer.setRenderTarget(target);
   renderer.setClearColor(0,0);
   renderer.render(scene,mirror);
   reflection.modelImage.value=target.texture;
  }finally{
   renderer.setRenderTarget(previous);
   renderer.setClearColor(clear,alpha);
   renderer.shadowMap.enabled=shadows;
   scene.background=background;
  }
 }
 return {draw,release};
}

// Ultra inspection samples the actual club room in all six directions.
// Refresh after travelling a fraction of a metre, never in the racing loop.
export const clubImage={value:null},clubReady={get value(){return !!clubImage.value}};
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
   probe.layers.enable(1); // suspended ceiling
   probe.layers.enable(3); // end wall
  }else if(clubImage.value&&last.distanceToSquared(car.position)<.09)return;
  const visible=car.visible;
  try{
   // The cube must never sample itself or a previous view of the car.
   clubImage.value=modelImage.value=null;
   car.visible=false;
   probe.position.copy(car.position);probe.position.y+=.038;
   probe.update(renderer,scene);
   clubImage.value=cube.texture;
   last.copy(car.position);
  }finally{car.visible=visible}
 }
 return {draw,release};
}

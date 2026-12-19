import * as T from 'three';

// A 22 cm shadow map for inspection only. The hall's baked lighting has a
// much coarser scale. Keep the lamp fixed in chassis coordinates so that
// the map can follow the preview around the circuit without a new pass.
const contactMatrix={value:new T.Matrix4()};
const contactMap={value:null};
const contactStrength={value:0};
export const contactUniforms={contactMap,contactMatrix,contactStrength};
export const contactShader=`
uniform sampler2D contactMap;
uniform mat4 contactMatrix;
uniform float contactStrength;
float localShadow(vec3 p){
 if(contactStrength==0.)return 1.;
 vec3 uv=(contactMatrix*vec4(p,1.)).xyz*.5+.5;
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.48 || uv.z<0. || uv.z>=1.)return 1.;
 float sum=0.;
 // Separate the contact core from the wider penumbra as the shadow caster
 // moves away from the receiver. The depth range is 150 millimetres.
 vec2 q=vec2(.0013,.00046);
 for(int i=0;i<12;i++){
  float t=float(i)/11.;
  float gap=uv.z-texture2D(contactMap,uv.xy+q*(1.+t*7.)).r;
  sum+=smoothstep(.0022+t*.009,.005+t*.024,gap);
  q=mat2(-.73737,.67549,-.67549,-.73737)*q;
 }
 return 1.-contactStrength*sum/12.;
}`;
export function makeContact(renderer){
 const camera=new T.OrthographicCamera(-.11,.11,.11,-.11,.105,.255);
 camera.position.set(.056,.178,-.054);camera.lookAt(0,0,0);
 camera.updateMatrixWorld();camera.layers.set(2);
 const transform=new T.Matrix4(),local=new T.Matrix4();
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide});
 let target,last,visible,wear,frameOnly;
 function release(){
  target?.dispose();target=last=contactMap.value=null;
  contactStrength.value=0;
 }
 function draw(scene,car,level,bare=false){
  if(level<2){release();return}
  const size=level===3?1024:512;
  if(!target||target.width!==size){
   release();
   target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)});
   contactMap.value=target.depthTexture;
  }
  car.updateMatrixWorld();
  transform.makeRotationFromQuaternion(car.quaternion).setPosition(car.position);
  if(last!==car||frameOnly!==bare||wear!==car.userData.wear||visible!==car.getObjectByName('shadow').visible){
   const prev=renderer.getRenderTarget(),background=scene.background,old=scene.overrideMaterial;
   try{
    scene.background=null;scene.overrideMaterial=depth;
    camera.matrixAutoUpdate=false;
    local.compose(camera.position,camera.quaternion,camera.scale);
    camera.matrix.multiplyMatrices(transform,local);
    camera.updateMatrixWorld(true);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    last=car;frameOnly=bare;wear=car.userData.wear;visible=car.getObjectByName('shadow').visible;
   }finally{
    renderer.setRenderTarget(prev);scene.overrideMaterial=old;scene.background=background;
   }
  }
  // Reuse the fixed light-space projection during slow running. Fine
  // movements of the gear teeth are below the filter radius.
  local.compose(camera.position,camera.quaternion,camera.scale);
  local.premultiply(transform).invert();
  contactMatrix.value.multiplyMatrices(camera.projectionMatrix,local);
  contactStrength.value=bare?.72:visible?.58:.48;
 }
 return {draw,release,dispose(){release();depth.dispose()}};
}

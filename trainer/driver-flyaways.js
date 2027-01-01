import {tailWeight} from './driver-tail.js';
import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,ShaderMaterial,
 SkinnedMesh,Vector3,Vector4,DoubleSide} from 'three';

// Only the strands thinner than a pixel need blending. Draw them after
// the opaque pilot so they soften over both the collar and the room.
// The two vertices of each section share one moving centre. UV carries
// its side and the physical radius, normal is the local hair tangent.
function fibreGeometry(owner,paths,slots){
 const {position:p,color,skinIndex}=owner.attributes;
 const points=[],axes=[],tints=[],uv=[],bones=[],weights=[],indices=[];
 const a=new Vector3(),b=new Vector3(),pos=new Vector3(),axis=new Vector3(),ink=new Vector3();
 for(const {first,rows} of paths){
  const tip=skinIndex.getY(first);
  const guides=Array.from({length:rows},(_,j)=>{
   const i=first+2*j;
   a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);
   return {
    radius:.5*a.distanceTo(b),
    point:a.clone().lerp(b,.5),
    tint:new Vector3().fromBufferAttribute(color,i).lerp(b.fromBufferAttribute(color,i+1),.5)
   };
  });
  const start=points.length/3;
  function sample(mid,direction,tone,radius){
   const base=points.length/3;
   const [joint,second,x,y]=tailWeight(mid.y,mid.z,slots,tip);
   for(const side of [-1,1]){
    points.push(mid.x,mid.y,mid.z);
    axes.push(direction.x,direction.y,direction.z);
    tints.push(tone.x,tone.y,tone.z);
    uv.push(side,radius);
    bones.push(joint,second,0,0);
    weights.push(x,y,0,0);
   }
   if(base!==start)indices.push(base-2,base-1,base,base,base-1,base+1);
  }
  for(let j=0;j<rows;j++){
   const prev=guides[Math.max(0,j-1)],left=guides[j],right=guides[Math.min(j+1,rows-1)];
   axis.subVectors(right.point,prev.point).normalize();
   sample(left.point,axis,left.tint,left.radius);
   // Halfway along a Catmull-Rom span, using the derivative of
   // the same curve as its tangent. Retain the exact taper at the
   // tip and leave the two intervals hidden by the elastic alone.
   if(j===0||j>=rows-3)continue;
   const next=guides[j+2];
   pos.addVectors(left.point,right.point).multiplyScalar(9)
    .sub(prev.point).sub(next.point).multiplyScalar(1/16);
   axis.subVectors(right.point,left.point).multiplyScalar(11)
    .add(prev.point).sub(next.point).normalize();
   ink.copy(left.tint).lerp(right.tint,.5);
   sample(pos,axis,ink,(left.radius+right.radius)*.5);
  }
 }
 const g=new BufferGeometry();
 for(const [name,data,size] of [['position',points,3],['normal',axes,3],['color',tints,3],
   ['uv',uv,2],['skinWeight',weights,4]])g.setAttribute(name,new Float32BufferAttribute(data,size));
 g.setAttribute('skinIndex',new Uint16BufferAttribute(bones,4));
 g.setIndex(indices);
 return g;
}

export function fitFlyaways(owner,paths,slots){
 const viewport=new Vector4();
 const material=new ShaderMaterial({
  transparent:true,depthWrite:false,forceSinglePass:true,side:DoubleSide,vertexColors:true,
  uniforms:{viewport:{value:viewport}},
  vertexShader:`
   #include <skinning_pars_vertex>
   uniform vec4 viewport;
   varying vec2 section;
   varying vec3 tint;
   void main(){
    #include <skinbase_vertex>
    mat4 skin=bindMatrixInverse*(boneMatX*skinWeight.x+boneMatY*skinWeight.y)*bindMatrix;
    mat4 viewSkin=modelViewMatrix*skin;
    vec4 mid=projectionMatrix*(viewSkin*vec4(position,1.));
    vec4 delta=projectionMatrix*(viewSkin*vec4(normal,0.));
    // The projected tangent includes perspective foreshortening.
    vec2 pixels=max(viewport.zw,vec2(1.));
    vec2 axis=(delta.xy*mid.w-mid.xy*delta.w)*pixels;
    vec2 crosswise=vec2(axis.y,-axis.x)*inversesqrt(max(dot(axis,axis),1.e-10));
    float scale=length(viewSkin[0].xyz);
    float radius=uv.y*scale*abs(projectionMatrix[1][1])*pixels.y*.5/max(.001,mid.w);
    section=vec2(uv.x*(radius+1.),radius);
    gl_Position=mid;
    gl_Position.xy+=crosswise*section.x*2.*mid.w/pixels;
    tint=color;
   }`,
  fragmentShader:`
   varying vec2 section;
   varying vec3 tint;
   void main(){
    // Integrate a soft pixel filter across the projected diameter.
    // Thinner ends lose opacity continuously, even without MSAA.
    float x=section.x,w=max(section.y,0.);
    float coverage=smoothstep(-.86,.86,x+w)-smoothstep(-.86,.86,x-w);
    gl_FragColor=vec4(tint,coverage*.65);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const mesh=new SkinnedMesh(fibreGeometry(owner.geometry,paths,slots),material);
 mesh.name='pilot-flyaways';
 mesh.bind(owner.skeleton,owner.bindMatrix);
 mesh.boundingSphere=owner.boundingSphere;
 mesh.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
 owner.add(mesh);
 owner.geometry.addEventListener('dispose',()=>{
  mesh.removeFromParent();mesh.geometry.dispose();material.dispose();
 });
 return mesh;
}

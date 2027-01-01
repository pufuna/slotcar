import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,ShaderMaterial,
 SkinnedMesh,Vector3,Vector4,DoubleSide} from 'three';

// Only the strands thinner than a pixel need blending. Draw them after
// the opaque pilot so they soften over both the collar and the room.
// The two vertices of each section share one moving centre. UV carries
// its side and the physical radius, normal is the local hair tangent.
function fibreGeometry(owner,paths){
 const {position:p,color,skinIndex,skinWeight}=owner.attributes;
 const points=[],axes=[],tints=[],uv=[],bones=[],weights=[],indices=[];
 const a=new Vector3(),b=new Vector3(),axis=new Vector3(),tone=new Vector3();
 const at=(v,i)=>v.fromBufferAttribute(p,i);
 for(const {first,rows} of paths){
  for(let row=0;row<rows;row++){
   const i=first+2*row,base=points.length/3;
   const lo=row?i-2:i,hi=row+1<rows?i+2:i;
   axis.addVectors(at(a,hi),at(b,hi+1)).sub(at(a,lo)).sub(at(b,lo+1)).normalize();
   at(a,i);at(b,i+1);
   const radius=.5*a.distanceTo(b);
   a.lerp(b,.5);
   tone.fromBufferAttribute(color,i).lerp(b.fromBufferAttribute(color,i+1),.5);
   for(const side of [-1,1]){
    points.push(a.x,a.y,a.z);
    axes.push(axis.x,axis.y,axis.z);
    tints.push(tone.x,tone.y,tone.z);
    uv.push(side,radius);
    bones.push(skinIndex.getX(i),skinIndex.getY(i),0,0);
    weights.push(skinWeight.getX(i),skinWeight.getY(i),0,0);
   }
   if(row)indices.push(base-2,base-1,base,base,base-1,base+1);
  }
 }
 const g=new BufferGeometry();
 for(const [name,data,size] of [['position',points,3],['normal',axes,3],['color',tints,3],
   ['uv',uv,2],['skinWeight',weights,4]])g.setAttribute(name,new Float32BufferAttribute(data,size));
 g.setAttribute('skinIndex',new Uint16BufferAttribute(bones,4));
 g.setIndex(indices);
 return g;
}

export function fitFlyaways(owner,paths){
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
 const mesh=new SkinnedMesh(fibreGeometry(owner.geometry,paths),material);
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

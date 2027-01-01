import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Draw the recorded car a second time with the calculated suspension and
// wheel pose. The small depth buffer keeps the shell, glass and running
// gear from accumulating opacity. Only the final silhouette is blended.
export function trialOverlay(){
 const target=new T.WebGLRenderTarget(1,1);
 const pass=new T.Scene(),size=new T.Vector2(),background=new T.Color();
 pass.overrideMaterial=new T.ShaderMaterial({
  side:T.DoubleSide,
  vertexShader:`
   varying vec3 n;
   void main(){
    n=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 n;
   void main(){
    vec3 surface=normalize(n)*(gl_FrontFacing?1.:-1.);
    float light=dot(surface,normalize(vec3(.4,.65,.56)));
    float rim=pow(1.-abs(surface.z),2.);
    vec3 ink=mix(vec3(.015,.23,.27),vec3(.055,.75,.66),.35+.55*light);
    gl_FragColor=vec4(ink+rim*vec3(.24,.38,.35),1.);
   }`
 });
 const pixel=new T.Vector2();
 const quad=new FullScreenQuad(new T.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,
  uniforms:{image:{value:target.texture},pixel:{value:pixel}},
  vertexShader:`
   varying vec2 coord;
   void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
   varying vec2 coord;
   uniform sampler2D image;
   uniform vec2 pixel;
   void main(){
    vec4 c=texture2D(image,coord);
    vec2 h=vec2(pixel.x,0.),v=vec2(0.,pixel.y);
    vec4 a=vec4(texture2D(image,coord+h).a,texture2D(image,coord-h).a,
                texture2D(image,coord+v).a,texture2D(image,coord-v).a);
    float edge=max(max(a.x,a.y),max(a.z,a.w))-min(min(a.x,a.y),min(a.z,a.w));
    if(c.a+edge<.001)discard;
    vec3 line=mix(vec3(.01,.27,.25),vec3(.59,1.,.89),c.a);
    gl_FragColor=vec4(mix(c.rgb,line,edge),max(.66*c.a,.97*edge));
   }`
 }));
 function draw(renderer,camera,model){
  const parent=model.parent,layers=camera.layers.mask,original=renderer.getRenderTarget();
  const alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
  renderer.getClearColor(background);
  const {x,y}=renderer.getDrawingBufferSize(size),scale=Math.min(1,1600/x,1000/y);
  target.setSize(Math.max(1,Math.round(x*scale)),Math.max(1,Math.round(y*scale)));
  pixel.set(1.6/target.width,1.6/target.height);
  try{
   pass.add(model);
   camera.layers.set(2); // skip contact shadows and the room
   renderer.setRenderTarget(target);
   renderer.setClearColor(0,0);
   renderer.autoClear=true;
   renderer.render(pass,camera);
  }finally{
   renderer.setRenderTarget(original);
   renderer.setClearColor(background,alpha);
   renderer.autoClear=auto;
   camera.layers.mask=layers;
   parent.add(model);
  }
  try{
   renderer.autoClear=false;
   quad.render(renderer);
  }finally{renderer.autoClear=auto}
 }
 return {draw,dispose(){
  pass.overrideMaterial.dispose();target.dispose();quad.material.dispose();quad.dispose();
 }};
}

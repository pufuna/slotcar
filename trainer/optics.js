import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Single-frame processing. No previous-frame blending or extra latency on
// rapid trigger releases. Only inspection uses the shallow focus lens.
export function makeOptics(renderer){
 const uniforms={
  colour:{value:null},depth:{value:null},pixel:{value:new T.Vector2()},
  ortho:{value:false},clip:{value:new T.Vector2()},focus:{value:0},quality:{value:2}
 };
 const quad=new FullScreenQuad(new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:`
    varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,
  fragmentShader:`
    uniform sampler2D colour,depth;
    uniform vec2 pixel,clip;
    uniform bool ortho;
    uniform float focus,quality;
    varying vec2 coord;
    float metres(vec2 uv){
     if(ortho)return mix(clip.x,clip.y,texture2D(depth,uv).r);
     return clip.x*clip.y/mix(clip.y,clip.x,texture2D(depth,uv).r);
    }
    // Opposite taps cancel the slope of a flat track. Limit the range
    // in camera space so distant walls do not darken the car silhouette.
    float crease(vec2 stepUV,float z){
     float a=metres(coord-stepUV)/z-1.;
     float b=metres(coord+stepUV)/z-1.;
     float radius=focus>0.?.072:.11;
     float valid=1.-smoothstep(radius*.5,radius,max(abs(a),abs(b)));
     return valid*smoothstep(.0012,.012,-a-b);
    }
    void main(){
     float z=metres(coord);
     vec3 col=texture2D(colour,coord).rgb;
     float scale=clamp(1./(900.*pixel.y),.65,2.);
     vec2 stride=pixel*scale;
     float occlusion=crease(stride*vec2(4.,0.),z)+crease(stride*vec2(0.,4.),z)
      +crease(stride*vec2(7.,7.),z)+crease(stride*vec2(-7.,7.),z);
     if(quality>2.5)occlusion+=.65*(crease(stride*vec2(16.,4.),z)+crease(stride*vec2(4.,-16.),z));
     if(focus>0.){
      // A sharp zone covers the complete wheelbase, including close side views.
      float blur=smoothstep(.26,.94,abs(1.-z/focus))*10.;
      if(blur>.1){
       vec2 p=vec2(1.,0.);
       float total=1.;
       for(int i=0;i<18;i++){
        p=mat2(-.73737,.67549,-.67549,-.73737)*p;
        vec2 uv=coord+p*stride*blur*sqrt((float(i)+.5)/18.);
        float d=metres(uv);
        float w=smoothstep(.18,.33,abs(1.-d/focus));
        col+=w*texture2D(colour,uv).rgb;total+=w;
       }
       col/=total;
      }
     }
     col*=1.-.092*occlusion;
     // Neutral shoulder for bright paint, with a warm highlight roll-off.
     vec2 screen=coord-.5;
     col*=1.09-.44*dot(screen,screen);
     col=pow(max(vec3(0.),col),vec3(1.055));
     float peak=max(col.r,max(col.g,col.b));
     float excess=max(peak-.72,0.);
     col*=(min(peak,.72)+.28*excess/(excess+.28))/max(.00001,peak);
     col=mix(col,vec3(1.,.985,.962),.32*smoothstep(.25,2.,excess));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
    }
  `
 }));
 let target;
 const buffer=new T.Vector2();
 function dispose(){
  target?.dispose();target=null;
  uniforms.colour.value=uniforms.depth.value=null;
 }
 function draw(scene,camera,level,focus){
  if(level<2){
   if(target)dispose();
   renderer.render(scene,camera);return;
  }
  const {x:w,y:h}=renderer.getDrawingBufferSize(buffer);
  const samples=Math.min(renderer.capabilities.maxSamples,w*h>4000000?2:4);
  if(target&&target.samples!==samples)dispose();
  if(!target){
   const hdr=renderer.extensions.has('EXT_color_buffer_float');
   target=new T.WebGLRenderTarget(w,h,{
    depthTexture:new T.DepthTexture(w,h),type:hdr?T.HalfFloatType:T.UnsignedByteType,
    samples
   });
   uniforms.colour.value=target.texture;uniforms.depth.value=target.depthTexture;
  }
  target.setSize(w,h);
  uniforms.pixel.value.set(1/w,1/h);uniforms.clip.value.set(camera.near,camera.far);
  uniforms.ortho.value=!!camera.isOrthographicCamera;
  uniforms.quality.value=level;uniforms.focus.value=focus;
  renderer.setRenderTarget(target);
  renderer.render(scene,camera);
  renderer.setRenderTarget(null);
  quad.render(renderer);
 }
 return {draw,dispose};
}

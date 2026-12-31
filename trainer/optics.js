import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Single-frame processing. No previous-frame blending or extra latency on
// rapid trigger releases. Shallow focus is limited to inspection and bench close-ups.
export function makeOptics(renderer){
 const uniforms={
  colour:{value:null},depth:{value:null},pixel:{value:new T.Vector2()},
  macro:{value:new T.Vector3()},ortho:{value:false},diffusion:{value:false},clip:{value:new T.Vector2()},focus:{value:0},quality:{value:2}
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
    uniform bool ortho,diffusion;
    uniform float focus,quality;
    uniform vec3 macro;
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
    // A one-pixel highlight (wire, divider or painted edge) has two
    // neighbours on the same side of its luminance. Smooth only in that
    // direction, leaving a broad step or a gradient alone. Limit bright
    // HDR neighbours so a lamp cannot bloom into a dark window frame.
    vec3 resolveFilaments(vec3 col){
     vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
     vec3 L=texture2D(colour,coord-x).rgb,R=texture2D(colour,coord+x).rgb;
     vec3 D=texture2D(colour,coord-y).rgb,U=texture2D(colour,coord+y).rgb;
     vec3 luma=vec3(.2126,.7152,.0722);
     vec2 a=vec2(dot(L-col,luma),dot(D-col,luma));
     vec2 b=vec2(dot(R-col,luma),dot(U-col,luma));
     vec2 peak=min(abs(a),abs(b))*step(vec2(0.),a*b);
     float contrast=.012+.084*dot(col,luma);
     vec2 weight=smoothstep(vec2(contrast),vec2(contrast*3.),peak);
     vec3 correction=weight.x*(L+R-2.*col)+weight.y*(U+D-2.*col);
     return col+min(correction,vec3(.84))*(.112/max(1.,weight.x+weight.y));
    }
    void main(){
     float z=metres(coord);
     vec3 col=texture2D(colour,coord).rgb;
     float scale=clamp(1./(900.*pixel.y),.65,2.);
     vec2 stride=pixel*scale;
     float occlusion=crease(stride*vec2(4.,0.),z)+crease(stride*vec2(0.,4.),z)
      +crease(stride*vec2(7.,7.),z)+crease(stride*vec2(-7.,7.),z);
     if(quality>2.5)occlusion+=.65*(crease(stride*vec2(16.,4.),z)+crease(stride*vec2(4.,-16.),z));
     bool bench=macro.z>0.;
     // Read focus directly from this rendered depth image. No GPU readback,
     // CPU raycast or track camera state. Keep a sharp band around the part
     // and suppress foreground bleed at the silhouette of the subject.
     float plane=bench?metres(macro.xy):focus;
     if(plane>0.){
      // A sharp zone covers the complete wheelbase, including close side views.
      float blur=bench?macro.z*7.*smoothstep(.105,.5,abs(1.-plane/z))
                      :smoothstep(.26,.94,abs(1.-z/plane))*10.;
      if(blur>.1){
       vec2 p=vec2(1.,0.);
       float total=1.;
       for(int i=0;i<18;i++){
        p=mat2(-.73737,.67549,-.67549,-.73737)*p;
        vec2 uv=coord+p*stride*blur*sqrt((float(i)+.5)/18.);
        float d=metres(uv);
        float w=bench?smoothstep(.08,.15,abs(1.-plane/d))*(1.-smoothstep(.08,.32,abs(1.-z/d)))
                     :smoothstep(.18,.33,abs(1.-d/plane));
        col+=w*textureLod(colour,uv,0.).rgb;total+=w;
       }
       col/=total;
      }
     }
     if(plane<=0.)col=resolveFilaments(col);
     vec3 sharpColour=col;
     col*=1.-.106*occlusion;
     // A small fraction of bright window and panel light spreads beyond
     // its geometric edge. Use only this frame's linear HDR buffer. Keep
     // the lens blur separate, so track detail and print stay in focus.
     vec3 luma=vec3(.2126,.7152,.0722);
     if(diffusion){
      float lod=log2(scale);
      vec3 small=textureLod(colour,coord,2.1+lod).rgb;
      vec3 wide=textureLod(colour,coord,4.2+lod).rgb;
      vec3 halo=.045*small*smoothstep(.5,1.3,dot(small,luma))
               +.063*wide*smoothstep(.48,1.35,dot(wide,luma));
      col+=max(vec3(0.),halo-.044*col);
     }
     // Cooler indirect shadows, warm whites. Preserve the hue of lane
     // paint through the midtones and desaturate overexposed highlights.
     vec2 screen=coord-.5;
     col*=1.16-.58*dot(screen,screen);
     col=pow(max(vec3(0.),col),vec3(1.105));
     float y=dot(col,luma);
     col=mix(col,vec3(y),.052);
     col*=mix(vec3(.946,.998,1.073),vec3(1.016,1.,.973),smoothstep(.015,.59,y));
     float peak=max(col.r,max(col.g,col.b));
     float excess=max(peak-.66,0.);
     col*=(min(peak,.66)+.34*excess/(excess+.34))/max(.00001,peak);
     col=mix(col,vec3(1.,.988,.97),.33*smoothstep(.22,2.4,excess));
     // Avoid a sudden exposure change on the first wheel notch.
     if(bench)col=mix(sharpColour,col,.72*macro.z);
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
    }
  `
 }));
 let target;
 const buffer=new T.Vector2();
 function dispose(){
  target?.dispose();target=null;uniforms.diffusion.value=false;
  uniforms.colour.value=uniforms.depth.value=null;
 }
 function draw(scene,camera,level,focus,macro){
  if(level<2){
   if(target)dispose();
   renderer.render(scene,camera);return;
  }
  const {x:w,y:h}=renderer.getDrawingBufferSize(buffer);
  const samples=Math.min(renderer.capabilities.maxSamples,w*h>4000000?2:4);
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const bloom=level===3&&hdr;
  if(target&&(target.samples!==samples||uniforms.diffusion.value!==bloom))dispose();
  if(!target){
   uniforms.diffusion.value=bloom;
   target=new T.WebGLRenderTarget(w,h,{
    depthTexture:new T.DepthTexture(w,h),type:hdr?T.HalfFloatType:T.UnsignedByteType,
    samples,generateMipmaps:bloom,minFilter:bloom?T.LinearMipmapLinearFilter:T.LinearFilter
   });
   uniforms.colour.value=target.texture;uniforms.depth.value=target.depthTexture;
  }
  target.setSize(w,h);
  uniforms.pixel.value.set(1/w,1/h);uniforms.clip.value.set(camera.near,camera.far);
  uniforms.ortho.value=!!camera.isOrthographicCamera;
  uniforms.quality.value=level;uniforms.focus.value=focus;
  if(macro)uniforms.macro.value.set(macro.u,1-macro.v,T.MathUtils.smoothstep(macro.factor,1,4));
  else uniforms.macro.value.set(0,0,0);
  renderer.setRenderTarget(target);
  try{renderer.render(scene,camera)}
  finally{renderer.setRenderTarget(null)}
  quad.render(renderer);
 }
 return {draw,dispose};
}

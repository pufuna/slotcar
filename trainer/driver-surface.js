import {Color} from 'three';

// Unposed millimetres. Every mark is fixed to the skin when the skeleton
// moves. Fade frequencies before they alias on the distant row of pilots.
export function driverSurface(shader,style){
 Object.assign(shader.uniforms,{
  hairTint:{value:new Color(style.hair)},
  hasBeard:{value:style.beard?1:0},
  hasCap:{value:style.cut==='cap'?1:0}
 });
 shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
 uniform vec3 hairTint;
 uniform float hasBeard,hasCap;

 float speck(vec2 cell){
  vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float grain(vec2 coord){
  vec2 v=floor(coord),f=fract(coord);
  f=f*f*(3.-2.*f);
  return mix(mix(speck(v),speck(v+vec2(1,0)),f.x),
             mix(speck(v+vec2(0,1)),speck(v+1.),f.x),f.y)-.5;
 }
 float spot(vec2 p){
  return exp(-dot(p,p));
 }
 vec3 complexion(vec3 base,vec2 q,float fine){
  if(fine==0.)return base;
  float fleck=grain(q*.32);
  base*=1.+grain(q*.12)*vec3(.037,.067,.088)*fine+fleck*.052*fine;
  float pores=grain(q*1.72);
  base*=1.+pores*.145*fine;
  base*=1.-.21*smoothstep(.35,.47,pores)*fine;
  return base;
 }

 vec3 facialTone(vec3 col,vec3 p,float px,float fine){
  float x=abs(p.x),y=p.y,z=p.z;
  float edge=max(.34,.62*px),nearby=1.-smoothstep(1.7,4.7,px);
  vec2 xy=vec2(x,y);
  vec2 coord=vec2(88.*atan(p.x,z+23.),y);
  col=complexion(col,coord,fine);
  float variation=grain(coord*.39);
  float depth=smoothstep(29.,74.,z);
  if(z>24.){
   // Hollow beneath the cheekbone, nasolabial and lower eyelid folds.
   float cheek=spot((xy-vec2(39.,79.))/vec2(22.,14.));
   float nose=spot((xy-vec2(0.,74.))/vec2(15.,10.));
   float socket=spot((xy-vec2(29.,104.))/vec2(22.,11.));
   float crease=x-19.-.4*(62.-y)+.008*(y-62.)*(y-62.);
   float hollow=seam(crease,.72,edge+.88)*spot(vec2(0.,(y-55.)/13.));
   float arc=y-93.4-.018*(x-30.)*(x-30.)-.05*(x-30.);
   float lid=seam(arc,.53,edge+.44)*spot(vec2((x-30.)/14.,0.));
   float temple=seam(y-101.-.22*(x-46.),.43,edge+.41)*spot(vec2((x-48.)/5.,0.));
   col*=1.+vec3(.026,-.09,-.08)*(cheek+nose);
   col*=1.-.22*socket-.34*nearby*depth*(lid+hollow*.42+temple*.45);
   col*=1.-hasCap*.38*smoothstep(88.,142.,y)*depth;
   float freckles=smoothstep(.24,.43,grain(coord*.9));
   col*=1.-.34*freckles*(cheek+.7*nose)*fine;
   // Tapered eyebrows follow the actual brow bone, including the temples.
   float u=clamp((x-10.)/42.,0.,1.);
   float arch=114.+4.7*sin(u*3.23)-1.9*u*u;
   float thickness=(2.65+.65*sin(4.5*u))*(1.-smoothstep(.55,1.,u));
   float across=y-arch;
   float strokes=grain(vec2(x-(.65+u)*y,.3*y)*1.6);
   float brow=seam(across+strokes*1.6*fine,thickness,edge+.86)
      *smoothstep(9.,14.,x)*(1.-smoothstep(47.,53.,x))*smoothstep(37.,53.,z);
   col=mix(col,hairTint*(.64+.62*strokes*fine),brow*(.91+.14*strokes*fine));
   // Subtle chin hollow and oblique creases at the corners of the mouth.
   col*=1.-.18*spot((xy-vec2(22.,41.))/vec2(3.2,2.4))*depth;
   float lips=spot((xy-vec2(0.,42.))/vec2(20.,4.7))*depth;
   col*=1.+lips*fine*(grain(vec2(p.x*1.3,p.y*.35))*.32);
   float throat=spot((xy-vec2(10.,66.4))/vec2(5.2,1.9))*depth;
   col*=1.-.55*throat;
  }
  if(hasBeard>.5&&y<117.){
   // Jaw stubble, soul patch and moustache have different growth directions.
   float line=33.+.57*x+14.*smoothstep(55.,72.,x)+13.*(1.-smoothstep(10.,50.,z));
   line-=7.*spot(vec2((x-19.)/11.,0.));
   float jaw=(1.-smoothstep(line-6.,line+2.,y-variation*5.))*smoothstep(-22.,12.,z);
   float mouth=abs(y-53.+.011*x*x-.55*sin(x*.32));
   float top=(1.-smoothstep(1.7,7.4,mouth+variation*2.4))*(1.-smoothstep(22.,29.,x))*(.75+.25*smoothstep(0.,5.,x));
   float goatee=spot((xy-vec2(0.,33.))/vec2(8.,4.6));
   float blend=spot((xy-vec2(23.,44.))/vec2(4.,8.));
   float mask=max(jaw,max(top,max(goatee,.89*blend))*depth);
   float tufts=grain(vec2(coord.x+sign(p.x)*(.17+.67*top)*y,y*.25)*1.37);
   float cover=clamp(mask*(.94+variation*.08+tufts*.32*fine),0.,1.);
   col=mix(col,hairTint*(1.26+.53*variation+1.29*tufts*fine),cover);
  }
  return col;
 }
 // Finger-local coordinates are packed in the finish attribute because
 // the nail and finger share one animated surface. x is distance from
 // the tip, y crosses the nail, z encodes which side faces the palm.
 vec3 fingerTone(vec3 base,vec3 data,float px,float fine,out float varnish){
  float d=data.x,h=data.y*8.6,dorsal=(data.z+9.)/.35;
  float edge=max(.17,px*.52),zoom=1.-smoothstep(1.3,3.8,px);
  float q=d<32.?d-20.:d-44.;
  float red=exp(-q*q*.044)+.67*exp(-d*d*.009);
  vec2 uv=vec2(h,d);
  float flecks=grain(uv*1.65);
  base*=1.+vec3(.02,-.147,-.131)*red;
  base*=1.+.14*flecks*fine+.08*grain(uv*.38);
  // Over the knuckle there are multiple fine arcs. On the other side
  // a deeper, single fold runs into the flexed palm.
  float arc=q-.034*h*h+.17*h*sin(d*.08)+.44*flecks*fine;
  float folds=seam(arc,.29,edge)+.68*seam(arc+1.49,.18,edge)
   +.43*seam(arc-1.6,.24,edge)+.41*seam(arc-3.1,.19,edge);
  float shade=mix(.26*seam(q,.82,edge),.236*folds*zoom,smoothstep(-.48,.47,dorsal));
  base*=1.-shade*(1.-smoothstep(4.,8.,abs(h)));
  varnish=0.;
  if(dorsal>.35&&d<16.){
   vec2 rel=vec2(h,d-7.22);
   vec2 box=abs(rel)-vec2(1.79,2.77);
   float rim=length(max(box,vec2(0.)))+min(max(box.x,box.y),0.)-2.6;
   float fade=smoothstep(.35,.68,dorsal);
   float mask=(1.-smoothstep(-edge,edge,rim))*fade;
   float tip=1.-smoothstep(-edge,edge,d-3.04-.044*h*h);
   float moon=1.-smoothstep(-edge,edge,11.44-d+.114*h*h);
   vec3 plate=mix(base,vec3(.88,.52,.45),.36);
   plate+=vec3(.19,.21,.188)*(tip*.88+moon*.38);
   plate*=1.+.07*fine*grain(vec2(h*3.,d*.4));
   base*=1.-.29*fade*seam(rim-.11,.44,edge)*zoom;
   varnish=mask;
   return mix(base,plate,mask);
  }
  return base;
 }
 vec3 handTone(vec3 base,vec3 p,float side,float px,float fine){
  float back=smoothstep(29.,53.,side*p.x);
  float across=side<0.?p.y+13.+.13*p.z:p.y-.12*(p.z-12.)-15.;
  float phase=across*(side<0.?.315:.355);
  float t=smoothstep(-45.,9.,p.z);
  float tendon=pow(.5+.5*cos(phase),3.);
  vec2 uv=vec2(across,p.z);
  float vein=seam(across-9.+3.*sin(p.z*.16)+.17*p.z,1.,1.4+px);
  base*=1.+(.103*tendon-.06)*back*t;
  base*=1.-vec3(.115,.05,.025)*vein*back;
  base*=1.+vec3(.012,-.11,-.085)*tendon*t;
  return complexion(base,uv,fine);
 }
 void main() {`).replace('#include <color_fragment>',`#include <color_fragment>
  float pixelSize=length(fwidth(vPanel))*.67;
  float fineSkin=1.-smoothstep(.38,1.22,pixelSize);
  float surface=vFinish.z;
  float nailGloss=0.;
  if(surface< -4.5&&surface> -11.5){
   if(surface> -6.5){
    if(surface< -5.5)diffuseColor.rgb=facialTone(diffuseColor.rgb,vPanel,pixelSize,fineSkin);
    else diffuseColor.rgb=complexion(diffuseColor.rgb,vec2(vPanel.y>0.&&vPanel.y<130.?vPanel.x+vPanel.z:32.*atan(vPanel.x,vPanel.z),vPanel.y),fineSkin);
   }else if(surface> -7.5){
    diffuseColor.rgb*=1.-.34*smoothstep(1.,4.,vPanel.y);
   }else if(surface> -8.5){
    vec2 iris=vec2(abs(vPanel.x)-30.,vPanel.y);
    float fibres=grain(vec2(atan(iris.x,iris.y+.001)*25.,length(iris)*.62));
    diffuseColor.rgb*=1.+.64*fibres*fineSkin-.35*smoothstep(.3,4.,vPanel.y);
   }else if(surface> -9.5){
    diffuseColor.rgb=fingerTone(diffuseColor.rgb,vFinish,pixelSize,fineSkin,nailGloss);
   }else{
    diffuseColor.rgb=handTone(diffuseColor.rgb,vPanel,surface> -10.5?-1.:1.,pixelSize,fineSkin);
   }
  }`);
}

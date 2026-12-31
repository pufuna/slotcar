import {fabricMaterial} from './driver-fabric.js';
import {haircut,hairMaterial} from './driver-hair.js';
import {Color} from 'three';

// Unposed millimetres. Every mark is fixed to the skin when the skeleton
// moves. Fade frequencies before they alias on the distant row of pilots.
export function driverSurface(shader,style,id){
 Object.assign(shader.uniforms,{
  combStyle:{value:haircut(style.cut,id)},
  hairTint:{value:new Color(style.hair)},
  scalp:{value:new Color(style.face)},
  hasBeard:{value:style.beard?1:0},
  hasCap:{value:style.cut==='cap'?1:0}
 });
 shader.vertexShader='attribute float nail; varying float vPlate;\n'+shader.vertexShader.replace('vFinish=finish;',`
  vPlate=nail;
  vFinish=finish;
  if(finish.z== -16.||finish.z== -4.||finish.z== -3.||finish.z== -2.){vPlate=finish.y;vFinish.y=0.;}
  if(finish.z== -6.)vFinish.xy=vec2(.61,0.);
  `);
 shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
 varying float vPlate;
 uniform vec3 hairTint,scalp,expression;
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
 ${hairMaterial}
 ${fabricMaterial}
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
   // As the face compresses, darken the short folds around the eyes
   // and the grooves above the nose. Coordinates move with the skin.
   float creaseY=y-129.-3.*sin(x*.07)-.65*variation;
   float lines=seam(creaseY,.42,.71+edge)+.69*seam(creaseY-5.,.53,.81+edge);
   float frown=seam(x-5.-.13*(y-116.)+variation,.63,.87+edge);
   float smileLine=seam(y-99.+.41*(x-46.)-.39*variation,.44,edge+.43);
   float creaseDepth=expression.y*lines*spot(vec2(x*.033,0.))+
      expression.x*frown*spot(vec2(0.,(y-117.)*.115))+
      expression.z*(smileLine*spot(vec2((x-48.)*.18,0.))+hollow*.82);
   col*=1.-.2*creaseDepth*nearby*depth;
   col*=1.-hasCap*.38*smoothstep(88.,142.,y)*depth;
   float freckles=smoothstep(.24,.43,grain(coord*.9));
   col*=1.-.23*freckles*(cheek+.7*nose)*fine;
   // Tapered eyebrows follow the actual brow bone, including the temples.
   float u=clamp((x-10.)/42.,0.,1.);
   float character=sin(1.7*combStyle.w+1.6);
   float arch=114.+(4.55+1.31*character)*sin(u*3.23)-2.4*u*u+.4*sign(p.x);
   float thickness=(1.87+.38*character+.79*sin(4.5*u))*(1.-smoothstep(.53,1.,u));
   float across=y-arch;
   float strokes=grain(vec2(x-(.27+u)*across,.35*y)*1.78);
   float brow=seam(across+strokes*1.6*fine,thickness,edge+.86)
      *smoothstep(9.,14.,x)*(1.-smoothstep(47.,53.,x))*smoothstep(37.,53.,z);
   col=mix(col,hairTint*(.66+.77*strokes*fine),brow*(.88+.23*strokes*fine));
   // Fine shadow from the upper lashes, warmer tear ducts and lower rim.
   float r=x-31.;
   float line=y-106.3+.017*r*r-.06*r;
   float lash=seam(line+.33*variation,.74,.45+edge)*spot(vec2(r*.076,0.));
   col*=1.-.64*lash*nearby*depth;
   float duct=spot((xy-vec2(18.,101.))/vec2(3.1,1.8));
   float rim=seam(y-98.8-.012*r*r-.06*r,.61,.66+edge)*spot(vec2(r*.068,0.));
   col*=1.-vec3(.11,.34,.31)*(duct+.66*rim)*nearby*depth;
   // Subtle chin hollow and oblique creases at the corners of the mouth.
   col*=1.-.18*spot((xy-vec2(22.,36.))/vec2(3.2,2.4))*depth;
   float lips=spot((xy-vec2(0.,37.))/vec2(20.,4.7))*depth;
   float cupid=.51*exp(-.12*(x-6.)*(x-6.));
   float seamY=y-37.3-cupid-.003*x*x;
   float contact=seam(seamY,.64,edge+.43);
   float lower=seam(seamY+2.35,.8,edge+.8);
   col*=1.+lips*(fine*grain(vec2(p.x*1.3,p.y*.35))*.28
     +nearby*(lower*.19-contact*.38+vec3(.029,-.158,-.123)));
   float throat=spot((xy-vec2(10.,59.8))/vec2(5.2,1.9))*depth;
   col*=1.-.55*throat;
  }
  if(y>47.)col=roots(col,p,fine);
  if(hasBeard>.5&&y<117.){
   // Jaw stubble, soul patch and moustache have different growth directions.
   float line=26.+.58*x+14.*smoothstep(55.,72.,x)+13.*(1.-smoothstep(10.,50.,z));
   line-=7.*spot(vec2((x-19.)/11.,0.));
   float jaw=(1.-smoothstep(line-6.,line+2.,y-variation*5.))*smoothstep(-22.,12.,z);
   float mouth=abs(y-46.7+.011*x*x-.55*sin(x*.32));
   float top=(1.-smoothstep(1.7,7.4,mouth+variation*2.4))*(1.-smoothstep(22.,29.,x))*(.75+.25*smoothstep(0.,5.,x));
   float goatee=spot((xy-vec2(0.,26.))/vec2(8.,4.6));
   float blend=spot((xy-vec2(23.,37.))/vec2(4.,8.));
   float beardLimit=smoothstep(-10.,-.5,y+.19*max(0.,z-49.))*smoothstep(-12.,14.,y+z*.44);
   float mask=max(jaw,max(top,max(goatee,.89*blend))*depth)*beardLimit;
   float tufts=grain(vec2(coord.x+sign(p.x)*(.17+.67*top)*y,y*.25)*1.37);
   float cover=clamp(mask*(.94+variation*.08+tufts*.32*fine),0.,1.);
   col=mix(col,hairTint*(1.26+.53*variation+1.29*tufts*fine),cover);
  }
  return col;
 }
 // Flexor crease on the inside, subtler tendons and warm skin at
 // the point of the elbow. Both forearm bones share the same origin.
 vec3 forearmTone(vec3 col,vec3 p,float px,float fine){
  vec2 uv=vec2(36.*atan(p.x,p.z),p.y);
  float inner=smoothstep(.03,.93,p.z/max(1.,length(p.xz)));
  float warmth=spot(vec2(0.,p.y*.031))*(1.-inner);
  float line=p.y+.005*p.x*p.x+.6*grain(uv*.2);
  float fade=1.-smoothstep(1.1,3.5,px);
  float turn=seam(line,.81,px+.6)+.53*seam(line-4.,.66,px+.45);
  float vein=seam(uv.x+.14*p.y+5.*sin(p.y*.039)+12.,1.1,px+1.6);
  float wrist=spot(vec2(0.,(p.y+181.)/74.));
  col*=1.+vec3(.014,-.15,-.13)*warmth-.18*inner*turn*fade;
  col*=1.-vec3(.097,.024,.016)*vein*wrist;
  return complexion(col,uv,fine);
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
  // The actual nail fold bounds each plate on all ten digits. Only
  // the terminal row has an ivory free edge, fading on distant views.
  if(vPlate>.14){
   float mask=smoothstep(.18,.9,vPlate);
   float tip=smoothstep(1.37,1.93,vPlate)*zoom;
   float cuticle=seam(vPlate-.49,.26,.23)*zoom;
   vec3 plate=mix(base,vec3(.73,.385,.334),.35);
   plate+=vec3(.16,.18,.158)*tip;
   plate*=1.+.046*fine*grain(vec2(h*3.,d*.4));
   base*=1.-.172*cuticle;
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
  if(surface< -14.5)diffuseColor.rgb=surface> -15.5?
   denim(diffuseColor.rgb,vPanel,pixelSize):sneaker(diffuseColor.rgb,vPanel,surface,pixelSize);
  if(surface< -2.5&&surface> -3.5)diffuseColor.rgb=locks(diffuseColor.rgb,vPanel,vPlate,pixelSize);
  if(surface< -4.5&&surface> -11.5){
   if(surface> -6.5){
    if(surface< -5.5)diffuseColor.rgb=facialTone(diffuseColor.rgb,vPanel,pixelSize,fineSkin);
    else diffuseColor.rgb=forearmTone(diffuseColor.rgb,vPanel,pixelSize,fineSkin);
   }else if(surface> -7.5){
    vec2 sclera=vec2(abs(vPanel.x)-31.,vPanel.y);
    float corner=smoothstep(6.,14.,abs(sclera.x));
    float lashShade=smoothstep(-2.,4.,sclera.y+.013*sclera.x*sclera.x);
    diffuseColor.rgb*=1.-.53*lashShade-vec3(.19,.34,.32)*corner;
   }else if(surface> -8.5){
    vec2 iris=vec2(abs(vPanel.x)-31.3,vPanel.y);
    float fibres=grain(vec2(atan(iris.x,iris.y+.001)*25.,length(iris)*.62));
    float ring=smoothstep(4.57,5.86,length(iris));
    float stroma=smoothstep(2.6,3.37,length(iris))*(1.-ring);
    float light=1.-.49*smoothstep(.05,4.,vPanel.y);
    diffuseColor.rgb*=light*(1.-.67*ring+stroma*(.35+fibres*1.11*fineSkin));
   }else{
    vec3 base=diffuseColor.rgb;
    if(vFinish.x<84.)diffuseColor.rgb=fingerTone(base,vFinish,pixelSize,fineSkin,nailGloss);
    if(vFinish.x>61.)diffuseColor.rgb=mix(diffuseColor.rgb,
      handTone(base,vPanel,sign(vPanel.x),pixelSize,fineSkin),smoothstep(61.,84.,vFinish.x));
   }
  }`);
}

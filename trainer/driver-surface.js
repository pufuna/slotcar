import {groomMap,beardCoordinates,beardVolume,whiskers} from './driver-beard.js';
import {fabricMaterial,kneeFold} from './driver-fabric.js';
import {skinMap,driverLight,driverRelief} from './driver-light.js';
import {earMaterial} from './driver-ear.js';
import {haircut,hairMaterial,strandAxis} from './driver-hair.js';
import {strandMap,lockMap,taperMap} from './driver-strands.js';
import {eyeSurface,cornealReflection,lidShadow} from './driver-eyes.js';
import {Color} from 'three';

// Unposed millimetres. Every mark is fixed to the skin when the skeleton
// moves. Fade frequencies before they alias on the distant row of pilots.
export function driverSurface(shader,style,id){
 Object.assign(shader.uniforms,{
  groom:{value:groomMap()},
  strandTile:{value:strandMap()},
  taperTile:{value:taperMap()},
  lockTile:{value:style.cut==='cap'||style.cut==='crop'?strandMap():lockMap()},
  skinTile:{value:skinMap()},
  combStyle:{value:haircut(style.cut,id)},
  hairTint:{value:new Color(style.hair)},
  scalp:{value:new Color(style.face)},
  hasBeard:{value:style.beard?1:0},
  // The personal outfit uses seed zero in every lane, including guests.
  beardDensity:{value:.84+.16*Math.cos(1.97*id)},
  hasCap:{value:style.cut==='cap'?1:0}
 });
 shader.vertexShader=beardCoordinates+'uniform vec4 combStyle; varying vec3 vStrandAxis,vHeadX,vHeadZ; uniform float hasBeard; attribute vec4 nail; varying float vPlate;\n'
  +shader.vertexShader.replace('#include <skinnormal_vertex>',`
   if(finish.z== -3.&&(finish.y<=1.||finish.y>3.5)){
    vec3 n=normalize((position-vec3(0.,.11,-.009))*vec3(1.47,1.,.86));
    float soften=finish.y>3.5?.85:mix(1.,.64,smoothstep(.15,.43,finish.y));
    objectNormal=normalize(mix(objectNormal,n,soften));
   }
   // Ten loose sections below the binding. Keep the material chart
   // anchored to row eight so the highlight stays under the band.
   float hairRow=floor(finish.x);
   if(finish.z== -3.&&finish.y==2.){
    hairRow=max(.8*hairRow,hairRow-2.);
    // Ease the tied section back into the normals of the combed scalp.
    float root=smoothstep(9.,11.,hairRow);
    vec3 n=normalize((position-vec3(0.,.11,-.009))*vec3(1.47,1.,.86));
    objectNormal=normalize(mix(objectNormal,n,.84*root));
   }
   if(finish.z== -8.){
    // A steeper optical dome over the iris (7.9 mm radius) keeps the
    // catchlight below the upper eyelid. Ease back into the sclera.
    float dome=smoothstep(.007,.012,position.z);
    objectNormal=normalize(position-vec3(0.,0.,.0059*dome));
   }
   if(finish.z== -.25)objectNormal=normalize(vec3(position.x*23.,-.61,(position.z-.025)*15.));
   vec3 scalpNormal=objectNormal;
   #include <skinnormal_vertex>
   vHeadX=vHeadZ=vec3(0.);
   if(finish.z== -6.||finish.z== -8.){
    // Use the unscaled axes of the eye reference when the iris rotates.
    // Bones already include the pilot's world transform. Undo it
    // before applying modelView, just as Three does for skinMatrix.
    mat4 rigid=finish.z== -6.?boneMatX:boneMatY;
    mat3 head=mat3(modelViewMatrix)*mat3(bindMatrixInverse*rigid*bindMatrix);
    vHeadX=normalize(head[0]);
    vHeadZ=normalize(head[2]);
   }
   ${strandAxis}`).replace('vPanel=position*1000.;',`
    vPanel=position*1000.;
    if(finish.z== -6.&&position.y>.087&&position.y<.122)vPanel.y+=displacement.y*1000.;
   `).replace('#include <begin_vertex>','#include <begin_vertex>\n'+beardVolume).replace('/* driver finish */',`
  vPlate=nail.x;
  ${lidShadow}
  if(finish.z== -6.)vPlate=clamp((1.-length(boneMatY[1].xyz))/.915,0.,1.);
  ${kneeFold}
  vFinish=vec4(finish,0.);
  if(finish.z< -19.5)vFinish.zw=vec2(0.,-finish.z);
  // On thin, multisampled finger triangles the pixel centre can be
  // outside the covered area. Never extrapolate dorsal coordinates into
  // an eye/metal material ID or interpret finger length as roughness.
  if(abs(finish.z+9.)<.5){
   // Hands can reuse the head-axis varying for nail coordinates.
   vHeadX=vec3((nail.yz-128.)/54.,nail.w/255.);
   vFinish.w=(finish.z+9.)/.35;
   vFinish.z=-9.;
  }
  if(finish.z== -16.||finish.z== -4.||finish.z== -3.||finish.z== -2.){vPlate=finish.y;vFinish.y=0.;}
  if(finish.z== -3.&&(finish.y==2.||finish.y==3.)){
   float root=finish.y==2.?smoothstep(9.,11.,hairRow):0.;
   vFinish.x=mix(.72,.78,root);
  }
  if(finish.z== -5.){
   vPlate=finish.y*(1.-dot(boneMatX[1].xyz,boneMatY[1].xyz));
   vFinish.y=0.;
  }
  if(finish.z== -.25)vFinish.y=0.;
  if(finish.z== -6.)vFinish.xy=vec2(.61,0.);
  `);
 shader.fragmentShader=shader.fragmentShader
 .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
  // Skin has a lower normal-incidence reflectance than the generic
  // dielectric. Keep nail plates and other finishes independent.
  material.specularColor*=1.-.32*skinMask-.41*nailGloss;
 `)
 .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+driverRelief+cornealReflection)
 .replace('void main() {',`
 varying float vPlate;
 varying vec3 vHeadX,vHeadZ;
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
 ${beardCoordinates}
 vec3 restX,restY;
 ${hairMaterial}
 ${earMaterial}
 ${whiskers}
 ${fabricMaterial}
 ${eyeSurface}
 ${driverLight}
 vec3 complexion(vec3 base,vec2 q,float fine){
  if(fine==0.)return base;
  float fleck=grain(q*.32);
  base*=1.+grain(q*.12)*vec3(.029,.086,.117)*fine+fleck*.066*fine;
  float pores=grain(q*1.72);
  base*=1.+pores*.089*fine;
  base*=1.-.13*smoothstep(.35,.47,pores)*fine;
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
  if(x>63.&&z<2.&&z> -36.&&y>50.&&y<112.)col=pinna(col,p,nearby);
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
   float templeTone=spot((xy-vec2(56.,111.))/vec2(19.,23.));
   float underEye=spot((xy-vec2(31.,94.))/vec2(17.,6.));
   col*=1.+vec3(.046,-.104,-.083)*(cheek+nose)
     -depth*(vec3(.079,.12,.038)*underEye+vec3(.052,.008,-.024)*templeTone);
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
   col*=1.-hasCap*.24*smoothstep(88.,142.,y)*depth;
   float freckles=smoothstep(.24,.43,grain(coord*.9));
   col*=1.-.23*freckles*(cheek+.7*nose)*fine;
   // Fine shadow from the upper lashes, warmer tear ducts and lower rim.
   float r=x-31.;
   float blink=vPlate;
   float line=y-mix(105.96-.017*r*r,99.13+.012*r*r,blink)-.06*r;
   float wing=spot(vec2(r*.064,0.));
   float lash=seam(line+.25*variation,.76,.39+edge)*wing;
   float shut=spot(vec2((line-3.6)*.23,r*.066))*blink;
   col=mix(col,scalp*.69,.75*shut*depth);
   col*=1.-.81*lash*nearby*depth;
   float duct=spot((xy-vec2(18.,101.))/vec2(3.1,1.8));
   float water=y-98.37-.012*r*r-.06*r;
   float rim=seam(water,.61,.66+edge)*spot(vec2(r*.068,0.));
   col+=vec3(.078,.062,.047)*seam(water-.17,.27,edge)*wing*depth*fine*(1.-blink);
   col*=1.-vec3(.11,.34,.31)*(duct+.66*rim)*nearby*depth;
   // Subtle chin hollow and oblique creases at the corners of the mouth.
   col*=1.-.18*spot((xy-vec2(22.,36.))/vec2(3.2,2.4))*depth;
   float lips=spot((xy-vec2(0.,38.))/vec2(20.,5.42))*depth;
   float cupid=.51*exp(-.12*(x-6.)*(x-6.));
   float seamY=y-39.18-cupid-.004*x*x;
   // The crevice follows the lip surface as the facial keys move it.
   // Shade the inside more strongly than the exposed lower lip.
   float inset=smoothstep(1.35,5.2,94.4-.019*x*x-z);
   float hollowLip=spot(vec2(seamY/2.5,x/21.))*depth*inset;
   float philtrum=spot(vec2((y-51.)/5.3,x/4.7))*depth;
   float chin=spot(vec2((y-27.)/3.,x/13.))*depth;
   col*=1.-.84*hollowLip-.12*philtrum-.105*chin;
   float contact=seam(seamY,.64,edge+.43);
   float lower=seam(seamY+2.35,.8,edge+.8);
   col*=1.+lips*(fine*grain(vec2(p.x*1.3,p.y*.35))*.28
     +nearby*(lower*.137-contact*.58+vec3(.029,-.149,-.123)));
   if(x<22.&&y>51.&&y<84.){
    // Occlusion at the base of each ala. Follow the actual hollow,
    // leaving a strip of light along the outer rim and the columella.
    float wing=x-9.1;
    float aperture=y-62.63-.1*wing+.078*wing*wing;
    float recess=1.-smoothstep(91.,96.,z+.92*wing);
    float hole=spot(vec2(wing/4.38,aperture/2.09));
    float inner=smoothstep(.07,.93,hole)*(.39+.61*recess);
    float cleft=spot(vec2((x-16.2+.034*(y-67.)*(y-67.))/1.32,(y-67.)/5.8));
    float rim=spot(vec2(wing/4.69,(aperture-2.67)/1.21));
    col*=1.-depth*(.817*inner+nearby*(.29*cleft-.09*rim));
    col*=1.-vec3(.11,.29,.26)*depth*hole;
   }
  }
  // The line from the mastoid to the clavicle frames the underside of
  // the jaw. Coordinates travel with the skin as the head turns.
  if(y<75.&&z<50.){
   float side=smoothstep(23.,41.,x);
   float under=spot(vec2((y-28.)/31.,(z+8.+.42*y)/19.));
   float tendon=z+12.+.47*y;
   float relief=.083*spot(vec2(tendon*.115,0.))-.122*spot(vec2((tendon+11.)*.104,0.));
   float hollow=spot(vec2((z-3.-.31*x)/16.,(y-14.+.18*z)/9.));
   float lobule=spot(vec2((y-57.)*.083,(z+15.)*.084))*smoothstep(41.,62.,x);
   float rear=(1.-smoothstep(-53.,-33.,z))*spot(vec2((y-18.)*.032,0.));
   float groove=spot(vec2(x*.137,0.));
   col*=1.+side*(under*relief-.21*hollow)-.31*lobule-.067*rear*groove;
  }
  if(y>25.)col=roots(col,p,px,fine);
  return facialHair(col,p,px);
 }
 // Shade the inside of the actual bend. vPlate carries the signed
 // flexion of the two bones, so both hands share the same skin material.
 vec3 forearmTone(vec3 col,vec3 p,float px,float fine){
  float side=sign(vPlate);
  vec2 q=vec2(.83*p.x*side+.558*p.z,.83*p.z-.558*p.x*side);
  float angle=atan(q.x,q.y+.0001);
  vec2 uv=vec2(36.*angle,p.y);
  float inner=smoothstep(.03,.93,q.y/max(1.,length(q)));
  float warmth=spot(vec2(q.x/39.,p.y*.027))*(1.-inner);
  float fold=p.y+.21*q.x+.0035*q.x*q.x+.78*grain(uv*.2);
  float fade=1.-smoothstep(1.1,3.5,px);
  float turn=seam(fold,.86,px+.6)+.51*seam(fold-5.,.66,px+.45);
  float bent=smoothstep(.28,1.34,abs(vPlate));
  float shadow=spot(vec2(q.x*.019,p.y*.032))*inner;
  float vein=seam(uv.x+.14*p.y+5.*sin(p.y*.039)+12.,1.1,px+1.6);
  float wrist=spot(vec2(0.,(p.y+181.)/74.));
  col*=1.+vec3(.035,-.173,-.158)*warmth-(.19+.26*bent)*shadow;
  col*=1.-.31*inner*turn*fade-.17*warmth*fine*grain(uv*.65);
  col*=1.-vec3(.128,.039,.023)*vein*wrist;
  col*=1.-.24*(1.-smoothstep(-221.,-213.,p.y));
  // Scattered, tapered hairs on the outside of the forearm. Keep the
  // pattern fixed in skin coordinates and fade before it can shimmer.
  if(fine>0.&&p.y< -26.){
   vec2 tile=vec2(uv.x*.29-p.y*.065,p.y*.138)+vec2(.55,.38)*grain(uv*.12);
   vec2 cell=floor(tile);
   float seed=speck(cell),s=speck(cell+2.);
   vec2 d=fract(tile)-.5;
   float t=d.y+.14-.28*seed;
   float strand=d.x+.42*(s-.5)+(.43*seed-.31)*t+.42*t*t;
   float hair=seam(strand,.018,px*.18+.022)*(1.-smoothstep(.05,.35,abs(t)));
   col*=1.-.48*hair*fine*smoothstep(26.,78.,-p.y)*(1.-.8*inner)*smoothstep(.15,.55,s)*(.65+s);
  }
  col*=1.-.14*warmth*fade*seam(fold+4.5*sin(q.x*.064)-7.,.83,1.3+px);
  return complexion(col,uv,fine);
 }
 // Finger-local coordinates are packed in the finish attribute because
 // the nail and finger share one animated surface. x is distance from
 // the tip, y crosses the nail, z encodes which side faces the palm.
 float handHeight=0.;
 vec3 fingerTone(vec3 base,vec4 data,float px,float fine,out float varnish){
  float d=data.x,h=data.y*8.6,dorsal=data.w;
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
  float band=1.-smoothstep(4.,8.,abs(h));
  handHeight=-.47*shade*band*fine;
  base*=1.-shade*band;
  varnish=0.;
  // Rounded root, straighter sides and a short pale crescent at the
  // free edge. A signed distance keeps the contour continuous between
  // the nail vertices and lets the fine relief fade below a pixel.
  vec3 platePoint=vHeadX;
  if(platePoint.z>.01&&d<21.){
   vec2 q=platePoint.xy;
   float t=q.y,u=abs(q.x);
   float roundness=mix(.76,.54,smoothstep(-.4,.51,t));
   vec2 corner=vec2(u+.082*t*t,abs(t))-1.+roundness;
   float sd=length(max(corner,vec2(0.)))+min(max(corner.x,corner.y),0.)-roundness;
   float detail=1.-smoothstep(.42,1.72,px);
   float aa=.061+min(.46,.15*px);
   float front=smoothstep(.15,.83,platePoint.z);
   float mask=front*(1.-smoothstep(-aa,aa,sd));
   float tip=smoothstep(.745-aa,.813+aa,t+.14*u*u);
   float moon=1.-smoothstep(.05,.4,length(vec2(.73*q.x,t+1.052)));
   float rim=seam(sd-.048,.042,aa)*detail*front;
   float fold=seam(sd-.154,.062,aa)*detail*front;
   float streak=grain(q*vec2(21.,1.4))*fine;
   vec3 plate=mix(base*vec3(1.08,.94,.95),vec3(.69,.306,.287),.29);
   plate+=vec3(.077,.086,.084)*moon;
   plate=mix(plate,vec3(.81,.683,.534),tip*.57);
   plate*=1.+.034*streak-.15*min(u*u,1.)+.035*t;
   base*=1.-.24*rim+.055*fold;
   handHeight+=detail*(mask*(.19-.11*u*u-.023*t*t+.004*streak)-.083*rim+.055*fold);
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
  // The flexor lines curl around the palm side. Keep them close to
  // the wrist and soften before they shrink to less than a pixel.
  float bend=p.z+39.+.009*across*across+.36*grain(uv*.3);
  float crease=seam(bend,.38,.35+px)+.6*seam(bend+4.-.04*across,.32,.4+px);
  float palm=1.-smoothstep(24.,side<0.?57.:78.,side*p.x);
  base*=1.-.19*crease*palm*(1.-smoothstep(1.,3.,px));
  base*=1.-.28*(1.-smoothstep(-61.,-51.,p.z));
  return complexion(base,uv,fine);
 }
 void main() {`).replace('#include <color_fragment>',`#include <color_fragment>
  // Compute screen derivatives for the whole quad before selecting
  // a material. The hairline and skin relief share the same footprint.
  restX=dFdx(vPanel);restY=dFdy(vPanel);
  float pixelSize=length(abs(restX)+abs(restY))*.67;
  float fineSkin=1.-smoothstep(.38,1.22,pixelSize);
  float surface=vFinish.z;
  float nailGloss=0.;
  // The two wraps are made of ribbed elastic. Work in the tilted
  // cross section, with a whole number of stitches around each turn.
  if(abs(surface+.375)<.04){
   vec2 offset=vPanel.yz-vec2(95.,-124.);
   vec2 radial=vec2(vPanel.x+3.,dot(offset,vec2(-.674,.739)));
   float phase=atan(radial.x,radial.y+.00001);
   float lift=dot(offset,vec2(.739,.674))-.64*cos(3.*phase);
   float fade=1.-smoothstep(.19,.62,pixelSize);
   float ridge=sin(86.*phase+1.1*lift+.7*sin(5.*lift));
   float stitch=cos(137.*phase-6.1*lift);
   float weave=grain(vPanel.xy*2.7+.9*vPanel.z);
   diffuseColor.rgb*=1.+fade*(.135*ridge+.064*stitch+.26*weave);
   diffuseColor.rgb*=1.-.3*exp(-2.2*lift*lift);
  }
  if(surface< -14.5)diffuseColor.rgb=surface> -15.5?
   denim(diffuseColor.rgb,vPanel,pixelSize):sneaker(diffuseColor.rgb,vPanel,surface,pixelSize);
  if(surface< -2.5&&surface> -3.5)diffuseColor.rgb=locks(diffuseColor.rgb,vPanel,vPlate,pixelSize);
  if(surface< -4.5&&surface> -11.5){
   if(surface> -6.5){
    if(surface< -5.5)diffuseColor.rgb=facialTone(diffuseColor.rgb,vPanel,pixelSize,fineSkin);
    else diffuseColor.rgb=forearmTone(diffuseColor.rgb,vPanel,pixelSize,fineSkin);
   }else if(surface> -8.5){
    diffuseColor.rgb=eyeColour(diffuseColor.rgb,vPanel,pixelSize,vPlate);
   }else{
    vec3 base=diffuseColor.rgb;
    if(vFinish.x<84.)diffuseColor.rgb=fingerTone(base,vFinish,pixelSize,fineSkin,nailGloss);
    if(vFinish.x>61.)diffuseColor.rgb=mix(diffuseColor.rgb,
      handTone(base,vPanel,sign(vPanel.x),pixelSize,fineSkin),smoothstep(61.,84.,vFinish.x));
   }
  }`);
}

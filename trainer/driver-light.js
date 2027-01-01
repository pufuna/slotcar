import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter} from 'three';

let shared;
// One repeat spans 32 mm of skin. Paint shallow pores into a periodic
// height field, including the thin raised rim around each depression.
// Filtering a signed gradient leaves a flat surface at a distance.
export function skinMap(){
 if(shared)return shared;
 const size=256,mask=size-1;
 const field=new Float32Array(size*size);
 const at=(x,y)=>(x&mask)+size*(y&mask);
 let seed=127;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<field.length;i++)field[i]=.082*(rand()-.5);
 for(let k=0;k<2270;k++){
  const cx=rand()*size,cy=rand()*size;
  const r=.82+.83*rand(),stretch=.76+.62*rand(),depth=.39+.66*rand();
  const dx=Math.floor(cx),dy=Math.floor(cy);
  for(let y=dy-4;y<=dy+4;y++)for(let x=dx-4;x<=dx+4;x++){
   const d=((x-cx)**2+((y-cy)/stretch)**2)/(r*r);
   field[at(x,y)]+=depth*(.26*Math.exp(-d*.52)-1.21*Math.exp(-d*1.86));
  }
 }
 const pixels=new Uint8ClampedArray(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const j=at(x,y),q=4*j;
  pixels[q]=128+121*(field[at(x+1,y)]-field[at(x-1,y)]);
  pixels[q+1]=128+121*(field[at(x,y+1)]-field[at(x,y-1)]);
  pixels[q+2]=128+127*field[j];
  pixels[q+3]=128+63*(rand()-.5)+89*field[j];
 }
 const map=new DataTexture(new Uint8Array(pixels.buffer),size,size);
 map.name='pilot-skin-relief';
 map.wrapS=map.wrapT=RepeatWrapping;
 map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return shared=map;
}

// Adjust the existing direct term so shadows, coloured lights and distance
// attenuation affect the extra light too. No additional pass or light list.
export const driverLight=`
 uniform highp sampler2D skinTile;
 float skinMask=0.;
 float translucency=0.;
 float fibreSheen=0.;

 vec3 eyeRay=vec3(0.);
 float eyeGlint=0.;
 float eyeRadiusSq=0.;
 float faceDetail=0.;
 // Project a soft occluder in the rigid head frame. A ray toward the key
 // crosses the nose only on the far cheek. Falling back to a smooth
 // lobe near the tip keeps the shadow clear of the casting surface.
 float noseShade(vec3 p,vec3 l){
  vec3 radius=vec3(11.,16.,12.);
  vec3 v=(vec3(0.,74.,97.)-p)/radius;
  vec3 d=l/radius;
  float t=dot(d,v)/max(1.e-6,dot(d,d));
  vec3 miss=v-t*d;
  float soft=1.-smoothstep(.2,2.1,dot(miss,miss));
  return soft*smoothstep(7.,20.,t)*(1.-smoothstep(27.,52.,t));
 }
 float faceLight(vec3 light,bool eye){
  vec3 l=vec3(dot(light,vHeadX),dot(light,cross(vHeadZ,vHeadX)),dot(light,vHeadZ));
  vec3 p=vPanel;
  // Both eyes use a central sample of the visor so eye motion and
  // eyelid closure never move the shadow cast by the cap.
  if(eye)p=vec3(0.,102.,77.);
  float cover=0.;
  if(hasCap>.5&&l.y>.025){
   float t=(136.-p.y)/l.y;
   vec2 point=p.xz+t*l.xz;
   float u=point.x/71.;
   float z=139.-41.*u*u-52.*pow(min(1.,abs(u)),8.);
   cover=smoothstep(42.,82.,point.y)*(1.-smoothstep(z-19.,z+19.,point.y))
       *(1.-smoothstep(.81,1.16,abs(u)))*smoothstep(.025,.25,l.y);
  }
  if(eye)return 1.-.81*cover;
  float side=smoothstep(32.,63.,p.z);
  float lower=1.-smoothstep(134.,153.,p.y);
  // Light above the brow is screened by the ends of the fringe.
  float shadow=.46*fringeShade*smoothstep(.11,.85,l.y)*side;
  if(p.y<108.&&p.y>24.&&p.z>38.)shadow=.54*noseShade(p,l)*smoothstep(24.,38.,p.y)*side;
  // Overhead light is screened by the brow and, on the neck, by the jaw.
  float brow=spot((vec2(abs(p.x),p.y)-vec2(30.,103.))/vec2(22.,9.));
  float jaw=smoothstep(-21.,13.,p.z)*(1.-smoothstep(19.,48.,p.z))
     *(1.-smoothstep(-2.,29.,p.y));
  shadow+=smoothstep(.12,.84,l.y)*(.53*brow*side+.7*jaw);
  return 1.-faceDetail*min(.87,shadow+.82*side*cover*lower);
 }



 // A fold consists of a shallow valley and the raised fabric beside it.
 // Use the rest coordinates of the print. Sleeves continue the armhole
 // seam, the lower folds fan out from the tucked sides of the jersey.
 float wrinkle(float d,float w){
  float t=d/w;
  return exp(-t*t)-.72*exp(-(t-1.6)*(t-1.6));
 }
 float drape(vec3 p,float panel){
  float x=p.x,y=p.y,a=abs(x);
  float phase=combStyle.w+2.6*smoothstep(-63.,63.,x)-1.3;
  float chest=1.-smoothstep(451.,527.,y);
  float rib=spot(vec2((a-117.)*.014,0.));
  float pull=y-246.-.65*a+12.*cos(.033*x+.4*phase);
  float tension=1.97*wrinkle(pull,10.)+1.24*wrinkle(pull-25.-.19*a,7.);
  float flank=x-.052*y-9.*cos(.018*y+phase);
  float side=1.58*wrinkle(abs(flank)-108.,12.)*spot(vec2((y-195.)/102.,0.));
  float bunch=y-66.-22.*sin(x*.013+phase*.14)-.16*a;
  float hem=1.94*wrinkle(bunch,10.)+1.42*wrinkle(bunch-29.+.22*x,9.);
  float body=rib*tension+side+hem*(.42+.58*rib);
  float start=panel+.24*p.z+8.*sin(.037*p.z+phase);
  float sleeve=(1.74*wrinkle(start-126.,8.5)+1.2*wrinkle(start-89.-p.z*.51,6.))
    *smoothstep(50.,110.,panel)*(1.-smoothstep(148.,188.,panel));
  float seamLine=wrinkle(panel-5.,2.2)*smoothstep(0.,3.,panel);
  return mix(body*chest,sleeve,smoothstep(0.,24.,panel))-.59*seamLine;
 }
 // Convert a pair of height changes to a surface gradient in view space.
 vec3 surfaceBump(vec3 n,vec2 slope,vec3 dx,vec3 dy,float strength){
  vec3 tang=cross(dy,n),bitang=cross(n,dx);
  float determinant=dot(dx,tang);
  vec3 grad=(slope.x*tang+slope.y*bitang)*sign(determinant)/max(abs(determinant),1.e-7);
  return normalize(n-grad*strength/max(1.,length(grad)*2.));
 }

 // Normalised quadratic transition across the terminator. The red
 // component travels a little farther through the skin than blue.
 vec3 softCosine(float x){
  const vec3 width=vec3(.43,.29,.23);
  vec3 band=clamp(x+width,vec3(0.),2.*width);
  return (band*band/(4.*width)+max(x-width,vec3(0.)))/(1.+width*width/3.);
 }

 void driverDirect(const in IncidentLight light,const in vec3 positionVS,
    const in vec3 n,const in vec3 viewDir,const in vec3 coatNormal,
    const in PhysicalMaterial mat,inout ReflectedLight lit){
  IncidentLight key=light;
  bool eye=abs(vFinish.z+8.)<.5;
  if(faceDetail>0.||(eyeGlint>0.&&hasCap>.5))key.color*=faceLight(key.direction,eye);
  RE_Direct_Physical(key,positionVS,n,viewDir,coatNormal,mat,lit);
  float nl=dot(n,light.direction);
  if(skinMask>0.){
   vec3 spread=softCosine(nl)-max(0.,nl);
   vec3 gain=spread*skinMask;
   // Light through a thin ear or fingertip is visible on the far side.
   float back=max(0.,-nl)*max(0.,-dot(viewDir,light.direction));
   gain+=vec3(.55,.114,.044)*back*translucency;
   lit.directDiffuse+=gain*key.color*BRDF_Lambert(mat.diffuseColor);
   if(beardMask>0.){
    vec3 halfVector=viewDir+key.direction;
    float tilt=dot(whiskerAxis,halfVector)/max(.001,length(whiskerAxis)*length(halfVector));
    float lobe=exp(-31.*(tilt-.08)*(tilt-.08));
    lit.directSpecular+=.011*lobe*key.color*beardMask*max(0.,nl);
   }
  }else if(eyeGlint>0.){
   vec3 delta=eyeRay-key.direction;
   float d=dot(delta,delta);
   float glint=exp(-d/eyeRadiusSq)*(.011/eyeRadiusSq)+.018*exp(-d*13.);
   lit.directSpecular+=eyeGlint*glint*key.color;
  }else if(abs(vFinish.z+3.)<.5){
   // The two broad reflections follow the tangent of each lock.
   vec3 halfway=viewDir+light.direction;
   float span=length(vStrandAxis);
   float ca=dot(halfway,vStrandAxis)/max(.002,span*length(halfway));
   // A narrow cuticle reflection over a softer tinted lobe. The
   // tangent and the specular offset follow the same combed fibres.
   float tilt=ca+fibreGlint.x;
   float lobe=exp(-71.*(tilt-.081)*(tilt-.081));
   float soft=exp(-14.*(tilt+.156)*(tilt+.156));
   vec3 shade=sqrt(max(vec3(0.),mat.diffuseColor));
   vec3 shine=(.0045+.076*shade)*lobe*fibreGlint.y+.041*shade*soft;
   float raised=smoothstep(.091,.32,vPlate);
   lit.directSpecular+=raised*tipSheen*shine*light.color*smoothstep(.04,.44,span)*max(0.,.084+.916*nl);
  }else if(fibreSheen>0.){
   // Grazing light on cotton and denim catches the nap at the silhouette.
   float edge=1.-saturate(dot(viewDir,n));
   float fuzz=fibreSheen*edge*edge*(.47+.53*edge)*max(0.,.21+.79*nl);
   lit.directSpecular+=light.color*fuzz*(.009+.046*sqrt(max(vec3(0.),mat.diffuseColor)));
  }
 }
 #undef RE_Direct
 #define RE_Direct driverDirect
`;

// The gradient is a covector in rest space. Transport it through the two
// screen derivatives, then project back onto the animated surface. Compute
// derivatives outside the material branches so small triangles stay valid.
export const driverRelief=`
 vec3 viewX=-dFdx(vViewPosition)*1000.,viewY=-dFdy(vViewPosition)*1000.;
 bool jersey=abs(surface+1.5)<.97;
 float fold=earHeight+handHeight+denimHeight+beardHeight;
 if(jersey&&pixelSize<6.)fold=drape(vPanel,vPlate)*(1.-smoothstep(2.,6.,pixelSize));
 vec2 crease=vec2(dFdx(fold),dFdy(fold));
 bool faceSkin=abs(surface+6.)<.5;
 bool fingerSkin=abs(surface+9.)<.5;
 if(faceSkin||fingerSkin||abs(surface+5.)<.5){
  float x=abs(vPanel.x),y=vPanel.y,z=vPanel.z;
  skinMask=1.-nailGloss;
  if(fold!=0.)normal=surfaceBump(normal,crease,viewX,viewY,.74);
  float oil=.0;
  if(faceSkin){
   faceDetail=1.-smoothstep(2.,6.,pixelSize);
   float front=smoothstep(42.,75.,z);
   float lip=spot(vec2(x/21.,(y-38.)/5.6))*front;
   float nose=spot(vec2(x/17.,(y-80.)/21.))*front;
   float brow=spot(vec2(x/39.,(y-132.)/21.))*front;
   float lid=spot(vec2((x-30.)/19.,(y-103.)/7.))*front;
   float ear=smoothstep(67.,79.,x)*(1.-smoothstep(8.,18.,abs(z+13.)));
   float beard=beardMask;
   skinMask*=1.-.84*beard;
   translucency=ear+.17*lip;
   oil=saturate(.63*nose+.55*brow+.91*lip+.42*lid);
   roughnessFactor=.602-.146*oil+.148*beard;
   if(scalpMask>0.){
    // Use the same normal and matte finish on both sides of the
    // intersection. Only free strands above the roots catch the light.
    vec3 n=(vPanel-vec3(0.,110.,-9.))*vec3(1.47,1.,.86);
    vec3 root=mat3(vHeadX,cross(vHeadZ,vHeadX),vHeadZ)*n;
    normal=normalize(mix(normal,normalize(root),scalpMask));
    roughnessFactor=mix(roughnessFactor,.862,scalpMask);
    skinMask*=1.-scalpMask;
   }
  }else if(fingerSkin){
   translucency=.52*(1.-smoothstep(2.,16.,vFinish.x))*skinMask;
  }
  if(fineSkin>0.){
   // Triplanar projection avoids a visible seam between cheek and ear.
   vec3 axis=abs(cross(restX,restY));
   axis*=axis;
   axis/=max(1.e-9,axis.x+axis.y+axis.z);
   vec3 uv=vPanel/32.;
   float lod=max(0.,log2(max(.125,pixelSize)*8.)-.6);
   vec4 yz=textureLod(skinTile,uv.yz,lod)-128./255.;
   vec4 zx=textureLod(skinTile,uv.zx,lod)-128./255.;
   vec4 xy=textureLod(skinTile,uv.xy,lod)-128./255.;
   vec3 gradient=axis.x*vec3(0.,yz.rg)+axis.y*vec3(zx.g,0.,zx.r)+axis.z*vec3(xy.rg,0.);
   vec2 slope=vec2(dot(gradient,restX),dot(gradient,restY));
   float fade=fineSkin*skinMask;
   normal=surfaceBump(normal,slope,viewX,viewY,fade*(.49+.18*oil));
   vec2 relief=axis.x*yz.ba+axis.y*zx.ba+axis.z*xy.ba;
   diffuseColor.rgb*=1.+.38*relief.x*fade;
   roughnessFactor=clamp(roughnessFactor-.28*relief.y*fade,.33,.84);
  }
 }else if(jersey){
  normal=surfaceBump(normal,crease,viewX,viewY,.82);
  diffuseColor.rgb*=1.+.069*fold;
  fibreSheen=1.;
 }else if(abs(surface+15.)<.5){
  normal=surfaceBump(normal,crease,viewX,viewY,.88);
  fibreSheen=.71;
 }else if(abs(surface+12.)<.5||abs(surface+4.)<.5){
  fibreSheen=1.;
 }
`;

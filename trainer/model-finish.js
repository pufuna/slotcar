import * as T from 'three';
import {solderTag,tubeTag,gearTag,collectorTag,varnishTag,shaftTag,caseTag,raceTag,shieldTag,bronzeTag,ballTag,cageTag} from './joint-finish.js';
import {clubImage,clubReady} from './reflection.js';
import {specular,roomUniforms,modelExposure} from './light.js';

// Left and right in the pilot's frame. Only the stamped stock is
// reflected with the anglewinder. Shell coordinates already match the car.
export function bindFinish(car,cover){
 // Reference the root, never the rotating spindle, motor or wheel.
 // Three updates this matrix in world metres and in the bench's mm.
 const shellWorld={value:car.matrixWorld};
 const state={value:new T.Vector4(0,0,0,0)};
 const copper=car.getObjectByName('commutator')?.material;
 if(copper)copper.collectorWear={value:0};
 const hand=car.getObjectByName('chassis').scale.z;
 car.traverse(o=>{
  const m=o.material;
  if(!m?.finishState)return;
  m.finishState=state;
  if(m.enclosure)m.enclosure={shellWorld,shellCover:cover};
  if(m.frameHand)m.frameHand.value=hand;
 });
 return (damage,m)=>{
  // Estimate rubbed paint from the displaced shell and the two local
  // folds. Positive shift is a blow on the left. A head-on hit alone
  // must not scratch both sides. Straightening removes the visual cue.
  const shift=damage.shift??0;
  const left=damage.body?Math.min(1,Math.max(0,shift*2,(damage.foldL??0)*.8)):0;
  const right=damage.body?Math.min(1,Math.max(0,-shift*2,(damage.foldR??0)*.8)):0;
  if(copper)copper.collectorWear.value=m.collector??0;
  state.value.set(m.dustL??0,m.dustR??0,left,right);
 };
}

// One program per surface, including when a tray contains several chassis.
// Keep the machining direction in the part's space and light in hall space.
function surface(material,key,fragment,sheetVertices=0){
 material.laneLight={value:new T.Color(1,1,1)};
 if(key!=='cutLexan')material.finishState={value:new T.Vector4(0,0,0,0)};
 if(key==='hardware')material.enclosure={shellWorld:{value:new T.Matrix4()},shellCover:{value:0}};
 if(sheetVertices)material.frameHand={value:1};
 material.customProgramCacheKey=()=>key;
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);
  Object.assign(shader.uniforms,{modelExposure,laneLight:material.laneLight,clubImage,clubReady,sheetVertices:{value:sheetVertices}});
  const hardware=key==='hardware';
  if(material.finishState)shader.uniforms.finishState=material.finishState;
  if(hardware)Object.assign(shader.uniforms,material.enclosure);
  if(hardware)shader.uniforms.collectorWear=material.collectorWear??{value:0};
  if(hardware)shader.uniforms.frameHand=material.frameHand??{value:1};
  const varyings='varying vec3 panelPos; varying vec3 P; varying vec3 along; varying float brushed;\n'+
   (hardware?'uniform mat4 shellWorld; uniform float shellCover; varying float recess; varying vec2 joint;\n':'');
  shader.vertexShader='uniform float sheetVertices;\n'+varyings+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   panelPos=position;
   P=(modelMatrix*vec4(position,1.)).xyz;
   along=normalize(modelMatrix[0].xyz);
   brushed=float(gl_VertexID)<sheetVertices?1.:0.;
   ${hardware?`
    // Distance from the tail, in mould coordinates. Project onto each
    // column independently for the nonuniform ES-32 and reflected frames.
    vec3 dp=P-shellWorld[3].xyz;
    vec3 ex=shellWorld[0].xyz,ez=shellWorld[2].xyz;
    float depth=dot(dp,ex)/dot(ex,ex);
    float across=abs(dot(dp,ez)/dot(ez,ez));
    recess=shellCover*smoothstep(-84.,-20.,depth)*(1.-smoothstep(27.,40.,across));
    if(uv.x<${raceTag}.0+.5 && uv.x>${cageTag}.0-.5){
     float tag=floor(uv.x+.5);
     vec2 radial=vec2(8.*(uv.x-tag),uv.y);
     float finish=tag == ${raceTag}.0 ? 7. : tag == ${shieldTag}.0 ? 8. :
                  tag == ${bronzeTag}.0 ? 9. : tag == ${ballTag}.0 ? 10. : 11.;
     joint=vec2(finish,length(radial));
     if(finish<9.5)along=normalize(radial.x*along+radial.y*normalize(modelMatrix[1].xyz));
    }else joint=vec2(uv.x == ${caseTag}.0 ? 6. : uv.x == ${shaftTag}.0 ? 5. :
               uv.x == ${varnishTag}.0 ? 4. : uv.x == ${collectorTag}.0 ? 3. :
               uv.x == ${gearTag}.0 ? 2. : uv.x == ${solderTag}.0 ? 1. : uv.x == ${tubeTag}.0 ? -1. : 0., uv.y);
    if(joint.x!=0.)brushed=0.;`:''}`);
  shader.fragmentShader=varyings+specular+`
   uniform samplerCube clubImage;
   uniform bool clubReady;
   uniform float modelExposure;
   uniform vec3 laneLight;
   uniform vec4 finishState;
   uniform float frameHand;
   uniform float collectorWear;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   // The end-on motor gauges use parallel rays even at the edge of the frame.
   vec3 V=inverseTransformDirection(isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition),viewMatrix);
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float rim=pow(1.-clamp(dot(N,V),0.,1.),4.);
   ${fragment}
   outgoingLight*=laneLight*modelExposure*localShadow(P);
   #include <opaque_fragment>`);
 };
 return material;
}

// Roll off hot spots by luminance peak, retaining the metal or paint hue.
const shoulder=`
 float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
 float excess=max(0.,peak-knee);
 outgoingLight*=(peak-excess+excess/(1.+excess*roll))/max(peak,.00001);
`;

export function metal(color,metalness=.38,roughness=.32,sheetVertices=0){
 const material=new T.MeshStandardMaterial({color,metalness,roughness});
 return surface(material,'hardware',`
   float load=panelPos.z*frameHand<0.?finishState.x:finishState.y;
   float pan=brushed*load*smoothstep(1.,32.,-panelPos.x)*smoothstep(9.,26.,abs(panelPos.z));
   if(joint.x>6.5){
    // Flange, stamped cover, bronze bush, balls and ribbon. The
    // annular highlight stays in the room as the races turn.
    vec3 ray=reflect(-V,N);
    float cover=1.-step(.45,abs(joint.x-8.));
    float brass=1.-step(.45,abs(joint.x-9.));
    float ball=1.-step(.45,abs(joint.x-10.));
    float web=step(10.5,joint.x);
    float windowBand=abs(ray.y-.64+ray.x*.24);
    float glint=1.-smoothstep(.0,.32-.19*ball+.5*fwidth(windowBand),windowBand);
    float sky=smoothstep(-.26,.52,ray.y);
    float edge=.35+.65*smoothstep(.01,.115,joint.y);
    outgoingLight*=.45+.42*sky-.14*cover;
    vec3 tint=mix(vec3(.94,.97,1.),vec3(1.,.64,.32),brass+.65*web);
    outgoingLight+=tint*((.026+.085*sky)+(.27+.42*ball-.10*cover)*glint+.048*rim);
    if(joint.x<9.5){
     // The face was turned about the shaft. Its radial brush direction
     // is independent of the sheet grain and the frame handedness.
     float face=1.-smoothstep(.15,.55,abs(dot(N,along)));
     float lobe=dot(along,normalize(vec3(.29,.92,.26)+V));
     float streak=clamp(lobe*lobe,0.,1.);
     outgoingLight+=tint*face*(.025+streak*streak*streak*(.20-.08*cover));
    }
    outgoingLight*=edge*(1.-.23*web-.17*cover);
   }else if(joint.x>4.5){
    // Wide soft light on rolled steel, a narrower highlight on a
    // polished spindle. Keep the reflection in hall space even when
    // the shaft rotates. Widen it smoothly for a distant axle.
    float shaft=1.-step(5.5,joint.x);
    float elevation=reflect(-V,N).y;
    float spread=mix(.42,.14,shaft);
    float width=spread+.55*fwidth(elevation);
    float strip=1.-smoothstep(.0,width,abs(elevation-.78));
    float bounce=smoothstep(.15,.43,-elevation)*(1.-smoothstep(.5,.94,-elevation));
    float sky=smoothstep(-.25,.42,elevation);
    float efficiency=spread/width;
    outgoingLight*=.52+.34*sky+.08*shaft;
    outgoingLight+=vec3(.69,.80,1.)*sky*.055;
    outgoingLight+=vec3(1.,.90,.79)*(.032+.063*shaft)*bounce;
    outgoingLight+=vec3(.98,.985,1.)*(.14+.27*shaft)*strip*efficiency;
    outgoingLight*=joint.y;
   }
   if(detailLevel>1.5){
    float conductor=smoothstep(.22,.62,metalness);
    vec3 transverse=cross(N,along);
    float sheet=brushed*dot(transverse,transverse);
    vec2 uv=vec2(panelPos.x+.32*panelPos.y,panelPos.z+.84*panelPos.y);
    // Mip-filtered stock in millimetres. Plastic and insulation have no
    // linear grain. The long and short scratches blend out independently.
    vec2 tool=texture2D(grainMap,uv*vec2(.00051,.0098)).rg-.5;
    float patina=texture2D(grainMap,uv*.00031).b-.5;
    vec3 fine=texture2D(grainMap,uv*.015).rgb-.5;
    float grooves=sheet*(tool.r+.34*tool.g);
    vec3 micro=normalize(N+transverse*(.075*grooves+.018*conductor*fine.r)
                           +cross(transverse,N)*.013*fine.g);
    vec3 ray=reflect(-V,micro);
    float blur=.12+roughness*.65;
    vec3 light=hallReflection(P,ray,blur);
    // A broad reflection across the grain on stamped spring steel.
    if(brushed>0.){
     vec3 spread=transverse*(.054+.11*roughness);
     vec3 sides=hallReflection(P,ray+spread,blur)+hallReflection(P,ray-spread,blur);
     light=mix(light,sides*.5,.57*sheet);
    }
    if(clubReady){
     vec3 room=textureLod(clubImage,ray,1.4+roughness*5.).rgb;
     light=light*.76+room*.84;
    }
    vec3 tint=mix(vec3(1.),diffuseColor.rgb,conductor*(1.-rim));
    float spec=(.036+.56*metalness)*(1.-roughness*.66)+rim*.24;
    outgoingLight*=1.-.16*sheet;
    outgoingLight+=tint*light*spec;
    outgoingLight+=vec3(.049,.053,.064)*rim;
    outgoingLight*=1.+conductor*(.22*patina+.13*fine.b)+.36*grooves;
    outgoingLight*=1.-sheet*.17*(1.-smoothstep(.2,3.8,panelPos.y));
    // Rolled brass darkens locally after heating. Keep the centre of
    // the bore bright and the plated steel pins free of oxide.
    float brass=smoothstep(.15,.43,diffuseColor.r-diffuseColor.b)
               *smoothstep(.10,.24,diffuseColor.g)*conductor;
    float bloom=smoothstep(-.19,.28,patina+.37*tool.r+.13*fine.b);
    outgoingLight*=mix(vec3(1.),vec3(.86,.74,.56),brass*bloom);
    if(joint.x<-.5){
     float heat=smoothstep(.07,.89,joint.y+joint.y*(.46*patina+.19*fine.g));
     outgoingLight*=mix(vec3(1.),vec3(.55,.30,.21),heat);
    }else if(joint.x>6.5){
     // Use actual radial distance for the turning marks even on the
     // pair merged into the frame. Fade well before subpixel detail.
     float r=joint.y;
     float clear=1.-smoothstep(.011,.039,fwidth(r));
     float marks=sin(142.*r+.85*fine.r)+.48*sin(269.*r);
     float bronze=1.-step(.45,abs(joint.x-9.));
     float machined=1.-step(9.5,joint.x);
     outgoingLight*=1.+machined*(clear*.055*marks+.08*patina+.095*bronze*fine.b);
    }else if(joint.x>4.5){
     // Trace grinding around the spindle and the draw of the sheet
     // along the motor. The grain follows the part and its own scale.
     float shaft=1.-step(5.5,joint.x);
     float z=panelPos.z;
     float fade=1.-smoothstep(.016,.054,fwidth(z));
     float lathe=fade*(sin(82.*z+.36*fine.r)+.5*sin(127.*z));
     vec2 draw=vec2(panelPos.y+.31*panelPos.x,z);
     vec2 uvSteel=mix(draw*vec2(.030,.00048),vec2(.52,z*.059),shaft);
     float streak=texture2D(grainMap,uvSteel).r-.5;
     outgoingLight*=1.+.24*streak+.056*shaft*lathe+.09*patina;
    }else if(joint.x>3.5){
     outgoingLight*=joint.y*(1.+.14*patina);
     outgoingLight+=light*(.033+.11*rim)*joint.y;
    }else if(joint.x>2.5){
     // The 1.96 mm brush leaves a circumferential path between bright
     // shoulders. Even a fresh commutator has fine turning marks.
     float z=panelPos.z;
     float fade=1.-smoothstep(.012,.049,fwidth(z));
     float grooves=(sin(z*89.+.30*fine.r)+.5*sin(z*148.))*fade;
     float contact=(1.-smoothstep(.90,1.02,abs(z)))*smoothstep(2.31,2.38,length(panelPos.xy));
     float wear=collectorWear*contact;
     outgoingLight*=vec3(1.,1.14,1.28)*(1.+(.069+.13*wear)*grooves);
     outgoingLight*=mix(vec3(1.),vec3(.33,.31,.32)+.28*patina+.18*fine.g,wear);
     outgoingLight+=light*(.048+.073*wear);
     outgoingLight*=joint.y;
    }else if(joint.x>1.5){
     // Shaded roots, moulded edges and bores follow the rotating mesh.
     // Filter the tool marks as soon as the pitch becomes subpixel.
     outgoingLight*=joint.y;
     if(metalness>.45){
      float r=length(panelPos.xy);
      float fade=1.-smoothstep(.013,.05,fwidth(r));
      float lathe=sin(r*91.+.46*fine.g)+.6*sin(r*149.);
      outgoingLight*=1.+(.071*lathe+.15*fine.r)*fade;
     }else{
      outgoingLight*=1.+.13*patina+.08*fine.r;
      outgoingLight+=.035*diffuseColor.rgb*rim;
     }
    }else if(joint.x>.5){
     // Rosin is thickest near the foot of the meniscus. Let the crown
     // pick up an untinted room highlight across its uneven surface.
     float tin=smoothstep(.23,.44,joint.y+.18*patina+.093*fine.g);
     vec3 silver=outgoingLight*.89+light*(.26+.26*rim)+.026;
     vec3 flux=outgoingLight*vec3(.53,.235,.066)*(.75+.44*bloom);
     outgoingLight=mix(flux,silver,tin);
    }
    float knee=mix(.75,.36,sheet),roll=mix(1.12,2.4,sheet);
    ${shoulder}
    // Dark grains occlude the finished metal, including its highlights.
    // Fade out individual grains before they are smaller than a pixel.
    if(brushed>0.){
     vec2 grit=texture2D(grainMap,uv*.0043).rg-.5;
     float crumbs=smoothstep(.13,.35,grit.x+.28*patina+.24*fine.r);
     float coverage=pan*(.25+.23*patina+.59*crumbs);
     outgoingLight=mix(outgoingLight,vec3(.035,.032,.031)*(.9+.74*grit.y),coverage);
    }
   }else if(joint.x>3.5&&joint.x<4.5){
    outgoingLight*=joint.y;
   }else if(joint.x>2.5&&joint.x<3.5){
    float path=(1.-smoothstep(.90,1.02,abs(panelPos.z)))*smoothstep(2.31,2.38,length(panelPos.xy));
    outgoingLight*=joint.y*(1.-.66*collectorWear*path);
   }else outgoingLight*=1.-.34*pan;
   // Light enters through the cut under the rear spoiler. Block the
   // ceiling reflection deep in the chassis, retaining a soft strip
   // from the opening on turned and rolled metal. Ease off when the
   // close-up depth map is already shading the same parts.
   vec3 reflected=reflect(-V,N);
   float aft=-dot(reflected,normalize(shellWorld[0].xyz));
   float rise=dot(reflected,normalize(shellWorld[1].xyz));
   float window=smoothstep(.56,.94,aft)*(1.-smoothstep(.09,.38,abs(rise-.12)));
   float polished=smoothstep(.12,.54,metalness);
   float fill=.64-.52*contactStrength;
   outgoingLight*=1.-recess*fill*(1.-.46*window);
   outgoingLight+=recess*polished*window*vec3(.31,.32,.34);`,sheetVertices);
}

export function lacquer(options,backing=false){
 const material=new T.MeshStandardMaterial({roughness:.245,metalness:.14,side:T.DoubleSide,...options});
 return surface(material,backing?'paintedLexan':'gloss',`
   vec2 condition=panelPos.z<0.?finishState.xz:finishState.yw;
   float flank=smoothstep(29.,40.,abs(panelPos.z));
   float patchSize=length(vec2((panelPos.x+51.)*.43,panelPos.y-4.));
   float throwOff=(1.-smoothstep(5.,19.,patchSize))+.21*(1.-smoothstep(1.,6.,panelPos.y));
   float film=condition.x*flank*min(1.,throwOff);
   ${backing?`
   if(!gl_FrontFacing){
    // Pigment is sprayed inside the mould. Diffuse overspray and a soft
    // opening-side reflection replace the uniform dark back face.
    float opening=smoothstep(57.,85.,-panelPos.x);
    // Only the broad colour of the paint shows through the backing.
    // Use a common physical scale at both texture sizes so that tiny
    // lettering, printed wheels and race stickers cannot read in reverse.
    vec3 tint=diffuseColor.rgb;
    #ifdef USE_MAP
     float lod=max(0.,log2(float(textureSize(map,0).x))-3.6);
     tint=textureLod(map,vMapUv,lod).rgb;
    #endif
    vec3 primer=mix(vec3(.048,.043,.039),tint,.064);
    outgoingLight=primer*(.24+.84*opening)+vec3(.009,.011,.014)*rim;
    if(detailLevel>1.5){
     vec2 uv=panelPos.xz+vec2(.46,.79)*panelPos.y;
     outgoingLight*=.86+.28*texture2D(grainMap,uv*.009).b;
     outgoingLight*=1.-film*.52;
    }
   }else{`:''}
   vec3 R=reflect(-V,N);
   if(detailLevel>1.5){
    vec2 uv=vec2(panelPos.x+.68*panelPos.y,panelPos.z+.8*panelPos.y);
    vec3 grain=texture2D(grainMap,uv*.018).rgb-.5;
    vec2 peel=texture2D(grainMap,uv*.0027).rg-.5;
    vec3 crossGrain=cross(N,along);
    vec3 clearN=normalize(N+crossGrain*(.011*peel.x+.006*grain.x)
                          +cross(crossGrain,N)*(.011*peel.y+.006*grain.y));
    vec3 clearR=reflect(-V,clearN);
    // Filter the narrow reflection once the shoulder occupies only a few
    // pixels. Its broad base remains visible from the pilot position.
    float footprint=length(fwidth(R));
    float detail=1.-smoothstep(.025,.19,footprint);
    vec3 light=hallReflection(P,clearR,.016+min(.28,footprint*1.7));
    vec3 reflected=mix(hallReflection(P,R,.32),light,.82*detail);
    if(clubReady){
     vec3 env=textureLod(clubImage,clearR,1.05+roughness*2.+1.9*(1.-detail)).rgb;
     reflected=reflected*.82+env*(.26+.36*rim);
    }
    // Clear Lexan over pigment. At grazing angles more of the room
    // replaces the underlying colour. Do not tint the reflection itself.
    outgoingLight*=.92+.10*grain.g+.056*peel.y;
    outgoingLight*=mix(.53,1.,smoothstep(.8,7.,panelPos.y));
    ${backing?`
    float cavity=1.-smoothstep(.25,1.15,pow(abs(panelPos.z+7.9)/6.7,4.)+pow(abs(panelPos.x-5.)/13.,4.));
    outgoingLight*=1.-.33*cavity*(1.-smoothstep(13.,19.,panelPos.y));`:''}
    outgoingLight*=1.-.31*rim;
    outgoingLight+=reflected*(.16+.63*rim)+max(light-.83,vec3(0.))*(.21+.30*rim)*detail;
    // Stretched scratches and short, irregular flecks respond to
    // different events. Cleaning never repairs the folded lip.
    float line=texture2D(grainMap,vec2(.00039*panelPos.x,.018*panelPos.y+.00062*panelPos.x)).r;
    float band=1.-smoothstep(4.,13.,abs(panelPos.y-6.+.031*panelPos.x));
    float scuff=smoothstep(.63,.86,line+.22*peel.y)*smoothstep(-.19,.33,grain.g);
    float rub=condition.y*flank*band*(.065+.86*scuff);
    outgoingLight=mix(outgoingLight,vec3(.56,.53,.49),rub);
    float crumbs=smoothstep(.13,.33,grain.r+.45*peel.x);
    float coverage=film*(.21+.18*peel.y+.66*crumbs);
    outgoingLight=mix(outgoingLight,vec3(.038,.033,.031)*(.9+.75*grain.b),coverage);
    float knee=.78,roll=1.04;
    ${shoulder}
   }else{
    outgoingLight+=hallReflection(P,R,.055)*(.14+.53*rim)*(.65+.35*smoothstep(-.12,.32,R.y));
    outgoingLight=mix(outgoingLight,vec3(.035),.31*film);
   }
   ${backing?'}':''}`);
}

// A cut polycarbonate edge is unpainted. Scatter increases towards a
// grazing view. The clear perimeter never fills the opening or casts a slab.
export function cutLexan(){
 const material=new T.MeshStandardMaterial({color:0xb5c4c7,metalness:.035,roughness:.27,
  transparent:true,opacity:.46,side:T.DoubleSide,depthWrite:false});
 material.name='shell-liner';
 material.forceSinglePass=true;
 return surface(material,'cutLexan',`
   float fresnel=.051+.949*rim;
   vec3 reflected=hallReflection(P,reflect(-V,N),.11);
   float frost=.0;
   if(detailLevel>1.5){
    vec2 uv=panelPos.xz+vec2(.64,1.)*panelPos.y;
    frost=texture2D(grainMap,uv*.017).r-.5;
   }
   outgoingLight=outgoingLight*(.59+.26*frost)+vec3(.039,.046,.054)
                +reflected*(.21+.53*fresnel);
   diffuseColor.a=clamp(opacity+.39*fresnel+.13*frost,.24,.89);
 `);
}

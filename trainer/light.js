import {deckMask,panelCount,reflectedTable} from './hall-finish.js';
import {laneLighting} from './car-light.js';
import {count} from './track.js';
import {apron,roomSide,windowBanks,wallPlane} from './hall-plan.js';
import {contactUniforms,contactShader} from './contact.js';
import {reflection} from './reflection.js';
import {grainMap} from './materials.js';
import * as T from 'three';
// The ceiling grid and window rectangles match the meshes in room.js.
export const specular=contactShader+`
uniform sampler2D grainMap;
uniform float detailLevel;
uniform float focusDistance;
uniform vec2 hallScale;
uniform vec4 panes[2]; // centre height, clear half-height, pitch, half-width
uniform vec4 banks[2]; // signed plane, lateral axis flag, lateral extent, shade
uniform float roomFacing;
vec3 hallReflection(vec3 origin,vec3 r,float gloss){
 if(detailLevel<.5)return vec3(.12,.14,.16)*smoothstep(-.35,.8,r.y);
 // Intersect in room coordinates so highlights stay fixed as the camera moves.
 origin.xz*=roomFacing/hallScale;
 r.xz*=roomFacing/hallScale;
 vec2 ceiling=origin.xz+r.xz*((2.739-origin.y)/max(r.y,.001));
 vec2 cell=abs(mod(ceiling-vec2(.3)+vec2(1.2,.9),vec2(2.4,1.8))-vec2(1.2,.9));
 // A rough varnish spreads each light into a rounded patch. Retain the
 // rectangular diffuser and louvres on a sharply reflecting shell.
 float spread=smoothstep(.32,.60,gloss);
 float d=mix(max(cell.x,cell.y),length(cell)*.94,spread);
 float light=1.-smoothstep(.20,.33+gloss,d);
 float spill=1.-smoothstep(.12,.95+gloss,d);
 float ceilingMask=smoothstep(0.,.1,r.y)*(1.-smoothstep(7.65-.84*spread,7.85+.22*spread,abs(ceiling.x)))
                    *(1.-smoothstep(4.48+${apron/2}-.84*spread,4.66+${apron/2}+.22*spread,abs(ceiling.y-${apron/2})));
 light=mix(1.68*light+.21*spill,.64*light+.23*spill,spread)*ceilingMask;
 // The same apertures illuminate clearcoat, braids and polished flooring.
 float windowGlow=0.;
 for(int i=0;i<2;++i){
  vec4 bank=banks[i],pane=panes[i];
  if(bank.w==0.)continue;
  vec3 o=bank.y>0.?origin.zyx:origin;
  vec3 dir=bank.y>0.?r.zyx:r;
  float towards=dir.z*sign(bank.x);
  float depth=(abs(bank.x)-sign(bank.x)*o.z)/max(towards,.001);
  vec2 hit=o.xy+dir.xy*depth;
  vec2 q=vec2(abs(mod(hit.x+.5*pane.z,pane.z)-.5*pane.z),abs(hit.y-pane.x));
  float width=min(pane.w,.115+gloss);
  float glow=(1.-smoothstep(pane.w-width,pane.w+width,q.x))
            *(1.-smoothstep(pane.y-.10-gloss,pane.y+.10+gloss,q.y));
  glow*=1.-smoothstep(bank.z-.06,bank.z+.06,abs(hit.x));
  if(pane.w>.3){
   glow*=.48+.52*smoothstep(.008,.04+gloss*.43,q.x);
   glow*=.53+.47*smoothstep(.01,.04+gloss*.32,abs(hit.y-pane.x-.49*pane.y));
  }
  windowGlow+=glow*smoothstep(.01,.08,towards)*bank.w;
 }
 if(detailLevel>1.5 && gloss<.3){
  float strip=abs(mod(cell.x+.046,.092)-.046);
  light*=.66+.59*smoothstep(.012,.025+gloss*.3,strip);
  if(gloss<.12){
   vec2 rim=vec2(1.-smoothstep(.007,.032,abs(cell.x-.286)),
                 1.-smoothstep(.007,.032,abs(cell.y-.286)));
   light+=.34*(rim.x+rim.y)*(1.-smoothstep(.28,.31,d))*ceilingMask;
  }
 }
 vec3 ambient=mix(vec3(.016,.012,.01),vec3(.11,.14,.18),smoothstep(-.25,.5,r.y));
 return ambient+vec3(1.,.98,.93)*light+vec3(.69,.85,1.)*windowGlow*1.9;
}
`;
// Shared by varnish, glazing, track and floor in the current room.
export const modelExposure={value:1};
export const detailLevel={value:2},focusDistance={value:0};
const hallScale={value:new T.Vector2(1,1)},roomFacing={value:1};
const panes={value:[new T.Vector4(),new T.Vector4()]},banks={value:[new T.Vector4(),new T.Vector4()]};
export function roomUniforms(shader){
 Object.assign(shader.uniforms,contactUniforms,{grainMap:{value:grainMap()},hallScale,panes,banks,roomFacing,detailLevel,focusDistance});
}
// The workshop extends the building along Z. Only the SYuT room faces
// the opposite way. The bake and the road both stay in world coordinates.
function roomCoords(name){
 const z='(P.z-roomFacing*'+(apron/2).toFixed(2)+')';
 if(name==='road')return 'vec2(uv2map.x,uv2map.y/72.)';
 if(name==='floor')return 'vec2(P.x/18.+.5,'+z+'/'+(14+apron).toFixed(2)+'+.5)';
 const u=name==='back'?'P.x/16.':z+'/'+(11+apron).toFixed(2);
 return 'vec2('+u+'+.5,(P.y+.76)/3.55)';
}
// User layouts have no baked maps. Project the whole table onto the floor
// and only the elevated span onto the lower deck in hall space.
function tableShadow(course,name,sx,sz){
 const canvas=document.createElement('canvas');
 canvas.width=1024;canvas.height=512;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,1024,512);
 const floor=name==='floor';
 ctx.setTransform(1024/(18*sx),0,0,512/(14*sz),512,256);
 ctx.lineWidth=course.halfDeck*2+.01;ctx.lineJoin='round';ctx.lineCap='round';
 ctx.beginPath();
 let drawing=false;
 for(const p of course.road){
  if(!floor&&p.y<.2){drawing=false;continue}
  if(!drawing)ctx.moveTo(p.x,p.z);else ctx.lineTo(p.x,p.z);
  drawing=true;
 }
 if(floor)ctx.closePath();
 ctx.filter=floor?'blur(18px)':'blur(5px)';
 ctx.strokeStyle=floor?'#252525':'#484848';ctx.stroke();
 return new T.CanvasTexture(canvas);
}
export function setHallLight(course,sx,sz){
 hallScale.value.set(sx,sz);roomFacing.value=roomSide(course);
 for(const v of banks.value)v.set(0,0,0,0);
 windowBanks(course.id).forEach(({wall,count,pitch,width,low,high},i)=>{
  const side=wall==='left'||wall==='right';
  const dim=wall==='back'&&course.id==='kuznetsk' ? .48 : 1;
  panes.value[i].set((low+high)*.5,(high-low)*.5-.06,pitch,width*.5-.06);
  banks.value[i].set(wallPlane[wall],Number(side),((count-1)*pitch+width)*.5,dim);
 });
}
// §5.1.3. Physical hundredths on each lane, including the bridge ramps.
// One texel per road vertex. Linear interpolation along the actual mesh
// avoids stretching a centreline ruler over lanes of different lengths.
export function distanceTable(course){
 const data=new Float32Array(course.lanes*(count+1)*2);
 course.distances.forEach((d,lane)=>{
  const length=d[count];
  for(let i=0;i<=count;i++){
   const k=2*(lane*(count+1)+i);
   data[k]=course.reverse?length-d[i]:d[i];data[k+1]=length;
  }
 });
 return data;
}
function roadScale(material,course){
 const stations=new T.DataTexture(distanceTable(course),count+1,course.lanes,T.RGFormat,T.FloatType);
 stations.needsUpdate=true;
 const canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=96*10;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.font='bold 64px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 for(let i=1;i<10;i++)ctx.fillText(String(i*10),64,i*96+49);
 const digits=new T.CanvasTexture(canvas);digits.flipY=false;
 material.addEventListener('dispose',()=>{stations.dispose();digits.dispose()});
 return {stations:{value:stations},digits:{value:digits}};
}
export function light(material,name,refresh,course,sx,sz,rubberTexture){
 if(typeof document==='undefined')return material;
 setHallLight(course,sx,sz);
 const prefix=course.id==='ufa'?'':course.id+'-';
 const ready={value:false};
 const procedural=course.plan&&(name==='floor'||name==='road'&&course.spans.length);
 const tex=course.plan ? (procedural?tableShadow(course,name,sx,sz):new T.Texture()) : new T.TextureLoader().load('maps/'+prefix+name+'.png',()=>{
  if(name==='road'){
   const {width,height}=tex.image;
   const canvas=document.createElement('canvas');
   canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(tex.image,0,0);
   const pixels=ctx.getImageData(0,0,width,height).data;
   course.laneLight=laneLighting(course,width,height,pixels);
  }
  ready.value=true;refresh();
 });
 material.userData.lightMapTexture=tex;
 const position=roomCoords(name).replaceAll('P.x','(P.x/'+sx.toFixed(5)+')').replaceAll('P.z','(P.z/'+sz.toFixed(5)+')');
 tex.flipY=false;
 const road=name==='road';
 const floor=name==='floor';
 if(road&&!procedural)tex.wrapT=T.RepeatWrapping;
 const ruler=road&&roadScale(material,course);
 const parquet=['orsk','kuznetsk'].includes(course.id);
 const mask=floor&&deckMask(course,sx,sz);
 if(mask)material.addEventListener('dispose',()=>mask.dispose());
 material.customProgramCacheKey=()=>prefix+name;
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);
  shader.uniforms.lightingMap={value:tex};shader.uniforms.mapReady=ready;
  shader.vertexShader='varying vec3 P;varying vec2 uv2map;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  P=(modelMatrix*vec4(position,1.)).xyz;
  uv2map=uv;`);
  shader.fragmentShader='varying vec3 P; varying vec2 uv2map; uniform sampler2D lightingMap; uniform bool mapReady;\n'+specular+(floor?reflectedTable:'')+shader.fragmentShader;
  if(floor)Object.assign(shader.uniforms,{deckMask:{value:mask},fascia:{value:new T.Color(course.railColor)}});
  if(floor)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   'diffuseColor *= textureGrad(map,vMapUv,1.35*dFdx(vMapUv),1.35*dFdy(vMapUv));');
  if(road){
   Object.assign(shader.uniforms,reflection,ruler,{rubberMap:{value:rubberTexture}});
   shader.fragmentShader=`uniform sampler2D modelImage;
    uniform bool mirrorReady;
    uniform sampler2D rubberMap;
    uniform highp sampler2D stations;
    uniform sampler2D digits;
    uniform mat4 reflectionMatrix;
    uniform vec3 footprint;
   `+shader.fragmentShader.replace('#include <map_fragment>',`
   // Bias the distant surface mip level before the inspection lens pass.
   float focus=focusDistance>0. && detailLevel>1.5 ?
    smoothstep(.28,1.35,abs(vViewPosition.z/focusDistance-1.)) : 0.;
   diffuseColor*=texture2D(map,vMapUv,focus*3.4);
  `);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 bakedUV=${position};
    vec3 incoming=vec3(.69);
    ${course.plan?`
    vec2 gridPos=mod(P.xz/hallScale+.9,vec2(2.4,1.8))-vec2(1.2,.9);
    incoming=vec3(.69,.682,.661)+.14*exp(-dot(gridPos,gridPos)*1.3);
    incoming+=.085*smoothstep(3.,7.,abs(P.x/hallScale.x));
    `:''}
    ${procedural?'if(P.y<.01)incoming*=texture2D(lightingMap,P.xz/hallScale/vec2(18.,14.)+.5).r;':''}
    if(mapReady){
     incoming=${road||floor?'texture2D(lightingMap,bakedUV)':'textureLod(lightingMap,bakedUV,1.12)'}.rgb*2.5;
    }
    outgoingLight=diffuseColor.rgb*incoming*1.24;
    // Direct-to-screen presets skip the HDR pass. Compress only the
    // brightest transmitted light, leaving lane colours and shadows alone.
    if(detailLevel<1.5){
     float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
     float excess=max(0.,peak-.68);
     outgoingLight*=1.-(excess-.31*excess/(excess+.31))/max(peak,.0001);
    }
    ${road?`
     // Each physical lane fills one of the eight columns in the rubber atlas.
     // The film map is unique around the lap. Only the base material tiles.
     float across=(uv2map.x-.5)*${(course.halfDeck*2/course.pitch).toFixed(8)}+${(course.lanes/2).toFixed(1)};
     float inLanes=step(0.,across)*(1.-step(${course.lanes}.,across));
     float offset=abs(across-clamp(floor(across),0.,${course.lanes-1}.)-.5)*${(course.pitch*1000).toFixed(1)};
     float span=fwidth(across);
     float detail=1.-smoothstep(.025,.16,span);
     // Keep the bilinear filter footprint inside its lane.
     float texel=.5/32.;
     vec2 contactUV=vec2((floor(across)+clamp(fract(across),texel,1.-texel))/8.,bakedUV.y);
     float film=texture2D(rubberMap,contactUV).r;
     film*=inLanes*smoothstep(8.,13.,offset);
     float streak=1.;
     if(detailLevel>1.5){
      vec2 wearUV=vec2(across,uv2map.y);
      vec3 thread=texture2D(grainMap,wearUV*vec2(.41,.013)).rgb;
      float fleck=texture2D(grainMap,wearUV*vec2(.79,.41)).r;
      streak=clamp(.65+.53*thread.r+.28*fleck,.66,1.35);
      // A faint lip of rubber dust where the outer tyre scrubs sideways.
      float shoulder=abs(dFdx(film))+abs(dFdy(film));
      float crumb=smoothstep(.72,.93,fleck)*min(1.,shoulder*9.);
      outgoingLight*=1.-.52*crumb*detail;
     }
     // A short tick for each 1/100 lap, a longer one at every fifth.
     // Keep paint clear of the braid and fade before it becomes subpixel.
     float uMark=clamp(bakedUV.y,0.,1.)*${count}.;
     int segmentMark=min(int(uMark),${count-1});
     int slotMark=int(clamp(floor(across),0.,${course.lanes-1}.));
     vec2 metres=mix(texelFetch(stations,ivec2(segmentMark,slotMark),0).rg,
       texelFetch(stations,ivec2(segmentMark+1,slotMark),0).rg,uMark-float(segmentMark));
     float mark=floor(100.*metres.x/metres.y+.5);
     float mm=(metres.x-.01*mark*metres.y)*1000.;
     float pixelMM=fwidth(metres.x)*1000.;
     float aa=clamp(pixelMM*.5,.3,4.);
     float sideMM=(fract(across)-.5)*${(course.pitch*1000).toFixed(1)};
     float len=mod(mark,5.)<.5?45.:33.;
     float tick=(1.-smoothstep(2.-aa,2.+aa,abs(mm)))*smoothstep(14.,16.,offset)*(1.-smoothstep(len-1.,len+1.,offset));
     vec2 labelUV=vec2(.5+(${course.reverse?'-':''}mm-24.)/39.,.5+(sideMM-32.)/29.);
     vec2 cellUV=clamp(labelUV,0.,1.);
     float ink=texture2D(digits,vec2(cellUV.x,(floor(mark/10.)+cellUV.y)*.1)).a*float(mod(mark,10.)<.5);
     float marking=max(ink,tick)*inLanes*step(.5,mark)*step(mark,99.5)*detail*(1.-smoothstep(3.,10.,pixelMM));
     outgoingLight=mix(outgoingLight,incoming*vec3(.103,.109,.116),marking*.83);
     float coating=clamp(film*streak,0.,1.);
     outgoingLight=mix(outgoingLight,incoming*vec3(.026,.024,.023),.92*coating);
    `:''}
    ${!road&&!floor?`
     if(detailLevel>1.5){
      vec2 m=vec2(P.x+P.z,P.y);
      // Painted plaster, with daylight fading towards the skirting.
      vec2 grain=texture2D(grainMap,m*.52,.85).rg;
      outgoingLight*=.92+.135*grain.x+.08*(grain.y-.5);
      outgoingLight*=.68+.32*smoothstep(-.76,.2,P.y);
      // The baseboard occludes the first few centimetres of plaster.
      outgoingLight*=.79+.21*smoothstep(-.685,-.60,P.y);
      // Soft falloff into the corners and the ceiling reveal.
      vec2 roomEdge=vec2(7.7,4.7+${apron/2})-abs(roomFacing*P.xz/hallScale-vec2(0.,${apron/2}));
      float corner=max(roomEdge.x,roomEdge.y);
      outgoingLight*=.75+.25*smoothstep(.05,.73,corner);
      outgoingLight*=.81+.19*smoothstep(0.,.47,2.78-P.y);
      vec2 plaster=texture2D(grainMap,m*.009).rg;
      outgoingLight*=.957+.045*plaster.x+.041*plaster.y;
      outgoingLight*=mix(vec3(.86,.95,1.05),vec3(1.,.945,.84),smoothstep(-2.,2.,P.x));
     }
    `:''}
    ${road||floor?`
    // A ceiling reflection would obscure the lanes in the overhead view.
    if(cameraPosition.y<3.){
    vec3 ray=normalize(P-cameraPosition);
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec3 R=reflect(ray,N);
    float fresnel=pow(1.-clamp(dot(N,-ray),0.,1.),4.);
    vec3 bounce;
    ${road?'bounce=hallReflection(P,R,.32);':''}

    ${road?`
    // Guide slot, metal braids and rubbered-in wheel paths reflect differently.

    float braid=smoothstep(1.5,2.4,offset)*(1.-smoothstep(8.5,9.5,offset));
    float rubber=1.-smoothstep(6.,19.,abs(offset-35.));
    if(detailLevel>1.5){
     // Fade each thread as its pitch falls below two pixels. The two
     // diagonals resolve at different angles when the camera banks.
     vec2 phase=uv2map.y*1608.+vec2(4.,-4.)*offset;
     vec2 coverage=1.-smoothstep(vec2(1.35),vec2(3.14),fwidth(phase));
     float pattern=dot(cos(phase),coverage)*braid*.16-rubber*.025;
     outgoingLight*=1.+pattern*detail*(1.-focus);
    }
    if(detailLevel>1.5){
     // Grain in lane coordinates follows the curvature and gradient of the road.
     vec2 lane=vec2(across,uv2map.y);
     vec4 fine=texture2D(grainMap,lane*vec2(1.0,4.0));
     vec3 scuff=texture2D(grainMap,lane*vec2(.24,.07)).rgb;
     vec3 worn=texture2D(grainMap,lane*vec2(.14,.55)).rgb;
     float dirt=1.-smoothstep(7.,19.,abs(offset-33.+3.*(worn.g-.5)));
     float mottling=(fine.b-.5)*.24+(worn.r-.5)*.27;
     float trackDirt=dirt*(.035+.31*(scuff.r-.45)+.21*(worn.b-.5));
     float grit=smoothstep(.72,.93,fine.a)*(.47+.25*dirt);
     float close=1.-smoothstep(.9,3.8,vViewPosition.z);
     float relief=1.+mottling-grit-trackDirt;
     outgoingLight*=mix(1.,clamp(relief,.12,1.36),close*(1.-focus));
     outgoingLight*=mix(vec3(1.),vec3(.93,.88,.84),.68*close);
     // Scratches break up the ceiling highlights. Use a softer lobe at distance.
     vec3 n=normalize(N+vec3(fine.r-.5,0.,fine.g-.5)*.028*close);
     if(close>0.)bounce=mix(bounce,hallReflection(P,reflect(ray,n),.15),close*.82);
     // Fine panel joins in the paint, independent of lane length. A
     // derivative of the wrapped coordinate would flicker at every joint.
     float panels=${panelCount(course.length)}.;
     float sheet=bakedUV.y*panels;
     float spanMM=${(course.length*1000).toFixed(2)}/panels;
     float footprintMM=max(.08,fwidth(sheet)*spanMM);
     float cutMM=(fract(sheet)-.5)*spanMM;
     float seam=(1.-smoothstep(.15,.62+footprintMM*.65,abs(cutMM)))*min(1.,.88/footprintMM);
     float lip=(1.-smoothstep(.08,.58+footprintMM*.55,abs(cutMM-.78)))*min(1.,.68/footprintMM);
     float paint=smoothstep(11.,13.,offset)*(1.-coating)*(1.-marking)*(1.-focus);
     outgoingLight*=1.+paint*(.15*lip-.49*seam);
     // A shallow recess in front of the side wall, clear of the lane ink.
     float railMM=${(1000*course.rail).toFixed(2)}-abs(uv2map.x-.5)*${(2000*course.halfDeck).toFixed(2)};
     outgoingLight*=.79+.21*smoothstep(-1.,28.,railMM);
     float shine=(1.-.39*dirt)*(1.-.78*coating)*(1.-.64*seam*paint);
     // Suppress broad glare on rubber, retain a narrow polished edge and
     // a cool highlight running down the strands of the conductive strips.
     float glint=pow(max(0.,dot(n,normalize(vec3(-.2,.92,.35)-ray))),72.);
     // Slightly recessed, tinned braid. Light follows the raised crown
     // across each strip. Suppress the rolled edges in the pilot view.
     float crown=1.-smoothstep(.3,3.55,abs(offset-5.45));
     float metal=braid*detail*close*(1.-focus);
     float polish=clamp(.27+.66*scuff.r+.25*worn.g,.18,1.);
     outgoingLight*=mix(vec3(1.),vec3(.66,.65,.63)+crown*.22,metal);
     outgoingLight+=vec3(.78,.89,1.)*metal*polish*(.027+.25*glint+.085*crown);
     outgoingLight+=vec3(.17,.103,.057)*metal*(1.-polish);
     outgoingLight+=vec3(.055,.058,.063)*glint*coating*close;
     if(mirrorReady && distance(P,footprint)<.33){
      vec4 clip=reflectionMatrix*vec4(P,1.);
      vec2 uv=clip.xy/clip.w*.5+.5;
      float fade=1.-smoothstep(.44,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
      fade*=1.-smoothstep(.11,.32,distance(P,footprint));
      float blur=mix(3.9,1.3,braid)+dirt*.8;
      vec4 mirror=textureLod(modelImage,uv+(worn.rg-.5)*.006,blur);
      float strength=fade*(.085+.49*fresnel+.15*braid)*shine;
      outgoingLight+=(mirror.rgb-outgoingLight*mirror.a)*strength;
     }
     outgoingLight+=bounce*(.058+.41*fresnel)*shine*close*(1.-focus)*(.74+.52*worn.g);
     ${course.id==='orsk'?`
      outgoingLight+=bounce*(.023+.27*fresnel)*(.75+.4*scuff.r)*shine;
     `:''}
    }
    float finish=smoothstep(1.4,2.,offset)*(1.+2.7*braid-.48*rubber);
    outgoingLight+=bounce*(.041+.26*fresnel)*incoming*mix(1.,finish,detail)*(1.-.8*coating);
    `:`
     if(detailLevel>1.5){
      vec3 grain=texture2D(grainMap,P.xz*.08,.6).rgb;
      ${parquet?`
       // Broken daylight on the worn varnish, from the pilot-side windows.
       // Vary the stain and direction of the varnish for each board.
       // Sample the continuous derivatives before snapping to a block.
       vec2 block=vMapUv*4.,cell=floor(block);
       bool vertical=mod(cell.x+cell.y,2.)>.5;
       vec2 st=vertical?block.yx:block;
       vec2 board=floor(st*vec2(1.,4.));
       vec2 widthPx=fwidth(block);
       float boardFade=1.-smoothstep(.035,.18,max(widthPx.x,widthPx.y));
       vec2 stain=textureLod(grainMap,(board+vec2(.5,.5))/512.,0.).rg;
       vec2 grainScale=vertical?vec2(.34,.036):vec2(.036,.34);
       vec2 woodUV=P.xz*grainScale;
       vec2 dx=dFdx(P.xz)*grainScale,dy=dFdy(P.xz)*grainScale;
       vec2 parquet=textureGrad(grainMap,woodUV,dx*1.35,dy*1.35).rg;
       vec2 footprintPx=(abs(dx)+abs(dy))*512.;
       float visibleGrain=1.-smoothstep(.45,2.,max(footprintPx.x,footprintPx.y));
       vec2 grainNormal=vertical?vec2(1.,.28):vec2(.28,1.);
       vec2 rough=(parquet-.5)*grainNormal*(.026*visibleGrain)+(stain-.5)*.011*boardFade;
       R=reflect(ray,normalize(N+vec3(rough.x,0.,rough.y)));
      `:''}
      bounce=floorLight(P,R,hallReflection(P,R,.58));
      // Long, overlapping machine-polish passes and dull patches. These
      // vary over the whole floor, not with the repeating albedo texture.
      vec2 wear=texture2D(grainMap,P.xz*vec2(.004,.002)).rg;
      float wax=smoothstep(.11,.88,wear.r*.68+.32*grain.g);
      bounce*=.62+.52*wax;
      outgoingLight*=.91+.17*grain.r;
      vec2 edgeDistance=vec2(7.725,4.68+${apron/2})-abs(roomFacing*P.xz/hallScale-vec2(0.,${apron/2}));
      float recess=smoothstep(.02,.48,min(edgeDistance.x,edgeDistance.y));
      outgoingLight*=.55+.45*recess;
      bounce*=.44+.56*recess;
     // Vary the finish per tile, keeping mortar below the specular layer.
     ${!parquet?`
      vec2 square=abs(fract(vMapUv)-.5);
      // Filter the two directions separately. Narrow grout should lose
      // contrast instead of widening to a dark line with every distant tile.
      vec2 span=max(fwidth(vMapUv),vec2(.0001));
      vec2 seams=(1.-smoothstep(vec2(0.),span+.004,.5-square))*min(vec2(1.),.006/span);
      float joint=max(seams.x,seams.y);
      float tile=textureLod(grainMap,(floor(vMapUv)+.5)/512.,0.).b;
      tile=mix(.5,tile,smoothstep(.0,1.,min((.5-square.x)/span.x,(.5-square.y)/span.y)));
      vec2 polish=texture2D(grainMap,P.xz*.011).rg;
      outgoingLight*=.864+.206*tile+.074*polish.x;
      outgoingLight*=1.-.205*joint;
      bounce*=mix(.54+.56*polish.y,.12,joint);
     `:''}
      outgoingLight+=bounce*(.035+.19*fresnel)*(.6+.65*grain.b);
      ${parquet?`
       outgoingLight*=1.+boardFade*(stain.x-.5)*vec3(.31,.36,.41);
       bounce*=1.+boardFade*(stain.y-.5)*.57;
       outgoingLight+=bounce*(.026+.24*fresnel)*(.65+.66*parquet.g);
      `:''}
     }else bounce=hallReflection(P,R,.32);
     outgoingLight+=bounce*(.017+.12*fresnel)*incoming;
    `}

    }
    `:''}
    ${road?'outgoingLight*=localShadow(P);':''}
    #include <opaque_fragment>`);
 };
 return material;
}

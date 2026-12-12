import * as T from 'three';
// The ceiling grid and window rectangles match the meshes in room.js.
export const specular=`
uniform float detailLevel;
uniform float focusDistance;
uniform vec2 hallScale;
uniform float glazing;
vec3 hallReflection(vec3 origin,vec3 r,float gloss){
 if(detailLevel<.5)return vec3(.12,.14,.16)*smoothstep(-.35,.8,r.y);
 // Intersect in room coordinates so highlights stay fixed as the camera moves.
 origin.xz/=hallScale;
 r.xz/=hallScale;
 vec2 ceiling=origin.xz+r.xz*((2.74-origin.y)/max(r.y,.001));
 vec2 cell=abs(mod(ceiling-vec2(.3)+vec2(1.2,.9),vec2(2.4,1.8))-vec2(1.2,.9));
 float d=max(cell.x,cell.y);
 float light=1.-smoothstep(.20,.33+gloss,d);
 float spill=1.-smoothstep(.12,.95+gloss,d);
 light=(1.68*light+.21*spill)*smoothstep(0.,.1,r.y)*step(abs(ceiling.x),7.8)*step(abs(ceiling.y),4.6);
 vec3 wall=origin+r*((sign(r.x)*7.55-origin.x)/max(abs(r.x),.001)*sign(r.x));
 vec2 w=abs(vec2(mod(wall.z+1.55,3.1)-1.55,wall.y-.77));
 float windowGlow=(1.-smoothstep(.54,1.03+gloss,max(w.x,w.y*1.35)))*step(abs(wall.z),4.4);
 // The windows are behind the drivers in Orsk and Kuznetsk.
 if(glazing>0.){
  vec3 bank=origin+r*((4.6-origin.z)/max(r.z,.001));
  vec2 pane=abs(vec2(mod(bank.x+1.06,2.12)-1.06,bank.y-1.21));
  windowGlow=(1.-smoothstep(.62,.85+gloss,max(pane.x,pane.y*.7)))*step(abs(bank.x),7.34)*step(.01,r.z);
  windowGlow*=.6+.4*smoothstep(.01,.08+gloss,pane.x);
 }
 if(detailLevel>1.5){
  float pane=abs(mod(w.x+.25,.5)-.25);
  if(glazing<.5)windowGlow*=.38+.62*smoothstep(.018,.04+gloss*.35,pane);
  float strip=abs(mod(cell.x+.05,.1)-.05);
  light*=.66+.59*smoothstep(.012,.025+gloss*.3,strip);
 }
 vec3 ambient=mix(vec3(.016,.012,.01),vec3(.11,.14,.18),smoothstep(-.25,.5,r.y));
 return ambient+vec3(1.,.98,.93)*light+vec3(.69,.85,1.)*windowGlow*1.9;
}
`;
// Shared by varnish, glazing, track and floor in the current room.
export const detailLevel={value:2},focusDistance={value:0};
const hallScale={value:new T.Vector2(1,1)},glazing={value:0};
export function roomUniforms(shader){
 Object.assign(shader.uniforms,{hallScale,glazing,detailLevel,focusDistance});
}
const coords={
 road:'vec2(uv2.x,uv2.y)',floor:'vec2(P.x/18.+.5,P.z/14.+.5)',
 back:'vec2(P.x/16.+.5,(P.y+.76)/3.55)',left:'vec2(P.z/11.+.5,(P.y+.76)/3.55)',right:'vec2(P.z/11.+.5,(P.y+.76)/3.55)'
};
export function light(material,name,refresh,course,sx,sz){
 if(typeof document==='undefined')return material;
 hallScale.value.set(sx,sz);
 glazing.value=Number(['orsk','kuznetsk'].includes(course.id));
 const prefix=course.id==='ufa'?'':course.id+'-';
 const tex=new T.TextureLoader().load('maps/'+prefix+name+'.png',refresh);
 material.userData.lightMapTexture=tex;
 const position=coords[name].replaceAll('P.x','(P.x/'+sx.toFixed(5)+')').replaceAll('P.z','(P.z/'+sz.toFixed(5)+')');
 tex.flipY=false;
 const road=name==='road';
 const floor=name==='floor';
 material.customProgramCacheKey=()=>prefix+name;
 material.onBeforeCompile=shader=>{
  roomUniforms(shader);
  shader.uniforms.lightingMap={value:tex};
  shader.vertexShader='varying vec3 P;varying vec2 uv2map;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  P=(modelMatrix*vec4(position,1.)).xyz;
  uv2map=uv;`);
  shader.fragmentShader='varying vec3 P; varying vec2 uv2map; uniform sampler2D lightingMap;\n'+specular+shader.fragmentShader;
  if(road)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   // Only the inspection lens softens distant track texture. Keep all
   // racing views sharp and avoid a second full-screen render pass.
   float focus=focusDistance>0. && detailLevel>1.5 ?
    smoothstep(.28,1.35,abs(vViewPosition.z/focusDistance-1.)) : 0.;
   diffuseColor*=texture2D(map,vMapUv,focus*3.4);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 incoming=texture2D(lightingMap,${position.replaceAll('uv2','uv2map').replace('uv2map.y','uv2map.y/72.')}).rgb*2.5;
    outgoingLight=diffuseColor.rgb*incoming*1.24;
    ${road||floor?`
    vec3 ray=normalize(P-cameraPosition);
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec3 R=reflect(ray,N);
    float fresnel=pow(1.-clamp(dot(N,-ray),0.,1.),4.);
    vec3 bounce=hallReflection(P,R,.32);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
    ${road?`
    // Guide slot, metal braids and rubbered-in wheel paths reflect differently.
    float offset=abs(fract((uv2map.x-.5)*9.)-.5)*120.;
    float detail=1.-smoothstep(.025,.16,fwidth(uv2map.x)*9.);
    float braid=smoothstep(1.5,2.4,offset)*(1.-smoothstep(6.5,7.6,offset));
    float rubber=1.-smoothstep(6.,19.,abs(offset-35.));
    if(detailLevel>1.5){
     float weave=.5+.5*cos(uv2map.y*1608.+offset*4.);
     float pattern=(weave-.5)*braid*.29-rubber*.065;
     outgoingLight*=1.+pattern*detail*(1.-focus);
    }
    float finish=smoothstep(1.4,2.,offset)*(1.+2.7*braid-.48*rubber);
    outgoingLight+=bounce*(.041+.26*fresnel)*incoming*mix(1.,finish,detail);
    `:'outgoingLight+=bounce*(.017+.12*fresnel)*incoming;'}
    outgoingLight*=.992+.016*grain;
    `:''}
    #include <opaque_fragment>`);
 };
 return material;
}

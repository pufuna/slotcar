import * as T from 'three';
// The ceiling grid and window rectangles match the meshes in room.js.
export const specular=`
float sq(float x){return x*x;}
vec3 hallReflection(vec3 origin,vec3 r,float gloss){
 vec2 ceiling=origin.xz+r.xz*((2.74-origin.y)/max(r.y,.001));
 vec2 cell=abs(mod(ceiling-vec2(.3)+vec2(1.2,.9),vec2(2.4,1.8))-vec2(1.2,.9));
 float light=1.-smoothstep(.19,.34+gloss,max(cell.x,cell.y));
 light*=step(0.,r.y)*step(abs(ceiling.x),7.8)*step(abs(ceiling.y),4.6);
 vec2 side=origin.zy+r.zy*((sign(r.x)*7.55-origin.x)/(r.x+.00001));
 vec2 w=abs(vec2(mod(side.x+1.55,3.1)-1.55,side.y-.77));
 float windowGlow=(1.-smoothstep(.54,1.05+gloss,max(w.x,w.y*1.35)))*step(abs(side.x),4.4);
 return vec3(.08,.095,.12)+vec3(1.,.98,.93)*light*1.75+vec3(.69,.85,1.)*windowGlow*1.9;
}
`;
const coords={
 road:'vec2(uv2.x,uv2.y)',floor:'vec2(P.x/18.+.5,P.z/14.+.5)',
 back:'vec2(P.x/16.+.5,(P.y+.76)/3.55)',left:'vec2(P.z/11.+.5,(P.y+.76)/3.55)',right:'vec2(P.z/11.+.5,(P.y+.76)/3.55)'
};
export function light(material,name,refresh,course,sx,sz){
 if(typeof document==='undefined')return material;
 const prefix=course.id==='ufa'?'':course.id+'-';
 const tex=new T.TextureLoader().load('maps/'+prefix+name+'.png',refresh);
 material.userData.lightMapTexture=tex;
 const position=coords[name].replaceAll('P.x','(P.x/'+sx.toFixed(5)+')').replaceAll('P.z','(P.z/'+sz.toFixed(5)+')');
 tex.flipY=false;
 const road=name==='road';
 const floor=name==='floor';
 material.customProgramCacheKey=()=>prefix+name;
 material.onBeforeCompile=shader=>{
  shader.uniforms.lightingMap={value:tex};
  shader.vertexShader='varying vec3 P;varying vec2 uv2map;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  P=(modelMatrix*vec4(position,1.)).xyz;
  uv2map=uv;`);
  shader.fragmentShader='varying vec3 P; varying vec2 uv2map; uniform sampler2D lightingMap;\n'+specular+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 incoming=texture2D(lightingMap,${position.replaceAll('uv2','uv2map').replace('uv2map.y','uv2map.y/72.')}).rgb*2.5;
    outgoingLight=diffuseColor.rgb*incoming*1.24;
    ${road||floor?`
    vec3 ray=normalize(P-cameraPosition);
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec3 R=reflect(ray,N);
    float fresnel=pow(1.-clamp(dot(N,-ray),0.,1.),4.);
    vec3 bounce=hallReflection(P,R,.32);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
    outgoingLight+=bounce*(.023+.18*fresnel)*incoming*${road?'1.':'0.62'};
    outgoingLight*=.988+.024*grain;
    `:''}
    #include <opaque_fragment>`);
 };
 return material;
}

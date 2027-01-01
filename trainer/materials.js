import {contactShader,contactUniforms} from './contact.js';
import * as T from 'three';

// Stationary multiscale grain. Mipmaps filter out the foam pores and dust
// before they can flicker in the driver view.
let grain;
export function grainMap(){
 if(grain)return grain;
 const side=512,bytes=new Uint8Array(side*side*4);
 let seed=139;
 for(let i=0;i<bytes.length;i++){
  seed=seed*16807%2147483647;
  bytes[i]=Math.floor(seed*256/2147483647);
 }
 grain=new T.DataTexture(bytes,side,side);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.magFilter=T.LinearFilter;
 grain.minFilter=T.LinearMipmapLinearFilter;
 grain.generateMipmaps=true;grain.needsUpdate=true;
 return grain;
}

export function grainFinish(material,kind,detailLevel,wear={value:0},bed,section){
 const wheel=kind==='foam'||kind==='rim';
 if(wheel)material.laneLight={value:new T.Color(1,1,1)};
 material.customProgramCacheKey=()=>kind;
 material.onBeforeCompile=shader=>{
  shader.uniforms.grainMap={value:grainMap()};
  shader.uniforms.detailLevel=detailLevel;
  if(wheel)Object.assign(shader.uniforms,contactUniforms,{wheelSection:{value:section??new T.Vector4()},tyreWear:wear,tyreBed:bed??{value:new T.Vector2()},laneLight:material.laneLight});
  shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   localPos=position;`);
  const finishes={
   foam:`
    // A continuous cylinder unwrap follows the wheel. Wrap the angle
    // over a full texture period so the radial seam stays invisible.
    float r=length(localPos.xy);
    float theta=atan(localPos.y,localPos.x)*.15915494;
    vec2 tread=vec2(theta,localPos.z*.018);
    vec3 dust=texture2D(grainMap,tread).rgb;
    vec3 crumb=texture2D(grainMap,vec2(theta*2.,localPos.z*.039)).rgb;
    vec3 n=normalize(cross(dFdx(localPos),dFdy(localPos)));
    float wall=smoothstep(.3,.88,abs(n.z));
    vec3 sponge=texture2D(grainMap,localPos.xy*.019).rgb;
    dust=mix(dust,sponge,wall);
    crumb=mix(crumb,texture2D(grainMap,localPos.xy*.041).rgb,wall);
    float pores=smoothstep(.6,.9,dust.g);
    float rings=texture2D(grainMap,vec2(theta,localPos.z*.029)).a;
    float cut=texture2D(grainMap,vec2(.38,localPos.z*.031)).r;
    float grain=texture2D(grainMap,vec2(r*.038,theta)).r;
    // Taper off tool marks before individual lines become subpixel.
    float turnFilter=1.-smoothstep(.032,.096,fwidth(localPos.z));
    float trued=.5+.5*turnFilter*cos(localPos.z*41.+rings*.42);
    float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.8);
    outgoingLight*=.74+dust.b*.53+crumb.r*.45-pores*.72;
    outgoingLight*=mix(.77+.22*cut+.1*trued+.12*grain,.9+.2*grain,wall);
    // The polishing band follows each tyre on the common axle.
    // The side wall and turned rim retain their original finish.
    float depth=wheelSection.x-abs(localPos.z);
    float shoulder=min(depth,wheelSection.y-depth);
    float track=smoothstep(.32,1.8,shoulder)*(1.-wall);
    float bed=(localPos.z<0.?tyreBed.x:tyreBed.y)*track;
    // The sponge stays porous outside the load band. Light catches
    // the high side of a pore and darkens the opposite wall.
    float relief=texture2D(grainMap,tread+vec2(.0018,-.0012)).g;
    outgoingLight*=1.+(.52-.25*bed)*(relief-dust.g)*(1.-wall);
    float scuff=texture2D(grainMap,vec2(theta,localPos.z*.0038)).b;
    outgoingLight*=1.+(scuff-.5)*.32*bed;
    outgoingLight*=1.+bed*(.34*pores-.055*trued);
    outgoingLight+=vec3(.033,.035,.038)*bed*(.24+.55*cut+.4*grazing);
    float pickup=smoothstep(.54,.91,crumb.r)*tyreWear;
    outgoingLight+=vec3(.11,.085,.056)*pickup*(.65+.35*dust.b)*track;
    outgoingLight+=vec3(.036,.037,.039)*tyreWear*track*(.28+cut);
    outgoingLight+=vec3(.046,.039,.032)*smoothstep(.79,.95,crumb.b);
    outgoingLight+=vec3(.042,.046,.054)*grazing*(.25+dust.b);
   `,
   rim:`
    // The open cone gets less bounce behind the turned lip. Use
    // world-space normals for a stable highlight while the axle turns.
    float depth=wheelSection.x-abs(localPos.z);
    float radius=length(localPos.xy);
    float lip=1.-smoothstep(.04,.44,abs(wheelSection.z-radius-.31));
    float recessed=smoothstep(.35,.47*wheelSection.y,depth);
    float metal=wheelSection.w;
    float radial=texture2D(grainMap,vec2(.37,radius*.057)).g-.5;
    float tool=texture2D(grainMap,vec2(depth*.063,.29)).b-.5;
    float grain=mix(tool,radial,lip);
    vec3 viewDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
    float grazing=1.-clamp(dot(viewDir,normal),0.,1.);
    float strip=pow(max(0.,ray.y),mix(6.,22.,metal));
    float polish=metal*(1.+.44*grain);
    outgoingLight*=1.-recessed*(.59-.23*metal);
    outgoingLight*=1.+(.055+.27*metal)*grain;
    outgoingLight+=mix(vec3(.74,.82,.92),vec3(1.,.96,.89),strip)
      *(.016+.32*polish+.05*lip)*(strip+.18*lip+grazing*grazing*.33);
   `,
   plywood:`
    vec3 q=localPos;
    float line=texture2D(grainMap,vec2(q.x+q.z,q.y*17.)*.35).r;
    float wash=texture2D(grainMap,vec2(q.x+q.z,q.y*9.)*.024).g;
    outgoingLight*=vec3(1.,.965,.92)*(.73+.24*line+.33*wash);
    // Less sky reaches either end of a support. Keep the middle
    // bright enough to read the edge of the crossing board.
    outgoingLight*=.39+.61*smoothstep(-.76,-.51,q.y);
    outgoingLight*=1.-.44*smoothstep(-.43,-.11,q.y);
   `,
   rail:`
    vec2 q=vec2(localPos.x+localPos.z*.8,localPos.y*7.);
    float fleck=texture2D(grainMap,q*.45).g;
    vec3 r=reflect(-normalize(vViewPosition),normal);
    float shine=pow(max(0.,r.y),8.);
    outgoingLight*=.85+.22*fleck;
    outgoingLight+=vec3(.68,.81,1.)*shine*(.04+fleck*.07);
   `
  };
  shader.fragmentShader=(wheel?contactShader+'uniform vec4 wheelSection;uniform float tyreWear;uniform vec2 tyreBed;uniform vec3 laneLight;':'')+'varying vec3 localPos;uniform float detailLevel;uniform sampler2D grainMap;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(detailLevel>1.5){${finishes[kind]}}
    ${wheel?'outgoingLight*=laneLight*localShadow(cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition));':''}
    #include <opaque_fragment>`);
 };
 return material;
}

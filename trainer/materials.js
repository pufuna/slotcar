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

// Use a single texture period per revolution. The duplicated seam has
// separate U=0 and U=1 vertices, so mip derivatives stay local there.
// V measures distance along the turned section, including both sidewalls.
export function unwrapFoam(geometry,radial=1,axial=1,side=1){
 const {points,segments}=geometry.parameters;
 const uv=geometry.attributes.uv;
 let length=0;
 for(let j=0;j<points.length;j++){
  const p=points[j],q=points[j-1];
  if(q)length+=Math.hypot((p.x-q.x)*radial,(p.y-q.y)*axial);
  for(let i=0;i<=segments;i++){
   uv.setXY(i*points.length+j,i/segments+(side<0?.375:0),length/54+(side<0?.43:0));
  }
 }
}

export function grainFinish(material,kind,detailLevel,wear={value:0},bed,section){
 const wheel=kind==='foam'||kind==='rim';
 if(wheel)material.laneLight={value:new T.Color(1,1,1)};
 material.customProgramCacheKey=()=>kind;
 material.onBeforeCompile=shader=>{
  shader.uniforms.grainMap={value:grainMap()};
  shader.uniforms.detailLevel=detailLevel;
  if(wheel)Object.assign(shader.uniforms,contactUniforms,{wheelSection:{value:section??new T.Vector4()},tyreWear:wear,tyreBed:bed??{value:new T.Vector2()},laneLight:material.laneLight});
  const foam=kind==='foam',coords='varying vec3 localPos;\n'+(foam?'varying vec2 foamUV;\n':'');
  shader.vertexShader=coords+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   localPos=position;${foam?'foamUV=uv;':''}`);
  const finishes={
   foam:`
    // One mipmapped lookup on low/medium. A foam pore is a dark hollow
    // with an occasional glint on a cut edge. Preserve the compound hue.
    vec4 dust=texture2D(grainMap,foamUV);
    float dimples=smoothstep(.57,.88,dust.g);
    float depth=wheelSection.x-abs(localPos.z);
    float shoulder=min(depth,wheelSection.y-depth);
    float track=smoothstep(.024,.105,shoulder/max(wheelSection.y,.01));
    float bed=(localPos.z<0.?tyreBed.x:tyreBed.y)*track;
    float pickup=smoothstep(.60,.88,dust.a)*tyreWear*track;
    float edge=smoothstep(.74,.97,dust.b);
    outgoingLight*=1.08+(.59*(dust.r-.5)-.68*dimples)*(1.-.43*bed);
    outgoingLight+=vec3(.006,.006,.007)*(.38+dust.b);
    outgoingLight+=vec3(.067,.064,.057)*edge*(1.-.55*bed);
    outgoingLight+=vec3(.068,.056,.043)*pickup;
    outgoingLight+=vec3(.013,.014,.015)*bed;
    if(detailLevel>1.5){
     // The light follows the hall, while pores and wrapped tool marks
     // follow the axle. Fade fine lathe lines before they alias.
     vec3 crumb=texture2D(grainMap,foamUV*2.).rgb;
     float relief=texture2D(grainMap,foamUV+vec2(.0018,-.0012)).g;
     float glaze=texture2D(grainMap,foamUV*vec2(1.,.21)).b;
     float cut=texture2D(grainMap,vec2(.38,foamUV.y*1.72)).r;
     float turnFilter=1.-smoothstep(.032,.096,fwidth(foamUV.y)*54.);
     float trued=turnFilter*cos(foamUV.y*2214.+dust.a*.42);
     vec3 viewDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
     float grazing=pow(1.-clamp(dot(normal,viewDir),0.,1.),2.8);
     outgoingLight*=1.+(.52-.25*bed)*(relief-dust.g)+.39*(crumb.r-.5);
     outgoingLight*=1.+(.21*(cut-.5)+.055*trued)*(1.-.6*bed);
     outgoingLight*=1.+(glaze-.5)*.32*bed;
     outgoingLight+=vec3(.029,.031,.034)*bed*(.55*cut+.4*grazing);
     outgoingLight+=vec3(.03,.032,.034)*tyreWear*track*(.28+cut);
     outgoingLight+=vec3(.042,.046,.054)*grazing*(.25+dust.b);
    }
   `,
   rim:`
    // Occlusion from the nearest opening of the through barrel.
    // Keep a dark return around the insert even at the lower presets.
    float z=wheelSection.x-abs(localPos.z);
    float depth=min(z,wheelSection.y-z);
    float radius=length(localPos.xy);
    float radial=radius/wheelSection.z;
    float lip=smoothstep(.88,.96,radial)*(1.-smoothstep(.0,.73,depth));
    float metal=wheelSection.w;
    float recess=smoothstep(.01,.32,depth/wheelSection.y);
    float mould=(1.-step(.9,metal))*smoothstep(.63,.82,radial);
    float ao=1.-recess*(.50+.32*smoothstep(.45,.87,radial));
    outgoingLight*=ao*(1.-.89*mould*step(.5,metal));
    outgoingLight+=vec3(.014,.016,.019)*lip;
    if(detailLevel>1.5){
     // Tool paths follow the face on the cone and the axis in the barrel.
     // Filter fine concentric cuts as the wheel shrinks on screen.
     float face=smoothstep(.15,.55,abs(normalize(cross(dFdx(localPos),dFdy(localPos))).z));
     float tool=texture2D(grainMap,vec2(depth*.063,.29)).b-.5;
     float grain=mix(tool,texture2D(grainMap,vec2(.37,radius*.057)).g-.5,max(lip,face));
     float turn=cos(89.*radius+.7*grain)*(1.-smoothstep(.015,.055,fwidth(radius)));
     vec3 viewDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
     vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
     float grazing=1.-clamp(dot(viewDir,normal),0.,1.);
     float polish=metal*(1.-.84*mould);
     // Reflected ceiling and worktop stay still as the spindle turns.
     float sky=smoothstep(-.4,.74,ray.y);
     float strip=pow(max(0.,ray.y),mix(6.,22.,polish));
     float glint=pow(max(0.,dot(ray,vec3(-.8,.6,0.))),18.);
     outgoingLight*=1.+(.055+.34*polish)*grain+.14*polish*face*turn;
     outgoingLight*=1.-.35*polish*(1.-sky);
     outgoingLight+=mix(vec3(1.,.86,.68),vec3(.84,.92,1.),sky)
       *(.024+.47*polish+.075*lip)*(.22+.78*ao)
       *(strip+.57*glint+.16*lip+grazing*grazing*.33);
    }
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
  shader.fragmentShader=(wheel?contactShader+'uniform vec4 wheelSection;uniform float tyreWear;uniform vec2 tyreBed;uniform vec3 laneLight;':'')+coords+'uniform float detailLevel;uniform sampler2D grainMap;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    ${wheel?finishes[kind]:'if(detailLevel>1.5){'+finishes[kind]+'}'}
    ${wheel?'outgoingLight*=laneLight*localShadow(cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition));':''}
    #include <opaque_fragment>`);
 };
 return material;
}

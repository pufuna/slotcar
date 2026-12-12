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

export function grainFinish(material,kind,detailLevel){
 material.customProgramCacheKey=()=>kind;
 material.onBeforeCompile=shader=>{
  shader.uniforms.grainMap={value:grainMap()};
  shader.uniforms.detailLevel=detailLevel;
  shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   localPos=position;`);
  const finishes={
   foam:`
    vec2 uvTyre=vec2(localPos.x+localPos.z*.74,localPos.y+localPos.z*.87);
    vec3 dust=texture2D(grainMap,uvTyre*.017).rgb;
    float pores=smoothstep(.72,.94,dust.g);
    outgoingLight*=.73+dust.b*.56-pores*.5;
    outgoingLight+=vec3(.09,.071,.056)*smoothstep(.72,.94,dust.r);
    outgoingLight+=vec3(.022,.024,.027)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
   `,
   rim:`
    vec3 r=reflect(-normalize(vViewPosition),normal);
    float band=pow(abs(sin(r.y*5.+r.x*2.)),12.);
    outgoingLight=outgoingLight*(.42+.4*r.y)+vec3(1.,.945,.84)*(.06+band*.66);
   `,
   plywood:`
    vec3 q=localPos;
    float line=texture2D(grainMap,vec2(q.x+q.z,q.y*17.)*.35).r;
    float wash=texture2D(grainMap,vec2(q.x+q.z,q.y*9.)*.024).g;
    outgoingLight*=vec3(1.,.965,.92)*(.73+.24*line+.33*wash);
    outgoingLight*=.52+.48*smoothstep(-.76,-.55,q.y);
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
  shader.fragmentShader='varying vec3 localPos;uniform float detailLevel;uniform sampler2D grainMap;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(detailLevel>1.5){${finishes[kind]}}
    #include <opaque_fragment>`);
 };
 return material;
}

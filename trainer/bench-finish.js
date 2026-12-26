import * as T from 'three';
import {grainMap} from './materials.js';
import {detailLevel} from './light.js';

// One lit material per bench. Untextured parts keep their linear colour,
// roughness and metallic response even when merged into one moving object.
export function toolFinish(){
 const material=new T.MeshStandardMaterial({vertexColors:true});
 material.name='bench-fittings';
 material.customProgramCacheKey=()=>'bench-fittings';
 material.onBeforeCompile=shader=>{
  shader.uniforms.toolNoise={value:grainMap()};
  shader.uniforms.toolLevel=detailLevel;
  const varyings='varying vec2 finishRM; varying vec3 localMM;\n';
  shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   finishRM=uv;
   localMM=position;`);
  shader.fragmentShader=varyings+'uniform sampler2D toolNoise; uniform float toolLevel;\n'+shader.fragmentShader
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=finishRM.y;')
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=finishRM.x;
    if(toolLevel>1.5){
     // Brushed grain follows each face. Mips suppress subpixel scratches.
     vec2 st=vec2(localMM.x+.51*localMM.z,localMM.y+.73*localMM.z);
     vec2 freq=mix(vec2(.032),vec2(.004,.061),finishRM.y);
     vec2 dust=texture2D(toolNoise,st*freq).rg-.5;
     roughnessFactor+=dust.g*.18;
     diffuseColor.rgb*=1.+dust.r*(.10+.26*finishRM.y);
    }`);
 };
 return material;
}

export function finishVertices(g,m){
 const {position,uv}=g.attributes;
 const color=new T.Uint16BufferAttribute(position.count*3,3,true);
 for(let i=0;i<position.count;i++){
  color.setXYZ(i,m.color.r,m.color.g,m.color.b);
  uv.setXY(i,m.roughness,m.metalness);
 }
 g.setAttribute('color',color);
}

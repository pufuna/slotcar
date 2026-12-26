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
   localMM=position;
   if(uv.y<0.)localMM.yz=normal.yz;`);
  shader.fragmentShader=varyings+'uniform sampler2D toolNoise; uniform float toolLevel;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    #ifdef USE_MAP
     if(finishRM.x>1.5)diffuseColor*=texture2D(map,finishRM-2.);
    #endif`)
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=finishRM.x>1.5?0.:abs(finishRM.y);')
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=finishRM.x>1.5?.49:abs(finishRM.x);
    if(toolLevel>1.5&&finishRM.x<1.5){
     // Brushed grain follows each face. Mips suppress subpixel scratches.
     vec2 st=vec2(localMM.x+.51*localMM.z,localMM.y+.73*localMM.z);
     vec2 freq=mix(vec2(.032),vec2(.004,.061),abs(finishRM.y));
     vec2 dust=texture2D(toolNoise,st*freq).rg-.5;
     roughnessFactor+=dust.g*.18;
     diffuseColor.rgb*=1.+dust.r*(.10+.26*abs(finishRM.y));
     if(finishRM.x<0.){
      // Open-pore sponge, filtered at table distance.
      vec3 pore=texture2D(toolNoise,st*.28).rgb;
      diffuseColor.rgb*=.99+.68*(pore.r-.5)-.63*smoothstep(.57,.82,pore.g);
     }else if(finishRM.y<0.){
      // Diamond knurl on the replaceable-bit driver's grip. A whole
      // number of teeth around the barrel keeps the seam invisible.
      float angle=atan(localMM.y,localMM.z)*38.;
      float phase=localMM.x*4.55;
      float fade=1.-smoothstep(1.3,3.8,max(fwidth(angle),fwidth(phase)));
      float facets=min(cos(angle+phase),cos(angle-phase));
      diffuseColor.rgb*=.96+facets*fade*.42;
      roughnessFactor-=facets*fade*.17;
     }
    }`);
 };
 return material;
}

export function finishVertices(g,m){
 const {position,uv,occlusion}=g.attributes;
 if(occlusion)g.deleteAttribute('occlusion');
 const color=new T.Uint16BufferAttribute(position.count*3,3,true);
 // Signs select the two special finishes without extra attributes.
 const r=m.pattern==='sponge'?-m.roughness:m.roughness;
 const v=m.pattern==='knurl'?-m.metalness:m.metalness;
 for(let i=0;i<position.count;i++){
  const ao=occlusion?occlusion.getX(i):1;
  color.setXYZ(i,m.color.r*ao,m.color.g*ao,m.color.b*ao);
  // Shift atlas coordinates outside the range occupied by physical
  // finishes so decals join their bottle in the same draw call.
  if(m.pattern==='print')uv.setXY(i,2+uv.getX(i),2+uv.getY(i));
  else uv.setXY(i,r,v);
 }
 g.setAttribute('color',color);
}

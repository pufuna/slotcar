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
   if(uv.y<0.)localMM=uv.y< -1.5?vec3(position.y,normal.xz):vec3(position.x,normal.yz);`);
  shader.fragmentShader=varyings+'uniform sampler2D toolNoise; uniform float toolLevel;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    #ifdef USE_MAP
     if(finishRM.x>1.5)diffuseColor*=texture2D(map,finishRM-2.);
    #endif`)
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=finishRM.x>1.5?0.:toolMetal;')
   .replace('#include <roughnessmap_fragment>',`
    float toolMetal=abs(finishRM.y< -1.5?finishRM.y+2.:finishRM.y);
    float relief=0.;
    float roughnessFactor=finishRM.x>1.5?.42:abs(finishRM.x);
    if(toolLevel>1.5&&finishRM.x<1.5){
     // Brushed grain follows each face. Mips suppress subpixel scratches.
     vec2 st=vec2(localMM.x+.51*localMM.z,localMM.y+.73*localMM.z);
     if(finishRM.x<0.){
      // Foam cells are fractions of a millimetre. At wide angles the
      // mip chain averages them and both the relief and contrast fade.
      vec3 grain=texture2D(toolNoise,st*.011).rgb;
      vec3 fine=texture2D(toolNoise,st*.019).rgb;
      float pore=smoothstep(.54,.91,grain.g);
      diffuseColor.rgb*=max(.29,1.+.59*(grain.r-.5)+.33*(fine.b-.5)-.48*pore);
      relief=.055*(fine.g-.5)-.091*pore;
      roughnessFactor+=.18*(grain.b-.5);
     }else if(finishRM.y<0.){
      // Diamond knurl on the replaceable-bit driver's grip. A whole
      // number of teeth around the barrel keeps the seam invisible.
      float angle=atan(localMM.y,localMM.z)*38.;
      float phase=localMM.x*4.55;
      float fade=1.-smoothstep(1.2,3.1,fwidth(angle)+fwidth(phase));
      float facets=min(cos(angle+phase),cos(angle-phase));
      float notch=1.-smoothstep(-1.,-.51,facets);
      diffuseColor.rgb*=.92+(.19-.55*notch)*fade;
      roughnessFactor+=.17*(notch-.5)*fade;
      relief=.085*facets*fade;
     }else{
      vec2 freq=mix(vec2(.022),vec2(.0023,.028),toolMetal);
      vec2 dust=texture2D(toolNoise,st*freq).rg-.5;
      roughnessFactor+=dust.g*.21;
      diffuseColor.rgb*=1.+dust.r*(.08+.21*toolMetal);
     }
    }`)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if(toolLevel>1.5&&(finishRM.x<0.||finishRM.y<0.)){
     // Convert view-space gradients to millimetres, then project the
     // height gradient onto the tangent plane (Mikkelsen surface gradient).
     vec3 dx=-1000.*dFdx(vViewPosition),dy=-1000.*dFdy(vViewPosition);
     vec3 across=cross(dy,normal),along=cross(normal,dx);
     float det=dot(dx,across);
     vec3 gradient=dFdx(relief)*across+dFdy(relief)*along;
     normal=normalize(normal-sign(det)*gradient/max(abs(det),.00001));
    }`);
 };
 return material;
}

export function finishVertices(g,m){
 const {position,normal,uv,occlusion}=g.attributes;
 if(occlusion)g.deleteAttribute('occlusion');
 // Preserve lathe, tube and cylinder indices. Only bevelled boxes and
 // extrusions arrive as triangle lists. Their sharp edges stay separate.
 if(!g.index){
  const Index=position.count>65535?Uint32Array:Uint16Array;
  const order=new Index(position.count);
  for(let i=0;i<order.length;i++)order[i]=i;
  g.setIndex(new T.BufferAttribute(order,1));
 }
 const color=new T.Uint16BufferAttribute(position.count*3,3,true);
 // Unit vectors fit a signed normalised short. Leave positions and
 // decal coordinates in full precision, including the needle and small bores.
 const packed=new T.Int16BufferAttribute(position.count*3,3,true);
 // Negative metalness encodes a knurl, with a second range for vertical tools.
 const r=m.pattern==='sponge'?-m.roughness:m.roughness;
 const v=m.pattern==='knurl'?-m.metalness:m.pattern==='upright'?-2-m.metalness:m.metalness;
 for(let i=0;i<position.count;i++){
  // LatheGeometry leaves its final ring at the raw profile slope.
  const x=normal.getX(i),y=normal.getY(i),z=normal.getZ(i);
  const inverse=1/(Math.sqrt(x*x+y*y+z*z)||1);
  packed.setXYZ(i,x*inverse,y*inverse,z*inverse);
  const ao=occlusion?occlusion.getX(i):1;
  color.setXYZ(i,m.color.r*ao,m.color.g*ao,m.color.b*ao);
  // Shift atlas coordinates outside the range occupied by physical
  // finishes so decals join their bottle in the same draw call.
  if(m.pattern==='print')uv.setXY(i,2+uv.getX(i),2+uv.getY(i));
  else uv.setXY(i,r,v);
 }
 g.setAttribute('normal',packed);
 g.setAttribute('color',color);
}

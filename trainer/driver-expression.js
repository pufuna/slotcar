import {DataTexture,MathUtils,Vector3} from 'three';
import {inflateSync} from 'fflate';
import encoded from './driver-face-data.js';

// Eight RGBA texels per anatomical vertex. All heads have the same topology,
// independently of hairstyle, roster identity, skin tone and draw range.
let atlas;
function readAtlas(){
 const raw=inflateSync(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
 const rows=Math.ceil(raw.length/1024);
 const data=new Uint8Array(rows*1024);
 data.set(raw);
 const map=new DataTexture(data,256,rows);
 map.name='driver-expressions';
 map.needsUpdate=true;
 return map;
}

export function expressionState(start){
 return {first:{value:start},weights:{value:new Vector3()}};
}

// Use the session clock and car state only. Camera changes, UI redraws and
// paused frames must not advance any pilot's reaction. x = concentration,
// y = brief surprise followed by recovery, z = relaxation at the finish.
export function react(rig,s,elapsed,cut){
 const w=rig.mesh.material.userData.expression.weights.value;
 const finished=s.finish!=null;
 if(elapsed===0&&finished===rig.finished)return;
 const gain=elapsed<0||finished?1:-Math.expm1(-12*elapsed);
 rig.finished=finished;
 const off=s.out>0;
 const pace=MathUtils.smoothstep(s.v??0,.6,10);
 const load=MathUtils.smoothstep(Math.abs(s.skew??0),.02,.52);
 const character=.91+.085*Math.sin(1.43*rig.id+.5);
 const idle=finished||off||cut||s.servicing||s.clock<s.pitTime||!s.v;
 const work=idle?0:character*(.38*pace+.56*load+.06*pace*load);
 const surprise=off&&!finished?character*MathUtils.smoothstep(s.out,.12,1.11):0;
 const smile=finished?.79*character:0;
 w.x+=gain*(work-w.x);
 w.y+=gain*(surprise-w.y);
 w.z+=gain*(smile-w.z);
}

export function expressionShader(shader,state){
 shader.uniforms.motionAtlas={value:atlas??=readAtlas()};
 shader.uniforms.firstHeadVertex=state.first;
 shader.uniforms.expression=state.weights;
 shader.vertexShader=`
 uniform highp sampler2D motionAtlas;
 uniform int firstHeadVertex;
 uniform vec3 expression;
 vec3 motionKey(ivec2 cell,int k){
  return texelFetch(motionAtlas,cell+ivec2(k,0),0).rgb*255.-128.;
 }
 `+shader.vertexShader.replace('#include <skinnormal_vertex>',`
  vec3 displacement=vec3(0.);
  #ifdef USE_SKINNING
   if(finish.z== -6.&&skinWeight.y==0.&&position.z>.025&&position.y<.168){
    int i=gl_VertexID-firstHeadVertex;
    ivec2 uvKey=ivec2((i%32)*8,i/32);
    float blink=clamp((1.-length(boneMatY[1].xyz))/.915,0.,1.);
    // The full blink already closes the lids. Crossfade the squint
    // locally rather than deforming the same lid twice.
    vec3 drive=expression*(1.-blink*(1.-smoothstep(.006,.014,abs(position.y-.102))));
    vec3 move=motionKey(uvKey,0)*drive.x+motionKey(uvKey,2)*drive.y+motionKey(uvKey,4)*drive.z;
    vec3 normalDelta=motionKey(uvKey,1)*drive.x+motionKey(uvKey,3)*drive.y+motionKey(uvKey,5)*drive.z;
    displacement=move*.000125;
    displacement.yz+=.001*blink*finish.xy;
    objectNormal=normalize(objectNormal+(normalDelta+motionKey(uvKey,6)*blink)/63.);
   }else if(finish.z== -.25){
    // The tips share a jaw anchor. No eyelid or corneal deformation.
    int i=int(finish.y);
    ivec2 cell=ivec2((i%32)*8,i/32);
    displacement=.000125*(motionKey(cell,0)*expression.x+motionKey(cell,2)*expression.y+motionKey(cell,4)*expression.z);
   }
  #endif
  #include <skinnormal_vertex>`).replace('#include <begin_vertex>',
   '#include <begin_vertex>\n transformed+=displacement;');
}

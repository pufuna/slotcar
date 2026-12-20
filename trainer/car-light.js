import {Color,Vector3,Quaternion} from 'three';
import {sunDirection} from './hall-plan.js';

// Filter once on map load. The 5 x 5 footprint represents a single model
// (~17 x 6 cm) in the baked strip. Never cross lane or bridge boundaries.
export function laneLighting({id,lanes,mid,pitch,halfDeck},width,height,pixels){
 const rgb=new Float32Array(lanes*height*4);
 const sun=sunDirection(id);
 const step=pitch*width/(2*halfDeck);
 const radius=Math.max(0,Math.min(2,Math.floor((step-1)/2)));
 const weights=[3,2,1];
 for(let i=0;i<lanes;i++){
  const centre=Math.floor(width*.5+(i-mid)*step);
  for(let j=0;j<height;j++){
   const off=4*(i*height+j);
   let weight=0;
   for(let dy=-2;dy<=2;dy++){
    const row=((j+dy+height)%height)*width;
    for(let dx=-radius;dx<=radius;dx++){
     const w=weights[Math.abs(dx)]*weights[Math.abs(dy)];
     const p=4*(row+centre+dx);
     for(let c=0;c<3;c++)rgb[off+c]+=pixels[p+c]*w;
     rgb[off+3]+=(255-pixels[p+3])*w;
     weight+=w;
    }
   }
   rgb[off+3]/=127*weight;
   for(let c=0;c<3;c++){
    const value=rgb[off+c]/weight;
    // Keep fill from the ceiling and the adjacent lit lanes in the tunnel.
    rgb[off+c]=Math.min(1.54,.21+value*.0118);
   }
  }
 }
 const sample=(i,u,out)=>{
  const row=(u-Math.floor(u))*height-.5,j=Math.floor(row),t=row-j;
  const a=4*(i*height+(j+height)%height),b=4*(i*height+(j+1)%height);
  out.setRGB(rgb[a]+t*(rgb[b]-rgb[a]),rgb[a+1]+t*(rgb[b+1]-rgb[a+1]),
   rgb[a+2]+t*(rgb[b+2]-rgb[a+2]));
  return sun?rgb[a+3]+t*(rgb[b+3]-rgb[a+3]):0;
 };
 sample.sun=sun;
 return sample;
}

// Each car owns a single uniform across its shell, running gear and wheels.
// Changing the watched lane must never relight the rest of the field.
export function bindLaneLight(car){
 const light={value:new Color(1,1,1)};
 const shadow=car.getObjectByName('shadow')?.material.castOffset?.value;
 const inverse=new Quaternion(),ray=new Vector3();
 car.traverse(o=>{
  if(o.material?.laneLight)o.material.laneLight=light;
 });
 car.setLaneLight=(sample,i,u,loose=false)=>{
  if(!sample)light.value.setRGB(1,1,1);
  const direct=sample?sample(i,u,light.value):0;
  if(!shadow)return;
  if(loose||!(direct>0)){shadow.set(0,0,0);return}
  // Project a representative 16 mm high shell onto the local deck.
  ray.fromArray(sample.sun).applyQuaternion(inverse.copy(car.quaternion).invert());
  const h=16/Math.max(.24,ray.y);
  shadow.set(ray.x*h/209,-ray.z*h/103,Math.min(1,direct));
 };
}

// Reuse the underside mask for a feathered shadow in direct sun. The map
// retains its original footprint in the middle of the larger receiver.
export function castSun(material){
 material.castOffset={value:new Vector3()};
 material.onBeforeCompile=shader=>{
  shader.uniforms.castOffset=material.castOffset;
  shader.fragmentShader='uniform vec3 castOffset;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 localUV=(vMapUv-.5)*vec2(1.76,2.52)+.5;
   vec2 edge=abs(localUV-.5);
   float ao=texture2D(map,localUV).a*(1.-smoothstep(.42,.50,max(edge.x,edge.y)));
   if(castOffset.z>.002){
    float swept=0.;
    for(int i=1;i<=4;i++){
     vec2 point=localUV+castOffset.xy*(float(i)*.25);
     vec2 e=abs(point-.5);
     swept+=.25*texture2D(map,point).a*(1.-smoothstep(.42,.50,max(e.x,e.y)));
    }
    ao+=.64*(1.-ao)*swept*castOffset.z;
   }
   vec2 border=abs(vMapUv-.5);
   diffuseColor.a*=ao*(1.-smoothstep(.46,.5,max(border.x,border.y)));
   diffuseColor.rgb=vec3(.008,.009,.011);
  `);
 };
}

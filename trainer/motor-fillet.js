import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
import {solder} from './joint-finish.js';

// A tinned foot must rest on solid stock. Test the outside edge AND
// punched windows. Leave room for the flare and ±0.11 mm of gear setup.
function supported({paths},x,z,r){
 let inside=false;
 for(const loop of paths){
  let [u,v]=loop.at(-1);
  for(const [a,b] of loop){
   const dx=a-u,dz=b-v,d=dx*dx+dz*dz;
   if(d){
    if((b>z)!==(v>z)&&x<u+(z-v)*dx/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/d));
    if((x-u-t*dx)**2+(z-v-t*dz)**2<r*r)return false;
   }
   u=a;v=b;
  }
 }
 return inside;
}

// Work in the motor's angled coordinates, testing the actual centre
// stamping in chassis space. Fit once during assembly, never per frame.
function solderSeat(stock,seat,angle,root,side,half){
 const c=Math.cos(angle),s=Math.sin(angle),{scale,position}=seat;
 const room=.77*Math.max(scale.x,scale.z)+.18;
 const target=half+.28;
 // Search outwards from just beyond the end of the can. A rounded
 // window may push the joint towards the guide or along a narrow rail.
 for(let ring=0;ring<=28;ring++){
  let best,score=Infinity;
  for(let u=-ring;u<=ring;u++)for(let v=-ring;v<=ring;v++){
   if(Math.max(Math.abs(u),Math.abs(v))!==ring)continue;
   const x=root.x+1.32+.34*u,z=side*(target+.34*v);
   if(x<root.x-.54||side*z<half-2.85||side*z>half+6.6)continue;
   if(side*z<half+.5&&x<root.x+1.12)continue;
   const X=position.x+(x*c+z*s)*scale.x,Z=position.z+(z*c-x*s)*scale.z;
   const rank=u*u+v*v;
   if(rank>=score)continue;
   for(const land of stock){
    if(X<land.left+room||X>land.right-room||Z<land.low+room||Z>land.high-room)continue;
    if(supported(land,X,Z,room)){
     score=rank;
     best={pad:[x,(land.y-position.y)/scale.y,z],land};
    }
   }
  }
  if(best){
   const {pad,land}=best;
   // Follow the widest available chord along the actual edge. Leave
   // both shoulders of the flared toe inside the stamped metal.
   for(const span of [2.28,1.94,1.61,1.28,1.03]){
    for(const n of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
     const axis=n*Math.PI/12;
     let fits=true;
     for(const t of [-1,-.72,-.38,0,.38,.72,1]){
      const x=pad[0]+t*span*Math.sin(axis),z=pad[2]+t*span*Math.cos(axis);
      const X=position.x+(x*c+z*s)*scale.x,Z=position.z+(z*c-x*s)*scale.z;
      const r=(.74*Math.sqrt(1-t*t)+.06)*Math.max(scale.x,scale.z)+.17;
      if(Z>land.high-r||Z<land.low+r||!supported(land,X,Z,r)){
       fits=false;break;
      }
     }
     if(fits)return {pad,axis,span};
    }
   }
   return {pad,axis:0,span:.72};
  }
 }
 throw Error('Motor joint outside chassis');
}

// The bottom spreads on the rail, the upper edge wets the curved can.
// Rings are horizontal and taper into an oval along the can at the top.
// Use the same finished profile under the iron and on the complete car.
export function filletGeometry({pad:[x,y,z],root:[a,b,c],axis,span},foot=false){
 const positions=[],indices=[],uv=[],n=foot?8:18;
 // Across a broad cutout leave metal exposed between the two pools
 // of tin. Tuck the narrow middle rings inside the supporting strip.
 const bridge=Math.hypot(a-x,c-z)>3.5;
 const rings=foot?
  [[0,0,.48,span*.82],[.08,.09,.43,span*.82],[.34,.3,.28,1.16],[.73,.72,.28,1.16],[1,1,.25,1.19]]:
  bridge?
  [[0,0,.68,span],[.05,.03,.7,span*.97],[.13,.09,.69,span*.8+.23],[.21,.17,.52,span*.6+.32],
   [.32,.28,.18,.79],[.5,.48,.16,.68],[.73,.72,.18,.89],[.82,.81,.56,1.37],
   [.94,.94,.67,1.51],[1,1,.52,1.34],[1.07,1.06,.28,1.06]]:
  [[0,0,.68,span],[.04,.045,.71,span*.97],[.12,.16,.68,span*.94],[.27,.37,.65,span*.64+.51],
   [.46,.6,.7,span*.36+.96],[.67,.8,.75,1.59],[.86,.94,.66,1.56],[1,1,.5,1.36],[1.07,1.06,.2,1.12]];
 for(const [row,[h,t,rx,rz]] of rings.entries()){
  for(let j=0;j<n;j++){
   const angle=2*Math.PI*j/n;
   const irregular=foot?1:1+.05*Math.sin(3*angle+z+t)+.034*Math.cos(5*angle-3*t);
   const turn=axis*(1-t),u=rx*Math.cos(angle)*irregular,v=rz*Math.sin(angle)*irregular;
   positions.push(x+(a-x)*t+u*Math.cos(turn)+v*Math.sin(turn),
    y-.022+(b-y)*h,z+(c-z)*t+v*Math.cos(turn)-u*Math.sin(turn));
   uv.push(j/n,.17+.83*row/(rings.length-1));
   if(row){
    const l=row*n+j,r=row*n+(j+1)%n;
    indices.push(l-n,l,r-n,r-n,l,r);
   }
  }
 }
 const last=(rings.length-1)*n;
 for(let j=1;j<n-1;j++)indices.push(0,j,j+1,last,last+j+1,last+j);
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

export function fitSolderJoints({shaft,seat,half,width,height,housing,stock,steel,motor}){
 const ends=[-1,1].map(side=>{
  const y=-.65*(housing?housing.height/(2*shaft.userData.mm):height);
  const x=housing?Math.sqrt((housing.outside/shaft.userData.mm)**2-y*y):
   width-3+3*Math.sqrt(1-(y/height)**2);
  const root=[x-.09,y,side*(half-1.42)];
  const end=solderSeat(stock,seat,shaft.rotation.y,new Vector3(...root),side,half);
  return {root,...end};
 });
 shaft.userData.fillets=ends.map(end=>end.pad);
 shaft.userData.seams=ends;
 // Leave the narrow tinned feet behind when the iron lifts the solder.
 for(const end of ends)motor(steel,filletGeometry(end,true));
 for(const end of ends)motor(steel,solder(filletGeometry(end)));
}

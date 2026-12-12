// Plan views in mm, x towards the guide. The two halves of each flexure
// are mirrored about the spine. Windows are open all the way through.
import * as T from 'three';

export function stamping(outline,windows=[],thickness=.82,bevel=.075){
 const points=path=>path.map(([x,z])=>new T.Vector2(x,z));
 const shape=new T.Shape(points(outline));
 for(const hole of windows)shape.holes.push(new T.Path(points(hole)));
 return new T.ExtrudeGeometry(shape,{depth:thickness,bevelThickness:bevel,bevelSize:bevel,
  bevelSegments:1}).rotateX(Math.PI/2).translate(0,thickness,0);
}

export function buildFrame(id,{add,box,steel,brass,titanium,ink,rod,xs,edge,y,rear,ctx}){
 const formula=id==='f132',production=id.startsWith('prod'),open=id==='es24';
 const spring=new T.MeshStandardMaterial({color:0x544d42,metalness:.24,roughness:.36});
 function sheet(material,outline,holes=[],base=.92,h=.82){
  add(material,stamping(outline,holes,h),0,base,0);
  ctx.beginPath();
  for(const path of [outline,...holes]){
   ctx.moveTo(...path[0]);
   for(const p of path.slice(1))ctx.lineTo(...p);
   ctx.closePath();
  }
  ctx.fill('evenodd');
 }
 const collar=(x,z,r,h)=>add(steel,new T.CylinderGeometry(r,r+.31,h,16),x,1.8+h/2,z);
 const tongue=formula?51:64;
 // Neck under the guide nut, with a fork cut down its centre.
 sheet(steel,[[tongue-21,-4],[tongue-15,-6],[tongue-6,-3.3],[tongue,-5],
  [tongue+5,-2],[tongue+5,2],[tongue,5],[tongue-6,3.3],[tongue-15,6],[tongue-21,4]],
  [[[tongue-19,-.6],[tongue-6,-.6],[tongue-6,.6],[tongue-19,.6]]],2,.65);
 if(production){
  const narrow=id==='prod32';
  const cutouts=[1,-1].map(s=>[[-20,7*s],[40,9*s],[43,15*s],[-20,11*s]]);
  if(narrow)cutouts.push([[-21,-3],[40,-3],[46,0],[40,3],[-21,3]]);
  sheet(steel,[[-27,-17],[-23,-18],[44,-18],[53,-15],[56,-5],[56,5],[53,15],[44,18],[-23,18],[-27,17]],
   cutouts);
 }else{
  const w=open?1.55:9.6;
  sheet(steel,[[-24,-w], [29,-w],[tongue-16,-6],[tongue-16,6],[29,w],[-24,w]],
   [[[-19,-.52],[tongue-20,-.52],[tongue-20,.52],[-19,.52]]]);
 }
 for(const s of [-1,1]){
  const side=(m,outline,holes=[],base,h)=>{
   const mirror=path=>path.map(([x,z])=>[x,z*s]);
   sheet(m,mirror(outline),holes.map(mirror),base,h);
  };
  if(production){
   // Folded ears and transverse hinge of the JK-style pan.
   const narrow=id==='prod32',inside=narrow?19.9:18.9;
   side(titanium,[[-38,23],[-30,23],[-27,inside],[44,inside],[51,26],[60,33],[64,39],
    [53,39],[50,35],[42,35],[38,39],[-14,39],[-16,37],[-20,37],[-22,39],[-38,39]],
    [[[-14,25],[31,25],[37,26.5],[-14,26.5]],
     [[44,21],[56,33],[46,32]]]);
   for(const x of [-21,44]){
    side(steel,[[x-2,15],[x+2,15],[x+1,29],[x-1,29]],[],1.89,.36);
    collar(x,21*s,.94,.98);
   }
   for(const x of [-30,-12,31,45]){
    const z=s*(x===45?34:38);
    box(steel,x,3.2,z,3.4,3.1,.68);
    add(steel,rod(1.7,.68),x,4.6,z);
    add(ink,rod(.85,.76),x,4.6,z);
   }
   add(spring,rod(.54,32),-19,2.52,16*s);
  }else if(open){
   // ES-24 has a skeletal central section and two tapered outriggers.
   side(steel,[[-25,12.4],[-14,13.8],[36,15.2],[51,14.4],[54,15.5],[53,18],
    [36,17.4],[13,17.4],[-26,24],[-32,24],[-32,19],[-21,18]],
    [[[-22,18.9],[-6,16.9],[8,17.1],[-22,22]]]);
   side(titanium,[[-38,24],[-24,24],[-20,27],[2,34],[43,37],[53,36],[53,39],[-38,39]],
    [[[-26,27],[-21,28],[-1,35.9],[-27,35.9]]]);
   side(steel,[[33,2],[53,3],[56,7],[56,39],[61,39],[61,40],[53,40],[51,10],[34,6]]);
   side(steel,[[-30,1],[-17,1],[-14,5],[-14,16],[-16,16],[-16,6]],[],1.87,.37);
   box(steel,-19,2.12,s*26,1,.65,23);
   for(const x of [-19,51]){
    box(titanium,x,1.99,s*16,3.8,.51,4);
    collar(x,16*s,.88,1.08);
   }
   for(const x of [-19,39]){
    box(steel,x,1.95,s*37,2,.56,4.4);
    collar(x,37*s,.77,.91);
   }
   box(spring,-21,2.43,s*18,9,.62,.77);
  }else{
   // ES-32 and F1 use a solid floating pan with a long, narrow flex slot.
   const tip=formula?28:51,end=formula?-30:-38,out=edge-1,inner=13.7;
   side(formula?brass:titanium,[[end,17],[end+6,17],[end+9,inner],[tip-6,inner],[tip,17],
    [tip,out-6],[tip-6,out-6],[tip-6,out],[end+10,out],[end+10,out-2],[end+7,out-2],
    [end+7,out],[end,out]],[[[end+11,15],[tip-8,15],[tip-11,15.9],[end+11,15.9]],
    [[-4,out-2],[-4,17.6],[-3,18.6],[-3,out-2]]]);
   for(const z of [10.4,12.1])box(steel,4,1.36,z*s,formula?57:77,.79,.92);
   for(const x of [tip-9,end+13]){
    box(steel,x,2.07,s*11,2,.56,16);
    collar(x,s*12,.91,1.06);
    box(spring,x,2.47,s*11,5,.44,.74);
    add(brass,rod(.74,4),x,2.43,17*s);
   }
   const cross=formula?43:53;
   box(steel,cross,1.34,s*edge/2,4,.86,edge-1);
   box(steel,(cross+tip)/2,1.36,s*(out-7.2),cross-tip+2,.84,2);
   if(formula)box(steel,32,1.4,s*6,20,.89,2);
  }
  // Body tubes, soldered ends and transverse stops on the floating side pans.
  for(const x of xs){
   const length=formula?7.4:open&&x>0?6.8:10.2;
   if(open&&x>0)box(titanium,x,1.35,s*35.4,4,.83,6.6);
   add(brass,rod(.82,length),x,y,s*(edge-1-length/2));
   add(ink,rod(.46,.19),x,y,s*(edge-.98));
   for(const a of [2.4,length-.62]){
    add(steel,new T.SphereGeometry(1,12,8).scale(1.73,1.15,1.15),x,y-.5,s*(edge-a));
   }
  }
  // Rear cradle and folded cheeks. Bearings are flush with the axle holes.
  const z=s*(formula?13:15);
  side(steel,[[rear.x-4,12],[rear.x+3,12],[-25,10],[-19,7],[-19,16],[rear.x-4,16]]);
  const cheek=stamping([[-4,1],[9,1],[7,4],[4,rear.y-1],[3,rear.y+2.5],
   [1,rear.y+3.45],[-2,rear.y+3.45],[-4,rear.y+1]],[],1);
  add(steel,cheek.rotateX(-Math.PI/2),rear.x,0,z+.5);
  add(brass,rod(3.13,3.8),rear.x,rear.y,z);
  add(ink,rod(2.07,4),rear.x,rear.y,z);
  if(formula){
   box(steel,43,4.6,s*14,4,7.2,1.4);
   add(brass,rod(1.81,3.1),43,7.6,s*14);
   add(steel,rod(1.43,2),43,7.6,s*25.55);
  }
 }
 if(!formula)box(steel,rear.x-4,2,0,1.15,2,31);
}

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
   // Euro24 2023, top and underside. The spring rails taper outward
   // at the rear, with an open window between the flexure and side bar.
   side(steel,[[-40,19],[-31,19],[-27,17],[-23,20],[-15,20],[51,14],
    [53,14],[53,16],[-16,22],[-25,23],[-28,22],[-34,22],[-35,24],[-40,24]]);
   side(titanium,[[-40,27],[-35,27],[-34,24],[-26,24],[-23,22],[6,19.5],
    [9,20.2],[-29,36],[-11,38],[23,38],[28,37],[34,37],[37,38],
    [46,38],[50,36],[53,36],[53,39.6],[-39,39.6],[-40,39]],
    [[[-30,29],[-26,29],[-29,33]]]);
   side(steel,[[25,1.4],[46,9],[50,12],[51,10],[51,6],[55,2],[60,2],[60,5],[54,10],
    [54,37],[57,38],[58,36],[60,36],[59,40],[50,40],[50,16],[43,11],[25,3]]);
   side(steel,[[-36,1],[-28,1],[-22,7],[-22,17],[-24,19],[-25,16],[-25,8],[-34,3]],[],1.86,.42);
   box(steel,-21,2.14,s*28.5,1.32,.68,19);
   for(const [x,z] of [[-21,21],[49,15],[-21,38],[49,38]]){
    box(titanium,x,2.02,s*z,4,.54,3.07);
    add(steel,rod(.57,3.7),x,2.69,z*s);
    collar(x,z*s,.66,1.29);
    box(spring,x,3.13,s*z,1.15,.42,3.32);
   }
   box(spring,-26,2.32,s*20,8.4,.51,.82);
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
   const length=formula?7.4:open?(x>0?6.8:8.7):10.2;
   if(open&&x>0)box(titanium,x,1.35,s*35.4,4,.83,6.6);
   add(brass,rod(.82,length),x,y,s*(edge-1-length/2));
   add(ink,rod(.46,.19),x,y,s*(edge-.98));
   for(const a of [2.4,length-.62]){
    const bead=new T.SphereGeometry(1,16,10);
    if(open){
     const p=bead.attributes.position;
     for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      const pool=1+.1*Math.sin(7*u+4*w+x)*Math.cos(6*v+a);
      p.setXYZ(i,u*pool*(1-.38*v),v*pool,w*pool);
     }
     bead.computeVertexNormals();
    }
    add(steel,bead.scale(1.73,1.15,1.15),x,y-.5,s*(edge-a));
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

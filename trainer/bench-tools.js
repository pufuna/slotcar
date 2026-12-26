import * as T from 'three';

// Bench space in mm. Keep the iron and its holder on the same axis.
// z increases towards the pilot. Only the handle and bit lift on hover.
export function solderStation(style,kit){
 const {block,tube,line,add,turn,tag,begin,end,black,rubber,accent,brushed,silver,gold,light}=kit;
 if(style===1){
  // Low desktop controller clear of both the mat and the paint shelf.
  // Leave the iron on its stand and route the strain relief around it.
  const x=404;
  for(const s of [-1,1])for(const z of [-64,31])tube(black,x+s*53,2,z,7,4);
  block(rubber,x,34,-17,130,60,119,6);
  block(black,x,34,43,123,53,9,4);
  block(brushed,422,45,47,72,25,3,1);
  tag(422,45,49,68,22,'320 °C','#06282a','#65ffe7');
  for(const s of [-1,1]){
   for(const y of [12,56])tube(silver,x+s*57,y,48,1.65,1,'z');
   for(let j=0;j<8;j++)block(black,x+s*34,64.1,-54+j*7.5,26,.42,3.8);
   for(let j=0;j<6;j++)block(black,x+s*65,19+j*6,-31,.4,3.2,58);
  }
  tube(silver,365,33,49,15,3,'z');
  tube(black,365,33,56,13.8,14,'z');
  tube(brushed,365,33,63,11.8,2,'z');
  block(light,361,41,64.4,1.55,5,.9,0);
  for(let j=-5;j<=5;j++){
   const a=j*.43;tube(light,365+18*Math.sin(a),33+18*Math.cos(a),47.8,.85,.7,'z');
  }
  tube(silver,435,20,50,9,6,'z');
  tube(rubber,435,20,58,6,14,'z');
  block(brushed,399,20,49,26,18,4,1);
  block(accent,399,20,52,22,15,5,1.5);
  block(light,393,20,54.7,1.6,6,.6);
  tube(light,404,20,54.7,2.4,.4,'z');
  tube(accent,404,20,55,1.6,.4,'z');
  kit.shade(x,.42,-17,168,173);
 }
 const compact=style===2;
 block(black,327,11,163,110,14,167,5);
 block(brushed,327,18,163,103,3,159,1);
 for(const x of [283,371])for(const z of [92,234])tube(silver,x,20,z,2.2,1.5);
 // Rolled lip and a mesh of brass curls in the tip cleaner.
 const bx=compact?351:319;
 turn(silver,bx,19,205,[[0,0],[0,26],[4,28],[20,28],[21,27],[21,25],[16,24],[16,0]]);
 tube(black,bx,35,205,24,2);
 tube(gold,bx,37,205,23,2);
 const loops=kit.live?36:10,wire=new T.TorusGeometry(4.4,.64,4,kit.live?9:6);
 for(let i=0;i<loops;i++){
  const t=i*2.4,r=19*Math.sqrt(i/loops);
  add(i%3?gold:brushed,wire.clone().rotateX(.7+i*.17).rotateY(t),
   bx+r*Math.sin(t),39+(i%4)*.68,205+r*Math.cos(t));
 }
 const tilt=compact?.20:.32,center=compact?44:55;
 const point=(d,h=0)=>[319,center+Math.sin(tilt)*d+Math.cos(tilt)*h,147+Math.cos(tilt)*d-Math.sin(tilt)*h];
 const part=(m,d,len,r,r2=r,sides=20)=>{
  add(m,new T.CylinderGeometry(r2,r,len,kit.live?sides:Math.min(10,sides)).rotateX(Math.PI/2-tilt),...point(d));
 };
 const foot=compact?11:12;
 block(brushed,319,19+(center-foot-19)/2,148,34,center-foot-19,26,2);
 block(rubber,319,21,148,43,4,36,1);
 if(!compact){
  const coil=[];
  for(let i=0;i<=112;i++){
   const a=i*Math.PI/8,t=point(-39+i*.59,8+17*Math.sin(a));
   t[0]+=17*Math.cos(a);coil.push(t);
  }
  line(silver,2.1,...coil);
 }else{
  add(brushed,new T.TorusGeometry(11,2,6,24).rotateX(-tilt),...point(0));
 }
 begin();
 part(silver,-64,28,.8,4);
 part(brushed,-45,10,5.4);
 part(silver,-8,64,5.8);
 part(black,21,10,8);
 part(silver,28,8,9.5,9.5,8);
 part(accent,37,12,10,compact?11:15);
 const grip=compact?10:13;
 part(rubber,62,41,grip);
 for(let i=0;i<7;i++)part(black,45+i*5,2,grip+1);
 part(accent,100,37,grip,grip-2);
 part(black,121,7,grip-2,7);
 part(rubber,131,14,7,4.2);
 for(let i=0;i<4;i++)part(black,126+i*3,1.3,7-i*.7);
 end('repair',11);
 const cable=[point(137),point(154),[334,center+46,314],[365,center+16,319],
  [413,18,288],[431,5,243],[439,4,170]];
 if(style===1)cable.push([439,5,110],[437,9,86],[435,18,74],[435,20,59]);
 else cable.push([423,7,-49],[452,6,-170],[469,6,-319],[477,5,-374],[480,-10,-385],
  [481,-50,-388],[480,-190,-385],[451,-625,-382]);
 line(rubber,3.1,...cable);
 kit.shade(435,.36,207,18,140,.09);
 if(style===1)kit.shade(439,.35,119,15,104);
 kit.shade(bx,19.65,205,69,68);
 kit.shade(319,19.67,148,60,54);
}

// Closed stamped cheeks, cutting bevels, return spring and insulated grips.
export function cutters(kit){
 const {add,tube,line,black,brushed,silver,rubber,accent,begin,end}=kit;
 begin();
 const x=-376;
 for(const s of [-1,1]){
  const face=(material,height,depth,points,bevel)=>{
   const shape=new T.Shape(points.map(([u,z])=>new T.Vector2(s*u,-z)));
   const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel});
   add(material,g.rotateX(-Math.PI/2),x,height,0);
  };
  face(brushed,5,7,[[1.6,110],[9,121],[11,140],[10,151],[20,181],[11,184],[0,157],[-6,150],[-6,140],[1.3,130]],.7);
  face(silver,12.6,.5,[[1.5,110],[8,122],[6,130],[1,133]],.25);
  face(black,12.9,.45,[[1,111],[2.5,122],[1,131]],.12);
  face(accent,2.4,11,[[10,171],[23,166],[25,167],[27,171],[24,178],[25,194],[29,216],[35,239],
   [35,246],[33,251],[29,254],[25,254],[22,252],[19,247],[17,227],[11,195],[10,177]],2.4);
  face(rubber,15.7,.45,[[14,181],[19,180],[23,208],[30,237],[30,244],[28,248],[26,248],[23,244],[19,219],[15,196]],.3);
  for(let j=0;j<5;j++){
   const u=17+j*.78;
   line(black,.64,[x+s*(u-2),16.7,188+j*5],[x+s*(u+2.6),16.7,187+j*5]);
  }
 }
 line(silver,1.2,[x-13,9,179],[x-3,9,167],[x+5,9,167],[x+13,9,179]);
 tube(black,x,9,144,12,10);tube(silver,x,15,144,9,3);
 tube(brushed,x,17,144,5,1.5);
 tube(black,x,18,144,2.7,.7);
 end('repair',10);
}

import * as T from 'three';

// Latvian Slot Production, board photos at latslot.lv. X faces the guide.
// The labelled side is uppermost as on the mounted Auto-Brake Plus.
// Dimensions in millimetres. Keep the two wire pairs outside the adhesive.
export function lspBoard({board,spec,part,combine,metal,frame}){
 const {length:L,width:W,code}=spec;
 const X=L/2,Z=W/2,compact=code==='lsp',plus=code==='plus',fixed=code==='isra';
 const mp=-X+1.01,pp=X-1.28,dz=W/3;
 const chip=[],switches=[],tin=[],ceramic=[],gold=[],drill=[];
 const box=(list,x,z,l,w,h,y=-.4)=>list.push(new T.BoxGeometry(l,h,w).translate(x,y-h/2,z));
 const dot=(list,x,z,r,y)=>list.push(new T.CylinderGeometry(r,r,.023,12).translate(x,y,z));
 const add=(name,geos,m)=>part(board,name,combine(geos),m);
 part(board,'pcb',new T.BoxGeometry(L,.8,W),metal(0x07482d,.17,.45));

 // Plated ends, exposed solder lands and vias. Tiny header pads on
 // both faces belong to Plus. The handout version is fixed at 10°.
 function pad(x,z,length,width){
  for(const y of [.451,-.4])box(gold,x,z,length,width,.051,y);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   dot(drill,x+i*.53,z+j*.69,.096,.46);
  }
 }
 for(const i of [-1,0,1])pad(mp,i*dz,1.98,2.77);
 for(const d of [-1,1])pad(pp,d*(Z-1.53),2.48,2.65);
 for(let j=0;j<3;j++){
  const z=(compact?5.12:4.95)+j*1.72;
  dot(fixed?tin:gold,compact ? .33 : 5.21,z,.57,-.44);
  if(plus)dot(gold,5.21,z,.57,.44);
 }
 for(let i=0;i<5;i++)for(const d of [-1,1]){
  const x=-X+3.16+.86*i;
  dot(drill,x,d*(Z-.53),.14,.41);
  dot(drill,x,d*(Z-1),.14,.41);
 }
 function cap(x,z,l,w,h){
  box(ceramic,x,z,l-.47,w,h);
  for(const d of [-1,1])box(tin,x+d*(l-.25)/2,z,.25,w+.046,h+.05);
 }
 function transistor(x,z,w=3.41){
  box(switches,x,z,w,w,.99,-.48);
  for(const d of [-1,1])for(let i=-1;i<=1;i++)
   box(tin,x+i*.93,z+d*w*.46,.46,.54,.24);
 }
 const m1=mp+2.9,m2=m1+3.78;
 for(let j=-1;j<=1;j++){
  transistor(m1,j*dz);transistor(m2,j*dz);
  // A row of drive packages and the resistors next to the phase switches.
  for(const k of [-1,1]){
   const z=j*dz+k*1.14;
   box(chip,m2+3,z,1.38,1.37,.67);
   for(const a of [-1,1])box(tin,m2+3.55,z+a*.37,.52,.33,.23);
  }
 }
 for(const d of [-1,1]){
  if(!compact)cap(m1+1.86,d*dz/2,3.54,1.78,1.45);
  if(!compact)for(let n=0;n<3;n++)cap(m2+4.57,d*(3.25+n*1.05),1.32,.68,.46);
 }
 const cx=compact?2.16:3.47,cz=compact ? .35 : .5;
 // Small ceramic bypass parts flank the logic and programming pads.
 for(const d of [-1,1]){
  const n=compact?2:4;
  for(let i=0;i<n;i++)for(let j=0;j<3;j++){
   const x=(compact?1.83:.08)+i*1.23;
   cap(x,d*((compact?5.23:5.48)+j*1.24),.92,.58,.42);
  }
 }
 box(chip,cx,cz,3.21,3.21,1,-.48);
 for(let j=-3;j<=3;j++)for(const d of [-1,1]){
  box(tin,cx+j*.39,cz+d*1.72,.22,.71,.18);
  box(tin,cx+d*1.72,cz+j*.39,.71,.22,.18);
 }
 dot(tin,cx-1.15,cz+1.1,.19,-1.49);
 transistor(pp-3.1,Z-2.03,3.22);
 for(let j=0;j<(compact?2:3);j++)cap(pp-3-j*2,-Z+2.1,1.75,3.47,1.45);
 for(const j of [0,1]){
  cap(pp-2.16+j*1.93,-3.86,1.47,1.65,.88);
  cap(pp-2.16+j*1.93,4.24,1.47,1.54,.88);
  for(let k=-2;k<=2;k++)cap(pp-1.81+j*1.73,k*1.01,1.38,.69,.5);
 }
 box(chip,pp-4.25,0,2.13,3.55,.91);
 cap(pp-4.4,4.21,1.48,1.45,1.06);
 for(let k=0;k<4;k++){
  cap(cx-1.32+k*.96,-3.66,.68,1.48,.57);
  cap(cx-1.32+k*.96,3.49,.68,1.19,.47);
 }
 add('mosfets',switches,metal(0x161b23,.16,.51));
 add('logic',chip,metal(0x0e121b,.15,.61));
 add('capacitors',ceramic,metal(0x946339,.35,.42));
 add('terminations',tin,metal(0xb2b1ad,.7,.27));
 add('solder-pads',gold,metal(0xe4b65b,.71,.31));
 add('vias',drill,metal(0x052517,.34,.61));

 // Print a short model legend on the laminate. The underside reads
 // from the motor end after the model is turned over for inspection.
 for(const side of [1,-1]){
  const c=document.createElement('canvas');c.width=1024;c.height=768;
  const g=c.getContext('2d');g.scale(c.width/L,c.height/W);g.translate(X,Z);
  g.lineWidth=.1;g.strokeStyle='#4b8567';
  for(let n=-1;n<=1;n++)for(const d of [-.24,0,.24]){
   const v=n*dz+d;
   g.beginPath();g.moveTo(mp+1,v);g.lineTo(-X+5.25,v);
   g.lineTo(-3,n*3.86+d);g.lineTo(1,n*3.86+d);
   g.lineTo(3,n*2.35+d);g.lineTo(6,n*2.35+d);g.stroke();
  }
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f8f6df';
  if(side===1){
   g.font='bold 2.41px sans-serif';g.fillText('LSP',-3.63,-1.54);
   g.font='bold 1.37px sans-serif';
   g.fillText(compact?'Raivis Edition':fixed?'Production 1/24':plus?'Auto-Brake Plus':'Auto-Brake',-2,1.1,14);
   g.font='bold .8px sans-serif';g.fillText(fixed?'ISRA 2026':plus?'V3.1':compact?'R1.1':'V2.10',X-3.6,0);
   g.font='bold 1.7px sans-serif';g.fillText('+',X-3.85,(Z-1.55)*frame.scale.z);
  }else{
   g.font='bold .57px sans-serif';
   for(let j=0;j<6;j++)g.fillText('Q'+(j+1),j%2?m2:m1,(Math.floor(j/2)-1)*dz-2.37);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const ink=new T.MeshStandardMaterial({map,transparent:true,alphaTest:.4,roughness:.7});
  part(board,'silk',new T.PlaneGeometry(L-.1,W-.1).rotateX(-side*Math.PI/2).translate(0,.405*side,0),ink);
 }
 function padPoint(u,v){
  return new T.Vector3(u,.84,v*frame.scale.z).multiply(board.scale).add(board.position);
 }
 return {phase:j=>padPoint(mp,j*dz),power:sign=>padPoint(pp,sign*(Z-1.53))};
}

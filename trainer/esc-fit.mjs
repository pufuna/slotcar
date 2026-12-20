// node esc-fit.mjs. Test the occupied envelope in board-local millimetres.
import {Box3,Triangle,Vector3} from 'three';
import {frameList,frameDrive,bldc} from './equipment.js';
import {choices,tunedProfile} from './setup.js';
import {buildModel} from './model.js';
import assert from 'node:assert/strict';
const ctx=new Proxy({},{get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};

function fit(car){
 const pcb=car.getObjectByName('esc'),frame=car.getObjectByName('chassis');
 const bounds=new Box3(),tmp=new Box3(),triangle=new Triangle(),hits=new Set();
 car.updateMatrixWorld(true);
 const inv=pcb.matrixWorld.clone().invert();
 pcb.traverse(o=>{
  if(!o.geometry)return;
  o.geometry.computeBoundingBox();
  bounds.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(inv.clone().multiply(o.matrixWorld)));
 });
 const gmin=bounds.min.y;
 bounds.min.y+=.001;
 const pts=[];
 frame.parent.traverseVisible(o=>{
  if(!o.isMesh||o.parent===pcb||o.name==='esc-adhesive')return;
  const g=o.geometry,mat=inv.clone().multiply(o.matrixWorld);
  const pos=g.attributes.position;
  if(!g.boundingBox)g.computeBoundingBox();
  tmp.copy(g.boundingBox).applyMatrix4(mat);
  if(!bounds.intersectsBox(tmp))return;
  // Solder and wires land directly on the PCB. Only the stamped and
  // formed frame portion of a mixed hardware mesh is an obstruction.
  const n=o.name==='hardware'?o.userData.frameCount:g.index?.count??pos.count;
  if(!n)return;
  const at=i=>pts[g.index?g.index.getX(i):i];
  for(let i=0;i<pos.count;i++){
   pts[i]??=new Vector3();
   pts[i].fromBufferAttribute(pos,i).applyMatrix4(mat);
  }
  for(let i=0;i<n;i+=3){
   if(bounds.intersectsTriangle(triangle.set(at(i),at(i+1),at(i+2)))){
    hits.add((o.name||o.parent.name||'body')+'-'+o.material.color?.getHexString());break;
   }
  }
 });
 return [bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z,bounds.max.y-gmin,Array.from(hits).join('|')];
}
let failed=0;
console.log('model,frame,board,body,motor,length_mm,width_mm,height_mm,contacts');
for(const id of ['prod24','prod32','es24','es32','f132','junior24','g7'])for(const [frame] of frameList(id)){
 if(frameDrive(id,frame)==='dc')continue;
 for(const [unit] of bldc[id])for(const board of choices(id,{frame,drive:'bldc',unit}).board[1].slice(1))for(const shape of [0,1,2]){
  const p=tunedProfile(id,null,{frame,drive:'bldc',unit,board,ballast:6,brace:1.6,frontBar:1.3,rearBar:1.3,torsion:1.4},shape);
  assert.equal(p.setup.frame,frame);assert.equal(p.setup.unit,unit);assert.equal(p.setup.board,board);
  const car=buildModel(id,shape?'s'+shape+':mint':'mint',false,null,false,p.setup);
  const [length,width,height,hits]=fit(car);
  console.log([id,frame,board,shape,unit,length.toFixed(2),width.toFixed(2),height.toFixed(2),hits].join(','));
  if(hits||Math.abs(length-p.kit.board.length)>.01||Math.abs(width-p.kit.board.width)>.01)failed++;
 }
}
assert.equal(failed,0);

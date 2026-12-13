// Rebuild the isolated UE scene from trainer/ with Node 22+ after npm ci in
// trainer. Set ELECTRON to a local Electron executable. The packaged game has no JS dependencies.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildSync} from '../../trainer/node_modules/esbuild/lib/main.js';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import * as T from '../../trainer/node_modules/three/build/three.module.js';
import {hall} from '../../trainer/room.js';
import {buildModel} from '../../trainer/model.js';
import {circuit,count,lane} from '../../trainer/track.js';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const course=circuit('ufa'),lanes=Array.from({length:8},(_,i)=>lane(i,course));
const samples=[...lanes.map(l=>l.length)];
for(const l of lanes)for(let i=0;i<count;i++){
 const distance=i*l.length/count;
 samples.push(...l.at(distance),l.roadUV(distance));
}
const trace=Buffer.alloc(samples.length*8);
samples.forEach((v,i)=>trace.writeDoubleLE(v,8*i));
fs.writeFileSync('Content/Stage/Track.bin',trace);
// Bake the actual Chromium canvas transfers including window alpha, fonts and cutlines.
// Import only the drawing modules, no browser connection or running game required.
const dir=fs.mkdtempSync(os.tmpdir()+'/slotlab-');
const files=buildSync({stdin:{contents:`
 import * as T from '../trainer/node_modules/three/build/three.module.js';
 import {hall} from '../trainer/room.js';
 import {buildModel} from '../trainer/model.js';
 T.TextureLoader.prototype.load=()=>new T.Texture();
 const scene=new T.Scene();hall(scene);
 const textures=new Set();
 for(const group of [scene,buildModel('prod24','azure')])group.traverseVisible(o=>{
  if(o.isMesh&&o.material.map&&!['shadow','frame-contact'].includes(o.name))textures.add(o.material.map);
 });
 window.baked=[...textures].map(t=>t.image.toDataURL().split(',')[1]);
`,resolveDir:process.cwd()},bundle:true,write:false});
fs.writeFileSync(dir+'/bake.js',files.outputFiles[0].contents);
fs.writeFileSync(dir+'/bake.html','<!doctype html><meta charset="utf-8"><script src="bake.js"></script>');
fs.writeFileSync(dir+'/main.cjs',`
 const {app,BrowserWindow}=require('electron');
 app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false});await w.loadFile(__dirname+'/bake.html');
  const data=await w.webContents.executeJavaScript('window.baked');
  if(!data)app.exit(1);
  else {require('node:fs').writeFileSync(__dirname+'/images',JSON.stringify(data));app.quit()}
 });
`);
const child=spawnSync(process.env.ELECTRON||'electron',['--headless','--ozone-platform=headless','--disable-gpu','--user-data-dir='+dir+'/profile',...process.argv.slice(2),dir+'/main.cjs'],{timeout:60000});
if(child.status!==0)throw Error(child.error||child.stderr.toString());
const pngs=JSON.parse(fs.readFileSync(dir+'/images'));
fs.rmSync(dir,{recursive:true});
globalThis.document={createElement:()=>({getContext:()=>context})};
const context=new Proxy({},{get:()=>()=>context});
T.TextureLoader.prototype.load=()=>new T.Texture(); // UE provides its own light, don't load the WebGL lightmaps.
const room=new T.Scene();
hall(room,undefined,course);
const car=buildModel('prod24','azure');
const parts=new Map(),maps=new Map(),textures={};
function texture(map){
 if(!maps.has(map)){
  const name='T_Club'+maps.size;
  maps.set(map,name);
  fs.writeFileSync('Art/'+name+'.png',Buffer.from(pngs[maps.size-1],'base64'));
 }
 return maps.get(map);
}
function visit(root,isCar){
 root.updateMatrixWorld(true);
 root.traverseVisible(mesh=>{
  if(!mesh.isMesh||mesh.name==='shadow'||mesh.name==='frame-contact')return;
  let group=isCar?'Car':mesh.layers.mask===2?'Ceiling':'Hall';
  let pivot=new T.Vector3();
  if(isCar){
   for(let p=mesh;p;p=p.parent){
    if(p.name==='rear-wheels'||p.name==='driven-gear'){
     group='Axle';pivot.set(-.051,.00865,0);break;
    }
   }
  }
  const mat=mesh.material;
  const glass=mesh.name==='prod24-glass';
  const bulb=mat.isMeshBasicMaterial&&!isCar&&!mat.transparent;
  let kind=mat.metalness>.25?'Metal':mat.roughness<.36?'Paint':mat.roughness>.74?'Matte':'Satin';
  if(mat.map){
   const key=texture(mat.map);
   kind=glass?'Glass':mesh.name==='prod24-lexan'?'Body':key;
   textures[kind]={image:key,emissive:bulb,mask:mat.transparent||kind==='Body'};
  }else if(bulb)kind='Lamp';
  const k=group+'_'+kind;
  if(!parts.has(k))parts.set(k,{group,kind,vertices:[],indices:[]});
  const part=parts.get(k),base=part.vertices.length/8;
  const g=mesh.geometry,attr=g.attributes,world=mesh.matrixWorld;
  const normalMatrix=new T.Matrix3().getNormalMatrix(world);
  const inward=world.determinant()<0;
  const color=mat.color.getHex(T.SRGBColorSpace);
  const p=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<attr.position.count;i++){
   p.fromBufferAttribute(attr.position,i).applyMatrix4(world).sub(pivot).multiplyScalar(100);
   n.fromBufferAttribute(attr.normal,i).applyMatrix3(normalMatrix).normalize();
   if(n.lengthSq()<.5)n.set(0,1,0);
   const u=(attr.uv?.getX(i)??0)*(mat.map?.repeat.x??1);
   const v=1-(attr.uv?.getY(i)??0)*(mat.map?.repeat.y??1);
   // Three metres, Y up -> Unreal centimetres, Z up. Normals packed as RGB.
   const pack=v=>Math.round((v+1)*127.5);
   part.vertices.push(p.x,p.z,p.y,pack(n.x),pack(n.z),pack(n.y),[u,v],color);
  }
  const at=i=>base+(g.index?g.index.getX(i):i);
  for(let i=0;i<(g.index?.count??attr.position.count);i+=3){
   part.indices.push(at(i),at(i+(inward?2:1)),at(i+(inward?1:2)));
  }
 });
}
visit(room,false);visit(car,true);
if(pngs.length!==maps.size)throw Error("Material order changed");
const buffers=[Buffer.from('UFA1')];
function uint(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);buffers.push(b)}
uint(parts.size);
for(const {group,kind,vertices:v,indices:f} of parts.values()){
 const key=Buffer.from(group+':'+kind);uint(key.length);buffers.push(key);uint(v.length/8);uint(f.length);
 const bytes=Buffer.alloc(v.length/8*28);
 for(let i=0,j=0;i<v.length;i+=8,j+=28){
  const [u,w]=v[i+6],c=v[i+7];
  for(const [k,value] of [v[i],v[i+1],v[i+2],u,w].entries()){
   if(!Number.isFinite(value))throw Error('Invalid vertex '+key);
   bytes.writeFloatLE(value,j+k*4);
  }
  bytes.set([v[i+3],v[i+4],v[i+5],255,c>>16,(c>>8)&255,c&255,255],j+20);
 }
 const index=Buffer.alloc(f.length*4);
 f.forEach((id,i)=>index.writeUInt32LE(id,i*4));
 buffers.push(bytes,index);
 console.log(key.toString(),v.length/8,f.length/3);
}
fs.writeFileSync('Content/Stage/Club.bin',Buffer.concat(buffers));
fs.writeFileSync('Art/materials.json',JSON.stringify(textures,null,2)+'\n');

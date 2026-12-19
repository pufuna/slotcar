// Read static FBX 7.x mesh data only. No scene loader, path resolution,
// media, materials, animation or user-supplied scripts. Compressed arrays
// have both a per-array bound and a cumulative budget before inflation.
import {maxBytes,maxVertices,maxTriangles} from './obj-mould.js';
const magic='Kaydara FBX Binary  \0\x1a\0';
const utf8=new TextDecoder();
export function requireField(ok){
 if(!ok)throw Error('Повреждённая или неполная структура FBX.');
}
export function geometryBudget(){
 let vertices=0,indices=0;
 return function count(key,n){
  if(key==='Vertices'){
   if(n<9||n%3!==0||(vertices+=n/3)>maxVertices)throw Error('Для FBX нужно от 3 до 40 000 вершин с тремя координатами.');
  }else if(!n||(indices+=n)>maxTriangles*3)throw Error('Упростите сетку FBX до 60 000 треугольников.');
 };
}

export function object(scene,kind,ref,title,type){
 if(kind==='Geometry'&&type!=='Mesh')return;
 const key=String(ref);
 requireField(/^-?[0-9]{1,20}$/.test(key)&&typeof title==='string');
 requireField(!scene.models.has(key)&&!scene.meshes.has(key)&&key!=='0');
 const name=title.split('\0',1)[0].replace(/^(Model|Geometry)::/,'').slice(0,120);
 const entry=kind==='Model'?{name,params:new Map()}:{name};
 const table=kind==='Model'?scene.models:scene.meshes;
 requireField(table.size<(kind==='Model'?2048:128));
 table.set(key,entry);
 return entry;
}

async function unpack(input,size){
 const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate'));
 const reader=stream.getReader(),out=new Uint8Array(size);
 let at=0;
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   requireField(at+value.length<=size);
   out.set(value,at);at+=value.length;
  }
  requireField(at===size);
  return out;
 }catch{
  await reader.cancel().catch(()=>{});
  throw Error('Не удалось распаковать координаты или грани FBX.');
 }
}
export async function readBinary(bytes){
 if(bytes.length>maxBytes)throw Error('Максимальный размер файла FBX — 4 МиБ.');
 if(utf8.decode(bytes.subarray(0,23))!==magic)throw Error('Нужен двоичный FBX 7.x. В Blender выберите экспорт FBX.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const version=bytes.length>=27?view.getUint32(23,true):0;
 if(version<7100||version>=7800)throw Error('Поддерживается FBX версий 7.1–7.7.');
 const wide=version>=7500,header=wide?25:13;
 const count=geometryBudget(),scene={models:new Map(),meshes:new Map(),links:[],settings:new Map()};
 let nodes=0;
 function* children({start=27,end=bytes.length}={}){
  for(let offset=start;offset<end;){
   requireField(++nodes<=40000&&offset+header<=end);
   let pos=offset;
   function size(){
    const n=view.getUint32(pos,true);
    if(wide)requireField(view.getUint32(pos+4,true)===0);
    pos+=wide?8:4;
    return n;
   }
   const next=size(),length=size(),n=size(),len=bytes[pos++];
   if(!next){requireField(!length&&!n&&!len);return}
   const data=pos+len;
   requireField(next<=end&&data+n<=next);
   const name=utf8.decode(bytes.subarray(pos,data));
   yield {name,data,length,start:data+n,end:next};
   offset=next;
  }
 }
 function properties(node){
  const values=[];
  let at=node.data;
  function take(n){
   requireField(at+n<=node.start);
   at+=n;return at-n;
  }
  requireField(node.length<=64);
  for(let i=0;i<node.length;i++){
   const type=String.fromCharCode(bytes[take(1)]);
   switch(type){
    case 'S':{
     const n=view.getUint32(take(4),true),p=take(n);
     requireField(n<=8192);
     values.push(utf8.decode(bytes.subarray(p,p+n)));break;
    }
    case 'D':values.push(view.getFloat64(take(8),true));break;
    case 'F':values.push(view.getFloat32(take(4),true));break;
    case 'L':values.push(view.getBigInt64(take(8),true));break;
    case 'I':values.push(view.getInt32(take(4),true));break;
    case 'Y':values.push(view.getInt16(take(2),true));break;
    case 'B':case 'C':values.push(bytes[take(1)]);break;
    default:throw Error('Неизвестный тип свойства FBX.');
   }
  }
  requireField(at===node.start);
  return values;
 }
 async function array(node){
  const p=node.data;
  requireField(node.length===1&&p+13<=node.start);
  const type=String.fromCharCode(bytes[p]);
  requireField(node.name==='Vertices'?type==='d'||type==='f':type==='i');
  const n=view.getUint32(p+1,true),codec=view.getUint32(p+5,true),len=view.getUint32(p+9,true);
  count(node.name,n);
  const width=type==='d'?8:4,raw=bytes.subarray(p+13,node.start);
  requireField(raw.length===len&&(codec===1||codec===0&&len===width*n));
  const data=codec?await unpack(raw,n*width):raw;
  const values=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const read=type==='d'?'getFloat64':type==='f'?'getFloat32':'getInt32';
  const out=type==='i'?new Int32Array(n):new Float64Array(n);
  for(let i=0;i<n;i++)out[i]=values[read](i*width,true);
  return out;
 }
 function attributes(node){
  const map=new Map();
  for(const block of children(node))if(block.name==='Properties70'){
   for(const field of children(block))if(field.name==='P'){
    const [key,,,,...values]=properties(field);
    map.set(key,values);
   }
  }
  return map;
 }
 for(const root of children()){
  if(root.name==='GlobalSettings')scene.settings=attributes(root);
  if(root.name==='Connections')for(const c of children(root)){
   if(c.name!=='C')continue;
   const [kind,child,parent]=properties(c);
   if(kind==='OO')scene.links.push([String(child),String(parent)]);
  }
  if(root.name!=='Objects')continue;
  for(const node of children(root)){
   if(node.name!=='Geometry'&&node.name!=='Model')continue;
   const mesh=object(scene,node.name,...properties(node));
   if(!mesh)continue;
   if(mesh.params)mesh.params=attributes(node);
   else{
    for(const child of children(node))if(child.name==='Vertices'||child.name==='PolygonVertexIndex'){
     requireField(!mesh[child.name]);
     mesh[child.name]=await array(child);
    }
   }
  }
 }
 return scene;
}

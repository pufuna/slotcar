// ASCII FBX stores one comma-separated attribute list per node. Preserve
// IDs as strings (often > 2^53) and consume mesh arrays in one pass.
import {geometryBudget,requireField,object} from './fbx-reader.js';

export function readText(text){
 const scene={settings:new Map(),models:new Map(),meshes:new Map(),links:[]};
 const count=geometryBudget();
 const lexer=/\s+|;[^\r\n]*|"[^"]*"|[:,{}]|[^\s",;:{}]+/y;
 let nodes=0,version,token;
 function next(){
  while(lexer.lastIndex<text.length){
   const match=lexer.exec(text);
   requireField(match);
   const item=match[0];
   if(item[0]!==';'&&!/^\s/.test(item))return item;
  }
  return null;
 }
 function take(expected){
  const t=token;
  requireField(t!==null&&(!expected||expected===t));
  token=next();
  return t;
 }
 function array(mesh,key){
  const length=take();
  requireField(!mesh[key]&&/^\*\d{1,9}$/.test(length));
  const n=Number(length.slice(1));
  count(key,n);
  const coords=key==='Vertices';
  const data=coords?new Float64Array(n):new Int32Array(n);
  take('{');take('a');take(':');
  for(let i=0;i<n;i++){
   if(i)take(',');
   const value=Number(take());
   requireField(coords?Number.isFinite(value):Number.isInteger(value)&&value===(value|0));
   data[i]=value;
  }
  if(token===',')take();
  take('}');
  mesh[key]=data;
 }
 function ignore(){
  let depth=0;
  do{
   const t=take();
   if(t==='{')requireField(++depth<=32);
   else if(t==='}')depth--;
  }while(depth);
 }
 function block(parent,entry){
  while(token!==null&&token!=='}'){
   requireField(++nodes<=40000);
   const key=take();
   take(':');
   if(parent==='Geometry'&&(key==='Vertices'||key==='PolygonVertexIndex')){
    array(entry,key);continue;
   }
   const fields=[];
   if(token!=='{'){
    do{
     if(fields.length)take(',');
     const t=take();
     requireField(fields.length<64&&t.length<=8192);
     fields.push(t[0]==='"'?t.slice(1,-1):t);
    }while(token===',');
   }
   const [id,child,owner]=fields;
   let descend=false,target;
   if(!parent)descend=['FBXHeaderExtension','GlobalSettings','Objects','Connections'].includes(key);
   else if(parent==='FBXHeaderExtension'&&key==='FBXVersion')version=Number(id);
   else if(parent==='Objects'&&(key==='Geometry'||key==='Model')){
    target=object(scene,key,...fields);descend=!!target;
   }else if(key==='Properties70'&&(parent==='GlobalSettings'||parent==='Model')){
    target=entry?.params??scene.settings;descend=true;
   }else if(parent==='Properties70'&&key==='P')entry.set(id,fields.slice(4).map(Number));
   else if(parent==='Connections'&&key==='C'&&id==='OO')scene.links.push([child,owner]);
   if(token==='{'){
    if(descend){take();block(key,target);take('}')}
    else ignore();
   }
  }
 }
 token=next();block();
 requireField(token===null);
 if(!(version>=7100&&version<7800))throw Error('Поддерживается FBX версий 7.1–7.7.');
 return scene;
}

import {Euler,Matrix4,Vector3} from 'three';
import {readBinary} from './fbx-reader.js';
import {readText} from './fbx-text.js';
import {maxBytes,maxVertices,maxTriangles} from './obj-mould.js';

const identity=()=>new Matrix4();
const orders=['ZYX','YZX','XZY','ZXY','YXZ','XYZ'];
function values(props,key,defaultValue){
 const v=props.get(key)??defaultValue;
 if(v.length!==defaultValue.length||!v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e10))throw Error('Проверьте параметры FBX · '+key);
 return v;
}
const scalar=(props,key,fallback=0)=>values(props,key,[fallback])[0];

// FBX geometric transforms affect only the mesh. Children inherit the
// model transform, including pivot compensation and scale inheritance.
function transform(props,parent){
 const vec=k=>values(props,k,[0,0,0]);
 const translate=(k,dir=1)=>identity().makeTranslation(...vec(k).map(x=>x*dir));
 const rotation=(k,order=0)=>{
  if(!orders[order])throw Error('Преобразуйте поворот объекта в Blender перед экспортом.');
  return identity().makeRotationFromEuler(new Euler(...vec(k).map(x=>x*Math.PI/180),orders[order]));
 };
 const scale=k=>{
  const factors=values(props,k,[1,1,1]);
  if(factors.includes(0))throw Error('У объекта FBX нулевой масштаб.');
  return identity().makeScale(...factors);
 };
 const turn=rotation('PreRotation').multiply(rotation('Lcl Rotation',scalar(props,'RotationOrder')))
  .multiply(rotation('PostRotation').invert());
 const size=scale('Lcl Scaling');
 const local=translate('Lcl Translation').multiply(translate('RotationOffset')).multiply(translate('RotationPivot'))
  .multiply(turn).multiply(translate('RotationPivot',-1)).multiply(translate('ScalingOffset'))
  .multiply(translate('ScalingPivot')).multiply(size).multiply(translate('ScalingPivot',-1));
 const geometric=translate('GeometricTranslation').multiply(rotation('GeometricRotation')).multiply(scale('GeometricScaling'));
 if(!parent)return {world:local,turn,size,geometric};
 const origin=new Vector3().setFromMatrixPosition(local).applyMatrix4(parent.world);
 const combined=parent.turn.clone().multiply(turn),inherit=scalar(props,'InheritType');
 let world;
 if(inherit===1)world=parent.world.clone().multiply(local);
 else{
  // RrSs and Rrs apply the child rotation before inherited scaling.
  if(inherit!==0&&inherit!==2)throw Error('Неизвестный тип наследования FBX.');
  const stretch=parent.turn.clone().invert().multiply(parent.world).setPosition(0,0,0);
  if(inherit===2)stretch.multiply(parent.size.clone().invert());
  world=combined.clone().multiply(stretch).multiply(size).setPosition(origin);
 }
 return {world,turn:combined,size,geometric};
}

function triangles(indices,n){
 const faces=[];
 let first,previous,corner=0;
 for(const raw of indices){
  // FBX encodes the last vertex of a polygon as -(index + 1).
  const i=raw<0?-1-raw:raw;
  if(!Number.isInteger(i)||i>=n)throw Error('В FBX отсутствует вершина грани.');
  if(!corner)first=i;
  if(corner>=2){
   if(faces.length>=maxTriangles)throw Error('Упростите FBX до 60 000 треугольников.');
   faces.push([first,previous,i]);
  }
  previous=i;
  if(++corner>64)throw Error('Разбейте многоугольники FBX на треугольники.');
  if(raw<0){
   if(corner<3)throw Error('В грани FBX меньше трёх вершин.');
   corner=0;
  }
 }
 if(corner||!faces.length)throw Error('Незамкнутая или пустая поверхность FBX.');
 return faces;
}
function orientation(xyz,up,forward){
 const vertical=up===2?'z':'y',other=up===2?'y':'z';
 const span=k=>{
  let low=Infinity,high=-Infinity;
  for(const p of xyz){low=Math.min(low,p[k]);high=Math.max(high,p[k])}
  return high-low;
 };
 const side=3-up;
 const axis=span(0)>=span(side)?0:side;
 const negative=Math.abs(forward[axis])>.5?forward[axis]<0:axis===2;
 return vertical+(negative?'-':'+')+(axis===0?'x':other);
}

export async function readFbx(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 if(bytes.length>maxBytes)throw Error('Максимальный размер файла FBX — 4 МиБ.');
 const {settings,meshes,models,links}=bytes[0]===75?await readBinary(bytes):readText(new TextDecoder().decode(bytes));
 const up=scalar(settings,'UpAxis',1);
 if(up!==1&&up!==2||scalar(settings,'UpAxisSign',1)!==1)throw Error('Экспортируйте FBX с вертикальной осью +Y или +Z.');
 const parent=new Map(),instances=new Map(),cache=new Map();
 for(const [child,owner] of links){
  if(!models.has(owner))continue;
  if(meshes.has(child)){
   if(!instances.has(child))instances.set(child,[]);
   instances.get(child).push(owner);
  }else if(models.has(child))parent.set(child,owner);
 }
 function pose(id,depth=0){
  if(!id)return null;
  if(depth>32)throw Error('Упростите иерархию объектов FBX.');
  if(!cache.has(id))cache.set(id,transform(models.get(id).params,pose(parent.get(id),depth+1)));
  return cache.get(id);
 }
 let vertices=0,polygons=0;
 const parts=[];
 for(const [key,mesh] of meshes){
  const {Vertices:coords,PolygonVertexIndex:indices}=mesh;
  if(!coords||!indices)throw Error('В сетке FBX отсутствуют координаты или грани.');
  const faces=triangles(indices,coords.length/3);
  for(const id of instances.get(key)??[null]){
   vertices+=coords.length/3;polygons+=faces.length;
   if(parts.length>=128||vertices>maxVertices||polygons>maxTriangles)throw Error('Экспортируйте только выделенный кузов. Лимит FBX — 40 000 вершин и 60 000 треугольников.');
   const scene=pose(id),matrix=scene?scene.world.clone().multiply(scene.geometric):identity();
   const xyz=[],p=new Vector3();
   for(let i=0;i<coords.length;i+=3){
    p.fromArray(coords,i).applyMatrix4(matrix);
    if(!(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1e10))throw Error('Проверьте координаты вершин FBX.');
    xyz.push(p.toArray());
   }
   const forward=new Vector3(1,0,0).transformDirection(matrix).toArray();
   const name=models.get(id)?.name||mesh.name||'Сетка '+(parts.length+1);
   parts.push({name,xyz,faces,axis:orientation(xyz,up,forward)});
  }
 }
 if(!parts.length)throw Error('В FBX нет полигональной поверхности. Выберите кузов при экспорте.');
 return parts;
}
export function combineMeshes(parts){
 const xyz=[],faces=[];
 for(const mesh of parts){
  const offset=xyz.length;
  for(const p of mesh.xyz)xyz.push(p);
  for(const face of mesh.faces)faces.push(face.map(i=>offset+i));
 }
 return {xyz,faces,axis:parts[0].axis};
}

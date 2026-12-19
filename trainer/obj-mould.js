import {nx,nz,points,encodeMould,decodeMould,heightLimit,trimmedX} from './mould-profile.js';
import {wingSurface} from './wing-shell.js';
import {euroHeight} from './eurosport.js';
import {clubHeight} from './bodies.js';
import {noseSection} from './formula.js';
import {drives} from './drive.js';

// A Wavefront file is read once on the pilot's machine. Discard materials,
// paths, smoothing groups, normals, texture coordinates and all metadata.
// Bounds limit both peak memory and raster work before constructing a mesh.
export const maxBytes=4*1024*1024;
export const maxVertices=40000,maxTriangles=60000;
export function readObj(source){
 if(typeof source!=='string'||source.length>maxBytes)throw Error('Максимальный размер OBJ — 4 МБ.');
 if(source.includes('\0'))throw Error('Нужен текстовый Wavefront OBJ.');
 const xyz=[],faces=[];
 let lines=0;
 for(let line of source.split(/[\r\n]/)){
  if(++lines>320000)throw Error('Слишком много строк в OBJ.');
  line=line.split('#',1)[0].trim();
  if(!/^[vf]\s/.test(line))continue;
  if(line.length>4096)throw Error('Слишком длинная строка OBJ.');
  const fields=line.split(/\s+/);
  if(fields[0]==='v'){
   const v=fields.slice(1,4).map(Number);
   if(v.length!==3||!v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e8))throw Error('Проверьте координаты вершин.');
   if(xyz.length>=maxVertices)throw Error('Упростите сетку до 40 000 вершин.');
   xyz.push(v);
  }else{
   if(fields.length<4||fields.length>65)throw Error('Разбейте многоугольники на треугольники или четырёхугольники.');
   const ids=fields.slice(1).map(token=>{
    const ref=token.split('/',1)[0];
    const n=Number(ref),i=n<0?xyz.length+n:n-1;
    if(!/^[+-]?\d+$/.test(ref)||!Number.isSafeInteger(i)||i<0||i>=xyz.length)throw Error('Грань ссылается на отсутствующую вершину.');
    return i;
   });
   for(let j=2;j<ids.length;j++){
    if(faces.length>=maxTriangles)throw Error('Упростите сетку до 60 000 треугольников.');
    faces.push([ids[0],ids[j-1],ids[j]]);
   }
  }
 }
 if(!faces.length)throw Error('В файле нет поверхности OBJ. Нужны вершины v и грани f.');
 return {xyz,faces};
}

// Tool coordinates in real millimetres. X forward, Y up. For the F1
// fairing the station width follows the elliptical nose at that point.
const tools=new Map();
export function formGrid(id){
 if(tools.has(id))return tools.get(id);
 const sy=drives[id].scale*1000,sx=id==='es32'?.81:sy,sz=id==='es32'?.77:sy;
 const height=id==='g7'?wingSurface:id==='es24'?euroHeight:clubHeight(id,sy/sx);
 const grid=[];
 for(let i=0;i<nx;i++){
  const u=i/(nx-1),x=169*u-85;
  const [at,y,w,h]=noseSection(u);
  for(let j=0;j<nz;j++){
   const v=2*j/(nz-1)-1;
   if(id==='f132')grid.push([at,y+h*Math.sqrt(1-(v*.94)**2),v*.94*w]);
   else grid.push([(id==='es24'||id==='junior24'?trimmedX(x):x)*sx,height(x,v*39)*sy,v*39*sz]);
  }
 }
 tools.set(id,grid);
 return grid;
}
export function writeObj(id,code){
 const height=decodeMould(id,code),mm=drives[id].scale*1000;
 const lines=['# Slotcar Training | '+id+' | millimetres | X nose, Y up | editable upper surface','o '+id];
 for(const [i,[x,y,z]] of formGrid(id).entries())lines.push('v '+[x,y+height[i]*mm,z].map(n=>n.toFixed(5)).join(' '));
 for(let i=0;i<nx-1;i++)for(let j=0;j<nz-1;j++){
  const a=i*nz+j+1;
  lines.push('f '+[a,a+1,a+nz+1,a+nz].join(' '));
 }
 return lines.join('\n')+'\n';
}
const axes={
 'y+x':([x,y,z])=>[x,y,z],'y-x':([x,y,z])=>[-x,y,-z],
 'y+z':([x,y,z])=>[z,y,-x],'y-z':([x,y,z])=>[-z,y,x],
 'z+x':([x,y,z])=>[x,z,-y],'z-x':([x,y,z])=>[-x,z,y],
 'z+y':([x,y,z])=>[y,z,x],'z-y':([x,y,z])=>[-y,z,-x]
};
function bounds(vertices){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const v of vertices)for(let k=0;k<3;k++){
  lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);
 }
 return {lo,span:hi.map((n,k)=>n-lo[k])};
}
export function scanObj(id,{xyz,faces},axis='y+x'){
 if(!Object.hasOwn(axes,axis))throw Error('Выберите ориентацию модели.');
 const grid=formGrid(id),dest=bounds(grid);
 const source=xyz.map(axes[axis]),src=bounds(source);
 if(src.span.some(n=>n<1e-8))throw Error('Плоская сетка. Проверьте высоту и единицы модели.');
 const fit=dest.span.map((n,i)=>n/src.span[i]);
 if(fit[0]/fit[2]>2||fit[2]/fit[0]>2)throw Error('Длина и ширина не подходят. Проверьте направление носа.');
 // Match the footprint in X and Z and use the longitudinal scale for Y.
 const vs=source.map(p=>p.map((n,k)=>dest.lo[k]+(n-src.lo[k])*fit[k===1?0:k]));
 const sheet=new Float64Array(points).fill(-Infinity);
 // Rasterise the topmost triangle at each control point. Only projected
 // heights leave this function, never the source topology.
 for(const [ia,ib,ic] of faces){
  const [x,y,z]=vs[ia],[bx,by,bz]=vs[ib],[cx,cy,cz]=vs[ic];
  const dx=bx-x,dz=bz-z,ex=cx-x,ez=cz-z,det=dx*ez-ex*dz;
  if(Math.abs(det)<1e-9)continue;
  const lo=Math.min(x,bx,cx)-.0001,hi=Math.max(x,bx,cx)+.0001;
  const left=Math.min(z,bz,cz)-.0001,right=Math.max(z,bz,cz)+.0001;
  for(let i=0;i<points;i+=nz){
   const at=grid[i][0];
   if(at<lo||at>hi)continue;
   for(let j=i;j<i+nz;j++){
    const side=grid[j][2];
    if(side<left||side>right)continue;
    const u=((at-x)*ez-(side-z)*ex)/det;
    const v=((side-z)*dx-(at-x)*dz)/det;
    if(u<-.0002||v<-.0002||u+v>1.0002)continue;
    sheet[j]=Math.max(sheet[j],y+(by-y)*u+(cy-y)*v);
   }
  }
 }
 const mm=drives[id].scale*1000;
 let count=0;
 const heights=sheet.map((y,i)=>{
  if(!Number.isFinite(y))return 0;
  count++;return (y-grid[i][1])/mm;
 });
 if(count<points*.45)throw Error('Кузов покрывает меньше 45% формы. Проверьте оси или используйте шаблон.');
 return {heights,count,length:src.span[0],width:src.span[2],height:src.span[1]};
}

// Sculpt a local ridge or depression on top of a scan. Keep the unbaked
// heights until the pilot accepts the draft, to avoid accumulating rounding.
export function pressTool(id,base,{gain=1,front=0,middle=0,sides=0,back=0}={}){
 const mm=drives[id].scale*1000;
 const grid=formGrid(id),ceiling=heightLimit(id);
 const datum=grid.reduce((m,p)=>Math.min(m,p[1]),Infinity);
 const bump=x=>Math.exp(-x*x);
 const heights=base.map((h,i)=>{
  const u=Math.floor(i/nz)/(nx-1),v=Math.abs(2*(i%nz)/(nz-1)-1);
  const c=bump(v/.42);
  const delta=gain*h+(front*bump((u-.77)/.12)*c+middle*bump((u-.45)/.15)*c+
   sides*bump((v-.69)/.25)*bump((u-.57)/.36)+back*bump((u-.21)/.1))/mm;
  // Stay inside the actual render envelope after rounding. Keep the
  // lowest point fixed so an OBJ can be re-imported without a Y offset.
  const lo=Math.ceil((datum-grid[i][1])*5/mm)/5;
  const hi=Math.max(0,Math.floor((ceiling-grid[i][1]/mm)*5)/5);
  return Math.max(lo,Math.min(hi,delta));
 });
 return encodeMould(id,heights);
}

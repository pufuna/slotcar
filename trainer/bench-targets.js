import * as T from 'three';
import {pickTool} from './drawer.js';

// Bounds stay in the coordinate system of the bench at rest. In particular
// pulling out a drawer must not change the target under a stationary mouse.
export function targets(root,tray,o){
 const items=[];
 function add(mesh,action,lift,hinge=0,bounds){
  if(!bounds){
   const b=new T.Box3();
   for(const node of mesh.children)if(node.isMesh){
    const g=node.geometry;if(!g.boundingBox)g.computeBoundingBox();b.union(g.boundingBox);
   }
   bounds=b.expandByScalar(1.6);
  }
  const pos=bounds.getCenter(new T.Vector3());
  if(lift<0)pos.z=bounds.max.z;
  items.push({mesh,action,lift,hinge,bounds,pos,base:mesh.position.clone(),angle:mesh.rotation.y,t:0});
 }
 const box=(x,y,z,w,h,d)=>new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(w,h,d));
 if(tray){
  for(const node of tray.children)if(node.userData.well){
   add(node,node.userData.well,12,0,box(node.position.x,138,42,87,38,235));
  }
 }else{
  for(const node of root.bench.children){
   const tool=node.userData.tool;
   if(tool)add(node,tool.action,tool.travel,tool.hinge);
  }
  add(root.main,'body',12,0,box(0,35,121,176,55,80));
  if(o.extra<5)add(root.spare,'spare',13,0,box(-228,24,126,166,45,103));
  add(root.bench,'inspect',0,0,box(0,12,121,236,23,136));
 }
 const hit=new T.Vector3();
 function pick(ray){
  let nearest=Infinity,item;
  for(const a of items){
   if(!ray.intersectBox(a.bounds,hit))continue;
   const d=hit.distanceToSquared(ray.origin);
   if(d<nearest){nearest=d;item=a}
  }
  if(item||tray)return item;
  const action=pickTool(ray,o,false);
  if(action)return {action};
 }
 function step(active,dt){
  let more=false;
  for(const a of items){
   const wanted=active===a?1:0;
   if(a.t===wanted)continue;
   a.t+=(wanted-a.t)*Math.min(1,dt/140);
   if(Math.abs(wanted-a.t)<.018)a.t=wanted;
   more||=a.t!==wanted;
   const t=a.t*a.t*(3-2*a.t),node=a.mesh;
   node.position.copy(a.base);
   if(a.hinge){
    const r=-Math.sign(a.hinge)*.17*t;
    node.rotation.y=a.angle+r;
    node.position.x+=a.hinge*(1-Math.cos(r))+166*Math.sin(r);
    node.position.z+=a.hinge*Math.sin(r)-166*(1-Math.cos(r));
   }else if(a.lift<0)node.position.z-=a.lift*t;
   else if(a.action==='body'&&node.liftCover)node.liftCover(t*a.lift);
   else node.position.y+=a.lift*t;
  }
  return more;
 }
 return {items,pick,step,reset:()=>step(null,Infinity)};
}

// Mouse hit boxes follow the actual parts. Keyboard and controller focus
// use the projected centre of the same volume, also after orbit and zoom.
export function pointers(canvas,world,invalidate){
 const stage=canvas.parentElement;
 const layer=document.createElement('div'),tip=document.createElement('div');
 layer.className='toolPoints';tip.className='toolTip';tip.hidden=true;
 stage.append(layer,tip);
 let list,current,stamp=0;
 const point=new T.Vector3(),buttons=[];
 function hover(item,x,y){
  if(current!==item){
   current=item;stamp=performance.now();invalidate();
   tip.hidden=!item;
   if(item){
    tip.textContent=world.hint(item.action);
    if(item.action.startsWith('ink-'))tip.style.setProperty('--ink','#'+item.action.slice(4));
    else tip.style.removeProperty('--ink');
   }
  }
  if(item){
   tip.style.left=Math.max(8,Math.min(x+15,canvas.clientWidth-tip.offsetWidth-8))+'px';
   tip.style.top=Math.max(8,Math.min(y-55,canvas.clientHeight-tip.offsetHeight-8))+'px';
  }
 }
 function clear(){hover(null)}
 function set(next){
  list?.reset();list=next;clear();buttons.length=0;layer.replaceChildren();
  if(!list)return;
  const seen=new Set();
  for(const item of list.items){
   const key=item.action;
   if(seen.has(key)||key.startsWith('ink-'))continue;
   seen.add(key);
   const b=document.createElement('button');
   b.type='button';b.dataset.tool=key;b.setAttribute('aria-label',world.hint(key));
   b.onfocus=b.onpointerenter=()=>hover(item,b.offsetLeft,b.offsetTop);
   b.onblur=b.onpointerleave=clear;
   b.onclick=()=>{clear();world.tool(key)};
   buttons.push({b,item});layer.append(b);
  }
 }
 function tick(matrix,lens,w,h){
  if(!list)return;
  const now=performance.now(),dt=Math.max(12,now-stamp);
  stamp=now;
  if(list.step(current,dt*2))invalidate();
  for(const {b,item} of buttons){
   point.copy(item.pos).applyMatrix4(matrix).project(lens);
   b.hidden=Math.abs(point.x)>.98||Math.abs(point.y)>.96||Math.abs(point.z)>1;
   b.style.left=(point.x+1)*w/2+'px';b.style.top=(1-point.y)*h/2+'px';
  }
 }
 return {set,clear,tick,hover,hit:ray=>list?.pick(ray)};
}

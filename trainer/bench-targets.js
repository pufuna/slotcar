import * as T from 'three';
import {adjacentPot} from './pigments.js';
import {pickTool,spareClass} from './drawer.js';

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
   // The door's rails project past the paint and tools. Only the
   // backing panel should intercept picks behind those individual items.
   if(hinge)b.max.z=b.min.z+18;
   bounds=b.expandByScalar(1.6);
  }
  const pos=bounds.getCenter(new T.Vector3());
  if(lift<0)pos.z=bounds.max.z;
  items.push({mesh,action,lift,hinge,bounds,pos,base:mesh.position.clone(),angle:mesh.rotation.y,t:0});
 }
 const box=(x,y,z,w,h,d)=>new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(w,h,d));
 if(tray){
  for(const node of tray.children)if(node.userData.well){
   add(node,node.userData.well,12,0,box(node.position.x,138,42,node.userData.wellWidth-1,38,235));
  }
 }else{
  for(const node of root.bench.children){
   const tool=node.userData.tool;
   if(tool)add(node,tool.action,tool.travel,tool.hinge);
  }
  if(root.removed)add(root.removed,'removed',9);
  add(root.main,'body',12,0,box(0,35,121,176,55,80));
  if(spareClass(o.extra))add(root.spare,'spare',13,0,box(-228,24,126,166,45,103));
  add(root.bench,'inspect',0,0,box(0,12,121,210,23,110));
 }
 const mounted=items.filter(a=>a.mesh.userData.tool?.door);
 for(const a of mounted)a.door=items.find(b=>b.hinge===a.mesh.userData.tool.door);
 const hit=new T.Vector3();
 // A rack is mostly air. A broad box is useful for selecting the rack
 // itself but must not hide a paint pot visible through two empty pins.
 // Check actual triangles only where two tool hits compete. Piece
 // geometries are baked in desk coordinates, before hover transforms.
 const probe=new T.Raycaster(),hits=[];
 const proxy=new T.Mesh();
 function blocks(a,ray,limit){
  probe.ray.copy(ray);
  probe.far=Math.sqrt(limit);
  for(const child of a.mesh.children)if(child.isMesh){
   proxy.geometry=child.geometry;proxy.material=child.material;
   hits.length=0;proxy.raycast(probe,hits);
   if(hits.length)return true;
  }
  return false;
 }
 function pick(ray){
  let nearest=Infinity,item,paint,depth=Infinity;
  for(const a of items){
   if(!ray.intersectBox(a.bounds,hit))continue;
   const d=hit.distanceToSquared(ray.origin);
   if(d<nearest){nearest=d;item=a}
   if(d<depth&&a.action.startsWith('ink-')){depth=d;paint=a}
  }
  if(paint&&item!==paint){
   let best=paint;
   for(const a of items){
    if(!ray.intersectBox(a.bounds,hit))continue;
    const d=hit.distanceToSquared(ray.origin);
    if(d>=depth)continue;
    if(a.mesh.userData.tool&&a.lift>0&&!blocks(a,ray,depth))continue;
    best=a;depth=d;
   }
   return best;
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
  // Paint and keys inherit the swing, while retaining independent lift.
  // Never move their pick volumes with the door.
  for(const a of mounted){
   const door=a.door.mesh;
   a.mesh.position.x=a.base.x+door.position.x-a.door.base.x;
   a.mesh.position.z=a.base.z+door.position.z-a.door.base.z;
   a.mesh.rotation.y=a.angle+door.rotation.y-a.door.angle;
  }
  return more;
 }
 return {items,pick,step,reset:()=>step(null,Infinity)};
}

// Mouse hit boxes follow the actual parts. Keyboard and controller focus
// use the projected centre of the same volume, also after orbit and zoom.
export function pointers(canvas,world,invalidate){
 const stage=canvas.parentElement;
 const layer=document.createElement('div');
 layer.className='toolPoints';stage.append(layer);
 let list,current,selectedInk,stamp=0;
 const point=new T.Vector3(),buttons=[];
 const title=item=>[item.mesh?.userData?.tool?.label,world.hint(item.action)].filter(Boolean).join(' · ');
 function hover(item){
  if(current===item)return;
  current=item;stamp=performance.now();invalidate();
 }
 function clear(){hover(null)}
 function set(next){
  list?.reset();list=next;clear();buttons.length=0;layer.replaceChildren();selectedInk=null;
  if(!list)return;
  const seen=new Set();
  for(const source of list.items){
   const key=source.action;
   // One keyboard stop per action, including a single roving stop for all paints.
   const item=key==='body'?list.items.findLast(i=>i.action===key):
    key==='gear'?list.items.find(i=>i.action===key&&i.lift>0)??source:
    list.items.find(i=>i.action===key&&i.mesh.userData.tool?.label)??source;
   if(seen.has(key))continue;
   seen.add(key);
   const b=document.createElement('button');
   b.type='button';b.dataset.tool=key;b.setAttribute('aria-label',title(item));
   if(key.startsWith('ink-')){
    b.dataset.ink='#'+key.slice(4);
    b.style.setProperty('--ink',b.dataset.ink);
    selectedInk??=b;b.tabIndex=b===selectedInk?0:-1;
    b.onkeydown=e=>{
     if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
     e.preventDefault();
     adjacentPot(b,e.key==='ArrowRight'?1:-1).focus({preventScroll:true});
    };
   }
   b.onfocus=()=>{
    if(b.dataset.ink){selectedInk.tabIndex=-1;selectedInk=b;b.tabIndex=0}
    hover(item);
   };
   b.onpointerenter=()=>hover(item);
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
   const x=(point.x+1)*w/2,y=(1-point.y)*h/2;
   b.style.left=x+'px';b.style.top=y+'px';
  }
  if(selectedInk?.hidden){
   const next=adjacentPot(selectedInk,1);
   selectedInk.tabIndex=-1;selectedInk=next;next.tabIndex=0;
  }
 }
 return {set,clear,tick,hover,hit:ray=>list?.pick(ray)};
}

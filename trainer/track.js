// Coordinates traced from the Ufa SYuT passport, using the start arrow for direction.
// Drawing reference: https://slotracing.ru/wp-content/uploads/2024/05/pasport_trassi_ufa_bakalinskaia_64.jpg
// X increases to the right, Z towards the pilots. Distances after scaling in metres.
export const colors=['#e52a30','#fcfcf7','#1baf7c','#ff8212','#2382df','#ffd322','#9d3bb5','#1b1b20'];
export const count=2400;
const center=[];
let pen=[424,371];
function segment(c,d,b){
 const a=pen;
 for(let i=0;i<120;i++){
  const t=i/120,v=1-t;
  center.push(a.map((x,j)=>v*v*v*x+3*v*v*t*c[j]+3*v*t*t*d[j]+t*t*t*b[j]));
 }
 pen=b;
}
function line(x,z){
 const p=pen;
 segment([(2*p[0]+x)/3,(2*p[1]+z)/3],[(p[0]+2*x)/3,(p[1]+2*z)/3],[x,z]);
}
line(377,371);
segment([351,371],[331,352],[331,327]);
line(331,290);
segment([331,254],[301,227],[264,227]);
segment([212,227],[181,279],[208,324]);
line(272,424);
segment([281,438],[294,444],[311,444]);
line(673,444);
segment([685,444],[695,440],[705,432]);
line(819,338);
segment([870,295],[837,218],[773,226]);
line(478,260);
segment([418,267],[406,174],[474,174]);
line(617,174);
segment([644,174],[663,192],[663,218]);
line(663,328);
segment([663,378],[609,407],[558,379]);
segment([550,375],[542,371],[531,371]);
line(424,371);
function lengths(points){
 let d=[0];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  d.push(d[i]+Math.hypot(...a.map((v,j)=>v-b[j])));
 }
 return d;
}
function sample(points,distance,n){
 let j=0;
 return Array.from({length:n},(_,i)=>{
  const at=i*distance.at(-1)/n;
  while(distance[j+1]<at)j++;
  const f=(at-distance[j])/(distance[j+1]-distance[j]);
  return points[j].map((x,k)=>x+f*(points[(j+1)%points.length][k]-x));
 });
}
const distance=lengths(center);
const plane=sample(center,distance,count);
const elevation=(i)=>{
 // The plan indicates which section crosses over, elevations are estimates.
 const s=i*36.5/count;
 const u=Math.max(0,Math.min(1,(s-25.6)/3.2,(35.8-s)/2.9));
 return .21*u*u*(3-2*u);
};
let scale=36.5/distance.at(-1);
for(let pass=0;pass<3;pass++){
 const length=lengths(plane.map(([x,z],i)=>[x*scale,elevation(i),z*scale])).at(-1);
 scale*=36.5/length;
}
export const road=plane.map(([x,z],i)=>{
 const a=plane[(i+count-1)%count],b=plane[(i+1)%count];
 const head=Math.atan2(b[1]-a[1],b[0]-a[0]);
 return {x:(x-520)*scale,y:elevation(i),z:(z-310)*scale,nx:-Math.sin(head),nz:Math.cos(head)};
});
export function edge(i,off,h=0){
 const p=road[(i+count)%count];
 return [p.x+off*p.nx,p.y+h,p.z+off*p.nz];
}
export function lane(index){
 const path=road.map((_,i)=>edge(i,(index-3.5)*.12));
 const d=lengths(path),length=d.at(-1);
 const pts=sample(path,d,count);
 function at(s){
  const u=(s/length%1+1)%1*count,j=Math.floor(u)%count,f=u-Math.floor(u);
  const a=pts[j],b=pts[(j+1)%count];
  return a.map((v,i)=>v+(b[i]-v)*f);
 }
 function pose(s){
  const p=at(s),a=at(s-.04),b=at(s+.04);
  const yaw=Math.atan2(b[2]-a[2],b[0]-a[0]);
  const k=2*(Math.sin(yaw)*(p[0]-a[0])-Math.cos(yaw)*(p[2]-a[2]))/.04**2;
  return {p,yaw,k,slope:(b[1]-a[1])/.08};
 }
 return {length,at,pose};
}

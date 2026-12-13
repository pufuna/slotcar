// Slotcar Pico B. Ergonomic fit model only. Units mm.
// Export cheek, reverse and paddle once each. Thumb side seen from +Z.
// Section station: Y, left and right X, half-thickness, superellipse exponent.
part="assembled"; // [assembled,cheek,reverse,paddle]
travel=0; // [0:0.01:1]
$fn=64;
N=80;
pivot=[-7,12];
fix=[[pivot[0],pivot[1]],[-7,22],[-45,81],[32,81],[61,-83]];
rows=[
 [-94,55,67,6,.86],[-93,49,74,10,.85],[-91,45,79,13,.83],
 [-88,43,80,14,.82],[-83,42,80,14.4,.81],[-75,39.6,77.4,14.8,.82],
 [-65,36,74.2,15.2,.84],[-55,32.4,71,15.5,.87],[-45,29.3,67.1,15.6,.88],
 [-35,26.8,62.2,15,.88],[-28,24.8,58.4,14.3,.89],[-23,23.5,56.5,13.8,.9],
 [-18,22.5,55.8,13.5,.9],[-14,21.8,56.2,13.4,.9],[-10,21,57.5,13.6,.89],
 [-7,20.2,59.2,13.8,.87],[-5,19.5,59.6,14,.84],[-3,18.3,58.4,14,.81],
 [-1,16.3,55.9,14,.79],[0,14.5,54.6,14,.75],
 [1,11,53.4,14,.7],[1.3,-13,53,14,.68],[2,-16,52.4,14.1,.64],
 [4,-18.7,50.7,14.3,.6],[7,-20.4,49,14.5,.54],[12,-22.7,46.6,14.6,.48],
 [18,-25.5,44.4,14.7,.45],[26,-29.3,41.5,14.8,.41],
 [35,-33.5,38,14.9,.37],[41,-36.3,36,14.9,.37],[47,-39,33,14.9,.37]];
function pw(v,p)=sign(v)*pow(abs(v),p);
function ring(a,i)=let(t=i*360/N)[(a[1]+a[2])/2+(a[2]-a[1])/2*pw(cos(t),a[4]), a[0], a[3]*pw(sin(t),a[4])];
module handle(){
  polyhedron(points=[for(a=rows,i=[0:N-1])ring(a,i)],
    faces=concat([[for(i=[N-1:-1:0])i]],
    [for(j=[0:len(rows)-2],i=[0:N-1])each
      let(k=j*N+i,l=j*N+(i+1)%N)[[k,l,l+N],[k,l+N,k+N]]],
    [[for(i=[0:N-1])(len(rows)-1)*N+i]]),convexity=8);
}
module face(){
 hull() for(x=[-46,33],y=[41,81],s=[-1,1])
  translate([x,y,s*13])cylinder(h=4,r1=s<0?5:7,r2=s>0?5:7,center=true);
 hull() for(x=[-46,33],y=[41,81]) translate([x,y,0])cylinder(h=26,r=7,center=true);
}
module body(){
 difference(){
  union(){handle();face();}
  translate([-55,-40,-5.45])cube([70,69,10.9]);
  for(p=fix)translate(p)cylinder(d=3.35,h=46,center=true);
 }
}
module cheek(){
 intersection(){body();translate([-100,-110,0])cube([200,210,25]);}
}
// Index finger contacts the concave left contour. The stop pin follows an arc.
module paddle(){
 difference(){
  linear_extrude(10,center=true)offset(r=1.25)offset(delta=-1.25)polygon([
   [-7.7,1],[-7.7,11],[-6,14],[6,14],[7.7,11],[7.7,0],
   [6,-6],[5.3,-14],[4.3,-20],[2.5,-25],[-.4,-30],[-5,-35],[-9,-38],
   [-12,-38],[-12.5,-36.6],[-10,-32],[-8,-27],[-6.9,-22],[-6.5,-17],[-6.8,-12],[-7.7,-6]]);
  cylinder(d=3.3,h=16,center=true);
  for(a=[-29:1:-1])hull()for(b=[a,a+1])rotate([0,0,b])translate([0,10,0])cylinder(d=3.4,h=16,center=true);
 }
}
if(part=="cheek")cheek();
if(part=="reverse")mirror([1,0,0])cheek();
if(part=="paddle")translate([0,0,5])paddle();
if(part=="assembled"){
 color("#293144")body();
 color("#ed4026")translate(pivot)rotate([0,0,29*travel])paddle();
 for(p=fix)color("silver")translate(p)cylinder(d=3,h=31,center=true);
}

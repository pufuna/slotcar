// Slotcar Pico rev A. Units mm. Origin is the bottom left of the top box.
// Adjust bores to measured parts, print a test fit first.
part="assembled"; // base, cover, lever, coupon
shaft=6.15; flat=2.60; // D profile, set flat >= shaft/2 for round
pot=7.25; key=7.25; toggle=6.5; led=3.35;
$fn=64;
h=36; skin=2.6; wall=2.4;
bolts=[[6,6],[114,6],[6,74],[114,74],[71,-90],[101,-90]];
pivot=[46,22]; stops=[10.26,16];
module outline(){
  union(){
    translate([8,8])offset(r=8)square([104,64]);
    translate([76,-91])offset(r=9)square([20,96]);
  }
}
module hole(x,y,d){ translate([x,y,-1])cylinder(h=h+6,d=d); }
module bolts_holes(){for(p=bolts)hole(p[0],p[1],3.4);}
module base(){
 difference(){
  union(){
   linear_extrude(h)difference(){outline();offset(delta=-wall)outline();}
   linear_extrude(skin)outline();
   for(p=bolts)translate(p)cylinder(h=h,d=8);
  }
  bolts_holes();
  hole(pivot[0],pivot[1],pot);
  for(i=[-1,1])hole(pivot[0]+i*stops[0],pivot[1]-stops[1],3.2);
  // USB cable, open at split line. Secure strain relief to internal pad.
  translate([79,-101,h-11])cube([14,6,12]);
 }
}
module cover(){
 difference(){
  linear_extrude(skin)outline();
  bolts_holes();
  for(x=[24,60,96])hole(x,62,pot);
  for(i=[0:6])hole(33+9*i,39,led);
  for(x=[16,104])hole(x,39,key);
  for(x=[14,29])hole(x,18,toggle);
  for(x=[71,87,103])for(y=[10,24])hole(x,y,key);
 }
}
module shaftHole(){
 intersection(){hole(0,0,shaft);translate([-6,-6,-2])cube([12,6+flat,20]);}
}
module lever(){
 difference(){
  union(){
   cylinder(d=16,h=9);
   translate([-4,-33,0])cube([8,33,9]);
   hull(){for(y=[-32,-53])translate([0,y,0])cylinder(d=12,h=9);}
  }
  shaftHole();hole(0,-32,2.4);
 }
}
if(part=="base")base();
if(part=="cover")cover();
if(part=="lever")lever();
if(part=="coupon")difference(){
 cube([62,14,skin]);translate([7,7,0])shaftHole();
 hole(19,7,pot);hole(31,7,key);hole(43,7,toggle);hole(55,7,led);
}
if(part=="assembled"){
 color("#344259")base();
 color("#53637b")translate([0,0,h])cover();
 color("#ff6148")translate([pivot[0],pivot[1],-13])rotate([0,0,-15])lever();
}

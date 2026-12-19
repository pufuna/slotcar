import {shapedHeight,trimmedX} from './mould-profile.js';

// Closed junior prototype. Slot Racing Shop OLEG 0123T, homologated
// ARX-05. x, roof/spine, channel, fender, edge and canopy half width.
// Loft stations are approximations, not measured mould sections.
export const dpi=[
 [-85,34.35,34.35,34.35,34.35,6],[-80,30,30,30,30,6],
 [-70,26.8,24.1,25,24.5,6],[-59,25,21.5,23.5,23,7],
 [-50,24.5,20.7,23.5,22,7],[-40,25,17.4,22,20,7.8],
 [-31,26.5,14,20,18.3,9],[-21,28.3,13,18.3,17.6,11],
 [-13,29.4,12.5,17.9,17.2,12],[-4,29.6,12.2,17.2,16.9,13],
 [4,29.2,12.2,17,16.8,13.3],[13,26.8,11.9,17.1,16.6,13.1],
 [22,20.6,11.4,16.9,16.7,12.2],[30,14.4,10.8,16.7,16.6,10.7],
 [36,13,10,16.6,16.5,10],[46,12,9.3,16.6,16.5,10],
 [57,10.7,8.5,16.6,16.5,10],[63,9.65,7.7,15.2,14.9,10.3],
 [70,7.6,6.6,11.5,11,11],[76,5.1,4.4,6.6,6.4,13],
 [81,2.4,2.4,2.6,2.6,16],[84,1.65,1.65,1.65,1.65,18]
];
const smooth=(n,a,b)=>{
 const t=Math.max(0,Math.min(1,(n-a)/(b-a)));
 return t*t*(3-2*t);
};
const bell=n=>Math.exp(-n*n);
export function dpiTop([x,h,floor,fender,edge,w],z){
 const c=1-smooth(z,w-5,w+5);
 const crest=31-9*smooth(x,-34,36);
 const shoulder=smooth(z,crest-6,crest+3);
 const outer=fender+(edge-fender)*smooth(z,34,39);
 const arch=floor+shoulder*(outer-floor);
 let y=arch+c*(h-arch);
 const inboard=smooth(x,-76,-63)*(1-smooth(x,64,78));
 y+=inboard*(.39*bell((z-37.6)/1.44)+.57*bell((z-4.1)/1.1)*(1-smooth(x,-28,-14)));
 // Waist and door return are pressed into the continuous lexan.
 const door=((x+1)/23)**6+((z-13.6)/4.3)**4;
 y-=.43*bell((door-1)/.32);
 y-=1.1*bell(z/12)*smooth(x,-71,-65)*(1-smooth(x,-48,-36));
 return y;
}

export function dpiGauge(shape,clearance,rideHeight){
 const height=shapedHeight('junior24',shape,(row,z)=>dpiTop(row,Math.abs(z)));
 const measure=(row,z)=>rideHeight('junior24',trimmedX(row[0]),height(row,z),clearance);
 const arches=dpi.filter(([x])=>x>=36&&x<=57).flatMap(r=>[-33,33].map(z=>measure(r,z)));
 return {shellLength:trimmedX(84)-trimmedX(-85),archLow:Math.min(...arches),archHigh:Math.max(...arches),
  roof:measure(dpi.find(([x])=>x===-4),0),sideWindow:42};
}

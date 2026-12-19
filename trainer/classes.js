import {production32Scale} from './drive.js';

// Provisional effective accelerations and cornering limits, in SI units.
// Rear grip and downforce are independent of straight-line performance.
export const classes=[
 {id:'es24',name:'ES-24',color:'#ff4427',power:60.6,emf:2.36,grip:93,aero:.18,braking:6.14,scale:1},
 {id:'es32',name:'ES-32',color:'#26e1d3',power:52.4,emf:2.41,grip:79,aero:.14,braking:5.81,scale:.82},
 {id:'prod24',name:'Production-24',color:'#398bff',power:36.4,emf:2.58,topEnd:{from:.7,power:50,emf:2.92},grip:80,aero:.142,releaseLimit:.0045,braking:5.36,scale:1},
 {id:'prod32',tyres:'black',name:'Production-32',color:'#ff4495',power:34.7,emf:2.19,grip:68,aero:.105,braking:5.1,scale:production32Scale},
 {id:'f132',name:'F1-32',color:'#ffcc0e',power:43.2,emf:2.27,grip:58,aero:.08,braking:5.51,scale:.87},
 // Hawk with the open prototype body. Mass and downforce remain estimates.
 {id:'junior32',name:'ES-32U',color:'#a5fa0e',power:34.7*33/32,emf:2.19*(33/32)**2,grip:69,aero:.129,braking:5.1*(33/32)**2,scale:production32Scale},
 // The 100 g S16D with 8/35 is the reference, including its 4 g can
 // increment. No Production-24 high-trigger correction on a group 16.
 // Preserve the D-can no-load angular speed across both gearbox ratios.
 {id:'junior24',name:'ES-24U',color:'#8332e8',power:36.4*9/8/.83*.96,emf:2.58*(9/8/.83)**2*.96,grip:76,aero:.151,releaseLimit:.0049,braking:5.36*(9/8/.83)**2*.96,scale:1},
 // Wing car reference. Both drag and downforce grow with speed squared.
 {id:'g7',name:'G-7',color:'#f57418',power:105,emf:2.94,grip:96,aero:.49,drag:.048,braking:7.8,scale:1}
];
// The compound changes the available tyre force for both mechanical
// and aerodynamic loading. Motor, gearing and tyre diameter stay fixed.
const prod32=classes.find(c=>c.id==='prod32');
const coloured={...prod32,tyres:'colour',grip:prod32.grip*.9,aero:prod32.aero*.9};
export function raceProfile(id,tyres){
 if(id==='prod32'&&tyres==='colour')return coloured;
 return classes.find(c=>c.id===id);
}
// Preserve older records. Compare only laps on the same layout.
const revisions={ufa:5,orsk:11,anaconda:6,kuznetsk:7,umelets:11};
export const recordKey=(id,lane,venue='ufa',tyres)=>'best-'+venue+'-v'+(revisions[venue]??4)+'-'+id+'-'+lane+
 (id==='prod32'&&tyres==='colour'?'-colour':'');

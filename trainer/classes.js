import {production32Scale} from './drive.js';

// Provisional effective accelerations and cornering limits, in SI units.
// Rear grip and downforce are independent of straight-line performance.
export const classes=[
 {id:'es24',name:'ES-24',color:'#ff4427',power:60.6,emf:2.36,grip:93,aero:.18,braking:6.14,scale:1},
 {id:'es32',name:'ES-32',color:'#26e1d3',power:52.4,emf:2.41,grip:79,aero:.14,braking:5.81,scale:.82},
 {id:'prod24',name:'Production-24',color:'#398bff',power:36.4,emf:2.58,grip:80,aero:.142,releaseLimit:.0045,braking:5.36,scale:1},
 {id:'prod32',name:'Production-32',color:'#ff4495',power:34.7,emf:2.19,grip:68,aero:.105,braking:5.1,scale:production32Scale},
 {id:'f132',name:'F1-32',color:'#ffcc0e',power:43.2,emf:2.27,grip:58,aero:.08,braking:5.51,scale:.87}
];
// Preserve older records. Compare only laps on the same layout.
const revisions={orsk:8,anaconda:6,kuznetsk:7,umelets:8};
export const recordKey=(id,lane,venue='ufa')=>'best-'+venue+'-v'+(revisions[venue]??4)+'-'+id+'-'+lane;

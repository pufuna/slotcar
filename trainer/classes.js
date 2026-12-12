// Effective coefficients in SI units. The Ufa sheet constrains overall pace only.
// Preserve the drive/turn balance within each profile: for a pace factor q,
// power and grip scale by q², emf and braking by q. Drag and slopes stay fixed.
// ES-24 and Production-32 use the pace factor of the other car in their family.
export const classes=[
 {id:'es24',name:'ES-24',color:'#ff4427',power:60.6,emf:2.36,grip:85.4,aero:.18,braking:6.14,scale:1},
 {id:'es32',name:'ES-32',color:'#26e1d3',power:52.4,emf:2.41,grip:77.2,aero:.155,braking:5.81,scale:.82},
 {id:'prod24',name:'Production-24',color:'#398bff',power:40.5,emf:2.24,grip:69.4,aero:.115,braking:5.36,scale:1},
 {id:'prod32',name:'Production-32',color:'#ff4495',power:34.7,emf:2.19,grip:63.6,aero:.10,braking:5.1,scale:.8},
 {id:'f132',name:'F1-32',color:'#ffcc0e',power:43.2,emf:2.27,grip:55.8,aero:.08,braking:5.51,scale:.87}
];
// Keep previous records intact but compare only laps with the same physics.
export const recordKey=(id,lane)=>'best-ufa-v2-'+id+'-'+lane;

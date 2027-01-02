// §4.3 and §4.8 share stamped 1:32 frames, bearings and the JK Hawk.
// Body, tyre options, transmission rules and scoring remain class-specific.
export const hawkClass=id=>id==='prod32'||id==='junior32';
export const brushlessInClubOnly=id=>hawkClass(id)||id==='junior24';
// A bent two-ear bracket with a pair of feet is visible with the motor removed.
export const foldedForkClass=id=>hawkClass(id)||id==='g7'||id==='junior24'||id==='es24'||id==='es32';
// Slot Racing Shop lists the solder-in BSR fork for the 4" JK Aeolos.
// The C26T differs by its side pan. Both use the same centre stamping.
export const aeolosConversion=(id,frame)=>id==='prod24'&&(frame==='c26'||frame==='c26t');
export const productionFrameClass=id=>id==='prod24'||hawkClass(id);
// Includes the laminate frame only for shared can, shaft and spur fittings.
export const canDriveClass=id=>productionFrameClass(id)||id==='junior24';
// The 1/32 Salon uses a full-size X-12 C-can in a Euro chassis.
export const salon12=(id,frame)=>id==='es32'&&frame==='salon';

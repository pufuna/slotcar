// §4.3 and §4.8 share stamped 1:32 frames, bearings and the JK Hawk.
// Body, tyre options, transmission rules and scoring remain class-specific.
export const hawkClass=id=>id==='prod32'||id==='junior32';
export const productionFrameClass=id=>id==='prod24'||hawkClass(id);

// Nominal dimensions in mm for our F1-32 builds. The carrier and pan
// outlines are scaled from photographs, not factory drawings.
export const frontAxle={x:43,radius:7.6,width:5.5,edge:33};
export const panEdge=25.7;
export const axleStand=16.55;
const frames={
 horky:{tail:-30,tip:29,pins:[-25,17]},
 dubick:{tail:-32,tip:31,pins:[-23,22]},
 mack:{tail:-33,tip:32,pins:[-26,15]}
};
export const formulaParts=frame=>frames[frame]??frames.horky;

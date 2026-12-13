// Feed the exact C++ trigger stream to the shipping JS integrator.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Session} from '../../trainer/simulation.js';
import {classes} from '../../trainer/classes.js';
const sessions=Array.from({length:16},(_,i)=>new Session(i%8,classes.find(p=>p.id==='prod24')));
let max=0,steps=0;
for(const row of readFileSync(0,'utf-8').trim().split('\n')){
 const [id,gas,s,v,drift,wheel,offs]=row.split(' ').map(Number);
 const game=sessions[id];game.tick(gas);steps++;
 max=Math.max(max,Math.abs(s-game.s),Math.abs(v-game.v),Math.abs(drift-game.drift),Math.abs(wheel-game.wheelTravel));
 assert.equal(offs,game.offs);
 assert.ok(max<.00001,'Replay diverged at '+steps+': '+max);
}
assert.ok(steps>20000);
console.log({steps,max});

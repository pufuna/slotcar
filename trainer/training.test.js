import test from 'node:test';
import assert from 'node:assert/strict';
import {lane,edge,count} from './track.js';
import {Session,decode} from './simulation.js';
test('All eight lanes close with correct scale, spacing and direction',()=>{
 for(let i=0;i<8;i++){
  const path=lane(i);
  assert.ok(Math.abs(path.length-36.5)<.01);
  assert.deepEqual(path.at(0),path.at(path.length));
  assert.ok(path.at(.2)[0]<path.at(0)[0]);
  for(let n=0;n<count;n+=10){
   const a=edge(n,(i-3.5)*.12),b=edge(n,(i-2.5)*.12);
   assert.ok(Math.abs(Math.hypot(...a.map((x,j)=>x-b[j]))-.12)<1e-8);
  }
 }
});
test('Timing starts on the line, completes valid laps on all lanes',()=>{
 for(let i=0;i<8;i++){
  const session=new Session(i);
  for(let j=0;j<800;j++)session.tick(0);
  assert.equal(session.lapTime,0);
  for(let j=0;j<6000&&!session.laps.length;j++)session.tick(.15);
  assert.equal(session.laps.length,1);assert.ok(session.laps[0].valid);
  assert.ok(session.laps[0].time>0);
 }
});
test('A deslot invalidates the lap but preserves timing through recovery',()=>{
 const s=new Session();for(let j=0;j<2000&&!s.out;j++)s.tick(1);
 assert.ok(s.out>0);const distance=s.s;
 for(let j=0;j<180;j++)s.tick(0);
 assert.equal(s.s,distance);
 for(let j=0;j<6000&&!s.laps.length;j++)s.tick(.15);
 assert.equal(s.laps[0].valid,false);
});
test('Stepped choke softens acceleration and stronger brake slows more',()=>{
 const a=new Session(),b=new Session();
 for(let j=0;j<50;j++){a.tick(.7,.5,0);b.tick(.7,.5,6)}
 assert.ok(a.v>b.v);b.v=a.v;
 a.tick(0,.1);b.tick(0,1);assert.ok(a.v>b.v);
});
test('VSC serial messages have a bounded analogue value and binary switch',()=>{
 assert.deepEqual(decode('pult/125/0\r'),{level:125,button:false});
 assert.deepEqual(decode('pult/0/1'),{level:0,button:true});
 for(const s of ['pult/179/0','pult/-2/1','pult/77','bad','pult/12/3'])assert.equal(decode(s),null);
});

import {classes,recordKey} from './classes.js';
import {normalize,readChannel} from './joystick.js';
test('All five classes finish clean laps and keep independent records',()=>{
 assert.deepEqual(classes.map(p=>p.id),['es24','es32','prod24','prod32','f132']);
 const keys=new Set(),times=new Set();
 for(const profile of classes){
  for(let i=0;i<8;i++){
   const s=new Session(i,profile);
   for(let j=0;j<9600&&!s.laps.length;j++)s.tick(profile.id==='prod32' ? .21 : .16);
   assert.ok(s.laps[0]?.valid,profile.id+' '+i);
   keys.add(recordKey(profile.id,i));
   if(i===3)times.add(s.laps[0].time);
  }
 }
 assert.equal(keys.size,40);assert.equal(times.size,5);
 assert.notEqual(recordKey('es24',3),'best3');
 assert.notEqual(recordKey('prod24',4),'best-prod24-4');
});
test('Joystick reads centered, reversed and full travel axes, buttons and bad signals',()=>{
 const pad={axes:[.5,-1],buttons:[{value:.72}]};
 assert.equal(readChannel(pad,'b0'),.72);
 assert.equal(readChannel(pad,'a1'),-1);
 assert.equal(normalize(readChannel(pad,'a0'),0,1).toFixed(2),'0.49');
 for(const [zero,peak] of [[0,1],[0,-1],[-1,1],[1,-1]]){
  assert.equal(normalize(zero,zero,peak),0);
  assert.equal(normalize(peak,zero,peak),1);
  assert.equal(normalize(zero+(peak-zero)*.02,zero,peak),0);
  assert.equal(normalize(peak+(peak-zero),zero,peak),1);
  assert.equal(normalize(zero-(peak-zero),zero,peak),0);
 }
 assert.equal(normalize(undefined,0,1),0);assert.equal(normalize(.8,0,.03),0);
 assert.equal(normalize(.8,0,undefined),0);
});

import {buildModel} from './model.js';
import {Box3,Vector3} from 'three';
test('Class body envelopes in mm including stock wheels, excluding ground shadow',()=>{
 const limits={es24:[83,35],es32:[64,32.5],prod24:[83,35],prod32:[64,32.5],f132:[68,30]};
 const context=new Proxy({},{get:()=>()=>context});
 globalThis.document={createElement:()=>({getContext:()=>context})};
 try{
  for(const id of Object.keys(limits)){
   const car=buildModel(id);
   car.updateMatrixWorld();
   const box=new Box3();
   for(const mesh of car.children){
    if(mesh.name!=='shadow')box.expandByObject(mesh,true);
   }
   const size=box.getSize(new Vector3()).multiplyScalar(1000);
   const [width,height]=limits[id];
   assert.ok(size.z<=width&&size.z>width-3,id+' width '+size.z);
   assert.ok(size.y+.35<=height&&size.y>height-4,id+' height '+size.y);
  }
 }finally{delete globalThis.document}
});

import {soundState} from './motor.js';
import updater from './update.cjs';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('Motor pitch tracks speed, drive load, class and listener position',()=>{
 const path=lane(3),at=path.pose(10);
 const sample=(id,v,gas,s)=>soundState(id,v,gas,0,s??at,3);
 assert.equal(sample('es24',0,1).level,0);
 assert.ok(sample('es24',7,1).base>sample('es24',3,1).base);
 assert.ok(sample('es24',7,1).load>sample('es24',7,0).load);
 assert.ok(sample('es24',7,1).pan<0);
 assert.ok(sample('es24',7,1,path.pose(13)).pan>0);
 assert.equal(new Set(classes.map(c=>sample(c.id,5,1).base)).size,5);
});
const bytes=Buffer.from('local test payload');
const asset={name:'Slotcar-Training-0.10.0.exe',size:bytes.length,
 browser_download_url:'https://github.com/pufuna/slotcar/releases/download/v0.10.0/Slotcar-Training-0.10.0.exe',
 digest:'sha256:'+createHash('sha256').update(bytes).digest('hex')};
const metadata={tag_name:'v0.10.0',assets:[asset]};
test('Only a newer stable installer in the expected repository may be offered',async()=>{
 assert.equal((await updater.check(async()=>new Response(null,{status:404}),'0.3.0')).status,'empty');
 const result=await updater.check(async()=>Response.json(metadata),'0.3.0');
 assert.equal(result.candidate.version,'0.10.0');
 assert.equal(updater.release(metadata,'0.10.0'),null);
 assert.equal(updater.release(metadata,'1.0.0'),null);
 for(const invalid of [{prerelease:true},{draft:true},{tag_name:'vbad'},{assets:[]},
  {assets:[{...asset,browser_download_url:'https://example.com/installer.exe'}]},
  {assets:[{...asset,digest:null}]}])assert.throws(()=>updater.release({...metadata,...invalid},'0.3.0'));
});
test('Staged download verifies size and SHA-256, removes damaged files',async t=>{
 const root=await mkdtemp(join(tmpdir(),'slot-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const file=updater.release(metadata,'0.3.0');
 const fake=data=>async url=>({ok:true,url,body:[data.subarray(0,5),data.subarray(5)]});
 for(const data of [bytes.subarray(1),Buffer.alloc(bytes.length),Buffer.alloc(bytes.length+1)]){
  await assert.rejects(updater.download(fake(data),file,root,()=>{}));
  assert.deepEqual(await readdir(root),[]);
 }
 const progress=[];
 const f=await updater.download(fake(bytes),file,root,p=>progress.push(p));
 assert.deepEqual(await readFile(f),bytes);assert.equal(progress.at(-1),100);
});

import {qualifyingMs,comparison} from './qualifying.js';
import {dt} from './simulation.js';
test('Ufa comparison uses only qualifying laps and clears after a deslot or reset',()=>{
 assert.equal(comparison('es24'),null);
 assert.equal(comparison('prod32'),null);
 assert.equal(comparison('es32').best,'3,872 с');
 assert.equal(comparison('prod24',{valid:true,time:4.2456}).gap,'+0,018 с');
 assert.equal(comparison('f132',{valid:true,time:4.5}).gap,'−0,070 с');
 assert.equal(comparison('es32',{valid:false,time:3.85}).gap,'Сход');
 assert.equal(comparison('es32').gap,'');
});

// Offline driver only. Choose throttle at 60 Hz with the same brake setting
// as a fresh installation. The driver has no access to the target lap time.
function runLaps(car,index){
 const session=new Session(index,car), track=session.track;
 const n=1800, dx=track.length/n,brake=.55,margin=.94;
 const speeds=[],grades=[];
 for(let i=0;i<n;i++){
  const {k,slope}=track.pose(i*dx);
  speeds.push(Math.sqrt(car.grip/Math.max(.01,Math.abs(k)/(margin*margin)-car.aero)));
  grades.push(slope);
 }
 // Carry corner limits backward along the straights, including across the line.
 for(let j=2*n-1;j>=0;j--){
  const i=j%n,v=speeds[(i+1)%n];
  const decel=v*(.35+car.braking*brake)+.027*v*v+.6+9.81*grades[i];
  speeds[i]=Math.min(speeds[i],Math.sqrt(v*v+2*.92*dx*decel));
 }
 const interval=4,step=dt*interval;
 let gas=0;
 for(let j=0;j<35/dt&&session.laps.length<4&&!session.offs;j++){
  const {v,s}=session;
  if(j%interval===0){
   const i=Math.round((s+v*step+.5*car.power*step*step)/dx);
   const target=speeds[(i+n)%n];
   const loss=car.emf*v+.027*v*v+.6+9.81*track.pose(s).slope;
   gas=Math.min(1,Math.max(0,((target-v)/step+loss)/car.power));
  }
  session.tick(gas,brake);
 }
 return session;
}
test('Flying laps on both central lanes match Ufa qualifying pace within 3%',()=>{
 for(const profile of classes){
  const times=[];
  for(let i=0;i<8;i++){
   const session=runLaps(profile,i);
   assert.equal(session.offs,0,profile.id+' lane '+(i+1));
   assert.equal(session.laps.length,4);
   const ms=session.laps.slice(1).map(lap=>lap.time*1000);
   times.push(Math.round(ms.reduce((a,b)=>a+b)/ms.length));
   if((i===3||i===4)&&qualifyingMs[profile.id]){
    for(const t of ms)assert.ok(Math.abs(t/qualifyingMs[profile.id]-1)<.03,profile.id+' '+t);
   }
   const flatOut=new Session(i,profile);
   for(let j=0;j<5/dt&&!flatOut.offs&&!flatOut.laps.length;j++)flatOut.tick(1);
   assert.ok(flatOut.offs,profile.id+' should require braking');
  }
  console.log(profile.name+' flying lap (ms), lanes 1–8: '+times.join(' '));
 }
});

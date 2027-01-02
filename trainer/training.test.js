import {assignDesks,checkDesk,fittings,localDesk,presets,saveDesk,selectDesk} from './pit-parts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {lane,edge,count,laneNumber,laneIndex,laneColor,colors} from './track.js';
import {Session,decode,dt,travelTime} from './simulation.js';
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
  assert.equal(session.laps.length,1);assert.ok(session.laps[0].offs===0);
  assert.ok(session.laps[0].time>0);
 }
});
test('A deslot counts its entire recovery time toward the measured lap',()=>{
 const s=new Session();for(let j=0;j<2000&&!s.out;j++)s.tick(1);
 assert.ok(s.out>0);const distance=s.s;
 for(let j=0;j<180;j++)s.tick(0);
 assert.equal(s.s,distance);
 for(let j=0;j<6000&&!s.laps.length;j++)s.tick(.15);
 assert.equal(s.laps[0].offs,1);
 assert.ok(s.laps[0].time>1.5);
 assert.equal(s.lapOffs,0);
 const measured=s.laps[0].time.toFixed(3).replace('.',',');
 const row=boardRows('ufa',s,[],[],false).find(r=>r.local);
 assert.equal(row.last,measured);assert.equal(row.best,measured);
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

import {classes,recordKey,raceProfile} from './classes.js';
import {normalize,readChannel} from './joystick.js';
test('All eight classes finish clean laps and keep independent records',()=>{
 assert.deepEqual(classes.map(p=>p.id),['es24','es32','prod24','prod32','f132','junior32','junior24','g7']);
 const keys=new Set(),times=new Set();
 for(const profile of classes){
  for(let i=0;i<8;i++){
   const s=new Session(i,profile);
   for(let j=0;j<9600&&!s.laps.length;j++)s.tick(profile.id==='prod32' ? .21 : .16);
   assert.ok(s.laps[0]?.offs===0,profile.id+' '+i);
   keys.add(recordKey(profile.id,i));
   if(i===3)times.add(s.laps[0].time);
  }
 }
 assert.equal(keys.size,64);assert.equal(times.size,8);
 assert.notEqual(recordKey('es24',3),'best3');
 assert.notEqual(recordKey('prod24',4),'best-prod24-4');
});
import {learnTrigger} from './trigger-learn.js';
test('Trigger search waits for the return, ignores stick noise and records the furthest position on either polarity',()=>{
 for(const [zero,peak] of [[1,-1],[-1,1],[0,1],[0,-1],[.12,.6]]){
  const pad={axes:[0,zero],buttons:[{value:1}]};
  const scan=learnTrigger(pad,60);
  pad.buttons[0].value=0;
  pad.axes[0]=-.06;
  assert.equal(scan(pad,90).target,undefined);
  pad.axes[1]=(zero+peak)/2;
  assert.ok(!scan(pad,140).returned);
  pad.axes[1]=peak;
  assert.ok(!scan(pad,235).returned);
  pad.axes[1]=zero+.08;
  assert.ok(!scan(pad,345).returned);
  pad.axes[1]=zero;
  const result=scan(pad,451);
  assert.ok(result.returned);
  assert.deepEqual(result.target,{channel:'a1',zero,peak});
 }
});
test('Trigger search can map pressure-sensitive buttons without binding the button that opened the page',()=>{
 const pad={axes:[0],buttons:[{value:1},{value:0}]};
 const scan=learnTrigger(pad,0);
 pad.buttons[0].value=0;
 assert.ok(!scan(pad,500).target);
 pad.buttons[1].value=.37;
 assert.ok(!scan(pad,740).returned);
 pad.buttons[1].value=.98;
 assert.ok(!scan(pad,870).returned);
 pad.buttons[1].value=0;
 assert.deepEqual(scan(pad,990),{returned:true,target:{channel:'b1',zero:0,peak:.98}});
});
test('Trigger search rejects ambiguous controls, missing channels, invalid samples and expired scans',()=>{
 const initial={axes:[0,0],buttons:[{value:0}]};
 const sample=learnTrigger(initial,100);
 assert.equal(sample(initial,15099).error,undefined);
 assert.equal(sample(initial,15100).error,'timeout');
 for(const [axes,buttons,error] of [
  [[-.6,.9],initial.buttons,'ambiguous'],[[1,0],[{value:.9}],'ambiguous'],
  [[0,NaN],initial.buttons,'signal'],[[0],initial.buttons,'signal'],[[0,0],[],'signal']
 ])assert.equal(learnTrigger(initial,0)({axes,buttons},65).error,error);
 const scan=learnTrigger(initial,0);
 scan({...initial,axes:[.6,0]},60);
 assert.equal(scan({...initial,axes:[0,1]},120).error,'ambiguous');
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
 const limits={es24:[83,35],es32:[64,32.5],prod24:[83,35],prod32:[83*.75,35*.75],f132:[68,30],junior32:[64,32.5],junior24:[83,35],g7:[83,63.5]};
 const context=new Proxy({},{get:()=>()=>context});
 globalThis.document={createElement:()=>({getContext:()=>context})};
 try{
  for(const id of Object.keys(limits)){
   const car=buildModel(id);
   car.updateMatrixWorld();
   const box=new Box3();
   for(const mesh of car.children){
    if(mesh.name!=='shadow'&&mesh.name!=='frame-contact')box.expandByObject(mesh,true);
   }
   const size=box.getSize(new Vector3()).multiplyScalar(1000);
   size.y=box.max.y*1000; // Height above the deck excludes the guide in the slot.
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
 assert.equal(new Set(classes.map(c=>sample(c.id,5,1).base)).size,8);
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

// Offline driver only. Choose throttle at 60 Hz with the same brake setting
// as a fresh installation. The driver has no access to the target lap time.
function runLaps(car,index,course){
 const session=new Session(index,car,course), track=session.track;
 // The wing car needs its progressive exit strategy even on fresh tyres.
 if(car.id==='g7'){
  const gas=autoDriver(session,2,()=>.999);
  for(let t=0;t<35/dt&&session.laps.length<4&&!session.offs;t++)session.tick(gas(t),.55);
  return session;
 }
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
test('Flying laps are repeatable across lanes and require braking',()=>{
 for(const profile of classes){
  const times=[];
  for(let i=0;i<8;i++){
   const session=runLaps(profile,i);
   assert.equal(session.offs,0,profile.id+' lane '+(i+1));
   assert.equal(session.laps.length,4);
   const ms=session.laps.slice(1).map(lap=>lap.time*1000);
   times.push(Math.round(ms.reduce((a,b)=>a+b)/ms.length));
   assert.ok(Math.max(...ms)-Math.min(...ms)<100,profile.id+' variation');
   if(i===3||i===4)assert.ok(ms.every(t=>t>3000&&t<5000),profile.id+' pace');
   const flatOut=new Session(i,profile);
   for(let j=0;j<5/dt&&!flatOut.offs&&!flatOut.laps.length;j++)flatOut.tick(1);
   assert.ok(flatOut.offs,profile.id+' should require braking');
  }
  console.log(profile.name+' flying lap (ms), lanes 1–8: '+times.join(' '));
 }
});

import {triggerStart,throttleSource,TriggerGate} from './joystick.js';
import {bladeTravel,response,traction,guided,releaseGuide} from './motion.js';
import {venues,circuit} from './track.js';

test('An idle USB port cannot block the gamepad. Losing calibrated VSC stops drive',()=>{
 for(const level of [null,0,45]){
  assert.deepEqual(throttleSource(.67,level,0,null,500),{gas:.67,source:'pad'});
 }
 assert.deepEqual(throttleSource(.67,75,100,0,100),{gas:.25,source:'vsc'});
 assert.deepEqual(throttleSource(.67,75,100,0,450),{gas:0,source:'lost'});
 const start=triggerStart();
 for(const [gas,ready,go] of [[1,false,false],[1,true,false],[0,true,false],[.03,true,false],
   [.2,true,true],[.3,true,false],[0,false,false],[.4,true,false],[0,true,false],[1,true,true]]){
  assert.equal(start(gas,ready),go);
 }
});
test('Only a release from the current input can restore drive or resume a suspended practice',()=>{
 const gate=new TriggerGate(),start=triggerStart();
 const a={},b={},usb={};
 function sample(source,x,enabled,allowed,resume){
  const accepted=gate.accept(source,x,enabled);
  assert.equal(accepted,allowed);
  assert.equal(start(x,accepted),resume);
 }
 sample(a,.8,true,false,false);
 sample(a,0,true,true,false);
 sample(a,.8,true,true,true);
 sample(null,0,true,false,false);
 sample(a,.8,true,false,false);
 sample(a,0,true,true,false);
 sample(b,1,true,false,false);
 sample(b,0,true,true,false);
 sample(b,.2,true,true,true);
 sample(b,0,false,false,false);
 sample(b,.5,true,false,false);
 sample(b,0,true,true,false);
 sample(b,NaN,true,false,false);
 sample(b,.6,true,false,false);
 sample(usb,0,true,true,false);
 sample(usb,.6,true,true,true);
 gate.reset();
 sample(usb,.6,true,false,false);
 sample(usb,0,true,true,false);
 sample(usb,1,true,true,true);
});

test('A disconnected VSC or a recalibration cannot prime a live fallback trigger',()=>{
 const gate=new TriggerGate(),serial={},pad={};
 const read=(raw,hi,age)=>{
  const {source,gas}=throttleSource(.67,raw,160,hi,age);
  const binding=source==='vsc'?serial:source==='pad'?pad:null;
  return gate.accept(binding,gas,true)?gas:0;
 };
 assert.equal(read(160,20,1),0);
 assert.equal(read(90,20,1),.5);
 assert.equal(read(90,20,450),0);
 assert.equal(read(90,null,451),0);
 assert.equal(gate.waiting,true);
 assert.equal(gate.accept(pad,0,true),true);
 assert.equal(read(null,null,900),.67);
 assert.equal(gate.accept({},.67,true),false);
 assert.equal(gate.waiting,true);
});

test('Sensitivity shapes partial throttle and preserves both endpoints',()=>{
 for(const setting of [0,.5,1]){
  assert.equal(response(0,setting),0);assert.equal(response(1,setting),1);
  for(let i=1;i<=100;i++)assert.ok(response(i/100,setting)>response((i-1)/100,setting));
 }
 assert.ok(response(.5,0)<.5&&response(.5,1)>.5);
 assert.equal(response(.5,.5),.5);
});
test('Lateral capacity rises from F1 through Production 32, ES32, Production 24 to ES24',()=>{
 for(const v of [0,5,10,20]){
  const values=['f132','prod32','es32','prod24','es24'].map(id=>traction(classes.find(c=>c.id===id),v));
  for(let i=1;i<values.length;i++)assert.ok(values[i]>values[i-1]);
 }
});
test('Power on exit produces recoverable rear slip about a fixed guide in both directions',()=>{
 for(const side of [-1,1]){
  const exit=gas=>{
   const s=new Session();s.v=7;s.turn=s.slide=side*.78;
   s.track={pose:()=>({p:[0,0,0],yaw:0,k:0,slope:0})};
   for(let j=0;j<12;j++)s.tick(gas(j));
   return s;
  };
  const full=exit(()=>1),ramp=exit(j=>.35+j/18),lift=exit(()=>0);
  assert.ok(full.drift*side>.055&&Math.abs(full.drift)>Math.abs(ramp.drift));
  assert.ok(ramp.drift*side>lift.drift*side);
  const b=guided(full.track.pose(0),full.slide,full.car,full.drift);
  assert.ok(side*b.z<0&&Math.abs(b.z+.064*Math.sin(b.yaw))<1e-8);
  assert.ok(Math.abs(b.x+.064*Math.cos(b.yaw)-.064)<1e-8);
  for(let j=0;j<140;j++)full.tick(1);
  assert.ok(Math.abs(full.drift)<.005);
  assert.equal(full.offs,0);
 }
});
test('Deslot coasts into rail then returns without awarding distance',()=>{
 const s=new Session(0);
 for(let i=0;i<1200&&!s.out;i++)s.tick(1);
 const {x,z}=s.loose,at=s.s;
 for(let i=0;i<40;i++)s.tick(0);
 assert.ok(Math.hypot(s.loose.x-x,s.loose.z-z)>.2);
 for(let i=0;i<200;i++)s.tick(0);
 assert.ok(s.loose.hits>0);
 while(s.out)s.tick(0);
 assert.equal(s.s,at);assert.equal(s.loose,null);assert.equal(s.v,0);
});
test('Five tracks × eight lanes × eight classes have separate records and driveable laps',()=>{
 const keys=new Set();
 for(const venue of venues){
  const c=circuit(venue.id);
  for(let i=0;i<8;i++){
   const path=lane(i,c);
   assert.ok(Math.abs(path.length-c.length)<.02,venue.id+' '+path.length);
   assert.deepEqual(path.at(0),path.at(path.length));
   for(const car of classes){
    keys.add(recordKey(car.id,i,venue.id));
    const s=runLaps(car,i,c);
    assert.ok(s.laps.length>=2&&s.laps.every(lap=>lap.offs===0)&&!s.offs,venue.id+' '+car.id+' '+i);
   }
  }
 }
 assert.equal(keys.size,320);
});

import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
test('Electron installer requests enforce every redirect even without Response.url',async()=>{
 const good='https://release-assets.githubusercontent.com/file.exe';
 const bad='https://github.com.invalid/installer';
 function mock(chain,statusCode=200){
  const req=new EventEmitter();
  req.end=req.followRedirect=()=>queueMicrotask(()=>{
   if(chain.length)req.emit('redirect',302,'GET',chain.shift());
   else req.emit('response',Object.assign(Readable.from([bytes]),{statusCode}));
  });
  req.abort=()=>req.emit('close');
  return {request(options){assert.equal(options.redirect,'manual');return req}};
 }
 const get=(chain,status)=>updater.installerRequest(mock(chain,status),asset.browser_download_url,{signal:AbortSignal.timeout(3000)});
 const response=await get([good]);
 assert.equal(response.url,good);
 const chunks=[];
 for await(const part of response.body)chunks.push(part);
 assert.deepEqual(Buffer.concat(chunks),bytes);
 for(const chain of [[bad,good],['http://github.com/file'],[''],Array(6).fill(good)]){
  await assert.rejects(get(chain),/network/);
 }
 await assert.rejects(get([],404),/network/);
});

import {follow} from './sight.js';
import {PerspectiveCamera} from 'three';
test('The car stays visible in the pilot view through close passes, bends and the bridge',()=>{
 const camera=new PerspectiveCamera(50,1.55,.025,50);
 for(const venue of venues){
  const c=circuit(venue.id);
  for(const i of [0,4,7]){
   const track=lane(i,c),aim=new Vector3();
   camera.position.set(c.stationX+(i-3.5)*.51,1.02,c.station+.485);
   for(const zoom of [.8,1,2.1])for(let n=0;n<200;n++){
    const s=n*track.length/200,target=new Vector3(...track.at(s));
    target.y+=.04;
    camera.fov=follow(camera.position,aim,target,track.at(s+.85),camera.fov,camera.aspect,zoom,1/30,n===0);
    camera.lookAt(aim);camera.updateMatrixWorld();camera.updateProjectionMatrix();
    target.project(camera);
    assert.ok(Math.abs(target.x)<.65&&Math.abs(target.y)<.65&&Math.abs(target.z)<1,venue.id);
   }
  }
 }
});
test('A momentary guide overload can recover before release',()=>{
 const s=new Session();s.v=8;s.slide=1.04;s.overload=.001;
 for(let j=0;j<20;j++)s.tick(0);
 assert.equal(s.overload,0);assert.equal(s.offs,0);
});
test('No reversed joins or obstructions at the grade-separated crossings',()=>{
 for(const v of venues.slice(1)){
  const c=circuit(v.id),r=c.road;
  const spacing=c.length/count;
  let gap=Infinity,clearance=0;
  for(let i=0;i<count;i++){
   const p=r[i],next=r[(i+1)%count];
   assert.ok(Math.hypot(next.nx-p.nx,next.nz-p.nz)<spacing/.57,v.id+' radius');
   if(i%5)continue;
   for(let j=i+100;j<Math.min(count,i+count-100);j+=5){
    const q=r[j],distance=Math.hypot(q.x-p.x,q.z-p.z);
    const height=Math.abs(q.y-p.y);
    if(distance<gap){gap=distance;clearance=height}
    if(distance<1.08)assert.ok(height>.156,v.id+' bridge');
   }
  }
  assert.ok(gap<.15&&clearance>.2,v.id);
  assert.ok(Math.abs(c.pilotStraight.nz-1)<.001);
  for(let i=0;i<8;i++){
   const x=c.stationX+(i-3.5)*.51;
   assert.ok(r.some(p=>Math.abs(p.x-x)<.02&&Math.abs(p.z-c.station+.635)<.02),v.id+' station '+i);
  }
 }
});

import {liveries,liveryFor} from './model.js';
test('All classes accept nine finishes and fall back to their own default',()=>{
 assert.equal(new Set(liveries.map(p=>p.base)).size,9);
 assert.equal(new Set(classes.map(c=>liveryFor(c.id).id)).size,8);
 for(const {id} of classes){
  assert.equal(liveryFor(id,'unknown'),liveryFor(id));
  for(const p of liveries)assert.equal(liveryFor(id,p.id),p);
 }
});
test('Only reprofiled tracks start a separate list of best laps',()=>{
 for(const {id} of venues){
  const revision={orsk:11,kuznetsk:7,umelets:12,ufa:6,anaconda:6}[id];
  assert.equal(recordKey('es24',4,id),'best-'+id+'-v'+revision+'-es24-4');
 }
});
test('SYuT bridge exit descends continuously along both rails and all eight grooves',()=>{
 const c=circuit('ufa'),start=Math.floor(33.7*count/c.length);
 for(const offset of [-c.halfDeck,c.halfDeck,...colors.map((_,i)=>(i-c.mid)*c.pitch)]){
  let grade=0;
  for(let n=start;n<count;n++){
   const [x,y,z]=edge(n,offset,0,c.road),[a,b,d]=edge(n+1,offset,0,c.road);
   const next=(y-b)/Math.hypot(a-x,d-z);
   assert.ok(next>=0&&next<.15,'grade at '+offset+' / '+n);
   assert.ok(Math.abs(next-grade)<.005,'step at '+offset+' / '+n);
   grade=next;
  }
  assert.equal(grade,0);
 }
 assert.equal(c.road[start].y,.21);
 assert.equal(c.road[0].y,0);
});

test('Umelets climbs through one continuous round turn past the underpass on all eight lanes',()=>{
 const c=circuit('umelets');
 // The trace runs backwards. Convert centreline stations to actual
 // groove distances, which differ by over five metres across this turn.
 for(let i=0;i<c.lanes;i++){
  const path=lane(i,c),at=m=>path.length-c.distances[i][count-Math.round(m*count/c.length)];
  const start=at(3.9),end=at(11.05);
  let angle=0;
  for(let s=start;s<end;s+=.01){
   const {k}=path.pose(s);
   assert.ok(k<-.4,'straight or reversal on lane '+i+' at '+s);
   angle-=k*.01;
  }
  assert.ok(angle>5.6&&angle<2*Math.PI,'full turn on lane '+i);
  for(let s=at(2);s<at(9);s+=.01){
   const {slope}=path.pose(s);
   assert.ok(slope>=-1e-8&&slope<.105,'ramp on lane '+i+' at '+s);
  }
  assert.ok(path.at(at(9))[1]-path.at(at(2))[1]>.2);
 }
});

test('Kuznetsk has one uninterrupted lower straight through the bridge',()=>{
 const c=circuit('kuznetsk');
 const lower=c.road.filter(p=>p.y===-.21&&p.x>=-5.7&&p.x<=-.8&&p.z<0&&p.z>-1.2);
 assert.ok(lower.length>4.8*count/c.length);
 for(const p of lower){
  assert.ok(Math.abs(p.z-lower[0].z)<.00001);
  assert.ok(p.nz<-.99999);
 }
 assert.ok(c.road.some(p=>p.y===0&&Math.abs(p.z-lower[0].z)<.02&&p.x>-5.7&&p.x<-.8));
});

test('Rear wheels turn by rolling distance and only Formula has a physical front axle',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   assert.equal(Boolean(car.getObjectByName('front-axle')),id==='f132');
   const axles=id==='f132'?['front','rear']:['rear'];
   for(const name of axles){
    const wheels=car.getObjectByName(name+'-wheels');
    const tyres=wheels.getObjectByName('tyres');
    const r=wheels.userData.radius;
    car.setWheelTravel(Math.PI*r/2);
    assert.ok(Math.abs(wheels.rotation.z+Math.PI/2)<1e-8);
    car.setWheelTravel(0);
    assert.equal(Math.abs(wheels.rotation.z),0);
    // Compare the actual tyre geometry after applying the shell's scale.
    for(const angle of [0,.38,Math.PI/2]){
     car.setWheelTravel(angle*r);
     car.updateMatrixWorld();
     const bounds=new Box3().setFromObject(tyres,true);
     assert.ok(Math.abs(bounds.min.y)<.00002,id+' tyre contact');
     assert.ok(Math.abs(bounds.max.y-2*r)<.00002,id+' round tyre');
    }
   }
  }
 }finally{delete globalThis.document}
});

test('Full-throttle deslots scrub speed quickly and stop locally, including lanes clear of the rail',()=>{
 let stoppedShort=false;
 for(const venue of venues)for(const car of classes)for(let i=0;i<8;i++){
  const s=new Session(i,car,circuit(venue.id));
  for(let n=0;n<10/dt&&!s.out;n++)s.tick(1);
  assert.ok(s.loose);
  const {x,z}=s.loose;
  for(let j=0;j<.42/dt;j++){
   s.tick(1);
   assert.ok(Math.hypot(s.loose.x-x,s.loose.z-z)<2);
  }
  assert.equal(Math.hypot(s.loose.vx,s.loose.vz),0);
  stoppedShort||=!s.loose.hits;
 }
 assert.ok(stoppedShort);
});
// The timing gate and the driver stations can be on different straights.
function pilotPoint(t,c){
 const p=c.pilotStraight;
 let best=Infinity,at=0;
 for(let j=0;j<count;j++){
  const d=t.length*j/count,[x,,z]=t.at(d);
  const gap=Math.hypot(x-p.x,z-p.z);
  if(gap<best){best=gap;at=d}
 }
 return at;
}
test('Orsk, Kuznetsk, Umelets and Anaconda travel right to left along the pilot straight',()=>{
 for(const c of [circuit('orsk'),circuit('anaconda'),circuit('kuznetsk'),circuit('umelets')])
 for(let i=0;i<8;i++){
  const t=lane(i,c),d=pilotPoint(t,c),a=t.at(d);
  assert.ok(t.at(d-.24)[0]>a[0]&&t.at(d+.24)[0]<a[0]);
  assert.ok(Math.abs(a[2]-c.pilotStraight.z-(i-3.5)*.12)<1e-6);
  assert.equal(t.direction,-1);
 }
});

test('Umelets starts across the straight before the underpass, independently of the pilots',()=>{
 const c=circuit('umelets'),gate=c.road[0];
 assert.ok(gate.x<-4&&gate.z<-.8&&gate.y===0);
 for(let i=0;i<8;i++){
  const s=new Session(i,classes[0],c),path=s.track;
  const [x,y,z]=path.at(0),offset=(i-3.5)*.12;
  assert.ok(Math.hypot(x-gate.x-offset*gate.nx,z-gate.z-offset*gate.nz)<1e-6);
  assert.equal(y,0);
  assert.ok(path.at(-.24)[0]<x&&path.at(.24)[0]>x);
  for(let d=-.65;d<1.6;d+=.02)assert.ok(Math.abs(path.pose(d).k)<.001);
  while(!s.started&&s.clock<1)s.tick(.2);
  assert.ok(s.started&&path.at(s.s)[0]>=x&&s.s<.02);
  const [bx,by,bz]=path.at(2.1);
  assert.ok(by===0&&c.road.some(p=>p.y>.20&&Math.hypot(bx-p.x,bz-p.z)<.55));
 }
});

import {qualityFor,profiles,pixelScale,configureScene,releaseContext} from './graphics.js';
import {Group,DirectionalLight,BoxGeometry,Mesh,DataTexture,WebGLRenderTarget} from 'three';

test('WebGL loss disconnects shared buffers and shadow targets once and retains the scene for re-upload',()=>{
 const scene=new Group(),light=new DirectionalLight(),geo=new BoxGeometry();
 const pixels=new Uint8Array([233,191,156,255]),map=new DataTexture(pixels,1,1);
 const baked=new DataTexture(pixels,1,1),shadow=new WebGLRenderTarget(32,32);
 const mat=new MeshBasicMaterial({map}),surface=new Mesh(geo,mat);
 mat.userData.lightMapTexture=baked;
 light.shadow.map=shadow;
 scene.add(light,surface,new Mesh(geo,[mat,mat]));
 const assets=[geo,mat,map,baked,shadow],counts=assets.map(()=>0);
 assets.forEach((a,i)=>a.addEventListener('dispose',()=>counts[i]++));
 releaseContext(scene);
 assert.deepEqual(counts,[1,1,1,1,1]);
 assert.equal(light.shadow.map,null);
 assert.equal(scene.children.length,3);
 assert.equal(surface.material.map.image.data,pixels);
 assert.equal(surface.material.userData.lightMapTexture,baked);
 assert.equal(surface.geometry.attributes.position.count,24);
});
test('Graphics presets fall back to high, respect the device budget and release stale shadows',()=>{
 assert.equal(qualityFor('missing').id,'high');
 assert.deepEqual(profiles.map(p=>pixelScale(p,1920,1080,1,4096)),[.75,1,1,1.25]);
 const group=new Group(),sun=new DirectionalLight();
 group.add(sun);
 let disposed=0;
 sun.shadow.map={dispose:()=>disposed++};
 for(const p of profiles){
  const k=pixelScale(p,7680,4320,2,4096);
  assert.ok(k*7680<=4096&&k*k*7680*4320<=8294400);
  configureScene(group,p,{capabilities:{maxTextureSize:2048,getMaxAnisotropy:()=>8}});
  assert.equal(sun.castShadow,p.id!=='low');
  assert.equal(sun.shadow.mapSize.x,Math.min(2048,p.shadow));
 }
 assert.equal(disposed,1);
});
test('Body pins are on the sill and removing the shell exposes a rotating transmission',()=>{
 const context=new Proxy({},{get:()=>()=>context});
 globalThis.document={createElement:()=>({getContext:()=>context})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   car.updateMatrixWorld();
   const pins=car.getObjectByName('sill-pins');
   const {min,max}=new Box3().setFromObject(pins);
   // The D-can junior pins sit on 1.6 mm board, not stamped steel.
   const pinTop=id==='junior24'?.0044:.0041;
   assert.ok(min.y>.001&&max.y<pinTop&&min.z<-.025&&max.z>.025);
   assert.ok(car.getObjectByName('chassis').visible);
   car.showChassis(true);car.setWheelTravel(.045);
   const gear=car.getObjectByName('driven-gear');
   assert.ok(!pins.visible&&gear.rotation.z!==0);
   assert.equal(gear.rotation.z,car.getObjectByName('rear-wheels').rotation.z);
   car.showChassis(false);assert.ok(pins.visible&&car.getObjectByName('chassis').visible);
   car.showChassis(true);assert.equal(car.getObjectByName('driven-gear'),gear);
  }
 }finally{delete globalThis.document}
});
test('Umelets pilot straight spans over six metres and Orsk snake has three rounded turns',()=>{
 const u=circuit('umelets'),o=circuit('orsk');
 const straight=u.road.filter(p=>Math.abs(p.z-u.pilotStraight.z)<1e-5&&p.nz>.99999);
 assert.ok(straight.length*u.length/count>6.35);
 // Between these two outer legs there should be no diagonal shortcuts.
 const upper=o.road.filter(p=>p.x<1&&p.z<-.83&&p.z>-1.1);
 const vertical=upper.filter(p=>Math.abs(p.nz)<.002);
 const legs=new Set(vertical.map(p=>Math.round(p.x*10)));
 assert.equal(legs.size,4);
});
test('Orsk timing gate sits just before the tighter hairpin, independently of pilot positions',()=>{
 const c=circuit('orsk');
 assert.ok(c.stationX-c.road[0].x>4.9&&c.stationX-c.road[0].x<5.2);
 for(let i=0;i<8;i++){
  const s=new Session(i,classes[0],c),line=c.road[0].x;
  assert.ok(s.track.at(s.s)[0]>line);
  while(!s.started&&s.clock<1)s.tick(.2);
  assert.ok(s.started&&s.track.at(s.s)[0]<=line);
  assert.ok(Math.abs(s.track.pose(1.2).k)<.01);
  const meanK=Array.from({length:20},(_,j)=>s.track.pose(1.6+j*.02).k).reduce((a,b)=>a+b)/20;
  const radius=1/meanK-(i-3.5)*.12;
  assert.ok(Math.abs(radius-.777)<.01);
 }
});

import {makeOptics} from './optics.js';
test('The inspection lens follows the viewport and stays off in training and lighter presets',()=>{
 let active=null,pass,draws=0,w=1920,h=1080;
 const scene={},camera={near:.025,far:50};
 const renderer={
  capabilities:{maxSamples:4},extensions:{has:()=>false},
  getDrawingBufferSize:v=>v.set(w,h),
  setRenderTarget:rt=>{active=rt},
  render:obj=>{draws++;if(obj!==scene){assert.equal(active,null);pass=obj.material.uniforms}}
 };
 const optics=makeOptics(renderer);
 optics.draw(scene,camera,1,0);assert.equal(draws,1);
 optics.draw(scene,camera,3,.32);assert.equal(draws,3);
 assert.equal(pass.focus.value,.32);assert.equal(pass.depth.value.image.width,w);
 w=3840;h=2160;
 optics.draw(scene,camera,2,0);
 assert.equal(pass.focus.value,0);assert.equal(pass.pixel.value.y,1/h);
 assert.equal(pass.colour.value.image.width,w);
 optics.draw(scene,camera,0,0);
 assert.equal(pass.depth.value,null);assert.equal(pass.colour.value,null);
});

test('Anaconda and Kuznetsk upper turns stay level and all eight approaches have gentle grades',()=>{
 for(const id of ['anaconda','kuznetsk']){
  const c=circuit(id);
  const [a,b]=id==='kuznetsk'?[32.45,39.3]:[34.85,43.5];
  for(let n=Math.ceil(a*count/c.length);n<b*count/c.length;n++)
   assert.equal(Math.abs(c.road[n].y),0);
  for(let i=0;i<8;i++){
   const path=lane(i,c);
   for(let j=0;j<count;j++){
    const s=path.length*j/count;
    assert.ok(Math.abs(path.pose(s).slope)<.07,id+' slope on lane '+i);
   }
  }
 }
});

test('Baked light follows each lane on both decks, including reverse travel',()=>{
 for(const {id} of venues)for(let i=0;i<8;i++){
  const c=circuit(id),path=lane(i,c);
  for(let j=-20;j<160;j++){
   const s=path.length*j/135,u=path.roadUV(s);
   assert.ok(u>=0&&u<1);
   const p=edge(Math.round(u*count),(i-3.5)*.12,0,c.road);
   assert.ok(new Vector3(...path.at(s)).distanceTo(new Vector3(...p))<.024,id);
  }
 }
});

test('Umelets first S is between the previous two profiles on every lane',()=>{
 for(let i=0;i<8;i++){
  const course=circuit('umelets'),path=lane(i,course),d=pilotPoint(path,course),start=path.at(d);
  let angle=0,offset=0,left=0,right=0;
  for(let s=0;s<4;s+=.01){
   const {p,k,yaw}=path.pose(d+s);
   angle=Math.max(angle,Math.atan2(-Math.sin(yaw),-Math.cos(yaw))*180/Math.PI);
   offset=Math.max(offset,start[2]-p[2]);
   left=Math.max(left,k);right=Math.max(right,-k);
  }
  // Old profiles turned 63 and 34 degrees with 76 and 48 cm excursions.
  assert.ok(angle>46&&angle<50);
  assert.ok(offset>.60&&offset<.64);
  assert.ok(left>.76&&right>.76&&Math.max(left,right)<2.25);
 }
});

import {drives} from './drive.js';
import {Raycaster} from 'three';
test('The assembled cars have an open sight line to the transmission and rotating teeth',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   const {ratio,hzPerMetre,pinion}=drives[id];
   const wheels=car.getObjectByName('rear-wheels');
   const gear=car.getObjectByName('driven-gear');
   const drive=car.getObjectByName('drive-pinion');
   assert.ok(gear.parent.visible&&drive.parent.visible);
   const radians=.6;
   car.setWheelTravel(wheels.userData.radius*radians);
   assert.ok(Math.abs(gear.rotation.z+radians)<1e-6);
   assert.ok(Math.abs(drive.rotation.z-(id==='f132'?-1:1)*radians*ratio)<1e-6);
   assert.ok(Math.abs(hzPerMetre*2*Math.PI*wheels.userData.radius-ratio)<1e-6);
   const pose={p:[0,0,0],yaw:0};
   const state=soundState(id,0,1,0,pose,3,2,0,6);
   assert.equal(state.tooth,pinion);assert.ok(Math.abs(state.base-6*hzPerMetre)<1e-6);
   car.updateMatrixWorld(true);
   if(id==='f132'){
    const front=car.getObjectByName('front-wheels');
    car.setWheelTravel(.003,0);
    assert.ok(wheels.rotation.z!==0&&front.rotation.z===0);
   }
   const visible=new Set();
   for(const y of [11,7,13,5])for(let z=-20;z<=20;z+=.5){
    if(visible.has('teeth')&&visible.has('motor'))break;
    const hits=new Raycaster(new Vector3(-.12,y*car.scale.y,z*car.scale.z),new Vector3(1,0,0))
     .intersectObject(car,true);
    if(hits.length)visible.add(hits[0].object.name);
   }
   assert.ok(visible.has('teeth'),id+' visible driven gear');
   assert.ok(visible.has('motor'),id+' visible motor');
  }
 }finally{delete globalThis.document}
});

test('Formula launch, combined lateral load and wheel coast after release',()=>{
 const car=classes.find(c=>c.id==='f132');
 const s=new Session(4,car,circuit('kuznetsk'));
 for(let i=0;i<29;i++)s.tick(1);
 const travel=s.s+.24;
 assert.ok(travel>.18&&travel<.27);
 assert.ok(s.wheelTravel>travel);
 const bend=new Session(4,car),straight=new Session(4,car);
 bend.v=straight.v=5;bend.slide=.9;
 straight.tick(1);bend.tick(1);
 assert.ok(bend.v<straight.v);
 for(let i=0;i<2000&&!s.out;i++)s.tick(1);
 assert.ok(s.out);
 const at=s.s,initial=s.wheelTravel;
 for(let i=0;i<120;i++)s.tick(1);
 assert.ok(s.wheelTravel>initial);
 assert.equal(s.s,at);assert.equal(s.wheelSpeed,0);
});

test('Open motor ports expose a rotating armature and each chassis has the expected cutouts',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   car.showChassis(true);car.updateMatrixWorld(true);
   const motor=car.getObjectByName('motor-assembly'),armature=motor.getObjectByName('armature');
   const down=new Vector3(0,-1,0);
   const above=(root,x,z)=>new Raycaster(root.localToWorld(new Vector3(x,25,z)),down);
   const throughPort=above(motor,0,0).intersectObject(motor,true);
   assert.equal(throughPort[0].object.parent,armature,id+' open armature port');
   const offCentre=above(motor,3,0).intersectObject(motor,true);
   // The wider X-12 pole face can be higher than 5 mm. Identify
   // the moving pack or stationary housing directly through the vent.
   const hit=offCentre[0].object;
   const enclosed=id==='prod32'||id==='junior32';
   if(id.startsWith('es')||id==='g7'){
    // The .480 Big Six and G7 packs have a narrower central port.
    assert.equal(hit.name,'field-segments',id);
    assert.equal(above(motor,1,0).intersectObject(motor,true)[0].object.parent,armature,id);
   }else assert.ok(hit.parent===(enclosed?motor:armature),id+' vent width');
   if(enclosed)assert.equal(hit.name,'motor');
   car.setWheelTravel(.013);
   assert.equal(armature.rotation.z,car.getObjectByName('drive-pinion').rotation.z);
   assert.notEqual(armature.rotation.z,0);
   const stock=car.getObjectByName('chassis').children.filter(c=>c.name==='hardware');
   const section=[0,5,10,21,30].map(z=>above(car,12,z).intersectObjects(stock)
    .some(hit=>hit.point.y<(id==='g7'||id==='junior24'?.00241:.002)));
   const crossSections={
    es24:[false,false,false,false,false],es32:[true,true,true,true,true],f132:[false,true,true,true,false],
    prod24:[false,true,false,false,false],prod32:[false,true,true,true,true],junior32:[false,true,true,true,true],junior24:[true,true,true,true,true],g7:[true,false,false,false,true]
   };
   assert.deepEqual(section,crossSections[id],id+' frame section');
  }
 }finally{delete globalThis.document}
});

import {euroCuts} from './euro-frame.js';
import {stamping} from './frame.js';

test('ES stamps tessellate the complete sheet minus through holes and leave room for both rear tyres',()=>{
 const area=path=>Math.abs(path.reduce((sum,[x,z],i)=>{
  const [a,b]=path[(i+1)%path.length];
  return sum+x*b-a*z;
 },0))/2;
 for(const id of ['es32','es24'])for(const [frame] of frameList(id)){
  const plans=euroCuts(id,frame);
  for(const {outline,holes,depth} of plans){
   const part=stamping(outline,holes,depth,0);
   const p=part.attributes.position;
   const projected=area(outline)-holes.reduce((s,h)=>s+area(h),0);
   let triangles=0;
   for(let i=0;i<p.count;i+=3){
    const tri=[i,i+1,i+2];
    if(tri.every(j=>p.getY(j)>depth-.0001))triangles+=area(tri.map(j=>[p.getX(j),p.getZ(j)]));
   }
   assert.ok(projected>0&&Math.abs(projected-triangles)<.001,id+' '+frame+' '+outline[0]);
   for(const [x,z] of outline){
    assert.ok(Math.abs(z)<40&&x<70);
    assert.ok(Math.abs(z)<19||x>=-39,'wheel pocket');
   }
   part.dispose();
  }
 }
});

test('All seven ES underside views have the correct slots, guide axis and motor window',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es32','es24'])for(const [frame] of frameList(id)){
   const profile=tunedProfile(id,null,{frame});
   const car=buildModel(id,'mint',true,null,false,profile.setup);
   car.updateMatrixWorld(true);
   const get=k=>car.getObjectByName(k);
   const stock=get('chassis').children.filter(o=>o.name==='hardware');
   const metalAt=(x,z)=>new Raycaster(car.localToWorld(new Vector3(x,0,z)),new Vector3(0,1,0),0,car.scale.y*1.25)
    .intersectObjects(stock).length>0;
   const small=id==='es32',dubick=frame==='dubick',genesis=frame==='genesis';
   const label=id+' '+frame;
   for(const sign of [-1,1]){
    assert.ok(!metalAt(-46,sign*5)&&metalAt(-51,sign*15),label+' bearing foot');
    assert.ok(metalAt(0,sign*39),label+' floating pan');
    assert.equal(metalAt(0,sign*28),small,label+' shoulder');
    if(small){
     assert.equal(metalAt(25,sign*32.6),!dubick,label+' wedge');
     assert.equal(metalAt(3.5,sign*30),frame!=='horky',label+' transverse slit');
     assert.equal(metalAt(12,sign*16.88),!genesis,label+' long taper');
    }else{
     assert.equal(metalAt(0,sign*18.23),frame!=='dubick',label+' rear blade');
     assert.equal(metalAt(0,sign*24),frame==='h16',label+' rear taper');
    }
   }
   assert.equal(metalAt(12,0),small,label+' front spine');
   assert.equal(metalAt(-46,0),!small&&dubick,label+' split motor window');
   assert.equal(get('guide-pickup').position.x,64);
   assert.equal(get('rear-axle').position.x,-51);
   assert.equal(get('drive-pinion').parent,get('motor-assembly'));
   assert.ok(profile.kit.checks.every(r=>!r.issue),label);
  }
 }finally{delete globalThis.document}
});

test('Production 1:32 envelope is 75% of 1:24, with a 16.5 mm tyre for §4.3.2',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  function size(id){
   const car=buildModel(id);
   car.updateMatrixWorld(true);
   const bounds=new Box3();
   for(const mesh of car.children){
    if(!['shadow','frame-contact'].includes(mesh.name))bounds.expandByObject(mesh,true);
   }
   if(id==='prod32'){
    const tyreDiameter=car.getObjectByName('rear-wheels').userData.radius*2000;
    assert.ok(Math.abs(tyreDiameter-16.5)<.001);
    assert.equal(classes.find(c=>c.id===id).scale,24/32);
   }
   return bounds.getSize(new Vector3()).multiplyScalar(1000);
  }
  const expected=size('prod24').multiplyScalar(24/32);
  assert.ok(expected.distanceTo(size('prod32'))<.05);
 }finally{delete globalThis.document}
});

test('Anglewinder gears mesh at the opposite upright, Formula remains inline',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   const location=name=>car.getObjectByName(name).getWorldPosition(new Vector3());
   const gear=location('driven-gear'),pinion=location('drive-pinion'),motor=location('motor-assembly');
   if(id==='f132'){
    assert.equal(motor.z,0);
    assert.ok(Math.abs(gear.z-.00245)<1e-8&&Math.abs(pinion.z)<1e-8);
   }else{
    assert.ok(gear.z<0&&pinion.z<motor.z&&motor.z<0,id);
    assert.ok(Math.abs(gear.z-pinion.z)<1e-8&&Math.abs(gear.y-pinion.y)<1e-8);
    const pitch=(id.startsWith('prod')||id.startsWith('junior')?.4:25.4/72)*(drives[id].spur+drives[id].pinion)/2000;
    assert.ok(Math.abs(pinion.x-gear.x-pitch)<1e-8);
   }
  }
 }finally{delete globalThis.document}
});

import {RubberLane,TyreContact,columns,rows,maxBonus} from './rubber.js';
import {RubberMap} from './rubber-map.js';

test('A pass leaves two tyre tracks, independent of speed and travel direction at the seam',()=>{
 for(const id of ['ufa','orsk']){
  const path=lane(4,circuit(id));
  function run(steps,slide=0,spin=0){
   const lane=new RubberLane(),patch=new TyreContact(path,classes[0],lane);
   const dx=.6/steps;
   for(let j=0;j<steps;j++){
    patch.sample(-.25+j*dx,0,0,0);
    patch.deposit(dx,slide,spin);
   }
   return lane;
  }
  const a=run(12),b=run(117);
  for(let i=0;i<a.film.length;i++)assert.ok(Math.abs(a.film[i]-b.film[i])<1e-6);
  assert.ok(a.film[8]>0&&a.film[23]>0&&a.film[(rows-1)*columns+8]>0);
  assert.equal(a.film[16],0);
  assert.equal(a.film[rows/2*columns+8],0);
  assert.ok(run(12,.6).coverage()>a.coverage());
  assert.ok(run(12,0,1).coverage()>a.coverage());
 }
});

test('Grip builds gradually and locally, then saturates. Cleaning removes the benefit',()=>{
 const path=lane(4),laneSurface=new RubberLane(),patch=new TyreContact(path,classes[0],laneSurface);
 const grip=()=>patch.sample(0,0,0,0);
 assert.equal(grip(),1);
 let previous=1;
 for(let pass=1;pass<=600;pass++){
  patch.sample(-.25,0,0,0);patch.deposit(.6,0,0);
  const factor=grip();
  assert.ok(factor>=previous&&factor<=1+maxBonus);
  if(pass===1)assert.ok(factor>1&&factor<1.002);
  if(pass===25)assert.ok(factor>1.015&&factor<1.025);
  previous=factor;
 }
 assert.ok(grip()>1.039);
 assert.equal(patch.sample(path.length/2,0,0,0),1);
 assert.ok(patch.sample(0,.84,.15,0)<grip());
 laneSurface.clear();
 assert.equal(grip(),1);
});

test('Surface follows the lane and venue across car changes. GPU data clears locally',()=>{
 const map=new RubberMap();map.select('umelets');
 const paint=(i)=>{
  const patch=new TyreContact(lane(i,circuit('umelets')),classes[0],map.lanes[i]);
  patch.sample(-.25,0,0,0);patch.deposit(.6,.5,.5);
 };
 paint(4);paint(2);map.sync();
 const at=i=>map.bytes[i*columns+8];
 assert.ok(at(4)>0&&at(2)>0);
 assert.equal(at(3),0);
 const saved=map.lanes[4];
 map.select('ufa');assert.ok(map.bytes.every(v=>v===0));
 map.select('umelets');assert.equal(map.lanes[4],saved);
 const other=new Session(4,classes[3],circuit('umelets'),saved);
 other.s=0;other.tick(.1);assert.ok(other.gripFactor>1);
 map.lanes[4].clear();map.sync();
 assert.ok(at(4)===0&&at(2)>0);
 map.texture.dispose();
});

test('Rubber matters to launch and cornering, with no free acceleration at speed',()=>{
 const car=classes[0],surface=new RubberLane();
 surface.film.fill(1);
 const compare=(v,corner=false)=>{
  const a=new Session(4,car),b=new Session(4,car,circuit(),surface);
  if(corner){
   for(let s=0;s<a.track.length;s+=.02){
    if(Math.abs(a.track.pose(s).k)>1.3){a.s=b.s=s;break}
   }
  }
  a.v=b.v=v;a.tick(1);b.tick(1);
  return [a,b];
 };
 const [fresh,warm]=compare(0);
 assert.ok(warm.v>fresh.v&&warm.wheelSpeed-warm.v<fresh.wheelSpeed-fresh.v);
 const [clean,grippy]=compare(6,true);
 assert.ok(Math.abs(clean.slide)>Math.abs(grippy.slide));
 const [fast,faster]=compare(17);
 assert.equal(fast.v,faster.v);
});

test('Stopped cars and detached cars do not lay rubber',()=>{
 const car=new Session(4),surface=car.contact.lane;
 for(let n=0;n<240;n++)car.tick(0);
 assert.equal(surface.coverage(),0);
 for(let n=0;n<2400&&!car.out;n++)car.tick(1);
 assert.ok(car.out&&surface.coverage()>0);
 const revision=surface.revision;
 while(car.out)car.tick(1);
 assert.equal(surface.revision,revision);
});

import {encodeLink,decodeLink} from './link.js';
import {validHeat,nextLane,applyInput,standings} from './heat.js';
test('Friends use separate lanes and only supported layouts, models and distances',()=>{
 const lanes=[6];
 while(lanes.length<8)lanes.push(nextLane(lanes));
 assert.equal(nextLane(lanes),undefined);
 const opts={course:'umelets',model:'prod24',laps:10,lanes};
 assert.ok(validHeat(opts));
 for(const bad of [{model:'no'},{course:'no'},{laps:null},{lanes:[4,4]},{lanes:[1,8]},{lanes:[1]}])
  assert.ok(!validHeat({...opts,...bad}));
});
test('Invitation and answer are distinct, bounded and restricted to a data channel',async()=>{
 const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 01:23\r\n';
 const code=await encodeLink({type:'offer',sdp});
 assert.deepEqual(await decodeLink(code,'offer'),{type:'offer',sdp});
 await assert.rejects(decodeLink(code,'answer'));
 await assert.rejects(decodeLink(code.replace(/^SC\d+-/,'SC20-'),'offer'));
 await assert.rejects(decodeLink('bad','offer'));
 for(const tail of ['m=audio 1234\r\n',' '.repeat(40000)]){
  const ans=await encodeLink({type:'answer',sdp:sdp+tail});
  await assert.rejects(decodeLink(ans,'answer'));
 }
});
test('Remote controls cannot set positions or results and out-of-range batches are rejected',()=>{
 const car=new Session();
 for(const input of [[1,-1,0,0],[1,1,1,7],[61,1,1,0],[1,1,1.1,0],[1,NaN,1,0],[1,1,0],[.5,0,0,0],null])
  assert.ok(!applyInput(car,input,5,0));
 assert.equal(car.clock,0);
 assert.equal(car.s,-.24);
});
test('A complete eight-lane race gives matching finishes and rubber on every replica',()=>{
 const racers=[],replicas=[];
 for(let lane=0;lane<8;lane++){
  const local=new Session(lane),remote=new Session(lane);
  racers.push(local);replicas.push(remote);
  let frame=0;
  while(local.finish==null&&frame<3000){
   const data=[4+frame%11,.12+lane*.004,.55,0];
   assert.ok(applyInput(local,data,5,local.clock));
   assert.ok(applyInput(remote,JSON.parse(JSON.stringify(data)),5,remote.clock));
   frame++;
  }
  assert.ok(local.finish>0);
  assert.equal(remote.laps.length,5);
  assert.equal(remote.finish,local.finish);
  assert.equal(remote.contact.lane.coverage(),local.contact.lane.coverage());
  assert.ok(!applyInput(local,[5,.15,.55,0],5,local.clock));
 }
 assert.deepEqual(standings(racers).map(s=>s.index),standings(replicas.reverse()).map(s=>s.index));
});

import {nickname,roster} from './heat.js';
test('Pilot names support Cyrillic and duplicate labels stay tied to distinct lanes',()=>{
 assert.equal(nickname('  Илья  32  '),'Илья 32');
 assert.equal(nickname('A\u202eБ<>_7'),'AБ_7');
 assert.equal(nickname('  '),'');
 assert.equal(nickname('я'.repeat(20)).length,16);
 const map=roster([5,2,1],['Искра','Искра','']);
 assert.equal(map.get(2),'Искра');assert.equal(map.get(1),'');assert.equal(map.size,3);
 assert.throws(()=>roster([1,4],['один']));
 assert.throws(()=>roster([1,4],['один','<div>']));
});
test('Orsk uses a lower, gradual upper approach and maintains a clear underpass on all lanes',()=>{
 const course=circuit('orsk');
 assert.equal(Math.max(...course.road.map(p=>p.y)),.125);
 assert.equal(Math.min(...course.road.map(p=>p.y)),-.085);
 for(let i=0;i<8;i++){
  const path=lane(i,course);
  let steepest=0;
  for(let s=0;s<path.length;s+=.015)steepest=Math.max(steepest,path.pose(s).slope);
  assert.ok(steepest<.065,'lane '+(i+1)+' approach '+steepest);
  const points=course.road.map((p,j)=>edge(j,(i-3.5)*.12,0,course.road));
  const below=points.filter(p=>p[1]<-.04);
  const upper=course.road.filter(p=>p.y>.08);
  let crossings=0;
  for(const [x,y,z] of below)for(const p of upper){
   if(Math.hypot(x-p.x,z-p.z)<.55){
    crossings++;
    assert.ok(p.y-.093-y>.11);
   }
  }
  assert.ok(crossings>0);
 }
});

test('ES-32 input and output gears keep circular tooth paths as the axle turns',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const car=buildModel('es32');
  for(const name of ['driven-gear','drive-pinion','armature']){
   const rotor=car.getObjectByName(name);
   const axis=rotor.getWorldPosition(new Vector3());
   for(let i=0;i<80;i++){
    car.setWheelTravel(i*.0017);
    const origin=rotor.getWorldPosition(new Vector3());
    assert.ok(axis.distanceTo(origin)<1e-10);
    const x=rotor.localToWorld(new Vector3(1,0,0)).sub(origin);
    const y=rotor.localToWorld(new Vector3(0,1,0)).sub(origin);
    const z=rotor.localToWorld(new Vector3(0,0,1)).sub(origin);
    assert.ok(Math.abs(x.length()-car.scale.y)<1e-10);
    assert.ok(Math.abs(y.length()-car.scale.y)<1e-10);
    assert.ok(Math.abs(x.dot(y))+Math.abs(x.dot(z))+Math.abs(y.dot(z))<1e-12);
   }
  }
 }finally{delete globalThis.document}
});

test('Formula spindle terminates flush with the pinion, clear of rear axle',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const car=buildModel('f132');car.updateMatrixWorld(true);
  const spindle=new Box3().setFromObject(car.getObjectByName('motor-spindle'),true);
  const pinion=new Box3().setFromObject(car.getObjectByName('drive-pinion'),true);
  const axle=car.getObjectByName('rear-axle').getWorldPosition(new Vector3());
  assert.ok(spindle.min.x>axle.x+.00103);
  assert.ok(Math.abs(spindle.min.x-pinion.min.x)<.0001);
  assert.ok(spindle.max.x>pinion.max.x);
 }finally{delete globalThis.document}
});

test('The guide carries two separate contact braids directly over the rails, including 1:32',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id);
   car.showChassis(true);car.inspectPickup(true);
   car.updateMatrixWorld(true);
   for(const [name,sign] of [['brush-left',-1],['brush-right',1]]){
    const bounds=new Box3().setFromObject(car.getObjectByName(name),true);
    assert.ok(bounds.min.y>=0&&bounds.min.y<.0001);
    assert.ok(bounds.getCenter(new Vector3()).z*sign>.004);
    assert.ok(Math.min(Math.abs(bounds.min.z),Math.abs(bounds.max.z))>.002);
    assert.ok(Math.max(Math.abs(bounds.min.z),Math.abs(bounds.max.z))<.007);
   }
   assert.ok(car.getObjectByName('woven-pickups').geometry.attributes.position.count>1000);
   assert.ok(car.getObjectByName('guide-blade'));
   car.inspectPickup(false);
   assert.ok(car.getObjectByName('guide-blade')&&!car.getObjectByName('woven-pickups').visible);
   car.rotation.y=-.23;car.aimPickup(.23);
   const p=car.guide.localToWorld(new Vector3(1,0,0)).sub(car.guide.getWorldPosition(new Vector3()));
   assert.ok(Math.abs(p.z)<1e-9);
  }
 }finally{delete globalThis.document}
});

test('Angled pinions clear the inside face of the sponge tyre throughout a revolution',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   if(id==='f132')continue;
   const car=buildModel(id);
   const tyre=car.getObjectByName('tyres').geometry.attributes.position;
   let inner=Infinity;
   for(let j=0;j<tyre.count;j++)inner=Math.min(inner,Math.abs(tyre.getZ(j))*car.scale.z);
   const pinion=car.getObjectByName('drive-pinion');
   for(let j=0;j<80;j++){
    car.setWheelTravel(j*.0017);
    car.updateMatrixWorld(true);
    const edge=new Box3().setFromObject(pinion,true).min.z;
    assert.ok(inner+edge>.00005,id+' pinion clearance '+(inner+edge));
   }
  }
 }finally{delete globalThis.document}
});

import {tyreUse,fitWheels,fitWear} from './wheels.js';
import {contactUniforms,makeContact} from './contact.js';
test('ES-24 inspection keeps the race outline, open rear and clearance above the leads',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  let original;
  for(const macro of [false,true]){
   const car=buildModel('es24','sky',macro);
   car.updateMatrixWorld(true);
   const skin=car.getObjectByName('es24-lexan');
   assert.equal(skin.material.map.image.width,macro?4096:2048);
   const shape=new Box3().setFromObject(skin,true);
   if(original){
    assert.ok(shape.min.distanceTo(original.min)<.0001);
    assert.ok(shape.max.distanceTo(original.max)<.0001);
    assert.ok(skin.geometry.index.count>90000*3);
   }else original=shape;
   const height=(x,z)=>new Raycaster(new Vector3(x/1000,.05,z/1000),new Vector3(0,-1,0))
    .intersectObject(skin)[0].point.y;
   assert.ok(height(5,8)>height(5,-8)+.003);
   assert.ok(height(52,34)>height(52,14)+.008);
   assert.equal(new Raycaster(new Vector3(-.12,.011,0),new Vector3(1,0,0),0,.05).intersectObject(skin).length,0);
   const wire=car.getObjectByName('chassis').children.find(o=>o.material?.color.getHex()===0xffc913);
   const points=wire.geometry.attributes.position,p=new Vector3();
   // Sample the upper envelope of the silicone along both loops.
   for(let i=0;i<points.count;i+=21){
    p.fromBufferAttribute(points,i).applyMatrix4(wire.matrixWorld);
    if(p.x>.035)assert.ok(height(p.x*1000,p.z*1000)>p.y+.00015,'wire intersects the nose');
   }
   car.showChassis(true);assert.equal(skin.visible,false);
  }
 }finally{delete globalThis.document}
});

test('Tyre pickup is bounded and wheel rotation alone never ages the sponge',()=>{
 assert.equal(tyreUse(0),0);
 assert.ok(tyreUse(200)>0&&tyreUse(200)<tyreUse(800));
 assert.ok(tyreUse(10000)<=1);
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const car=buildModel('es24');car.setWheelTravel(150);
  assert.equal(car.tyreUse.value,0);
 }finally{delete globalThis.document}
});

test('Close-up shadow follows the car, invalidates with the shell and releases on low',()=>{
 const car=new Group(),plane=new Group();plane.name='shadow';car.add(plane);
 const room={background:123,overrideMaterial:null};
 let draws=0,target=null;
 const c=makeContact({getRenderTarget:()=>target,setRenderTarget:t=>target=t,
  render(s,camera){draws++;assert.equal(camera.layers.mask,4);assert.ok(s.overrideMaterial&&target)}});
 try{
  c.draw(room,car,3);assert.equal(draws,1);
  assert.equal(contactUniforms.contactMap.value.image.width,1024);
  const local=new Vector3(.012,.006,.003);
  const point=local.clone().applyMatrix4(contactUniforms.contactMatrix.value);
  car.position.set(-2,.15,4);car.rotation.y=1.5;
  c.draw(room,car,3);assert.equal(draws,1);
  assert.ok(point.distanceTo(car.localToWorld(local).applyMatrix4(contactUniforms.contactMatrix.value))<1e-6);
  plane.visible=false;c.draw(room,car,3);assert.equal(draws,2);
  assert.deepEqual(room,{background:123,overrideMaterial:null});assert.equal(target,null);
  c.draw(room,car,1);assert.equal(contactUniforms.contactMap.value,null);
  assert.equal(contactUniforms.contactStrength.value,0);
 }finally{c.dispose()}
});

test('Inspection and race shells have closed front lips and broad Production bonnets',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   let triangles=0;
   for(const macro of [false,true]){
    const car=buildModel(id,undefined,macro);
    car.updateMatrixWorld(true);
    const skin=car.getObjectByName(id+'-lexan');
    assert.equal(car.userData.macro,macro);
    assert.ok(skin.geometry.index.count>triangles,id+' inspection mesh');
    triangles=skin.geometry.index.count;
    assert.equal(skin.material.map.image.width,(id==='f132'?1024:2048)*(macro?2:1));
    if(id!=='f132'){
     const p=skin.geometry.attributes.position;
     let front=0;
     for(let i=0;i<p.count;i++)if(p.getX(i)>(id==='es24'||id==='junior24'?82.325:83.99)){
      front++;
      assert.ok(p.getY(i)<(id==='g7'?3.31:1.7),id+' front edge is lifted');
     }
     assert.ok(front>76);
     assert.equal(car.getObjectByName('front-wheels'),undefined);
    }
    if(id.startsWith('prod')){
     const height=(x,z)=>new Raycaster(new Vector3(x*car.scale.x,.05,z*car.scale.z),new Vector3(0,-1,0))
      .intersectObject(skin)[0].point.y/car.scale.y;
     // Compare with the outer shoulder beyond the headlamp bezel.
     for(const x of [38,46,54,60]){
      const shoulder=Math.max(height(x,37),height(x,24));
      assert.ok(height(x,0)>=shoulder-.75,id+' sunken centre');
      assert.ok(height(x,16)>shoulder-1,id+' deep side channel');
     }
     assert.ok(height(0,14)>30,id+' full-width roof');
     const glazing=car.getObjectByName(id+'-glass');
     assert.ok(glazing.material.transparent);
     car.showChassis(true);assert.equal(glazing.visible,false);
    }
    car.showChassis(true);assert.equal(skin.visible,false);
   }
  }
 }finally{delete globalThis.document}
});

test('Trued foam wraps once without a seam, keeps both bore seats and rolls with each worn pair',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b);
 for(const {id} of classes)for(const rim of rims[id])for(const clearance of [Math.min(...cuts),Math.max(...cuts)]){
  const setup={rim:rim.code,clearance},tyres=new TyreSet(id,setup),car=new Group();
  car.scale.setScalar(drives[id].scale);
  if(id==='es32')car.scale.set(.00081,drives[id].scale,.00077);
  car.guide=new Group();car.guide.position.x=59;
  fitWheels(car,id,'black',setup);fitWear(car);
  const rotor=car.getObjectByName('rear-wheels'),tread=rotor.getObjectByName('tyres');
  const {position:p,uv}=tread.geometry.attributes;
  const radial=1000*car.scale.y,axial=1000*car.scale.z;
  const half=p.count/2,profile=half/65;
  const radius=i=>Math.hypot(p.getX(i),p.getY(i))*radial;
  const depth=i=>tyres.wheels.edge-Math.abs(p.getZ(i))*axial;
  assert.ok(Number.isInteger(profile)&&profile>=12);
  assert.ok(tread.geometry.index.count/3<5000);
  assert.notEqual(uv.getY(0),uv.getY(half));
  const coords=uv.array.slice();
  tyres.advance(1600,1600,.7);
  for(const used of [false,true]){
   car.setWear(used?tyres:0);
   car.setWheelTravel(.013);
   assert.deepEqual(uv.array,coords);
   for(const start of [0,half]){
    // fitWear batches geometry uploads at one micrometre resolution.
    const loss=used?(start?tyres.rightLoss:tyres.leftLoss):0;
    const R=tyres.freshRadius-Math.round(loss*1000)/1000;
    const section=Array.from({length:profile},(_,j)=>start+j);
    near(Math.min(...section.map(radius)),rim.diameter/2);
    near(Math.max(...section.map(radius)),R);
    near(Math.min(...section.map(depth)),0);
    near(Math.max(...section.map(depth)),rim.width);
    for(const i of section){
     const end=i+half-profile;
     near(p.getX(i),p.getX(end));near(p.getY(i),p.getY(end));near(p.getZ(i),p.getZ(end));
     near(uv.getX(end)-uv.getX(i),1);near(uv.getY(end),uv.getY(i));
     if(!used&&i>start){
      const mm=Math.hypot(radius(i)-radius(i-1),depth(i)-depth(i-1));
      near(54*(uv.getY(i)-uv.getY(i-1)),mm);
     }
    }
    const contact=section.filter(i=>Math.abs(radius(i)-R)<.00001);
    assert.ok(contact.length>=2);
    assert.ok(Math.max(...contact.map(depth))-Math.min(...contact.map(depth))>rim.width*.85);
   }
  }
 }
});

test('Rear rims have one watertight turned section, with a clear bore and two seated lips in millimetres',()=>{
 for(const {id} of classes)for(const rim of rims[id]){
  const car=new Group();
  car.scale.setScalar(drives[id].scale);
  if(id==='es32')car.scale.set(.00081,drives[id].scale,.00077);
  fitWheels(car,id,'black',{rim:rim.code});
  const wheel=car.getObjectByName('rear-wheels'),{kit}=wheel.userData;
  const radial=1000*car.scale.y,axial=1000*car.scale.z;
  const label=id+' '+rim.code;
  // Weld coincident points on the lathe seam and across material batches.
  // Each oriented edge must have one opposite partner. A separate torus
  // would also pass that check, so walk the meridian as a single loop.
  const borders=new Set(),ids=new Map(),next=new Map();
  let triangles=0;
  for(const name of ['hubs','rims']){
   const {attributes:{position:p},index}=wheel.getObjectByName(name).geometry;
   const vertices=[];
   for(let i=0;i<p.count;i++){
    const x=p.getX(i)*radial,y=p.getY(i)*radial,z=p.getZ(i)*axial;
    const r=Math.hypot(x,y),d=kit.edge-Math.abs(z);
    assert.ok(r>=kit.axle/2&&r<=rim.diameter/2+.00001&&d>0&&d<=rim.width-.049,label);
    const key=[x,y,z].map(v=>Math.round(v*10000)).join('/');
    if(!ids.has(key))ids.set(key,ids.size);
    vertices.push(ids.get(key));
   }
   triangles+=index.count/3;
   for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++){
    const a=index.getX(i+k),b=index.getX(i+(k+1)%3);
    const u=vertices[a],v=vertices[b];
    assert.notEqual(u,v,label);
    const forward=u*65536+v;
    const reverse=v*65536+u;
    if(!borders.delete(reverse)){
     assert.ok(!borders.has(forward),label);
     borders.add(forward);
    }
    const cut=j=>Math.abs(p.getX(j))<.00001&&p.getY(j)>0&&p.getZ(j)>0;
    if(cut(a)&&cut(b)&&p.getX(index.getX(i+(k+2)%3))>0){
     assert.ok(!next.has(u),label);
     next.set(u,v);
    }
   }
  }
  assert.equal(borders.size,0,label);
  assert.ok(triangles<11264,label);
  const start=next.keys().next().value;
  let u=start;
  do{
   const v=next.get(u);
   assert.ok(next.delete(u),label);
   u=v;
  }while(u!==start);
  assert.equal(next.size,0,label);
 }
});

test('All rear rims have a continuous sloping web recessed inside the tyre',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id),rear=car.getObjectByName('rear-wheels');
   const rim=rear.getObjectByName('rims');
   rim.updateMatrixWorld();
   const kit=rear.userData.kit,unit=1000*car.scale.y;
   const face=kit.edge/(car.scale.z*1000),hub=kit.axle/2+.98;
   const inner=(hub+.3)/unit,outer=(kit.rim.diameter/2-.98)/unit;
   for(const sign of [-1,1]){
    for(let i=0;i<16;i++){
     const a=(i+.125)*Math.PI/8; // Sample between lathe seams.
     const depth=r=>new Raycaster(new Vector3(r*Math.cos(a),r*Math.sin(a),sign*face),new Vector3(0,0,-sign))
      .intersectObject(rim)[0]?.distance;
     assert.ok(depth(outer)>2.7&&depth(inner)>depth(outer),id+' conical inner surface');
    }
   }
  }
 }finally{delete globalThis.document}
});

import {paintOrskNumbers} from './room.js';
test('Orsk numbers run from the pilots outward and the stencil clears both braids',()=>{
 const labels=[];
 const ctx={fillText:(text,x,y)=>labels.push({text,x,y})};
 paintOrskNumbers(ctx,128,2048);
 assert.equal(ctx.textBaseline,'middle');
 assert.deepEqual(labels.map(l=>l.text),['8','7','6','5','4','3','2','1']);
 const orsk=circuit('orsk');
 for(const [i,{text,y}] of labels.entries()){
  assert.equal(+text,laneNumber(i,'orsk'));
  const slot=lane(i,orsk).at(0)[2];
  const mark=orsk.road[0].z+(y/2048-.5)*.96;
  const halfHeight=parseFloat(ctx.font.split(' ')[1])*.96/4096;
  assert.ok(mark-slot-halfHeight>.008&&mark-slot+halfHeight<.06);
 }
});
test('Production-32 tyres change the grip limit, preserve the motor and separate records',()=>{
 const black=raceProfile('prod32'),colour=raceProfile('prod32','colour');
 assert.equal(black,raceProfile('prod32','black'));
 assert.equal(black.grip,68);
 for(const key of ['power','emf','braking','scale'])assert.equal(colour[key],black[key]);
 for(const v of [0,5,10,15])assert.ok(Math.abs(traction(colour,v)/traction(black,v)-.9)<1e-10);
 for(const c of classes)if(c!==black)assert.equal(raceProfile(c.id,'colour'),c);
 assert.equal(recordKey('prod32',4,'orsk','black'),'best-orsk-v11-prod32-4');
 assert.notEqual(recordKey('prod32',4,'orsk','colour'),recordKey('prod32',4,'orsk'));
 const run=(profile,gas)=>{
  const s=new Session(4,profile,circuit('orsk'));
  for(let i=0;i<2400&&!s.laps.length&&!s.offs;i++)s.tick(gas);
  return s;
 };
 assert.ok(run(black,.55).laps[0].offs===0);
 assert.equal(run(colour,.55).offs,1);
 assert.ok(run(colour,.5).laps[0].offs===0);
});
test('Only the Production-32 rear sponge changes colour, leaving the rims and other cars intact',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,type] of [['prod32','colour'],['prod32','black'],['es32','colour']]){
   const wheels=buildModel(id,undefined,false,type).getObjectByName('rear-wheels');
   assert.equal(wheels.getObjectByName('tyres').material.color.getHex(),
    id==='prod32'&&type==='colour'?0xe36936:0x292a2d);
   assert.equal(wheels.getObjectByName('rims').material.color.getHex(),0xe2e4e6);
  }
 }finally{delete globalThis.document}
});
test('Heat participants must agree on a supported Production-32 compound',()=>{
 const opts={course:'orsk',model:'prod32',laps:5,lanes:[4,3]};
 assert.ok(!validHeat(opts));
 for(const tyres of ['black','colour'])assert.ok(validHeat({...opts,tyres}));
 assert.ok(!validHeat({...opts,tyres:'slick'}));
 assert.ok(!validHeat({...opts,model:'prod24',tyres:'colour'}));
});

import {frameGate,displayProfile,prefs} from './settings.js';
import {padReader,stick} from './pad-ui.js';
import {readPico,picoGas,picoPad} from './pico.js';
import {posters,drawPoster} from './posters.js';

test('Render cadence, fractional limits, mode switch and no backlog',()=>{
 for(const cap of [0,30,60,75,90,120,144,165,180,240,360]){
  const gate=frameGate();let frames=0;
  for(let i=0;i<7200;i++)frames+=gate(i*1000/720,cap);
  assert.ok(Math.abs(frames-(cap||720)*10)<=1,cap+' / '+frames);
  assert.equal(gate(20000,cap),true);
  assert.equal(gate(20000.1,cap),!cap);
  assert.equal(gate(20000.2,0),true);
 }
});
test('Custom video settings leave the base preset intact',()=>{
 const base={scale:.8,shadow:2048,filter:4};
 assert.deepEqual(displayProfile(base,{...prefs,renderScale:150,shadowSize:0,filterLevel:16}),{scale:1.2,shadow:0,filter:16});
 assert.deepEqual(displayProfile(base),base);
});
function mock518(){
 return {index:0,id:'pad',axes:[0,0,-1,0,1,-1],buttons:Array.from({length:32},()=>({pressed:false,value:0}))};
}
test('Pad menus suppress mapped throttle, held Start, reconnect and stick drift',()=>{
 const read=padReader(),p=mock518(),step=t=>read(p,'b0',t).action;
 step(0);p.buttons[0].value=1;assert.ok(!step(1));
 p.buttons[9].value=1;assert.equal(step(2),'start');assert.ok(!step(3));
 read(null,null,4);assert.ok(!step(5));assert.equal(Math.abs(stick(-.15)),0);
 p.axes[0]=1;assert.equal(step(10),'right');assert.ok(!step(120));assert.equal(step(411),'right');
 p.axes[0]=0;p.buttons[7].value=1;
 assert.equal(read(p,'b7',430).zoom,0);assert.equal(read(p,'',431).zoom,1);
});
test('Pico recognises exactly one choke stage, distinguishes profiles and bypass',()=>{
 const pad=mock518(),press=i=>pad.buttons[i]={pressed:true,value:1};
 press(19);assert.equal(readPico(pad),null);press(25);
 const p=readPico(pad);
 assert.deepEqual(p,{speed:.5,brake:1,trim:0,step:3,turbo:false,cartridge:25});
 assert.equal(picoGas(0,p),0);assert.equal(picoGas(1,p),1);
 pad.axes[5]=1;press(24);
 assert.ok(picoGas(.4,readPico(pad))<picoGas(.4,p));assert.ok(picoGas(1,readPico(pad))<1);
 press(23);assert.equal(picoGas(1,readPico(pad)),1);
 press(10);pad.axes[0]=1;assert.equal(picoPad(pad,true).axes[2],1);
 press(22);assert.equal(readPico(pad),null);
});
test('Event banner art draws for the four documented locations',()=>{
 const ctx=new Proxy({},{get:(target,key)=>target[key]||(()=>ctx)});
 assert.equal(Object.keys(posters).length,4);
 for(const [id,p] of Object.entries(posters))drawPoster(id,ctx,p.width,p.height);
});
import {restoreInput} from './settings.js';
test('Reset delivers the master volume as a real input event',()=>{
 const slider=new EventTarget();
 slider.value='28';
 let volume;
 slider.addEventListener('input',event=>{volume=Number(event.target.value)});
 restoreInput(slider,65);
 assert.equal(volume,65);
});

import {boardRows,liveBoard} from './timing.js';
import {hall,deckThickness} from './room.js';
test('Red 1 is nearest the pilots on every straight, black 8 farthest, with records tied to physical slots',()=>{
 const palette=['#e52a30','#fcfcf7','#1baf7c','#ff8212','#2382df','#ffd322','#9d3bb5','#1b1b20'];
 for(const {id} of venues){
  const course=circuit(id);
  const local=new Session(7,classes[0],course),rival=new Session(0,classes[0],course);
  const times=colors.map((_,i)=>4+i/10);
  const training=boardRows(id,local,[],times,false);
  const heat=boardRows(id,local,[{rival}],[],true);
  const physical=colors.map((_,i)=>{
   const path=lane(i,course);
   return {i,z:path.at(pilotPoint(path,course))[2]};
  }).sort((a,b)=>b.z-a.z);
  assert.ok(course.station>physical[0].z);
  // Do not accept the inner timing straight as the pilot straight.
  assert.ok(Math.abs(course.station-physical[0].z-.215)<.005,id+' red distance to console');
  for(const [rank,{i}] of physical.entries()){
   assert.equal(laneNumber(i,id),rank+1,id);
   assert.equal(laneIndex(rank+1,id),i);
   assert.equal(laneColor(i,id),palette[rank]);
   for(const rows of [training,heat]){
    assert.equal(rows[rank].color,palette[rank]);
    assert.equal(rows[rank].local,i===7);
   }
   assert.equal(training[rank].best,times[i].toFixed(3).replace('.',','));
   assert.equal(heat[rank].active,i===0||i===7);
  }
 }
});
test('Training board shows the current class records and reverses the Orsk slots',()=>{
 const car=new Session(4);
 const records=[3,0,0,0,4.995];
 const rows=()=>boardRows('orsk',car,[],records,false);
 assert.equal(rows()[7].best,'3,000');
 assert.equal(rows()[3].local,true);
 assert.equal(rows()[3].number,4);
 assert.equal(rows()[3].clock,'0,0');
 assert.equal(rows()[3].best,'4,995');
 car.started=true;car.clock=6.9;car.lapStart=5.1;
 car.laps.push({time:4.8761,offs:0});
 assert.equal(rows()[3].lap,'2');assert.equal(rows()[3].clock,'1,8');
 assert.equal(rows()[3].best,'4,876');assert.equal(rows()[3].last,'4,876');
 car.out=1.5;assert.equal(rows()[3].clock,'1,8');
 car.laps.push({time:3,offs:1});car.out=0;
 assert.equal(rows()[3].last,'3,000');assert.equal(rows()[3].best,'3,000');
});
test('A heat keeps independent clocks, ignores solo records and stops each finished row',()=>{
 // Board rows are ordered by pilot-facing lane number, not mesh index.
 const local=new Session(laneIndex(3,'ufa')),rival=new Session(laneIndex(6,'ufa'));
 const rows=()=>boardRows('ufa',local,[{rival}],Array(8).fill(1),true);
 assert.equal(rows()[2].local,true);assert.equal(rows()[5].number,6);
 assert.equal(rows()[2].best,'—');assert.equal(rows()[5].clock,'0,0');
 rival.laps.push({time:3,offs:1},{time:4.043,offs:0},{time:5,offs:0});
 rival.finish=12.34;
 assert.equal(rows()[5].lap,'3');assert.equal(rows()[5].clock,'ФИНИШ');
 assert.equal(rows()[5].best,'3,000');assert.equal(rows()[5].last,'5,000');
 assert.equal(rows()[5].local,false);assert.equal(rows()[2].clock,'0,0');
 assert.equal(rows().filter(r=>r.active).length,2);
});
test('All halls have a wall monitor and drawing it does not advance physics',()=>{
 for(const id of ['orsk','ufa','anaconda','umelets','kuznetsk']){
  const root=new Group();hall(root,()=>{},circuit(id));
  const wall=root.getObjectByName('timing'),terminal=root.getObjectByName('timing-terminal');
  assert.ok(wall&&terminal);
  assert.equal(terminal.material,wall.material);
  assert.equal(terminal.onBeforeRender,wall.onBeforeRender);
  root.getObjectByName('hall-furniture').traverse(node=>{
   if(node.geometry)assert.ok(node.geometry.attributes.position.array.every(Number.isFinite),id);
  });
  const club=root.getObjectByName('club-interior');
  assert.equal(club.rotation.y,id==='ufa'?Math.PI:0);
  assert.equal(roomYaw(circuit(id)),club.rotation.y);
  if(id==='ufa'){
   const c=circuit(id),sign=root.getObjectByName('club-ufa');
   root.updateMatrixWorld(true);
   const behind=sign.matrixWorld.elements[14]-c.station;
   assert.ok(behind>1.5&&behind<2);
   assert.ok(rowPosition(c,1).z < -c.halfDepth-3);
  }
  assert.equal(typeof root.userData.updateTiming,'function');
 }
 const local=new Session(6);local.started=true;
 let uploads=0;
 const ctx={fillText(){},fillRect(){}};
 const mesh={material:{map:{image:{getContext:()=>ctx},set needsUpdate(v){if(v)uploads++}}}};
 const feed=liveBoard(mesh,'orsk');
 const update=(now,moving=true)=>feed(local,[],[],false,moving,now);
 update(0);assert.equal(uploads,0);mesh.onBeforeRender();assert.equal(uploads,1);
 local.clock=.085;update(85);mesh.onBeforeRender();assert.equal(uploads,1);
 update(120);mesh.onBeforeRender();assert.equal(uploads,2);
 update(122,false);mesh.onBeforeRender();mesh.onBeforeRender();assert.equal(uploads,2);
 assert.equal(local.clock,.085);
});

test('Production-24 gains speed over 0.27 on all 40 long straights with the stock 9/35 pair',()=>{
 const car=tunedProfile('prod24');
 const original={...car,topEnd:{from:.7,power:45,emf:2.92}};
 const electric=tunedProfile('prod24',null,{frame:'c95',drive:'bldc'});
 const previousElectric={...electric,topEnd:{...electric.topEnd,power:electric.topEnd.power*.9}};
 // The Ufa back straight starts at a different distance on each lane.
 // Scan across the timing line so we also find the full pilot straights.
 for(const {id} of venues){
  const course=circuit(id);
  for(let i=0;i<8;i++){
   const track=lane(i,course);
   let from=0,to=0,start=-track.length;
   for(let x=start;x<track.length;x+=.02){
    if(Math.abs(track.pose(x).k)>.01){
     if(x-start>to-from){from=start;to=x}
     start=x+.02;
    }
   }
   from+=.05;to-=.05; // Clear the sampled transitions into the bends.
   assert.ok(to-from>5);
   function exitSpeed(profile){
    const s=new Session(i,profile,course);
    s.s=from;s.v=7;
    while(s.clock<2){
     const x=s.s,v=s.v;
     assert.ok(Math.abs(s.track.pose(x).k)<.02,id+' '+i+' '+x);
     s.tick(1);
     if(s.s>=to)return v+(s.v-v)*(to-x)/(s.s-x);
    }
    assert.fail(id+' did not complete straight');
   }
   const forecast=straightForecast(car,course,i);
   assert.ok(Math.abs(forecast.speed-3.6*exitSpeed(car))<.001);
   const ratio=exitSpeed(car)/exitSpeed(original);
   assert.ok(ratio>1.08&&ratio<1.11,id+' '+i+' '+ratio);
   const other=exitSpeed(electric)/exitSpeed(previousElectric);
   assert.ok(other>1.06&&other<1.11,id+' BLDC '+i+' '+other);
  }
 }
});
test('Production-24 preserves partial throttle, braking and lateral limits',()=>{
 const car=raceProfile('prod24'),previous={...car,topEnd:undefined,power:36.4,emf:2.58};
 assert.deepEqual([car.grip,car.aero,car.releaseLimit,car.braking],[80,.142,.0045,5.36]);
 for(const gas of [0,.15,.5,.7]){
  const a=new Session(4,car),b=new Session(4,previous);
  a.v=b.v=9;
  for(let i=0;i<30;i++){
   a.tick(gas);b.tick(gas);
   assert.equal(a.v,b.v);assert.equal(a.s,b.s);
  }
 }
 assert.deepEqual(classes.filter(c=>c.topEnd).map(c=>c.id),['prod24']);
});

test('Rear wheel overspeed persists briefly after easing off and costs forward drive in a bend',()=>{
 const sliding=new Session(),settled=new Session();
 sliding.v=2;sliding.slide=.92;
 for(let j=0;j<4;j++)sliding.tick(1);
 assert.ok(sliding.spin>.2);
 for(const key of ['v','s','slide','turn','drift','settledDrive'])settled[key]=sliding[key];
 const initial=sliding.spin;
 for(const s of [settled,sliding])s.tick(.35);
 assert.ok(sliding.spin>0&&sliding.spin<initial);
 assert.ok(sliding.wheelSpeed>settled.wheelSpeed&&sliding.v<settled.v);
 for(let j=0;j<80;j++)sliding.tick(.25);
 assert.ok(sliding.spin<.002&&!sliding.offs);
});

test('Moving weight forward supports the guide but limits launch, braking reloads the guide',()=>{
 const launch=guideShare=>{
  const s=new Session(3,{...classes[0],guideShare});
  for(let j=0;j<8;j++)s.tick(1);
  assert.ok(s.guideLoad<guideShare);
  return s;
 };
 const front=launch(.50),back=launch(.36);
 assert.ok(front.guideLoad>back.guideLoad&&front.v<back.v);
 front.tick(0,1);
 assert.ok(front.guideLoad>front.guideShare);
});

test('ES-24 lifts partway then settles on both SYuT exits. Light front ends and excess speed still release',()=>{
 const course=circuit('ufa'),profile=tunedProfile('es24');
 for(const [index,at] of [[0,7.3],[7,28.03]]){
  function run(guideShare=.43,v=2.2,gas=1){
   const s=new Session(index,{...profile,guideShare},course);
   s.s=at;s.v=s.wheelSpeed=v;
   s.turn=s.slide=v*v*s.track.pose(at).k/s.car.grip;
   let high=0,steps=0;
   for(;steps<30&&!s.offs;steps++){
    s.tick(gas);
    assert.ok(s.guideRise>=0&&s.guideRise<bladeTravel(s.car));
    const view=playback(s,.5);
    if(!s.out)assert.ok(Math.abs(view.guideRise-(s.guideRise+s.previous.guideRise)/2)<1e-14);
    high=Math.max(high,s.guideRise);
   }
   assert.equal(s.guideRise,0);
   assert.equal(s.guideVelocity,0);
   return {high,steps,s};
  }
  const normal=run(),rear=run(.34);
  assert.ok(normal.high>.001&&normal.high<.003);
  assert.equal(normal.s.offs,0);assert.ok(normal.s.v>7.5);
  assert.ok(run(.5).high<normal.high);
  assert.equal(rear.s.offs,1);
  assert.ok(rear.steps>4&&rear.high>.003);
  assert.equal(rear.s.loose.lift,bladeTravel(profile));
  // Overspeed alone still clears the guide, including under braking.
  for(const gas of [0,1]){
   const fast=run(.43,5.3,gas);
   assert.equal(fast.s.offs,1);
   assert.equal(fast.high,0);
  }
 }
});

test('Guide travel resolves a peak between ticks and returns without bouncing or leaking into service',()=>{
 const s=new Session(7,tunedProfile('prod24'));
 const depth=bladeTravel(s.car),gravity=9.81*s.guideLoad*s.normalScale/(s.guideShare**2+1/12);
 // Start and end below the rim with the highest point halfway through.
 s.guideRise=depth-gravity*dt*dt/16;
 s.guideVelocity=gravity*dt/2;
 assert.ok(s.climbGuide(0));
 afterService(s);
 assert.equal(s.guideRise,0);assert.equal(s.guideVelocity,0);
 assert.equal(s.previous.guideRise,0);
 assert.ok(!s.climbGuide(6));assert.ok(s.guideRise>0);
 const here=s.track.pose(0);
 const pose=guided(here,0,s.car,0,s.track,0,0,s.guideRise);
 assert.ok(pose.pitch>Math.atan(here.slope));
 for(let n=0;n<40;n++)assert.equal(s.climbGuide(0),false);
 assert.equal(s.guideVelocity,0);assert.equal(s.guideRise,0);
});

test('A high-geared G-7 can still lift its guide, and a ramp or choke prevents that exit',()=>{
 const course=circuit('ufa');
 function exit(pinion,input,choke=0){
  const car=tunedProfile('g7','black',{pinion});
  const s=new Session(7,car,course);
  s.s=28.03;s.v=s.wheelSpeed=2.2;
  s.turn=s.slide=s.v**2*s.track.pose(s.s).k/car.grip;
  for(let j=0;j<32&&!s.out;j++){
   assert.ok(Math.abs(s.slide)<.65);
   s.tick(input(j),.55,choke);
  }
  return s.offs;
 }
 const full=()=>1;
 assert.equal(exit(8,full),0);
 assert.equal(exit(10,full),1);
 assert.equal(exit(10,full,6),0);
 assert.equal(exit(10,j=>Math.min(1,.1+j/18)),0);
 assert.equal(exit(10,j=>j===0?1:0),0);
});

test('Mixed SC54 rooms retain the original abrupt guide lift, ramp, choke and pulse behaviour',()=>{
 // Two opposite tight turns of the real Ufa layout, well below lateral release speed.
 for(const [index,at] of [[0,7.3],[7,28]]){
  const run=(input,choke=0,guideShare=.43,start=at)=>{
   const s=new Session(index,{...classes[0],guideShare});
   s.dynamicLift=false;
   s.s=start;s.v=2.2;
   s.turn=s.slide=s.v**2*s.track.pose(s.s).k/s.car.grip;
   assert.ok(Math.abs(s.slide)<.32);
   for(let j=0;j<20&&!s.out;j++)s.tick(input(j),.55,choke);
   return s;
  };
  const full=()=>1,off=run(full);
  assert.equal(off.offs,1);
  assert.equal(off.spin,0);assert.equal(off.settledDrive,0);
  const {x,z}=off.loose;
  for(let j=0;j<180;j++)off.tick(0);
  const distance=Math.hypot(off.loose.x-x,off.loose.z-z);
  assert.ok(distance>.04&&distance<.24);
  assert.equal(off.loose.hits,0);
  assert.equal(run(j=>Math.min(1,.1+j/18)).offs,0);
  assert.equal(run(full,6).offs,0);
  assert.equal(run(full,0,.50).offs,0);
  assert.equal(run(j=>j===0?1:0).offs,0);
  assert.equal(run(full,0,.43,0).offs,0);
  assert.equal(run(full,0,.43,at).offs,1);
 }
});

test('Fresh, run-in, cooled and cleaned compound remain local and respect the four percent cap',()=>{
 const surface=new RubberLane(),patch=new TyreContact(lane(4),classes[0],surface);
 const grip=()=>patch.sample(0,0,0,0);
 assert.equal(grip(),1);
 for(let j=0;j<60;j++){
  surface.advanceTime(4);
  patch.sample(-.25,0,0,0);patch.deposit(.6,0,0);
 }
 const hot=grip(),film=surface.coverage();
 assert.ok(hot>1.025&&hot<=1.04);
 assert.equal(patch.sample(9,0,0,0),1);
 surface.advanceTime(600);
 const cool=grip();
 assert.ok(cool>1&&cool<hot-.004);
 assert.equal(surface.coverage(),film);
 surface.clear();
 assert.equal(grip(),1);assert.equal(surface.heat(0),0);
});

test('One reference hour consumes 0.8 mm of clearance and 1.6 mm of diameter. Gentle laps wear more slowly',()=>{
 const s=new Session(4,raceProfile('prod32'),circuit('umelets'));
 const fresh=s.tyres.diameter;
 for(let j=0;j<600;j++)s.tick(0);
 assert.equal(s.tyres.clearance,.8);
 for(let j=1;j<=3600/dt;j++){
  s.tick(.22);
  if(j%(900/dt)===0){
   assert.equal(s.tyres.seconds,j*dt);
   assert.ok(s.tyres.loss>0&&s.tyres.loss<.8*j*dt/3600);
   assert.ok(Math.abs(s.tyres.diameter-(fresh-2*s.tyres.loss))<1e-8);
  }
 }
 assert.equal(s.offs,0);assert.ok(s.laps.length>200);
 assert.ok(s.tyres.clearance<.12&&s.tyres.clearance>0);
 for(let i=0;i<600/dt&&s.tyres.clearance>0;i++)s.tick(.22);
 assert.equal(s.tyres.clearance,0);
 s.tick(.22);assert.equal(s.tyres.clearance,0);
 assert.ok(s.tyres.seconds>3600);
 assert.equal(fresh-2*Math.max(s.tyres.leftLoss,s.tyres.rightLoss),fresh-1.6);
 // The other side may still have tread when the first side runs out.
 assert.ok(s.tyres.diameter>=fresh-1.6&&s.tyres.diameter<fresh-1.59);
 for(let i=0;i<60/dt&&s.tyres.diameter>fresh-1.6;i++)s.tick(.22);
 assert.equal(s.tyres.diameter,fresh-1.6);
 const old=[s.clock,s.laps.length,s.s,s.contact.lane.revision,s.driveTravel];
 s.replaceTyres();
 assert.deepEqual([s.clock,s.laps.length,s.s,s.contact.lane.revision,s.driveTravel],old);
 assert.equal(s.tyres.clearance,.8);
 assert.equal(s.tyres.diameter,fresh);assert.equal(s.tyres.ratio,1);
 const end=s.clock+15;while(!s.out&&s.clock<end)s.tick(1);
 assert.ok(s.out);
 const before=s.tyres.seconds;
 while(s.out)s.tick(1);
 assert.equal(s.tyres.seconds,before);
});

test('Tyre rollout changes acceleration, shaft rotation, braking and grip as the deck gets lower',()=>{
 for(const profile of [...classes,raceProfile('prod32','colour')]){
  function drive(elapsed,gas,v){
   const s=new Session(3,profile);
   s.tyres.advance(elapsed);s.v=v;s.wheelSpeed=v;
   s.tick(gas);
   return s;
  }
  const fresh=drive(0,.35,1),middle=drive(1600,.35,1),end=drive(3600,.35,1);
  assert.ok(middle.v>fresh.v&&end.v<fresh.v,profile.id);
  assert.ok(middle.driveTravel>middle.wheelTravel);
  assert.ok(middle.gripFactor>fresh.gripFactor&&fresh.gripFactor>end.gripFactor);
  assert.ok(drive(1800,0,6).v<drive(0,0,6).v);
  // Above half the no-load speed, reduced rollout costs more
  // speed than the extra torque at the wheel can recover.
  const fast=profile.id==='g7'?21:13;
  assert.ok(drive(1800,1,fast).v<drive(0,1,fast).v);
  assert.equal(fresh.driveTravel,fresh.wheelTravel);
 }
});

test('Worn rear sponge loses radius while front contacts, metal rim and gear alignment stay intact',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id),rear=car.getObjectByName('rear-wheels');
   const rubber=rear.getObjectByName('tyres'),rim=rear.getObjectByName('rims');
   const gear=car.getObjectByName('driven-gear');
   const location=o=>o.getWorldPosition(new Vector3());
   const guide=location(car.guide);
   const stock=location(gear).distanceTo(location(rear));
   const width=()=>new Box3().setFromObject(rim,true).getSize(new Vector3()).y;
   const metal=width();
   for(const mm of [.4,.8,0]){
    car.setWear(mm);car.updateMatrixWorld(true);
    const box=new Box3().setFromObject(rubber,true);
    assert.ok(Math.abs(box.min.y)<.00001,id+' contact');
    assert.ok(Math.abs(box.max.y-2*(rear.userData.radius-mm/1000))<.00001,id+' diameter');
    assert.ok(Math.abs(width()-metal)<.00001);
    assert.ok(location(car.guide).distanceTo(guide)<1e-9);
    assert.ok(Math.abs(location(gear).distanceTo(location(rear))-stock)<.00001);
   }
  }
 }finally{delete globalThis.document}
});

test('Umelets keeps the round hairpin and opens both arcs onto the pilot straight',()=>{
 for(let i=0;i<8;i++){
  const path=lane(i,circuit('umelets'));
  let apex=0;
  for(let d=0;d<path.length;d+=.01)if(path.at(d)[0]>path.at(apex)[0])apex=d;
  // Find the vertical tangent between mesh samples. Check well past
  // the top of the hairpin, including the former horizontal link.
  let lo=apex-.03,hi=apex+.03;
  for(let n=0;n<16;n++){
   const mid=(lo+hi)/2;
   if(path.pose(mid).yaw<Math.PI/2)lo=mid;else hi=mid;
  }
  apex=(lo+hi)/2;
  const [x,,z]=path.at(apex);
  const radius=.767+(i-3.5)*.12;
  for(let j=-22;j<=12;j++){
   const {p,k}=path.pose(apex+radius*j/10);
   assert.ok(Math.abs(Math.hypot(p[0]-x+radius,p[2]-z)-radius)<.009);
   assert.ok(Math.abs(k*radius-1)<.16,'No straight or kink at lane '+i);
  }
  // From the hairpin the reverse bend flows into the long straight.
  // Both radii are larger than the old 1.30 and 1.14 m bends.
  const exit=apex+radius*(Math.PI/2-Math.atan(.11/1.29));
  const offset=(i-3.5)*.12;
  for(const [d,sign,r] of [[.85,-1,1.76-offset],[3.85,1,1.30+offset]]){
   let k=0;
   for(let j=-10;j<=10;j++)k+=path.pose(exit+d+j*.016).k;
   assert.ok(Math.abs(21/k-sign*r)<.03,'exit radius on lane '+i);
  }
 }
});

test('SYuT uphill hairpin: ES-32 stops without hopping, including coasting across the lanes',()=>{
 for(const [index,speed,start] of [[4,9,25.38],[5,17,26.43],[6,10,26.92],[7,8,27.62],[7,17,27.62]]){
  const s=new Session(index,raceProfile('es32'),circuit('ufa'));
  s.s=start;s.v=speed;
  for(let n=0;n<100&&!s.out;n++)s.tick(1);
  assert.ok(s.loose);
  const position=()=>['x','y','z','yaw','pitch','roll','hits'].map(k=>s.loose[k]);
  while(s.out>1)s.tick(1);
  const parked=position();
  assert.ok(s.loose.y>0&&s.loose.y<.21);
  assert.equal(Math.hypot(s.loose.vx,s.loose.vz),0);
  while(s.out>.55){
   s.tick(1);
   assert.deepEqual(position(),parked);
  }
  while(s.out)s.tick(1);
  assert.equal(s.offs,1);assert.equal(s.v,0);
 }
});

test('Local deck, stable rest and continuous recovery across 18,000 forced releases',()=>{
 // Exercise every lane and car even where a driver would normally stay in the slot.
 for(const venue of venues)for(let i=0;i<8;i++){
  const course=circuit(venue.id);
  let rail=false,free=false;
  for(const car of [...classes,raceProfile('prod32','colour')]){
   const s=new Session(i,car,course);
   for(let j=0;j<50;j++){
    const start=s.s=s.track.length*j/50,pose=s.track.pose(start);
    s.slide=(Math.sign(pose.k)||1)*(j%2?1:-1);
    s.drift=.2*s.slide;s.v=[2,6,10,14,18][(j+i)%5];
    const b=s.loose=releaseGuide(s,pose);
    s.slide=s.drift=s.v=0;s.out=1.5;
    const label=[venue.id,i,car.id,j].join('/');
    let parked=false;
    while(s.out){
     const {x,y,z,pitch,yaw,roll,vx,vz}=b;
     const speed=Math.hypot(vx,vz);
     s.tick(j%2);
     const displacement=Math.hypot(x-b.x,y-b.y,z-b.z);
     assert.ok(Number.isFinite(displacement)&&Math.abs(b.yaw-yaw)<.08,label);
     assert.ok(Math.abs(b.pitch-pitch)<.05&&Math.abs(b.roll-roll)<.05,label);
     if(!b.rest||s.out>=b.rest.duration){
      assert.ok(displacement<=speed*dt+.002,label);
      if(!speed){
       parked=true;
       assert.ok(!displacement&&roll===b.roll&&pitch===b.pitch&&yaw===b.yaw,label);
      }
     }else assert.ok(displacement<.035,label);
    }
    assert.ok(parked&&s.s===start&&s.loose===null,label);
    const target=guided(pose,0,car,0,s.track,s.s);
    assert.ok(Math.hypot(b.x-target.x,b.y-target.y,b.z-target.z)<.001,label);
    assert.ok(Math.abs(Math.sin((b.yaw-pose.yaw)/2))<.001,label);
    if(b.hits)rail=true;else free=true;
   }
  }
  assert.ok(rail&&free);
 }
});

test('Pilot view tracks the SYuT recovery at low, 75 Hz and high refresh rates',()=>{
 for(const hz of [30,75,144]){
  const s=new Session(7,raceProfile('es32'),circuit('ufa'));
  const camera=new PerspectiveCamera(50,1.55,.16,50),aim=new Vector3();
  camera.position.set(s.course.stationX+3.5*.51,1.02,s.course.station+.485);
  s.s=27.62;s.v=8;
  while(!s.out&&s.clock<1)s.tick(1);
  assert.ok(s.loose);
  const old=s.s;
  let previous,steps=0;
  for(let f=0;f<=2*hz;f++){
   while(steps<Math.floor(f/hz/dt)){s.tick(0);steps++}
   const b=s.loose||guided(s.track.pose(s.s),s.slide,s.car);
   const target=new Vector3(b.x,b.y+.04,b.z);
   camera.fov=follow(camera.position,aim,target,[b.x,b.y,b.z],camera.fov,camera.aspect,2.1,1/hz,!f);
   camera.lookAt(aim);camera.updateMatrixWorld();camera.updateProjectionMatrix();
   target.project(camera);
   assert.ok(Math.abs(target.x)<.65&&Math.abs(target.y)<.65&&Math.abs(target.z)<1);
   if(s.out<.7&&s.out>.55&&previous)assert.ok(target.distanceTo(previous)<.0001);
   previous=target;
  }
  assert.equal(s.s,old);assert.equal(s.loose,null);
 }
});

test('Long slide from the Orsk bridge returns smoothly within the original penalty',()=>{
 const course=circuit('orsk');
 for(const car of classes){
  const s=new Session(0,car,course);
  s.s=s.track.length-12.2;
  const pose=s.track.pose(s.s);
  s.slide=1;s.drift=.2;s.v=18;
  const b=s.loose=releaseGuide(s,pose);
  s.slide=s.drift=s.v=0;s.out=1.5;
  let peak=0;
  while(s.out){
   const {x,y,z}=b;
   s.tick(0);
   if(b.rest)peak=Math.max(peak,Math.hypot(x-b.x,y-b.y,z-b.z)/dt);
  }
  assert.ok(peak>0&&peak<8.1,car.id+' recovery speed '+peak);
  assert.ok(Math.abs(s.clock-1.5)<dt+.0001);
  const target=guided(pose,0,car,0,s.track,s.s);
  assert.ok(Math.hypot(b.x-target.x,b.y-target.y,b.z-target.z)<.001);
 }
});

test('Orsk diagonal off the bridge tightens continuously into the pilot straight on eight slots',()=>{
 const course=circuit('orsk');
 for(let i=0;i<8;i++){
  const path=lane(i,course),offset=(i-3.5)*.12;
  const exit=.750+offset,approach=1.846+offset;
  // Trace backwards from the straight to the common vertical tangent.
  const join=9.157+exit*Math.PI/2;
  const [x,,z]=path.at(-join);
  assert.ok(Math.abs(x-offset-3.933)<.005&&Math.abs(course.road[0].z-z-.750)<.006);
  for(let j=-14;j<=6;j++){
   const r=j<0?exit:approach,angle=j*.1;
   const {p,k}=path.pose(-join-r*angle);
   assert.ok(Math.abs(p[0]-x+r*(1-Math.cos(angle)))<.005);
   assert.ok(Math.abs(p[2]-z+r*Math.sin(angle))<.005);
   assert.ok(k>.3,'flat or kink on slot '+i+' at '+angle);
  }
  const {yaw}=path.pose(-join-approach*.66-.25);
  assert.ok(Math.abs(yaw-.908)<.01,'diagonal heading');
 }
});

test('Orsk narrower snake and round right return on all lanes',()=>{
 const course=circuit('orsk');
 const legs=course.road.filter(p=>p.x<0&&Math.abs(p.z+1)<.1&&Math.abs(p.nz)<.002);
 const span=Math.max(...legs.map(p=>p.x))-Math.min(...legs.map(p=>p.x));
 assert.ok(Math.abs(span-6.08)<.02);
 for(let i=0;i<8;i++){
  const path=lane(i,course);
  let apex=0;
  for(let d=0;d<path.length;d+=.01)if(path.at(d)[0]>path.at(apex)[0])apex=d;
  const [x,,z]=path.at(apex),r=1.269-(i-3.5)*.12;
  // Include the former horizontal and vertical flats at the far end.
  for(let j=-15;j<=19;j++){
   const {p,k}=path.pose(apex+r*j/10);
   assert.ok(Math.abs(Math.hypot(p[0]-x+r,p[2]-z)-r)<.01);
   assert.ok(Math.abs(k*r+1)<.18,'round return '+i+' '+j);
  }
 }
});

test('Two deslots on a single lap keep one elapsed time on every venue and board',()=>{
 for(const {id} of venues){
  const s=new Session(3,classes[0],circuit(id));
  for(let i=0;i<24000&&!s.laps.length;i++)s.tick(s.offs<2?1:.18);
  const lap=s.laps[0];
  assert.equal(lap.offs,2);assert.equal(s.offs,2);assert.ok(lap.time>3);
  assert.equal(s.lapOffs,0);
  for(const network of [false,true]){
   const row=boardRows(id,s,[],[],network).find(r=>r.local);
   assert.equal(row.last,lap.time.toFixed(3).replace('.',','));
   assert.equal(row.best,row.last);
  }
 }
});

import {roomAddress,online} from './online.js';
test('Room lookup normalises Cyrillic nicknames, spaces and case without publishing the name',async()=>{
 const id=await roomAddress(' Вираж  21 ');
 assert.equal(id,await roomAddress('вИРАЖ 21'));
 assert.notEqual(id,await roomAddress('вираж 22'));
 assert.match(id,/^slotcar-54-[a-f0-9]{32}$/);
 await assert.rejects(roomAddress('  '));
});

test('Room requests require individual approval and expire safely on close',async t=>{
 let server,resolve;
 const ready=new Promise(r=>resolve=r);
 class Peer extends EventEmitter{
  constructor(){super();server=this;queueMicrotask(()=>this.emit('open'))}
  destroy(){this.emit('disconnected')}
 }
 const requests=new Map(),joined=[],received=[],left=[],looks=[];
 const room=online({host:true,owner:'Пилот'},{
  ready:resolve,fail:assert.fail,canJoin:()=>true,
  ask:(p,accept)=>requests.set(p.name,accept),cancel:p=>requests.delete(p.name),
  admit:(p,name)=>{joined.push(name);looks.push(p.outfit)},left:p=>left.push(p.name),receive:(p,m)=>received.push(m)
 },async()=>({Peer}));
 t.after(()=>room.close());
 await ready;
 function knock(name,outfit){
  const ch=Object.assign(new EventEmitter(),{open:true,label:'slotcar-54',serialization:'raw',
   dataChannel:{bufferedAmount:0},send(){},close(){this.open=false;this.emit('close')}});
  server.emit('connection',ch);ch.emit('open');
  ch.emit('data',JSON.stringify({t:'knock',name,outfit}));return ch;
 }
 const a=knock('А'),b=knock('Б'),c=knock('В',138240);
 assert.equal(requests.size,3);assert.equal(joined.length,0);
 a.emit('data','{"t":"input"}');
 assert.equal(a.open,false);assert.equal(received.length,0);
 requests.get('Б')(false);assert.equal(b.open,false);
 requests.get('В')(true);assert.deepEqual(joined,['В']);assert.deepEqual(looks,[138240]);
 c.emit('data','{"t":"ready"}');assert.deepEqual(received,[{t:'ready'}]);
 c.close();assert.deepEqual(left,['В']);
 knock('Г');const expired=requests.get('Г');
 room.close();expired(true);
 assert.equal(requests.size,0);assert.deepEqual(joined,['В']);
});

import {playback} from './playback.js';
test('Full throttle on the Orsk straight renders continuous travel between 240 Hz ticks',()=>{
 const course=circuit('orsk');
 for(const hz of [60,75,120,144,165,240,360])for(const car of classes)for(let i=0;i<8;i++){
  const game=new Session(i,car,course);
  game.s=game.track.length-8.8;game.started=true;
  game.v=game.wheelSpeed=7;
  game.tick(1); // Establish the preceding sample for displays faster than 240 Hz.
  let acc=0,last;
  for(let f=0;f<hz*.51;f++){
   acc+=1/hz;
   while(acc>=dt){game.tick(1);acc-=dt}
   const view=playback(game,acc/dt),[x]=game.track.at(view.s);
   if(last){
    // Apparent speed between frames must agree with the integrated speed,
    // even if the frame contained one more tick, or no tick at all.
    const expected=(last.v+view.v)/2;
    assert.ok(Math.abs((last.x-x)*hz-expected)<.09,[hz,car.id,i,f].join('/'));
    assert.ok(Math.abs((view.rollTravel-last.rollTravel)*hz-expected)<.09);
    assert.ok(view.driveTravel>last.driveTravel);
   }
   last={x,v:view.v,rollTravel:view.rollTravel,driveTravel:view.driveTravel};
  }
  assert.equal(game.offs,0);
 }
});
test('Pilot camera does not pulse every fifth frame at 75 Hz',()=>{
 const c=circuit('orsk'),s=new Session(3,classes[0],c);
 const camera=new PerspectiveCamera(50,16/9,.16,50),aim=new Vector3();
 camera.position.set(c.stationX-.255,1.02,c.station+.485);
 s.s=s.track.length-8.8;s.v=s.wheelSpeed=7;
 let acc=0,lastX,lastStep;
 for(let f=0;f<39;f++){
  acc+=1/75;
  while(acc>=dt){s.tick(1);acc-=dt}
  const view=playback(s,acc/dt),target=new Vector3(...s.track.at(view.s));
  target.y+=.0401;
  const ahead=s.track.at(view.s+Math.min(.85,view.v*.055));
  camera.fov=follow(camera.position,aim,target,ahead,camera.fov,camera.aspect,1,1/75,!f);
  camera.lookAt(aim);camera.updateMatrixWorld();camera.updateProjectionMatrix();
  const x=target.project(camera).x*960,step=x-lastX;
  if(f>14)assert.ok(Math.abs(step-lastStep)<8,'camera jerk at frame '+f);
  lastStep=step;lastX=x;
 }
});
test('Interpolated timing gate, deslot, recovery and finish never change the race state',()=>{
 const s=new Session(3,classes[0],circuit('orsk'));
 assert.equal(playback(s,0),s);
 s.s=s.track.length-.015;s.started=true;s.v=s.wheelSpeed=10;
 s.tick(1);
 const clock=s.clock,position=s.s;
 const a=playback(s,0),b=playback(s,.5),c=playback(s,1);
 assert.ok(a.s<0&&c.s>0&&Math.abs(b.s-(a.s+c.s)/2)<1e-10);
 assert.ok(Math.abs(s.track.at(a.s)[0]-s.track.at(c.s)[0])<.045);
 assert.equal(s.clock,clock);assert.equal(s.s,position);assert.equal(s.laps.length,1);
 for(let i=0;i<240&&!s.out;i++)s.tick(1);
 assert.ok(s.out);
 assert.equal(playback(s,.5),s);
 while(s.out){
  const x=s.loose.x;
  s.tick(0);
  const view=playback(s,.5);
  if(s.out)assert.equal(view.loose.x,(x+s.loose.x)/2);
  else assert.equal(view.loose,null);
 }
 s.tick(1);s.finish=s.clock;
 assert.equal(playback(s,0),s);
});

import {guideArm,sideGear} from './drive.js';
import {slotWidth,slotDepth,groovedDeck,deckStations} from './groove.js';
import {Contacts} from './collisions.js';
import {HeatQueue,BotHeat,driver as autoDriver} from './racing.js';
import {MeshBasicMaterial,DoubleSide} from 'three';
test('All 40 slots have open mouths and a recessed floor on the rendered deck',()=>{
 for(const v of venues){
  const course=circuit(v.id),deck=groovedDeck(course.road,new MeshBasicMaterial({side:DoubleSide}));
  deck.updateMatrixWorld();
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.04);
  for(let i=0;i<8;i++){
   const path=lane(i,course),[x,y,z]=path.groove(.093);
   ray.ray.origin.set(x,y+.01,z);
   const hit=ray.intersectObject(deck)[0];
   assert.equal(hit.object.name,'slot-lining');
   assert.ok(Math.abs(hit.distance-.01-slotDepth)<.00001);
   const {yaw}=path.pose(.093);
   ray.ray.origin.set(x-.004*Math.sin(yaw),y+.01,z+.004*Math.cos(yaw));
   assert.equal(ray.intersectObject(deck)[0].object.name,'running-surface');
  }
 }
});

test('Transformed guide clears the slot through tight hairpins, overpasses and both drift directions',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const profile of classes){
   const model=buildModel(profile.id);
   const blade=model.getObjectByName('guide-blade');
   const box=new Box3().setFromBufferAttribute(blade.geometry.attributes.position);
   const width=box.max.z*.001;
   for(const v of venues)for(let i=0;i<8;i++){
    const path=lane(i,circuit(v.id));
    for(let n=0;n<160;n++){
     const s=n*path.length/160,pose=path.pose(s),side=n%2?-1:1;
     const b=guided(pose,.97*side,profile,.18*side,path,s);
     model.position.set(b.x,b.y,b.z);model.rotation.set(0,-b.yaw,b.pitch,'YXZ');
     model.aimPickup(b.heading,b.grade);model.updateMatrixWorld(true);
     for(const a of [box.min.x,0,box.max.x]){
      const tip=blade.localToWorld(new Vector3(a,box.min.y,0));
      const [x,y,z]=path.groove(s+guideArm(profile.id)+a*model.scale.x);
      const offset=Math.abs((tip.z-z)*Math.cos(b.heading)-(tip.x-x)*Math.sin(b.heading));
      assert.ok(offset+width<slotWidth/2&&tip.y<y-.002&&tip.y>y-slotDepth,
       [v.id,i,n,profile.id,offset,tip.y-y].join('/'));
     }
    }
   }
  }
 }finally{delete globalThis.document}
});

import {footprint,bodyBox} from './drive.js';
function obstacle(course,car,speed,level=0,edge=false){
 const a=new Session(3,car,course),b=new Session(4,car,course);
 a.s=b.s=0;a.v=speed;
 b.deslot();b.tick(0);
 const frame=guided(a.track.pose(0),0,car,0,a.track,0);
 // Set the wing car back by the extra nose length to test the
 // same front-edge contact, not a deep overlap on the side axis.
 const d=car.id==='g7'?.1195:.105*car.scale;
 const offset=edge?footprint[car.id][0]+footprint[car.id][1]*.32:0;
 Object.assign(b.loose,{x:frame.x+d*Math.cos(frame.yaw)-offset*Math.sin(frame.yaw),z:frame.z+d*Math.sin(frame.yaw)+offset*Math.cos(frame.yaw),
  yaw:frame.yaw+Math.PI/2,y:frame.y+level});
 return [a,b];
}
test('Broadside strikes, soft bumps, pickup and separate bridge levels across 40 track/class pairs',()=>{
 for(const venue of venues)for(const car of classes){
  const course=circuit(venue.id);
  for(const speed of [2,13]){
   const pair=obstacle(course,car,speed),[a,b]=pair,contacts=new Contacts();
   contacts.resolve(pair);contacts.resolve(pair);
   assert.equal(a.impacts,1);assert.equal(b.impacts,1);
   assert.equal(a.offs,1); // The obstacle is centred directly across the slot.
   assert.ok(a.v<speed&&b.out&&!b.loose.rest&&Math.hypot(b.loose.vx,b.loose.vz)>0);
   for(let j=0;j<dt**-1*2;j++){
    a.tick(0);b.tick(0);contacts.resolve(pair);
   }
   assert.equal(a.out,0);assert.equal(b.out,0);
   assert.ok(Number.isFinite(a.s)&&Number.isFinite(b.s));
  }
  for(const height of [-.21,.21,0]){
   const pair=obstacle(course,car,14,height);
   if(!height)pair[1].out=.1;
   new Contacts().resolve(pair);
   assert.equal(pair[0].impacts,0);
  }
 }
});
// Keep a clean driving reference for detecting unintended bumps and pace changes.
const cleanRun=()=>.999;
test('Bot starts, pace, real throttle, finishes and independent standings without mistakes',()=>{
 for(const venue of venues)for(const car of classes){
  const cars=Array.from({length:8},(_,i)=>new Session(i,car,circuit(venue.id)));
  const race=new BotHeat(cars[0],cars.slice(1),5,2,cleanRun);
  const pedal=autoDriver(cars[0],2,cleanRun);
  assert.equal(race.countdown,3);
  while(race.countdown)race.step(1,.55,0);
  assert.ok(cars.every(c=>c.s===-.24&&c.clock===0));
  for(let k=0;k<45/dt&&cars[0].finish==null;k++)race.step(pedal(race.tick),.55,0);
  assert.ok(cars[0].finish>0&&cars.every(c=>c.laps.length>=4&&!c.impacts&&!c.offs),venue.id+car.id);
  const end=race.tick;race.step(1,.55,0);assert.equal(race.tick,end);
 }
 const times=[0,1,2].map(level=>{
  const c=new Session(),pedal=autoDriver(c,level,cleanRun);
  for(let i=0;i<15/dt&&!c.laps.length;i++)c.tick(pedal(i));
  return c.lapStart;
 });
 assert.ok(times[0]>times[1]&&times[1]>times[2]);
});

test('Network heats give identical collisions across packet boundaries and continue past a finish',()=>{
 const run=(batch,order)=>{
  const cars=obstacle(circuit('ufa'),classes[0],12);
  const q=new HeatQueue(cars,0);
  assert.ok(!q.enqueue(3,[61,1,.55,0],0)&&!q.enqueue(99,[2,0,.5,0],0));
  for(let i=0;i<480;i+=batch)for(const index of order){
   const packet=[batch,.14,.55,0];
   assert.ok(q.enqueue(index,packet,i*dt));q.drain();
   assert.equal(packet[0],batch);
  }
  assert.equal(q.tick,480);assert.ok(cars.every(c=>c.impacts===1));
  cars[0].finish=2;
  q.enqueue(4,[12,0,.55,0],2);q.drain();assert.equal(q.tick,492);
  return cars.map(c=>[c.s,c.v,c.slide,c.offs,c.impacts,c.clock,c.driveTravel]);
 };
 assert.deepEqual(run(1,[3,4]),run(60,[4,3]));
});

test('A field at race pace can hit a full-throttle runaway and recover on every circuit',()=>{
 for(const venue of venues){
  let impacts=0;
  for(const car of classes){
   const cars=Array.from({length:8},(_,i)=>new Session(i,car,circuit(venue.id)));
   const race=new BotHeat(cars[0],cars.slice(1),5,1,cleanRun);
   for(let i=0;i<20/dt;i++){
    race.step(1,.55,0);
    for(const c of cars)if(c.loose){
     const {x,y,z,omega,vx,vz}=c.loose;
     assert.ok(Number.isFinite(x+y+z+omega)&&Math.hypot(vx,vz)<(car.id==='g7'?26:25),[venue.id,car.id,Math.hypot(vx,vz)].join('/'));
    }
   }
   assert.ok(cars[0].offs>1);
   const contacts=cars.reduce((sum,c)=>sum+c.impacts,0);
   assert.equal(contacts%2,0);
   impacts+=contacts/2;
  }
  assert.ok(impacts>0,venue.id);
 }
});

function botRandom(seed){
 return ()=>(seed=seed*16807%2147483647)/2147483647;
}
test('Bots can deslot alone, recover and finish. Identical trigger replay produces identical results',()=>{
 const totals=[];
 for(let level=0;level<3;level++){
  let offs=0,clean=0;
  // An expert can legitimately stay in the slot for 200 laps. Repeat the
  // same test on three different lanes with independent controller traces.
  for(let offset=0;offset<3;offset++)for(const [v,venue] of venues.entries())for(const [id,car] of classes.entries()){
   const course=circuit(venue.id),lane=(v+id*3+offset)%8;
   const bot=new Session(lane,car,course),replay=new Session(lane,car,course);
   const drive=autoDriver(bot,level,botRandom(2591+100433*lane+331*v+71*id));
   for(let tick=0;tick<150/dt&&bot.laps.length<8;tick++){
    const gas=drive(tick);
    assert.ok(gas>=0&&gas<=1);
    if(bot.out)assert.equal(gas,0);
    bot.tick(gas,.55);replay.tick(gas,.55);
   }
   assert.equal(bot.laps.length,8);
   assert.equal(bot.impacts,0);
   assert.equal(replay.offs,bot.offs);
   assert.deepEqual(replay.laps,bot.laps);
   offs+=bot.offs;clean+=bot.laps.filter(l=>!l.offs).length;
  }
  assert.ok(offs>0&&clean>450,'level '+level+' clean '+clean+' offs '+offs);
  totals.push(offs);
 }
 console.log('Unassisted bot deslots per 960 laps from novice to expert',totals);
 assert.ok(totals[0]>totals[1]&&totals[1]>totals[2]);
});

test('Bot race can have a solo mistake with a stationary player and no contact',()=>{
 const player=new Session(0),bot=new Session(7);
 const race=new BotHeat(player,[bot],5,0,botRandom(519));
 for(let k=0;k<65/dt&&bot.finish==null;k++)race.step(0,.55,0);
 assert.equal(player.s,-.24);assert.equal(player.offs,0);
 assert.equal(bot.impacts,0);assert.ok(bot.offs>0);assert.ok(bot.finish>0);
});

import {createSeries,assignedLane,TimedHeat,freshLanes,saveSurface,readSurface,protocol} from './competition.js';
test('Qualification, heats and finals rotate every number once per stage at all venues',()=>{
 for(const course of venues.map(v=>circuit(v.id)))for(const count of [8,16]){
  const series=createSeries({count,name:'Пилот',lane:5,qual:1,duration:1,level:1});
  const banks=[freshLanes(),freshLanes()];
  for(let n=0;n<=(count===8?8:16);n++){
   const race=new TimedHeat(series,course,classes[0],banks,cleanRun);
   assert.equal(race.cars.length,n?8:1);
   for(const grid of race.grids){
    assert.equal(new Set(grid.map(s=>s.index)).size,n?8:1);
    grid.forEach(s=>assert.equal(laneNumber(s.index,course.id),assignedLane(series,s.pilotId)));
   }
   for(const [i,s] of race.sessions.entries()){
    if(n===0)assert.equal(laneNumber(s.index,course.id),5);
    s.started=true;s.s=(.9-i*.04)*s.track.length;s.clock=6;
    s.laps.push({time:4+i*.1,offs:0});
    s.tyres.advance(1);
   }
   race.complete();
   if(n===0&&count===16)assert.deepEqual(series.groups[0],[0,3,4,7,8,11,12,15]);
   if(n===8&&count===16)assert.deepEqual(series.groups[0],[0,1,2,3,4,5,6,7]);
  }
  assert.ok(series.done);
  for(const p of series.pilots){
   assert.equal(p.wear,count+1);
   for(let j=1;j<count;j+=8)assert.equal(new Set(p.history.slice(j,j+8).map(h=>h.lane)).size,8);
  }
  assert.equal(protocol(series).split('\r\n').length,1+count*(count+1));
 }
});
test('Timed heats preserve partial lap, tyre wear and track surface through a saved lane change',()=>{
 const course=circuit('orsk'),banks=[freshLanes()];
 // Give the drivers enough time for a timed lap. Partial progress no longer breaks a qualifying tie.
 const series=createSeries({count:8,lane:1,qual:15,duration:8,level:1});
 const qual=new TimedHeat(series,course,classes[0],banks,cleanRun);
 while(!qual.results)qual.step(0,.55,0);
 assert.ok(qual.rows().slice(0,-1).every(r=>r.best>0));
 assert.equal(qual.rows().at(-1).id,0);
 const a=new TimedHeat(series,course,classes[0],banks,cleanRun);
 const drive=autoDriver(a.player,1,cleanRun);
 while(!a.results)a.step(drive(a.tick),.55,0);
 const old=a.player;
 assert.ok(old.s>0&&old.laps.length&&old.tyres.loss>0);
 const snapshot=JSON.parse(JSON.stringify(series));
 const restored=readSurface(JSON.parse(JSON.stringify(saveSurface(banks[0]))));
 assert.deepEqual(restored[old.index].film,banks[0][old.index].film);
 const b=new TimedHeat(snapshot,course,classes[0],[restored],cleanRun);
 assert.notEqual(old.index,b.player.index);
 assert.ok(Math.abs(old.s/old.track.length-b.player.s/b.player.track.length)<1e-10);
 assert.equal(b.player.lapTime,old.lapTime);assert.equal(b.player.tyres.loss,old.tyres.loss);
 assert.equal(b.player.v,0);assert.equal(b.remaining,8);
 const before=b.rows().find(r=>r.id===0);
 for(let i=0;i<720;i++)b.step(1,.55,0);
 assert.equal(b.player.clock,0);
 const nextDrive=autoDriver(b.player,1,cleanRun);
 while(!b.results)b.step(nextDrive(b.tick),.55,0);
 assert.ok(b.player.laps[0].time>old.lapTime);
 assert.equal(b.rows().find(r=>r.id===0).laps,before.laps+b.player.laps.length);
 assert.equal(b.tick,8/dt);
});

import {tunedProfile} from './setup.js';
import {impact,intact,worst} from './damage.js';
import {service} from './competition.js';
test('Garage defaults preserve all eight classes. Changes affect gearing, balance, wear and braking',()=>{
 for(const base of classes){
  const id=base.id,d=drives[id],stock=tunedProfile(id),bad=tunedProfile(id,null,{spur:-2,pinion:0,motor:'invalid',ballast:8});
  assert.equal(stock.setupKey,'');assert.deepEqual(stock,bad);
  for(const key of ['braking','grip','aero','power','emf','topEnd'])assert.deepEqual(stock[key],base[key]);
  const short=tunedProfile(id,null,{pinion:d.pinion-1}),long=tunedProfile(id,null,{spur:d.spur-2});
  assert.ok(short.rollout<stock.rollout&&long.rollout>stock.rollout);
  assert.ok(short.braking>stock.braking&&short.power>long.power);
  assert.notEqual(short.setupKey,long.setupKey);
  const speed=(car,v,gas)=>{
   const s=new Session(3,car);s.v=v;
   for(let j=0;j<20;j++)s.tick(gas);
   return s.v;
  };
  assert.ok(speed(short,8,0)<speed(long,8,0));
  if(id==='junior24'){
   assert.deepEqual(tunedProfile(id,null,{motor:'rpm'}),stock);
   assert.ok(speed(stock,8,1)>speed(tunedProfile(id,null,{can:'d16'}),8,1));
  }else{
   const high=id==='g7'?22:16;
   assert.ok(speed(tunedProfile(id,null,{motor:'rpm'}),high,1)>speed(tunedProfile(id,null,{motor:'torque'}),high,1));
  }
  const front=tunedProfile(id,null,{ballast:4,position:'front'}),back=tunedProfile(id,null,{ballast:4,position:'rear'});
  assert.ok(front.guideShare>.43&&back.guideShare<.43&&back.power<base.power);
  const soft=new Session(3,tunedProfile(id,null,{compound:'soft',clearance:.6}));
  const hard=new Session(3,tunedProfile(id,null,{compound:'hard',clearance:1}));
  assert.ok(soft.car.grip>hard.car.grip&&soft.car.aero>hard.car.aero);
  soft.tyres.advance(2100);hard.tyres.advance(2100);
  assert.equal(soft.tyres.clearance,0);assert.ok(soft.tyres.drag>0&&hard.tyres.clearance>.6);
  soft.replaceTyres();assert.equal(soft.tyres.clearance,.6);
 }
 assert.ok(tunedProfile('prod32','colour').grip<tunedProfile('prod32','black').grip);
});
test('Custom gears turn at the audible ratio and repair restores the shell and brush position',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const d=drives[id];
   const p=tunedProfile(id,null,{pinion:d.pinion+1,spur:d.spur-1,ballast:4});
   const m=buildModel(id,undefined,false,null,false,p.setup);
   const get=n=>m.getObjectByName(n);
   m.setWheelTravel(get('rear-wheels').userData.radius*.3);
   assert.ok(Math.abs(get('drive-pinion').rotation.z-(id==='f132'?-.3:.3)*p.ratio)<1e-6);
   const state=soundState(id,0,1,0,{p:[0,0,0],yaw:0},3,2,0,6,p.setup);
   assert.ok(Math.abs(state.base-6000/p.rollout)<1e-5);assert.equal(state.tooth,p.setup.pinion);
   const z=get('sill-pins').position.z,y=get('brush-left').position.y;
   m.setDamage({body:1,brush:1});
   assert.ok(get('sill-pins').position.z>z&&get('brush-left').position.y>y);
   m.setDamage(intact());assert.equal(get('sill-pins').position.z,z);assert.equal(get('brush-left').position.y,y);
  }
 }finally{delete globalThis.document}
});
test('Damage depends on impact speed and direction, excludes soft contacts and stock online sessions',()=>{
 for(const venue of venues)for(const base of classes){
  const course=circuit(venue.id),car=tunedProfile(base.id);
  for(const speed of [2,13]){
   const pair=obstacle(course,car,speed),contacts=new Contacts();
   contacts.resolve(pair);
   for(const s of pair)assert.equal(worst(s.damage)>0,speed===13);
   const d=structuredClone(pair[0].damage);
   contacts.resolve(pair);assert.deepEqual(pair[0].damage,d);
  }
  const clean=new Session(4,car,course),front=new Session(4,car,course),back=new Session(4,car,course);
  const net=new Session(4,base,course);impact(net,12,1);assert.deepEqual(net.damage,intact());
  impact(front,12,1);impact(back,12,-1);
  assert.ok(front.damage.brush&&!front.damage.axle&&back.damage.axle&&!back.damage.brush);
  for(const s of [clean,front,back]){s.v=7;s.tick(.65)}
  assert.ok(clean.v>front.v&&clean.v>back.v&&front.gripFactor<clean.gripFactor);
  for(let n=0;n<10;n++)impact(front,30,1);
  assert.equal(worst(front.damage),1);
 }
});
test('Pit service is charged once after save/reload. A full timed cup finishes with 16 pilots',()=>{
 const course=circuit('umelets'),car=tunedProfile('prod32','colour',{motor:'rpm',compound:'soft',pinion:7});
 let series=createSeries({count:16,name:'=formula',lane:3,qual:8,duration:7,level:2,setup:car.setup});
 const banks=[freshLanes(),freshLanes()];
 let last;
 for(let n=0;n<=16;n++){
  const race=new TimedHeat(series,course,car,banks,botRandom(n+700));
  const pilot=race.player;
  if(n===0)impact(pilot,8,1);
  if(n===1)assert.ok(pilot.damage.brush>0&&pilot.tyres.seconds>0);
  if(n===2){
   assert.deepEqual(pilot.damage,intact());assert.equal(pilot.tyres.seconds,0);
   const s=pilot.s;
   while(race.tick<3/dt)race.step(1,.55,0);
   assert.equal(pilot.s,s);assert.equal(pilot.tyres.seconds,0);
   race.step(1,.55,0);assert.ok(pilot.s>s);
  }
  if(n>=3)assert.equal(pilot.pitTime,0);
  const gas=autoDriver(pilot,2,cleanRun);
  while(!race.results)race.step(gas(race.tick),.55,0);
  if(n===1)service(series.pilots[0]);
  series=JSON.parse(JSON.stringify(series));last=race;
 }
 assert.equal(series.done,true);assert.ok(series.pilots.every(p=>p.history.length===17&&p.score.laps>0));
 assert.ok(protocol(series).includes("'=formula"));
 for(const rows of last.results)for(let j=1;j<8;j++){
  const a=rows[j-1],b=rows[j];assert.ok(a.laps+a.part>=b.laps+b.part);
 }
});
test('A hard solo rail strike persists after pickup, without a second car or time-based damage',()=>{
 const s=new Session(4,tunedProfile('es24'),circuit('ufa'));
 for(let i=0;i<8/dt&&!worst(s.damage);i++)s.tick(1);
 assert.ok(s.loose?.hits>0&&s.damage.body>0&&s.damage.axle>0);
 assert.equal(s.impacts,0);
 for(let i=0;i<2/dt;i++)s.tick(0);
 assert.equal(s.out,0);
 const d={...s.damage};assert.ok(worst(d)>0);
 for(let i=0;i<2/dt;i++)s.tick(0);
 assert.deepEqual(s.damage,d);
});

import {frameList,frameDrive,bldc} from './equipment.js';
import {bench,straightForecast,throttleTrial} from './bench.js';
import {StagedThrottle} from './stages.js';
import {freeLanes,pickLane} from './competition.js';
import {compareRU,requestPit,ruTable} from './ru-race.js';

test('Three overlapping throttle keys recall their values by venue and public lane',()=>{
 const storage={},key=new StagedThrottle(storage);
 key.select('orsk',1);key.set(0,39);key.press('KeyZ');key.press('KeyX');
 assert.equal(key.gas,.55);key.release('KeyX');assert.equal(key.gas,.39);
 key.select('ufa',1);assert.equal(key.gas,0);key.press('KeyZ');assert.equal(key.gas,.3);
 key.select('orsk',8);assert.equal(key.values[0],30);
 key.select('orsk',1);assert.equal(key.values[0],39);
});
test('Garage equipment changes the physical curve and electrical sound without changing wheel pitch',()=>{
 for(const {id} of classes){
  const dc=tunedProfile(id),bl=tunedProfile(id,null,{drive:'bldc'});
  const check=bench(bl,circuit());
  assert.ok(check.curve.every(Number.isFinite)&&check.peak>8&&check.sprint>0&&check.braking>0);
  assert.ok(bl.kit.brushless&&!dc.kit.brushless&&frameList(id).length>=2);
  assert.equal(bl.kit.noLoad,12*bl.kit.kv);
  const a=new Session(3,bl),b=new Session(3,tunedProfile(id,null,{drive:'bldc',esc:'soft'}));
  a.tick(1);b.tick(1);assert.ok(a.v>b.v&&b.v>0);
  b.tick(0);assert.equal(b.command,0);
  for(const [unit,,kv,poles] of bldc[id]){
   const k=tunedProfile(id,null,{drive:'bldc',unit});
   assert.equal(k.kit.kv,kv);
   const sound=soundState(id,0,1,0,{p:[0,0,0],yaw:0},3,2,0,6,k.setup);
   assert.equal(sound.events,poles/2);assert.equal(sound.tooth,drives[id].pinion);
  }
 }
 for(const id of ['es24','es32']){
  const early=tunedProfile(id,null,{timing:26}),late=tunedProfile(id,null,{timing:20});
  assert.ok(early.power<late.power&&early.power/early.emf>late.power/late.emf);
  assert.notEqual(early.setupKey,late.setupKey);
 }
 assert.equal(tunedProfile('prod32',null,{drive:'bldc'}).kit.issues.length,1);
 assert.equal(tunedProfile('prod24',null,{frame:'c95'}).kit.issues.length,0);
 assert.equal(tunedProfile('prod24',null,{drive:'bldc',unit:'d6',clearance:.7}).kit.issues.length,2);
});
test('All frame variants have finite geometry with their correct magnet or ESC assembly',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const plates=[];
   for(const [frame] of frameList(id)){
    const p=tunedProfile(id,null,{frame,segments:24});
    const m=buildModel(id,undefined,false,null,false,p.setup);
    assert.equal(p.setup.frame,frame);
    const get=n=>m.getObjectByName(n);
    const hardware=[];
    get('chassis').traverse(o=>{
     if(!o.isMesh)return;
     o.geometry.computeBoundingSphere();
     assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
     if(o.name==='hardware')hardware.push(o.geometry.attributes.position.array);
    });
    // Different pressings can share a topology (Horky 2016 and 2020).
    // Compare the actual hardware independent of rotors, wiring and ESCs.
    assert.ok(hardware.length);
    for(const other of plates)assert.notDeepEqual(hardware,other,id+' '+frame+' repeats an earlier chassis');
    plates.push(hardware);
    m.setWheelTravel(.023);
    if(p.kit.brushless){
     assert.ok(get('esc')&&!get('segments'));
     assert.equal(get('stator').userData.teeth,9);
     assert.equal(get('bell-magnets').userData.poles,p.kit.poles);
     assert.equal(get('rotor-bell').parent.rotation.z,get('drive-pinion').rotation.z);
     assert.ok(get('rotor-bell').parent.rotation.z!==0);
     assert.equal(get('stator').parent.rotation.z,0);
    }else{
     assert.ok(!get('esc')&&get('segments'));
     if(frame==='salon'){
      assert.ok(get('ferrite')&&get('can-window')&&!get('field-segments'));
     }else if(id.startsWith('es'))assert.equal(get('field-segments').userData.count,12);
    }
   }
  }
 }finally{delete globalThis.document}
});
function ruFixture(model='es24'){
 const cfg={course:'ufa',russian:true,count:16,model,lane:1,level:2,qual:30,duration:15};
 const series=createSeries(cfg);
 const banks=[freshLanes(),freshLanes()];
 const next=()=>new TimedHeat(series,circuit(),tunedProfile(model),banks,cleanRun);
 const qual=next();
 assert.equal(qual.remaining,60);
 for(const [id,s] of qual.sessions.entries())s.laps=[{time:4+id*.01}];
 qual.complete();return {series,next};
}
test('Russian scoring uses the next qualifying time, a pooled Production final and lane priority',()=>{
 assert.ok(compareRU({id:0,times:[5,4.0002]},{id:1,times:[4.0004,4.8]},true)>0);
 const {series,next}=ruFixture('prod24');
 assert.equal(series.phase,'final');assert.equal(freeLanes(series).length,8);
 assert.ok(pickLane(series,8));assert.equal(assignedLane(series,0),8);
 const race=next();assert.equal(race.remaining,60);
 assert.equal(assignedLane(series,8),4);
 for(const g of race.grids)assert.equal(new Set(g.map(s=>s.index)).size,8);
 race.sessions[15].laps=[{time:3}];race.complete();
 assert.equal(ruTable(race.results)[0].id,15);
 assert.ok(!pickLane(series,1));
});
test('Russian semis select eight by overall distance, eliminated player can watch a real final',()=>{
 const {series,next}=ruFixture();
 for(let n=0;n<8;n++){
  const race=next();
  for(let i=8;i<16;i++)race.sessions[i].laps=[{time:5}];
  race.complete();
 }
 assert.deepEqual(series.groups,[[8,9,10,11,12,13,14,15]]);
 assert.equal(assignedLane(series,0),null);
 for(let n=0;n<8;n++){
  const race=next();assert.ok(race.spectator);assert.equal(race.player.pilotId,8);
  assert.equal(race.cars.length,8);race.tick=0;
  for(let i=0;i<180;i++)race.step(0,.55,0);
  assert.ok(race.player.v>0);
  race.complete();
 }
 assert.ok(series.done);assert.equal(series.pilots[0].history.length,9);
 assert.equal(protocol(series).split('\r\n').length,1+16*9+8*8);
});
test('Russian service consumes live time, interval fixes only braids and shell',()=>{
 const {series,next}=ruFixture();
 const race=next(),s=race.player;
 assert.equal(requestPit(race,s),false);
 s.tyres.advance(1080);s.damage.axle=.55;
 race.tick=0;assert.ok(requestPit(race,s));
 for(let j=0;j<719;j++)race.step(1,.55,0);
 assert.equal(s.tyres.seconds,1080);assert.equal(s.v,0);
 race.step(1,.55,0);assert.deepEqual(s.damage,intact());assert.equal(s.tyres.seconds,0);
 assert.equal(s.serviced,3);s.damage={axle:.1,brush:.2,body:.3};
 s.tyres.advance(55);race.complete();
 const p=series.pilots[0];
 assert.equal(p.wear,55);assert.deepEqual(p.damage,{axle:.1,brush:0,body:0});
 assert.equal(p.history.at(-1).damage.body,.3);
});
test('Trial minute holds the selected grid and conditions tyres without scoring laps or allowing service',()=>{
 const {series}=ruFixture('prod32');pickLane(series,3);
 const banks=[freshLanes(),freshLanes()];
 const race=new TimedHeat(series,circuit(),tunedProfile('prod32'),banks,cleanRun,true);
 race.tick=0;assert.equal(requestPit(race,race.player),false);
 for(let i=0;i<2/dt;i++)race.step(.22,.55,0);
 race.player.laps.push({time:5});race.complete();
 assert.equal(series.pilots[0].history.length,1);assert.equal(series.pilots[0].score.laps,0);
 assert.ok(series.pilots[0].wear>0);assert.ok(!pickLane(series,8));
 assert.equal(assignedLane(series,0),3);
});
test('Motor heating responds to current, reduces drive and cools at rest in each class',()=>{
 for(const {id} of classes)for(const drive of ['dc','bldc']){
  const p=tunedProfile(id,null,{drive});
  const hot=new Session(3,p),cold=new Session(3,p);
  for(let n=0;n<60/dt;n++)hot.thermal(.7);
  const peak=hot.motorTemp;
  assert.ok(peak>35&&peak<65);
  hot.tick(.35);cold.tick(.35);assert.ok(hot.v<cold.v);
  for(let n=0;n<60/dt;n++)hot.thermal();
  assert.ok(hot.motorTemp<peak&&hot.motorTemp>22);
 }
});
test('Qualifying permits repairs without tyre replacement, then a short cool-down before racing',()=>{
 const series=createSeries({russian:true,model:'es24',count:8,lane:1,level:2});
 const race=new TimedHeat(series,circuit(),tunedProfile('es24'),[freshLanes()],cleanRun);
 const s=race.player;
 race.tick=0;s.damage.axle=.7;s.tyres.advance(48);s.motorTemp=52;
 assert.ok(requestPit(race,s));
 for(let n=0;n<race.pitTicks;n++)race.step(1,.55,0);
 assert.equal(s.tyres.seconds,48);assert.equal(s.damage.axle,0);assert.ok(s.motorTemp<52);
 race.complete();
 const p=series.pilots[0];
 assert.equal(p.history[0].motorTemp,s.motorTemp);
 assert.ok(p.motorTemp>22&&p.motorTemp<s.motorTemp);
 assert.equal(new TimedHeat(series,circuit(),s.car,[freshLanes()],cleanRun).player.motorTemp,p.motorTemp);
});

import {checkedGrid,readCar,packCar,sameGrid,inspection,allowedRoom,details as roomDetails} from './grid.js';
import {choices as catalogue} from './setup.js';
const twoPilots={course:'ufa',model:'es24',lanes:[4,3],format:'club',limit:'any',laps:10};
test('Custom paint and every catalogue entry survive a personal race packet',()=>{
 const paint='#07aacc#fade00';
 assert.deepEqual(liveryFor('es24',paint),{id:paint,base:'#07aacc',accent:'#fade00',name:'Своя'});
 for(const {id:model} of classes)for(const drive of ['dc','bldc']){
  const opts={...twoPilots,model};
  for(const [key,[,list]] of Object.entries(catalogue(model,{drive})))for(const item of list){
   const profile=tunedProfile(model,'colour',{drive,[key]:item,ballast:key==='position'?4:undefined});
   const data=JSON.parse(JSON.stringify(packCar(profile,paint)));
   assert.deepEqual(readCar(opts,data),{profile,paint});
  }
 }
});
test('Lobby allows pending entries but rejects incomplete starts, changed components, and non-catalogue values',()=>{
 const car=packCar(tunedProfile('es24'),'mint');
 const opts={...twoPilots,cars:[car,null]};
 assert.equal(checkedGrid(opts,true)[1],null);
 assert.throws(()=>checkedGrid(opts));
 for(const item of [[...car,2],car.slice(1),[...car.slice(0,-1),-1],['red',...car.slice(1)],['mint',1,...car.slice(2)],
   ['mint',0,1,...car.slice(3)],['mint',0,0,'0',...car.slice(4)],['mint',0,0,500,...car.slice(4)]]){
  assert.throws(()=>checkedGrid({...opts,cars:[car,item]}));
 }
 const stock={...opts,format:'stock'};
 assert.throws(()=>checkedGrid(stock));
 assert.deepEqual(checkedGrid({...stock,cars:[null,null]}).map(x=>x.profile),[classes[0],classes[0]]);
 for(const limit of ['bad',['any'],undefined])assert.ok(!allowedRoom({...opts,limit}));
 assert.ok(sameGrid(opts,{...opts,t:'heat',lane:4}));
 for(const change of [{format:'ru'},{limit:'dc'},{lanes:[3,4]},{cars:[null,car]},{laps:20}]){
  assert.ok(!sameGrid(opts,{...opts,...change}));
 }
});
test('Production inspection applies to every pilot and the host can restrict motors',()=>{
 for(const model of ['prod24','prod32']){
  const opts={...twoPilots,model,format:'ru',tyres:model==='prod32'?'black':undefined};
  const base=tunedProfile(model,'black'),first=packCar(base,'mint');
  for(const setup of [{clearance:.7},{drive:'bldc',unit:'d6'}]){
   const alt=tunedProfile(model,'colour',setup),second=packCar(alt,'pink');
   assert.ok(inspection(opts,alt).length);
   assert.throws(()=>checkedGrid({...opts,cars:[first,second]}));
   assert.throws(()=>checkedGrid({...opts,cars:[second,first]}));
   const cars=checkedGrid({...opts,format:'club',cars:[first,second]});
   assert.deepEqual(cars[1].profile,alt);
  }
  assert.throws(()=>readCar({...opts,limit:'bldc'},first));
  assert.equal(allowedRoom({...opts,limit:'bldc'}),model==='prod24');
 }
});
test('Eight different builds simulate identical wear, heat, motion and damage on two clients with different input batching',()=>{
 const opts={...twoPilots,lanes:[4,3,7,5,0,1,6,2]};
 const profiles=opts.lanes.map(i=>tunedProfile('es24',null,{drive:i%2?'dc':'bldc',segments:8,ballast:i%4*2,esc:i>3?'fast':'soft'}));
 opts.cars=profiles.map(p=>packCar(p,'#ff4400#778899'));
 const bytes=JSON.stringify({...opts,t:'lobby',names:profiles.map(()=>'А'.repeat(16))});
 assert.ok(bytes.length<2048);
 for(const {id} of venues){
  const course=circuit(id);
  const simulate=(specs,chunk)=>{
   const q=new HeatQueue(specs.map((profile,i)=>new Session(opts.lanes[i],profile,course)),0);
   for(let j=0;j<90;j++){
    for(let i=0;i<8;i++){
     for(let k=0;k<24;k+=chunk)assert.ok(q.enqueue(opts.lanes[i],[chunk,j%9===i?0:.32+.06*i,.55,i%3],j*.1));
    }
    q.drain();
   }
   assert.equal(q.tick,2160);
   return q.cars.map(s=>[s.s,s.v,s.offs,s.impacts,s.damage,s.tyres.seconds,s.motorTemp,s.mechanics,s.laps]);
  };
  const received=checkedGrid(JSON.parse(bytes)).map(c=>c.profile);
  assert.deepEqual(simulate(profiles,24),simulate(received,4));
 }
});
test('A heavier chassis loses less speed than a lighter one in an otherwise identical bump',()=>{
 const compare=grams=>{
  const [a,b]=obstacle(circuit(),tunedProfile('es24'),2,0,true);
  a.car=tunedProfile('es24',null,{ballast:grams});
  new Contacts().resolve([a,b]);
  return [a.v,Math.hypot(b.loose.vx,b.loose.vz)];
 };
 const base=compare(0),heavy=compare(6);
 assert.ok(heavy[0]>base[0]&&heavy[1]>base[1]);
});

import {mobileView} from './sight.js';
test('Both new camera mounts follow the lane through turns, grade changes, bridges and seams on 40 lanes',()=>{
 const camera=new PerspectiveCamera(65,1.55,.01,50),aim=new Vector3(),target=new Vector3();
 for(const {id} of venues)for(let i=0;i<8;i++){
  const t=lane(i,circuit(id));
  for(const gap of [21,42]){
   const cfg={roadFov:48,chaseGap:gap,chaseHeight:gap===21?52:88};
   const car=classes[gap===21?0:3];
   for(let j=0;j<=540;j++){
    const s=t.length*j/540;
    const pose=t.pose(s),b=guided(pose,.55,car,.04,t,s);
    mobileView(camera,aim,'chase',t,s,b,car.scale,false,cfg);
    const point=t.at(s-gap/100);
    assert.ok(Math.abs(camera.position.y-point[1]-cfg.chaseHeight/1000)<1e-8);
    camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    target.set(b.x,b.y+.018,b.z).project(camera);
    assert.ok(Math.abs(target.x)<.8&&Math.abs(target.y)<.8&&Math.abs(target.z)<1);
    mobileView(camera,aim,'hood',t,s,b,car.scale,false,cfg);
    assert.ok(camera.position.y>b.y+.03);
    const ahead=aim.clone().sub(camera.position);
    assert.ok(ahead.x*Math.cos(b.yaw)+ahead.z*Math.sin(b.yaw)>.99);
    b.yaw+=Math.PI;
    mobileView(camera,aim,'hood',t,s,b,car.scale,true,cfg);
    const horizon=aim.sub(camera.position);
    assert.ok(horizon.x*Math.cos(pose.yaw)+horizon.z*Math.sin(pose.yaw)>.93);
   }
  }
 }
});

import * as career from './career.js';
test('The two Russian 2026 meetings follow the race-day order and individual stint lengths',()=>{
 const s=career.newCareer();s.short=false;
 assert.equal(career.schedule.length,14);
 for(const [event,expected] of [['april',[300,300,180,300,300]],['october',[240,240,180,240,240]]]){
  const dates=career.schedule.filter(e=>e.event===event);
  assert.deepEqual(dates.map(e=>e.model),['prod24','es32','prod32','f132','es24']);
  for(const [j,round] of dates.entries()){
   s.results.length=career.schedule.indexOf(round);
   const {series}=career.startCareer(s,j===0?'f132':'prod24');
   assert.equal(s.entries[event],'f132');assert.equal(series.config.duration,expected[j]);
   assert.equal(series.config.qual,60);assert.equal(series.config.course,'anaconda');
   for(const spec of series.config.opponents.slice(1)){
    assert.equal(tunedProfile(round.model,'black',spec.setup).kit.issues.length,0);
    assert.ok(spec.level>=0&&spec.level<=2);
   }
  }
 }
 assert.equal(createSeries({russian:true,duration:240,count:8}).config.duration,240);
 assert.equal(createSeries({russian:true,duration:15,count:8}).config.duration,60);
});
test('Team entries nominate four different pilots, skip Production-32 and break tied scores by place sum',()=>{
 const s=career.newCareer();s.entries.april='es24';
 for(let i=0;i<4;i++){
  const ids=career.teamClasses.map(m=>career.appointment(s,'april',m,i));
  assert.deepEqual(ids.sort((a,b)=>a-b),[0,1,2,3].map(n=>n+i*4));
  assert.equal(career.appointment(s,'april','prod32',i),null);
 }
 assert.equal(career.appointment(s,'april','es24'),0);
 assert.deepEqual([1,2,3,16,20,21].map(career.teamPoints),[400,300,225,5,1,0]);
 // 3rd + 7th and 4th + 5th both score 296.
 const tie=[[3,7],[4,5]];
 for(const [i,index] of [2,3].entries()){
  const model=career.schedule[index].model,order=new Array(16).fill(-1);
  tie.forEach((v,j)=>order[v[i]-1]=career.appointment(s,'april',model,j));
  const rest=Array.from({length:16},(_,n)=>n).filter(id=>!order.includes(id));
  s.results.push({order:order.map(id=>id<0?rest.shift():id),index});
 }
 const rows=career.teamTable(s,'april').filter(r=>career.teams.indexOf(r.name)<2);
 assert.equal(rows[0].total,rows[1].total);assert.ok(rows[0].sum<rows[1].sum);
 s.results.push({index:4,order:Array.from({length:16},(_,i)=>i)});
 assert.deepEqual(career.teamTable(s,'april').filter(r=>career.teams.indexOf(r.name)<2),rows);
});
test('The career garage enforces funds and XP, does not alter free practice and retains purchases in a new season',()=>{
 const s=career.newCareer();
 s.setups.es24={drive:'bldc',ballast:4,frame:'dubick'};
 assert.equal(career.careerCar(s,'es24').setup.drive,'dc');
 assert.equal(tunedProfile('es24',null,s.setups.es24).setup.drive,'bldc');
 assert.equal(career.purchase(s,'gear'),true);
 assert.equal(career.purchase(s,'gear'),false);
 assert.equal(career.purchase(s,'tyre'),false);assert.equal(s.balance,160);
 s.balance=800;assert.ok(!career.purchase(s,'frame'));
 s.xp=480;assert.ok(career.purchase(s,'frame'));assert.equal(s.balance,120);
 const profile=career.careerCar(s,'es24');
 assert.equal(profile.setup.drive,'bldc');assert.equal(profile.setup.ballast,0);
 assert.ok(!career.nextSeason(s));
 s.results=career.schedule.map((_,index)=>({index,place:1,order:Array.from({length:16},(_,i)=>i)}));
 s.entries={april:'prod24',october:'es32'};
 assert.ok(career.nextSeason(s));
 assert.equal(s.season,2);assert.equal(s.balance,120);assert.equal(s.archives[0].wins,14);
 assert.equal(s.results.length,0);assert.equal(s.xp,480);assert.deepEqual(s.parts,['gear','frame']);
});
test('A saved career qualifies with independent builds and retains one award across a reload',()=>{
 const storage=new Map();
 const store={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)};
 const s=career.newCareer();s.name='-Вира Ж';
 const {series,banks}=career.startCareer(s);
 assert.equal(series.config.duration,15);assert.equal(series.config.qual,30);
 const course=circuit('ufa'),profile=career.careerCar(s,'prod32');
 const q=new TimedHeat(series,course,profile,banks,cleanRun);
 assert.notEqual(q.sessions[1].car.setup.frame,q.player.car.setup.frame);
 q.sessions.forEach((session,id)=>session.laps=[{time:4+id/10}]);q.complete();
 const roads=[freshLanes(),freshLanes()];
 career.checkpointCareer(s,series,roads);career.saveCareer(s,store);
 const reloaded=career.loadCareer(store),copy=career.resumeCareer(reloaded);
 assert.equal(copy.series.phase,'final');assert.equal(copy.banks.length,2);
 for(let i=0;i<8;i++){
  const heat=new TimedHeat(copy.series,course,profile,copy.banks,cleanRun);
  heat.player.laps=[{time:4.34}];heat.complete();
 }
 assert.equal(reloaded.active.series.done,undefined);
 const result=career.checkpointCareer(reloaded,copy.series,copy.banks);
 assert.equal(result.place,1);assert.equal(result.laps,8);
 career.saveCareer(reloaded,store);
 const saved=career.loadCareer(store);
 assert.equal(saved.active,null);assert.equal(saved.results.length,1);
 const first=saved.results[0].podium;
 assert.deepEqual(first.drivers.map(e=>e.name),saved.results[0].order.slice(0,3).map(i=>copy.series.pilots[i].name));
 assert.equal(first.drivers[0].laps,8);
 assert.equal(first.drivers[0].setup.frame,profile.setup.frame);
 assert.equal(first.drivers[0].lane,copy.series.pilots[0].history.at(-1).lane);
 assert.equal(career.conclude(saved,copy.series),undefined);
 assert.equal(saved.balance,350+result.prize);
 assert.equal(saved.xp,result.xp);
 assert.equal(career.careerProtocol(saved).split('\r\n').length,17);
 assert.ok(career.careerProtocol(saved).includes("'-Вира Ж"));
 assert.equal(storage.size,1);
});
test('A non-finisher cannot earn credits by idling, the spectator final can cancel and restart without changing saved standings',async()=>{
 const state=career.newCareer();state.results.length=3;state.entries.april='es32';
 const {series,banks}=career.startCareer(state,'prod24'),course=circuit('anaconda'),car=career.careerCar(state,'es32');
 const qual=new TimedHeat(series,course,car,banks,cleanRun);
 qual.sessions.forEach((s,i)=>s.laps=[{time:5+i/100}]);qual.complete();
 for(let j=0;j<8;j++){
  const semi=new TimedHeat(series,course,car,[freshLanes(),freshLanes()],cleanRun);
  for(let i=1;i<16;i++)semi.sessions[i].laps=[{time:4}];
  semi.complete();
 }
 assert.equal(series.eliminated.at(-1),0);
 career.checkpointCareer(state,series,[freshLanes()]);
 assert.equal(await career.finishFinal(state,course,()=>false,cleanRun),undefined);
 assert.equal(state.active.series.round,0);
 const final=await career.finishFinal(state,course,()=>true,cleanRun);
 assert.ok(final.done);assert.equal(career.classification(final).at(-1),0);
 assert.equal(career.checkpointCareer(state,final,[]),undefined);
 assert.equal(state.results.length,3);assert.equal(state.balance,350);assert.equal(state.active,null);
});

import {design,template,templates} from './layout.js';
import {saveTrack,removeTrack,loadTracks,receiveLayout,shareLayout,savedTracks} from './library.js';
import {forgetLayout} from './track.js';
function layoutStorage(){
 const data=new Map();
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
}
test('Editor rejects impossible radii, short staging, hidden instructions and corrupt coordinates',()=>{
 const p=template();
 for(const bad of [{version:3},{name:'<b>Неверно</b>'},{name:'\u202e'},{nodes:null},
  {nodes:p.nodes.slice(0,3)},{start:97},{reverse:0},{upper:2},{nodes:Array(29).fill([0,0,70])}]){
  assert.throws(()=>design({...p,...bad}));
 }
 for(const v of [[-600,0,NaN],[0,0,350],[-600,0,64],['1',0,70],[0,5,70],[700,0,70]]){
  assert.throws(()=>design({...p,nodes:[v,...p.nodes.slice(1)]}));
 }
 const q=template(2);
 q.nodes.splice(3,0,[0,400,80]);
 assert.equal(design(q).length,design(template(2)).length);
 const narrow=template(0);narrow.nodes[3][2]=300;
 assert.throws(()=>design(narrow),/радиус/);
});
test('Custom bridge clears both decks with either branch on top, same red slot and opposite directions',()=>{
 for(const upper of [0,1])for(const start of [5,95])for(const reverse of [true,false]){
  const v=design({...template(1),upper,reverse,start});
  const id=receiveLayout({course:v.id,layout:v.plan});
  try{
   const c=circuit(id),red=lane(laneIndex(1,id),c),black=lane(laneIndex(8,id),c);
   assert.ok(red.at(0)[2]>black.at(0)[2]);
   assert.equal(red.at(.1)[0]<red.at(0)[0],reverse);
   assert.equal(c.road[0].y,0);
   const decks=c.road.filter(p=>Math.abs(p.x)<.02&&Math.abs(p.z+.15)<.02);
   assert.ok(decks.some(p=>p.y===0)&&decks.some(p=>p.y>.23));
   assert.ok(decks.filter(p=>p.y>.23).every(p=>(p.nx<0)===!!upper));
   assert.ok(Math.max(...c.road.map((p,i)=>Math.abs(p.y-c.road[(i+1)%count].y)*count/c.length))<.1);
  }finally{forgetLayout(id)}
 }
});
test('All eight classes complete timed laps on all eight slots of every editor template',()=>{
 for(let i=0;i<templates.length;i++){
  const store=layoutStorage(),v=saveTrack(template(i),store);
  try{
   const c=circuit(v.id);
   for(let j=0;j<8;j++){
    const path=lane(j,c);
    assert.deepEqual(path.at(0),path.at(path.length));
    for(const car of classes){
     const s=new Session(j,car,c),drive=autoDriver(s,2,cleanRun);
     for(let k=0;k<7200&&!s.laps.length;k++)s.tick(drive(k),.55);
     assert.ok(s.laps[0]?.time>0&&Number.isFinite(s.v),v.name+' '+car.id+' '+j);
    }
   }
  }finally{removeTrack(v.id,store)}
 }
});
test('Track library saves versions atomically and protects tracks used by a saved cup',()=>{
 const storage=layoutStorage(),a=saveTrack(template(),storage),b=saveTrack({...template(),start:32},storage);
 try{
  assert.notEqual(a.id,b.id);assert.equal(saveTrack(template(),storage),a);
  assert.throws(()=>saveTrack(template(2),{setItem(){throw Error()}}),/места/);
  forgetLayout(a.id);forgetLayout(b.id);loadTracks(storage);
  assert.equal(savedTracks().length,2);
  storage.setItem('club-cup-v1',JSON.stringify({series:{config:{course:a.id}}}));
  assert.throws(()=>removeTrack(a.id,storage),/кубка/);
  removeTrack(b.id,storage);assert.equal(savedTracks().length,1);
 }finally{forgetLayout(a.id);forgetLayout(b.id)}
});
test('Guest receives the host drawing once, refuses replacement, and leaves no local circuit behind',()=>{
 const {plan:layout,id:course}=design(template(1));
 const lobby={...twoPilots,course,layout,cars:[null,null]};
 assert.throws(()=>receiveLayout({...lobby,course:'ufa'}));
 assert.throws(()=>receiveLayout({...lobby,course:'local-other'}));
 const guest=receiveLayout(lobby);
 try{
  assert.equal(guest,course);assert.equal(receiveLayout(lobby),undefined);
  assert.equal(savedTracks().length,0);
  assert.equal(checkedGrid(lobby,true).length,2);
  const changed={...lobby,layout:{...layout,start:30}};
  assert.throws(()=>receiveLayout(changed));
  assert.equal(sameGrid(lobby,changed),false);
  assert.deepEqual(shareLayout(guest),layout);
  assert.throws(()=>receiveLayout({...lobby,layout:null}));
 }finally{forgetLayout(guest)}
 assert.equal(shareLayout(course),undefined);
 assert.throws(()=>circuit(course));
});
test('The editor sends all eight garage entries and the drawing within the room limit',()=>{
 const v=design(template(1)),store=layoutStorage(),host=saveTrack(v.plan,store);
 try{
  const snapshot={...twoPilots,t:'lobby',lane:7,desks:Array(8).fill(presets[3]),course:host.id,layout:shareLayout(host.id),
   lanes:[0,1,2,3,4,5,6,7],names:Array(8).fill('Я'.repeat(16)),
   cars:Array.from({length:8},(_,i)=>packCar(tunedProfile('es24',null,{drive:i%2?'dc':'bldc'}),'#ff4400#778899'))};
  const text=JSON.stringify(snapshot);
  assert.ok(text.length<4096);
  const remote=JSON.parse(text);
  assert.equal(checkedGrid(remote).length,8);
  const before=lane(4,circuit(host.id)).pose(12.345);
  forgetLayout(host.id);receiveLayout(remote);
  assert.deepEqual(lane(4,circuit(host.id)).pose(12.345),before);
  assert.ok(sameGrid(snapshot,remote));
 }finally{forgetLayout(host.id)}
});
test('Four workbenches retain their own edits across switches, pilots and corrupt saves',()=>{
 const me=layoutStorage(),guest=layoutStorage();
 for(const [i,preset] of presets.entries()){
  const data=selectDesk(i,me);
  assert.deepEqual(data,preset);
  data[0]=(data[0]+1)%4;
  saveDesk(i,data,me);
  assert.deepEqual(localDesk(me),data);
  assert.deepEqual(selectDesk(i,guest),preset);
 }
 for(const i of [1,3,2,0])assert.equal(selectDesk(i,me)[0],(i+1)%4);
 me.setItem('pit-variant-1','[]');me.setItem('pit-desk-v1','{');
 assert.deepEqual(selectDesk(1,me),presets[1]);
 assert.deepEqual(localDesk(me),presets[0]);
 assert.throws(()=>saveDesk(-1,presets[0],me));
});
test('Every tool is a bounded catalogue index and remote seats cannot alias one another',()=>{
 const order=[5,2,0,1,7,3,6,4];
 const desks=assignDesks(order,order.map(i=>presets[i%4]));
 assert.deepEqual([...desks.keys()],order);
 desks.get(5)[1]=3;
 assert.deepEqual(desks.get(1),presets[1]);
 assert.equal(desks.get(1)[1],0);
 for(const lanes of [[1,1],[9],[0,-1],[],[.5]])assert.throws(()=>assignDesks(lanes,lanes.map(()=>presets[0])));
 assert.throws(()=>assignDesks(order,[presets[0]]));
 for(const [i,[key,,list]] of fittings.entries()){
  for(const [n] of list.entries())assert.equal(checkDesk(presets[0].with(i,n))[key],n);
  for(const value of [-1,1.5,null,{},'0',list.length])assert.throws(()=>checkDesk(presets[0].with(i,value)));
 }
});
test('Bench cosmetics cannot override heat parameters or a technical inspection',()=>{
 const a={...twoPilots,desks:[presets[0],presets[1]]};
 assert.ok(sameGrid(a,{...a,desks:[presets[3],presets[2]]}));
 assert.ok(!sameGrid(a,{...a,model:'fake'}));
});

test('Production-32 meshes keep 0.4 mm module, tyre gap and rule 4.3.9 for all pairs',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const pinion of [7,8,9])for(const spur of [30,31,32,33,34,35,36]){
   const p=tunedProfile('prod32','black',{pinion,spur});
   const label=pinion+'/'+spur;
   assert.equal(p.kit.issues.length,pinion<8?1:0);
   const opts={model:'prod32',format:'ru',limit:'any'};
   const packed=packCar(p,'mint');
   if(pinion<8)assert.throws(()=>readCar(opts,packed));
   else assert.deepEqual(readCar(opts,packed).profile.setup,p.setup);
   assert.deepEqual(readCar({...opts,format:'club'},packed).profile.setup,p.setup);
   const car=buildModel(p.id,'mint',false,'black',false,p.setup);
   const get=n=>car.getObjectByName(n);
   const tyres=get('tyres').geometry.attributes.position;
   let inner=Infinity;
   for(let j=0;j<tyres.count;j++)inner=Math.min(inner,Math.abs(tyres.getZ(j))*car.scale.z);
   const drive=get('drive-pinion'),gear=get('driven-gear');
   const gap=gear.getWorldPosition(new Vector3()).distanceTo(drive.getWorldPosition(new Vector3()));
   assert.ok(Math.abs(gap-(pinion+spur)*.0002)<1e-8,label);
   const state=new Session(3,p).tyres;
   let lowest=Infinity;
   for(let j=0;j<80;j++){
    car.setWheelTravel(Math.PI*state.diameter*.001*j/80);
    car.updateMatrixWorld(true);
    const edge=new Box3().setFromObject(drive,true).min.z;
    assert.ok(inner+edge>.00005,label+' clearance '+(inner+edge));
    lowest=Math.min(lowest,new Box3().setFromObject(gear,true).min.y);
   }
   assert.ok(Math.abs(1000*lowest-state.gearGap)<.04,label);
   state.advance(3600);
   assert.equal(state.rub>0,spur===36);
  }
 }finally{delete globalThis.document}
});

import {applicable,newMechanics,operations,overhaul,runGear,maintenanceDue} from './mechanics.js';
import {canPit} from './ru-race.js';

test('Shaft and axle turns integrate wheel travel at the current diameter, not elapsed time',()=>{
 for(const {id} of classes)for(const drive of ['dc','bldc']){
  const car=tunedProfile(id,'black',{drive,pinion:drives[id].pinion+1});
  const s=new Session(3,car);
  for(let n=0;n<240;n++)s.tick(0);
  assert.deepEqual(s.mechanics,newMechanics());
  s.roll(s.tyres.diameter*Math.PI/1000,.4);
  s.tyres.advance(1386);
  s.roll(s.tyres.diameter*Math.PI/100,.4);
  const m=s.mechanics;
  assert.ok(Math.abs(m.axleTurns-11)<1e-10);
  assert.ok(Math.abs(m.motorTurns-11*car.ratio)<1e-10);
  assert.equal(!!m.carbon,drive==='dc');
  assert.equal(!!m.collector,drive==='dc');
  assert.ok(m.bearing&&m.dry&&m.gear&&m.support);
  const old={...m};s.replaceTyres();assert.deepEqual(s.mechanics,old);
  // Deliberately use a slick lane so even the soft-start ESC breaks traction.
  s.contact.sample=()=>.32;
  for(let j=0;j<20;j++)s.tick(1);
  assert.ok(s.wheelTravel>s.rollTravel,id+' '+drive);
  assert.ok(Math.abs(m.motorTurns-s.driveTravel*drives[id].hzPerMetre*car.ratio/drives[id].ratio)<1e-8);
 }
});

test('Hot loaded motors, bent axles and dry oil films accelerate different kinds of wear',()=>{
 const s=new Session(4,tunedProfile('prod32'));
 const run=(amps,temp,bent,dry=0)=>{
  const m=newMechanics({dry});
  runGear(m,s.car,s.tyres,50,amps,temp,bent);
  return m;
 };
 const cold=run(.1,22,0),load=run(.6,22,0),hot=run(.6,70,0),bent=run(.1,22,.7);
 assert.ok(load.gear>cold.gear&&hot.carbon>load.carbon&&hot.collector>load.collector&&hot.bearing>load.bearing);
 assert.ok(run(.1,22,0,.8).support>cold.support);
 assert.ok(bent.support>cold.support&&bent.gear>cold.gear);
 const m=run(.1,22,0,1);const support=m.support;
 assert.equal(maintenanceDue(m,s.car),'oil');
 overhaul(m,s.car,'oil');
 assert.equal(m.dry,0);assert.equal(m.support,support);
 assert.equal(maintenanceDue(m,s.car),undefined);
 assert.ok(!overhaul(m,s.car,'bad'));
 assert.deepEqual(newMechanics({gear:NaN,bearing:-1,unknown:1}),newMechanics());
});

test('Service restores acceleration or coast independently. A worn commutator weakens dynamic braking',()=>{
 const profile=tunedProfile('es24');
 function run(saved,v,gas,brake,job){
  const s=new Session(3,profile);
  Object.assign(s.mechanics,saved);
  if(job)overhaul(s.mechanics,s.car,job);
  s.s=0;s.track={...s.track,length:1e4,pose:()=>({k:0,slope:0})};
  s.v=s.wheelSpeed=v;
  for(let i=0;i<50;i++)s.tick(gas,brake);
  return s.v;
 }
 for(const [part,job] of [['carbon','brushes'],['collector','collector'],['gear','mesh']]){
  const m={[part]:.9};
  assert.ok(run(m,10,.88,.55)<run(m,10,.88,.55,job));
  assert.ok(run(m,8,0,.6)>run(m,8,0,.6,job));
 }
 for(const [part,job] of [['bearing','bearings'],['support','supports'],['dry','oil']]){
  const m={[part]:.9};
  assert.ok(run(m,8,0,0)<run(m,8,0,0,job));
 }
});

test('All service jobs cost race time, never substitute tyres, and survive a saved lane change',()=>{
 for(const drive of ['dc','bldc']){
  const {series}=ruFixture('prod24');
  const profile=tunedProfile('prod24','black',{drive});
  const next=()=>new TimedHeat(series,circuit(),profile,[freshLanes(),freshLanes()],cleanRun);
  const heat=next(),s=heat.player;
  s.tyres.advance(1400);s.damage.axle=.2;s.motorTemp=56;
  s.mechanics=newMechanics({motorTurns:3e5,axleTurns:2e4});
  for(const [job,op] of Object.entries(operations)){
   if(applicable(profile,job))s.mechanics[op.keys[0]]=.53;
  }
  assert.ok(!requestPit(heat,s,'oil'));
  heat.tick=0;
  let billed=0;
  for(const [job,op] of Object.entries(operations)){
   if(op.dc&&drive==='bldc'){assert.ok(!requestPit(heat,s,job));continue}
   const before={...s.mechanics};
   assert.ok(requestPit(heat,s,job));
   assert.ok(!requestPit(heat,s,'repair'));
   for(let j=1;j<op.seconds/dt;j++)heat.step(1,.55,0);
   assert.deepEqual(s.mechanics,before);
   heat.step(1,.55,0);billed+=op.seconds;
   for(const k of op.keys)before[k]=0;
   assert.deepEqual(s.mechanics,before);
   assert.equal(s.serviced,billed);assert.equal(s.v,0);assert.equal(s.tyres.seconds,1400);
   assert.equal(s.damage.axle,.2);assert.ok(s.motorTemp<56);
  }
  assert.ok(Math.abs(s.clock-billed)<1e-8);
  s.roll(20,.56);
  heat.complete();
  const saved=JSON.parse(JSON.stringify(series));
  const resumed=new TimedHeat(saved,circuit(),profile,[freshLanes(),freshLanes()],cleanRun);
  assert.deepEqual(resumed.player.mechanics,s.mechanics);
  assert.equal(saved.pilots[0].history.at(-1).pit,billed);
  assert.match(protocol(saved),/Смазать опоры/);
  const prev=saved.pilots[0].history.at(-1).mechanics.dry;
  resumed.player.roll(60);assert.equal(saved.pilots[0].history.at(-1).mechanics.dry,prev);
  assert.ok(!canPit(heat,s,'oil'));
 }
});

test('Ineligible work, deslots and short intervals never start repairs. AI uses the same service clock',()=>{
 const {series,next}=ruFixture('prod32'),heat=next(),s=heat.player;
 const trial=new TimedHeat(series,circuit(),s.car,[freshLanes(),freshLanes()],cleanRun,true);
 trial.tick=0;trial.player.roll(50,.2);
 assert.ok(!requestPit(trial,trial.player,'oil'));
 trial.complete();assert.deepEqual(next().player.mechanics,trial.player.mechanics);
 s.mechanics.dry=.94;
 heat.tick=heat.limit-479;assert.ok(!canPit(heat,s,'oil'));
 heat.tick=heat.limit-480;assert.ok(canPit(heat,s,'oil'));
 heat.tick=0;s.out=1;
 assert.ok(!requestPit(heat,s,'oil'));s.out=0;
 const bot=heat.sessions[1];bot.mechanics.dry=.93;
 for(let j=0;j<480;j++)heat.step(0,.55,0);
 assert.equal(bot.mechanics.dry,0);assert.equal(bot.serviced,2);assert.deepEqual(bot.jobs,['oil']);
 assert.equal(s.mechanics.dry,.94);
});

import {rowPosition,nearWall,roomSide,roomYaw,hallView} from './hall-plan.js';
import {bench as workbench} from './pit-bench.js';
import {slots,offset,pickTool} from './drawer.js';
import {Ray} from 'three';
import {finishId,shellNames} from './paint.js';
test('All four benches reach the hall floor with an aisle for one to eight drivers, including custom tracks',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const boxes=presets.map(data=>new Box3().setFromObject(workbench(checkDesk(data),'Пилот',1,'red'),true));
  function check(c){
   const sx=c.id==='ufa'?1:(c.halfWidth+1.85)/7.7,sz=c.id==='ufa'?1:(c.halfDepth+2.25)/4.7;
   for(let n=1;n<=8;n++){
    const p=rowPosition(c,n),side=roomSide(c);
    for(const box of boxes){
     assert.ok(Math.abs(p.y+box.min.y/1000+.76)<.001);
     assert.ok(side*p.z+box.min.z/1000>c.station+2.5,c.id+' walkway');
     assert.ok(side*p.z+box.max.z/1000<nearWall*sz-1.25,c.id+' end wall');
     assert.ok(Math.abs(p.x)+(n-1)*.49+box.max.x/1000<=6.18*sx,c.id+' side wall');
    }
   }
  }
  for(const v of venues)check(circuit(v.id));
  for(let i=0;i<templates.length;i++){
   const v=saveTrack(template(i),layoutStorage());
   try{check(circuit(v.id))}finally{forgetLayout(v.id)}
  }
 }finally{delete globalThis.document}
});
test('Oblique picks use the correct foam well, selected tools and hidden equipment',()=>{
 for(const data of presets){
  const desk=checkDesk(data);
  for(const pos of [[0,940,400],[-130,655,520],[240,850,440]]){
   const ray=(...p)=>new Ray(new Vector3(...pos),new Vector3(...p).sub(new Vector3(...pos)).normalize());
   for(const [i,id] of slots.entries())assert.equal(pickTool(ray(offset(i),138,42),desk,true),id);
   assert.equal(pickTool(ray(0,170,-221),desk,false),'case');
   assert.equal(pickTool(ray(0,24,112),desk,false),'body');
   assert.equal(pickTool(ray(540,33,213),desk,false),undefined);
   assert.equal(pickTool(ray(327,42,153),desk,false),desk.iron===3?undefined:'repair');
   assert.equal(pickTool(ray(-248,35,-48),desk,false),desk.rack===3?undefined:desk.rack===1?'gear':'tyres');
  }
 }
});
test('Each cosmetic mould keeps class dimensions, shares paint with guests and preserves drive geometry',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of slots){
   const model=tunedProfile(id),opts={model:id,format:'club',limit:'any'};
   const base=liveryFor(id,'#ee4422#771133');
   const shapes=new Set();
   let frame;
   for(const i of shellNames(id).keys()){
    const paint=finishId(base,i);
    assert.equal(readCar(opts,packCar(model,paint)).paint,paint);
    const group=buildModel(id,paint,false,model.tyres,true,model.setup);
    const shell=group.getObjectByName(id+'-lexan');
    assert.ok(shell,id);
    const array=shell.geometry.attributes.position.array;
    assert.ok(array.every(Number.isFinite));
    shapes.add(array.reduce((a,v,j)=>a+v*(j%19),0));
    const box=new Box3().setFromObject(group.getObjectByName('chassis'),true);
    if(frame)assert.deepEqual(box,frame);
    frame=box;
   }
   assert.equal(shapes.size,3,id);
   for(const invalid of ['s3:mint','s1:s1:mint','s2:bad','s0:mint'])assert.throws(()=>readCar(opts,packCar(model,invalid)));
  }
 }finally{delete globalThis.document}
});

test('The hall view frames both rails and the bench row clear of the home menu',()=>{
 for(const {id} of venues)for(const aspect of [1.32,1.88,2.52])for(const count of [1,8]){
  const c=circuit(id),side=roomSide(c),row=rowPosition(c,count),menu=count===1?.24:0;
  const v=hallView(c,count,aspect,menu),lens=new PerspectiveCamera(v.fov,aspect,.014,60);
  const target=new Vector3(v.x*side,v.y,v.z*side);
  lens.position.setFromSphericalCoords(v.distance,Math.PI/2-v.angle,v.yaw+roomYaw(c)).add(target);
  lens.lookAt(target);lens.updateMatrixWorld(true);
  function visible(point){
   const {x,y,z}=point.project(lens);
   assert.ok(x>=2*menu-1&&x<1&&Math.abs(y)<1&&Math.abs(z)<1,id+' '+aspect);
  }
  for(const s of [-1,1]){
   visible(new Vector3(row.x+s*count*.49,0,row.z+.34*side));
   for(const p of c.road)visible(new Vector3(p.x+s*.54*p.nx,p.y+.04,p.z+s*.54*p.nz));
  }
 }
});

import {encodeArt,decodeArt,layerLimit,paintLimit,stencils,brush,number,lettering} from './stencils.js';
import {previewCoat} from './model.js';
function raceDesign(){
 return {base:'#0099ae',accent:'#fafaf8',stock:false,layers:stencils.map((_,type)=>({
  type,color:'#02deee',x:120,y:-82,size:110,angle:-75,alpha:73,mirror:true,
  ...(type===brush?{points:[0,0,-34,22,44,55]}:type===number?{num:142}:type===lettering?{text:'УФА №42'}:{})
 }))};
}
test('Every stencil, freehand and race number survives mould, live workbench and an eight-lane race',()=>{
 const art=raceDesign(),code=encodeArt(art),decoded=decodeArt(code);
 assert.deepEqual(decoded.layers,art.layers);
 assert.equal(encodeArt(decoded),code);
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const profile=tunedProfile(id),body=finishId(decoded,2),entry=packCar(profile,body);
   const fromGuest=readCar({...twoPilots,model:id},JSON.parse(JSON.stringify(entry)));
   assert.equal(fromGuest.paint,body);
   const car=buildModel(id,body,false,undefined,false,profile.setup);
   const map=car.getObjectByName(id+'-lexan').material.map;
   const chassis=car.getObjectByName('chassis');
   const image=map.image,version=map.version;
   assert.equal(previewCoat(car,id,{...art,stock:true}),image);
   assert.equal(map.version,version+1);assert.equal(car.getObjectByName('chassis'),chassis);
   assert.equal(liveryFor(id,body).shape,2);
  }
 }finally{delete globalThis.document}
 const layers=art.layers.filter(l=>l.type===brush);
 layers[0].points=Array(986).fill(0);
 const max=encodeArt({...art,layers});
 assert.ok(max.length<=paintLimit&&max.length>paintLimit-10);
 const opts={...twoPilots,lanes:[0,1,2,3,4,5,6,7],laps:10,names:Array(8).fill('Я'.repeat(16)),desks:Array(8).fill(presets[0]),
  cars:Array(8).fill(packCar(tunedProfile('es24'),'s1:'+max))};
 assert.ok(JSON.stringify(opts).length<32768);
 assert.equal(checkedGrid(opts).length,8);
});
test('Reject out of range stencil fields and truncated strokes before constructing a network model',()=>{
 const art=raceDesign(),valid=encodeArt(art);
 for(const code of [valid+'.',valid.slice(0,-1),valid.slice(0,-3),valid.slice(0,-4)+'003c',valid+'f'.repeat(3001),valid.replace('.0','.f'),
  encodeArt({...art,layers:Array(layerLimit+1).fill(art.layers[1])}),
  ...[{x:1025},{y:-769},{angle:181},{size:0},{mirror:2},{alpha:101}].map(o=>encodeArt({...art,layers:[{...art.layers[1],...o}]}))]){
  assert.equal(decodeArt(code),undefined);
  assert.throws(()=>readCar(twoPilots,packCar(tunedProfile('es24'),'s1:'+code)),/paint/);
 }
});
test('Production front ears use folded tabs with through holes and the C26 has open side windows',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['prod24','prod32'])for(const [frame] of frameList(id)){
   const profile=tunedProfile(id,'black',{frame});
   assert.equal(readCar({...twoPilots,model:id},packCar(profile,'mint')).profile.setup.frame,frame);
   const car=buildModel(id,undefined,false,undefined,false,profile.setup);
   car.updateMatrixWorld(true);
   const chassis=car.getObjectByName('chassis'),metal=chassis.children.filter(c=>c.name==='hardware');
   for(const s of [-1,1]){
    const [x,y,z]=frame==='flexi2'?[50.6,6.35,21.9]:frame==='parma'?[41.5,4.24,35.6]:frame==='c25'||id==='prod32'?[42,6.7,35.6]:[43,3.01,15];
    const hits=h=>new Raycaster(chassis.localToWorld(new Vector3(x,h,s*(z+1))),
     new Vector3(0,0,s),0,1.7*car.scale.z).intersectObjects(metal);
    assert.ok(hits(y+1.6).length,frame+' metal over bore');
    const bore=hits(y);
    // The J wire can pass through the opening, but its edge must remain clear.
    if(['c26','c26t','c95'].includes(frame)){
     const ray=new Raycaster(chassis.localToWorld(new Vector3(30,18,s*28)),new Vector3(0,-1,0));
     assert.equal(ray.intersectObjects(metal).length,0);
    }else assert.equal(bore.length,0,frame);
   }
  }
  assert.equal(tunedProfile('prod24',null,{frame:'c25',drive:'bldc'}).setup.frame,'c95');
 }finally{delete globalThis.document}
});
test('Open motor straps, end plates and brush springs are fixed while all three armatures spin',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32','f132']){
   const car=buildModel(id,undefined,false,null,false,tunedProfile(id).setup);
   const shaft=car.getObjectByName('motor-assembly'),parts=name=>shaft.children.filter(m=>m.name===name);
   assert.equal(parts('field-strap').length,2);assert.equal(parts('brush-spring').length,2);
   assert.equal(parts('brush-spring')[0].userData.turns,id==='es24'?5:3);
   const strap=new Box3();
   for(const m of parts('field-strap'))strap.union(new Box3().setFromObject(m,true));
   if(id.startsWith('es')){
    const size=strap.getSize(new Vector3()).multiplyScalar(car.scale.y*1000);
    assert.equal(parts('field-strap')[0].userData.can,'M521');
    assert.ok(Math.abs(size.x-.654*25.4)<.005&&Math.abs(size.y-.480*25.4)<.005);
   }
   for(const n of ['drive-plate','brush-plate','brush-spring']){
    const p=parts(n)[0],before=p.getWorldPosition(new Vector3());
    car.setWheelTravel(.13);
    assert.ok(p.getWorldPosition(new Vector3()).distanceTo(before)<1e-8);
   }
   assert.notEqual(shaft.getObjectByName('armature').rotation.z,0);
   const bl=buildModel(id,undefined,false,null,false,tunedProfile(id,null,{drive:'bldc'}).setup);
   assert.equal(bl.getObjectByName('brush-spring'),undefined);
  }
 }finally{delete globalThis.document}
});

test('Magnetic air gap trades launch torque and brake strength for top speed. Heating is isolated from race state',()=>{
 const course=circuit();
 for(const id of ['es24','es32','f132']){
  const tight=tunedProfile(id,null,{airGap:.1});
  const loose=tunedProfile(id,null,{airGap:.3});
  const a=bench(tight,course),b=bench(loose,course);
  const c=bench(tight,course,true),d=bench(loose,course,true);
  assert.ok(a.sprint<b.sprint&&a.peak<b.peak&&a.braking<b.braking,id);
  assert.ok(c.temperature>22&&c.temperature<d.temperature,id);
  assert.ok(c.sprint>a.sprint&&c.rpm<a.rpm&&c.braking>a.braking,id);
  assert.deepEqual(bench(tight,course),a);
  assert.equal(tunedProfile(id,null,{airGap:-1}).setup.airGap,.2);
  assert.equal(tunedProfile(id,null,{drive:'bldc',airGap:.1}).setup.airGap,undefined);
 }
});
test('ESC brake is independent of launch, throttle brake and motor selection, including zero brake',()=>{
 for(const {id} of classes){
  const run=escBrake=>bench(tunedProfile(id,null,{drive:'bldc',escBrake}),circuit());
  const a=run(0),b=run(60),c=run(100);
  assert.deepEqual(a.curve,c.curve);
  assert.ok(a.braking>b.braking&&b.braking>c.braking&&c.braking>0,id);
  assert.equal(tunedProfile(id,null,{escBrake:0}).setup.escBrake,undefined);
  assert.deepEqual(run(500),c);
 }
});
test('Protocol 32 preserves the chosen frame, motor and settings across every class',()=>{
 for(const {id} of classes){
  const opts={model:id,format:'club',limit:'any'};
  for(const [frame] of frameList(id)){
   for(const [unit] of bldc[id]){
    const p=tunedProfile(id,null,{frame,unit,escBrake:40,airGap:.15,timing:26});
    const {profile}=readCar(opts,packCar(p,liveryFor(id).id));
    assert.deepEqual(profile,p);
    assert.equal(profile.setup.frame,frame);
   }
  }
 }
 const ru={model:'prod24',format:'ru',limit:'bldc'};
 const car=unit=>packCar(tunedProfile('prod24',null,{frame:'c95',unit}),liveryFor('prod24').id);
 assert.throws(()=>readCar(ru,car('p9')),/inspection/);
 assert.equal(readCar(ru,car('ru9')).profile.setup.unit,'ru9');
});
test('BLDC variants preserve measured Kv across a room and apply the winding and mass to the model',()=>{
 const make=(unit,measuredKv,id='es32')=>tunedProfile(id,null,{drive:'bldc',unit,measuredKv});
 const heat={model:'es32',limit:'bldc',format:'club'};
 const six=make('zh6',17750),twelve=make('zh12',17750);
 for(const p of [six,twelve,make('zh6',8000),make('zh12',26000),make('d6h')]){
  const data=packCar(p,'mint');
  const peer=readCar(heat,data).profile;
  assert.deepEqual(peer.setup,p.setup);assert.deepEqual(peer.kit.bell,p.kit.bell);
  assert.equal(peer.kit.noLoad,p.kit.bell.kv*12);
 }
 assert.equal(make('zh12',99999).kit.bell.kv,16000);
 assert.equal(make('d6h',17750).kit.bell.kv,21500);
 assert.equal(make('f11',null,'f132').kit.bell.kv,11000);
 assert.equal(make('d6',null,'f132').weight-make('f11',null,'f132').weight,2);
 assert.notEqual(make('zh6',18750).setupKey,six.setupKey);
 assert.ok(twelve.kit.bell.loss<six.kit.bell.loss);
 const course=circuit('ufa');
 assert.ok(bench(twelve,course,true).temperature<bench(six,course,true).temperature);
 assert.ok(bench(make('zh6',18750),course).peak>bench(six,course).peak);
});
test('BLDC dimensions in millimetres survive the model scale, including Russian Production-24 §4.4.6.2',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,unit,diameter,shaft,stator,stack] of [
   ['prod24','ru9',14,2,11,5],['prod24','p9',13.8,2,11,5],['prod32','p9',13.8,2,11,5],
   ['es32','p20',13.8,1.5,11,6],['es24','d6',14,2,11,5],['es32','d12',14,2,11,5],
   ['es32','zh12',13.8,2,11,5],['es24','zh6',13.8,2,11,5],['es24','d6h',14,2,11,5],
   ['f132','p12',10,1.5,8,5],['f132','f32',13.2,2,10.5,3],['f132','f11',13.2,2,10.5,3]]){
   const profile=tunedProfile(id,null,{drive:'bldc',unit});
   assert.equal(profile.setup.unit,unit);
   const car=buildModel(id,undefined,false,null,false,profile.setup);
   const get=k=>car.getObjectByName(k);
   car.updateMatrixWorld(true);
   const measure=(key,dimension)=>{
    const part=get(key),p=part.geometry.attributes.position;
    const size=part.getWorldScale(new Vector3());
    let r=0,min=Infinity,max=-Infinity;
    for(let i=0;i<p.count;i++){
     r=Math.max(r,Math.hypot(p.getX(i)*size.x,p.getY(i)*size.y));
     const z=p.getZ(i)*size.z;min=Math.min(z,min);max=Math.max(z,max);
    }
    return 1000*(dimension==='depth'?max-min:2*r);
   };
   const close=(a,b)=>assert.ok(Math.abs(a-b)<.002,id+' '+unit+' '+a+' vs '+b);
   close(measure('rotor-bell'),diameter);close(measure('motor-spindle'),shaft);
   close(measure('stator'),stator);close(measure('stator','depth'),stack);
   close(measure('bell-magnets','depth'),stack);
   assert.ok(measure('bell-magnets')>measure('stator'));
   assert.ok(measure('bell-trim')<=diameter+.002);
   const spindle=get('motor-spindle'),spec=profile.kit.bell.spec;
   close(measure('motor-bearing'),5);close(get('motor-bearing').userData.bore,shaft);
   if(spec.doslot||spec.custom){
    const p=spindle.geometry.attributes.position,scale=spindle.getWorldScale(new Vector3());
    let tip=0;
    for(let i=0;i<p.count;i++)if(p.getZ(i)>spindle.userData.shoulder+.01)
     tip=Math.max(tip,Math.hypot(p.getX(i)*scale.x,p.getY(i)*scale.y));
    close(tip*2000,1.5);close(measure('shaft-spacer'),3);
    const spacer=get('shaft-spacer');spacer.geometry.computeBoundingBox();
    assert.ok(spacer.geometry.boundingBox.max.z<spindle.userData.shoulder+.001);
    const display=motorDisplay(car,profile).group;
    assert.ok(display.getObjectByName('shaft-spacer').position.z>0);
    assert.ok(display.getObjectByName('motor-spindle').position.z<0);
   }else assert.ok(!get('shaft-spacer'));
   if(spec.custom)assert.deepEqual(get('stator-windings').userData,unit==='zh12'?
    {turns:4,strands:2,gauge:30}:{turns:6,strands:1,gauge:26});
   if(unit==='ru9'){
    assert.equal(get('stator-windings').userData.turns,9);
    assert.equal(get('stator').userData.teeth,9);
    assert.equal(get('bell-magnets').userData.poles,12);
    close(measure('motor-bearing'),5);
   }
  }
 }finally{delete globalThis.document}
});
test('Koford reference blanks use actual stack lengths, diameters and a positive running gap after scaling',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,rotor,d,l] of [
   ['f132','h235',465,235],['f132','s235',459,235],['f132','h240',480,240],['es24','k300',480,300],['es24','s300',459,300],
   ['es32','h240',480,240],['es32','h300',480,300],['es24','s456',456,300],
   ['f132','h470',470,235],['f132','s455',455,235],['f132','s456',456,235],['f132','s465',465,235]]){
   for(const airGap of [.1,.3]){
    const p=tunedProfile(id,null,{rotor,segments:16,airGap});
    assert.equal(p.setup.rotor,rotor);
    const opts={model:id,format:'ru',limit:'dc'};
    assert.deepEqual(readCar(opts,packCar(p,liveryFor(id).id)).profile,p);
    const model=buildModel(id,undefined,false,null,false,p.setup);
    const sample=name=>{
     const node=model.getObjectByName(name),v=node.geometry.attributes.position;
     const mm=node.getWorldScale(new Vector3()).y*1000;
     let radius=0,min=Infinity,lo=Infinity,hi=-Infinity;
     for(let i=0;i<v.count;i++){
      const r=Math.hypot(v.getX(i),v.getY(i))*mm,z=v.getZ(i)*mm;
      radius=Math.max(radius,r);min=Math.min(min,r);lo=Math.min(lo,z);hi=Math.max(hi,z);
     }
     return {radius,min,length:hi-lo};
    };
    const pole=sample('poles');
    assert.ok(Math.abs(pole.length-.0254*l)<.002,id+' length '+pole.length);
    assert.ok(Math.abs(2*pole.radius-.0254*d)<.005,id+' diameter '+2*pole.radius);
    assert.ok(sample('winding').radius<pole.radius);
    if(id!=='f132'){
     const field=sample('field-segments');
     assert.ok(Math.abs(field.min-pole.radius-airGap)<.025,id+' gap '+(field.min-pole.radius));
     assert.equal(model.getObjectByName('field-segments').userData.count,rotor==='s456'?1:8);
    }
   }
  }
 }finally{delete globalThis.document}
});

import {abilities,abilityName,equipmentLine,opponent,fieldEntries,selectGears,trialLap} from './opponents.js';

test('Quick race and cup presets preserve personal equipment or share only the motor with legal parts',()=>{
 for(const {id} of classes){
  for(const drive of ['dc','bldc']){
   const player=tunedProfile(id,'colour',{drive,airGap:.15,segments:16,timing:26,escBrake:40,esc:'fast',motor:'rpm'});
   const original=JSON.stringify(player);
   assert.equal(opponent(player,2),player);
   assert.deepEqual(opponent(player,2,'stock'),tunedProfile(id));
   const other=new Set();
   for(let i=0;i<7;i++){
    const bot=opponent(player,i,'motor');
    for(const k of ['drive','can','arm','timing','airGap','rotor','segments','motor','unit','esc','escBrake']){
     assert.equal(bot.setup[k],player.setup[k],id+' '+k);
    }
    assert.equal(bot.tyres,player.tyres);
    other.add(bot.setupKey);
   }
   assert.equal(JSON.stringify(player),original);
   assert.ok(other.size>=4);
  }
  const fleet=fieldEntries(tunedProfile(id),16,1.5,'field',true);
  assert.equal(fleet[0],null);
  const frames=new Set();
  for(const s of fleet.slice(1)){
   const bot=tunedProfile(id,s.tyres,s.setup);
   assert.deepEqual(bot.kit.issues,[]);
   assert.equal(s.level,1.5);
   frames.add(s.setup.frame);
  }
  assert.equal(frames.size,frameList(id).length);
 }
});
test('Gear trials use the actual lane, preserve the rest of the car and never take an illegal Russian pinion',()=>{
 const course=circuit('orsk');
 for(const {id} of classes){
  const player=tunedProfile(id,'colour',{spur:drives[id].spur-1,ballast:2,flex:'hard'});
  const saved=JSON.stringify(player);
  for(const l of [0,4]){
   const novice=selectGears(player,course,l,0,true);
   assert.deepEqual(novice,player);
   const tuned=selectGears(player,course,l,2,true);
   assert.equal(tuned,selectGears(player,course,l,2,true));
   const before=trialLap(player,course,l,2),after=trialLap(tuned,course,l,2);
   assert.ok(after>0&&after<=before&&Number.isFinite(after));
   assert.deepEqual(tuned.kit.issues,[]);
   for(const k of Object.keys(player.setup))if(!['pinion','spur'].includes(k))
    assert.equal(tuned.setup[k],player.setup[k]);
  }
  assert.equal(JSON.stringify(player),saved);
 }
});
test('Five levels act through the throttle. Each driver may use a different combination in one race',()=>{
 const player=tunedProfile('es32');
 const skills=abilities.map((name,i)=>{
  assert.equal(name,abilityName(i/2));
  return trialLap(player,circuit(),3,i/2);
 });
 skills.forEach((time,i)=>assert.ok(Number.isFinite(time)&&(!i||time<skills[i-1])));
 const cars=Array.from({length:8},(_,i)=>new Session(i,i?opponent(player,i-1,'field'):player));
 const levels=[0,.5,1,1.5,2,.5,1.5];
 const heat=new BotHeat(cars[0],cars.slice(1),5,levels,cleanRun);
 assert.deepEqual(cars.slice(1).map(s=>s.level),levels);
 for(let i=0;i<56/dt;i++)heat.step(0,.55,0);
 for(const s of cars.slice(1))assert.ok(s.finish>0&&s.laps.length===5&&s.impacts===0);
 assert.equal(heat.player.laps.length,0);
});
test('In a lap race the service clock, tyre replacement, automatic repairs and timing apply to all drivers',()=>{
 const cars=[1,3,7].map(i=>new Session(i,tunedProfile('es24')));
 const [me,bot,other]=cars;
 const heat=new BotHeat(me,[bot,other],10,1,cleanRun);
 me.damage.axle=bot.damage.axle=.5;
 me.tyres.advance(960);bot.tyres.advance(480);
 assert.equal(canPit(heat,me),false);
 heat.tick=0;
 me.s=3;me.started=true;me.lapStart=-2;me.v=10;me.motorTemp=55;
 assert.ok(requestPit(heat,me));
 assert.equal(me.v,0);assert.ok(!canPit(heat,me));
 for(let n=0;n<3/dt;n++)heat.step(1,.55,0);
 for(const c of [me,bot]){
  assert.deepEqual(c.damage,intact());assert.equal(c.tyres.seconds,0);
  assert.deepEqual(c.jobs,['repair']);assert.equal(c.serviced,3);
  assert.equal(c.pitTime,3);assert.ok(!c.servicing);
 }
 assert.equal(me.s,3);assert.ok(Math.abs(me.lapTime-5)<1e-8);
 assert.ok(me.motorTemp<55&&other.s>1);
 me.mechanics.dry=.5;me.damage.brush=.2;
 assert.ok(requestPit(heat,me,'oil'));
 for(let n=0;n<2/dt;n++)heat.step(1,.55,0);
 assert.equal(me.mechanics.dry,0);assert.equal(me.damage.brush,.2);
 assert.equal(me.serviced,5);assert.deepEqual(me.jobs,['repair','oil']);
 me.finish=6;
 assert.ok(!canPit(heat,me));assert.ok(!canPit(heat,bot));
});
test('Mixed cup retains per-driver tyres and setup at lane changes and lists equipment in the CSV',()=>{
 const car=tunedProfile('prod32','colour',{frame:'c5',pinion:9});
 const entries=fieldEntries(car,8,.5,'motor',true);
 entries[3].tyres='black';
 let series=createSeries({russian:true,course:'ufa',count:8,qual:60,duration:60,model:car.id,lane:1,
  level:.5,tyres:car.tyres,setup:car.setup,opponents:entries});
 const banks=[freshLanes()];
 for(let n=0;n<9;n++){
  const heat=new TimedHeat(series,circuit(),car,banks,cleanRun);
  for(const [i,s] of heat.sessions.entries()){
   assert.equal(s.car.tyres,i===3?'black':'colour');
   assert.deepEqual(s.car.setup,i?entries[i].setup:car.setup);
   s.laps=[{time:5+i/10}];
  }
  heat.complete();series=JSON.parse(JSON.stringify(series));
 }
 const csv=protocol(series);
 assert.ok(csv.includes('Любитель')&&csv.includes('Модель и передача'));
 assert.ok(csv.includes(equipmentLine(tunedProfile(car.id,entries[3].tyres,entries[3].setup))));
 assert.ok(csv.includes('цветная'));
});

import {sprintProtocol} from './results.js';
test('Quick race CSV counts every lap, protects nicknames and keeps the unfinished lap separate',()=>{
 const course=circuit('orsk'),p=tunedProfile('es32');
 const me=new Session(laneIndex(1,'orsk'),p,course);
 const bot=new Session(laneIndex(8,'orsk'),opponent(p,2,'field'),course);
 const race=new BotHeat(me,[bot],5,1.5);
 me.laps=[{time:4.012,offs:0},{time:7.13,offs:1}];
 me.clock=16.78;me.started=true;me.lapOffs=1;me.offs=2;me.serviced=3;
 bot.finish=25.048;bot.laps=Array.from({length:5},()=>({time:4.9,offs:0}));
 const text=sprintProtocol(race,'-Пилот'),lines=text.slice(1).split('\r\n');
 assert.equal(lines.length,9);
 assert.ok(lines.every(row=>row.split(';').length===13));
 assert.doesNotMatch(text,/Сходы|Удары/);
 assert.ok(lines[5].includes('"Финиш";"25,048";"5"'));
 assert.ok(lines[7].includes('"\'-Пилот";"1"')&&lines[7].includes('"7,130";"Завершён"'));
 assert.ok(lines[8].includes('"3";"";"Не завершён";"16,780";"2";"3,000"'));
 assert.ok(lines[1].includes('Mack Genesis')&&lines[1].includes('Спортсмен'));
});
test('A runner clears a light clipping hit, but a direct blockage or a heavy hit takes the guide out, in either array order',()=>{
 let count=0;
 for(const {id} of venues)for(const car of classes)for(const reverse of [false,true]){
  const course=circuit(id);
  for(const [speed,edge,stop] of [[2,true,false],[2,false,true],[13,true,true],[18,false,true]]){
   const [a,b]=obstacle(course,car,speed,0,edge);
   const contacts=new Contacts(),pair=reverse?[b,a]:[a,b];
   const before=[b.loose.x,b.loose.z];
   contacts.resolve(pair);
   const tag=[id,car.id,speed,edge,reverse].join('/');
   assert.equal(a.impacts,1,tag);assert.equal(b.impacts,1,tag);
   assert.equal(!!a.loose,stop,tag);
   assert.ok(Math.hypot(b.loose.x-before[0],b.loose.z-before[1])>.001,tag);
   for(let j=0;j<90;j++){
    a.tick(.18);b.tick(0);contacts.resolve(pair);
    assert.ok(penetration(a,b)<.00025,tag+' step '+j);
   }
   if(!stop)assert.ok(a.s>.25&&a.offs===0,tag);
   else assert.equal(a.s,0,tag);
   count++;
  }
 }
 assert.equal(count,320);
});

test('Two fast loose cars cannot swap sides between ticks. A third car receives the impulse',()=>{
 const course=circuit('ufa'),profile=tunedProfile('prod32');
 const [a,b,c]=[2,3,4].map(i=>new Session(i,profile,course));
 const {x,y,z,yaw}=guided(a.track.pose(0),0,profile,0,a.track,0);
 const move=(s,offset,v)=>{
  const t=yaw+Math.PI/2;
  s.deslot();
  Object.assign(s.loose,{x:x+Math.cos(t)*offset,z:z+Math.sin(t)*offset,y,yaw,
   vx:v*Math.cos(t),vz:v*Math.sin(t),omega:0});
  s.tick(0);
 };
 move(a,-.035,19);move(b,.035,-19);
 const normal=s=>(s.loose.z-z)*Math.cos(yaw)-(s.loose.x-x)*Math.sin(yaw);
 assert.ok(normal(a)>normal(b)); // paths crossed in the same 1/240 s
 const solver=new Contacts();
 solver.resolve([a,b]);
 assert.equal(a.impacts,1);assert.equal(b.impacts,1);
 assert.ok(normal(a)<normal(b)&&penetration(a,b)<.0001);
 move(a,-.14,12);move(b,-.04,0);move(c,.025,0);
 const pack=new Contacts();
 for(let i=0;i<20;i++){
  pack.resolve([a,b,c]);
  for(const s of [a,b,c])s.tick(0);
 }
 assert.ok(c.impacts>0&&normal(c)>.025);
 assert.ok(normal(a)<normal(b)&&normal(b)<normal(c));
});

import {carSound,fieldGain,rivalSound} from './motor.js';
test('All drives follow damaged pickup output when the trigger is fully held',()=>{
 for(const drive of ['dc','bldc']){
  const profile=tunedProfile('es32',null,{frame:drive==='dc'?'horky':'dubick',drive});
  assert.equal(profile.setup.drive,drive);
  const car=new Session(3,profile);
  car.damage.brush=1;
  for(let n=0;n<10;n++)car.tick(1);
  assert.ok(car.throttle>0&&car.throttle<=.68);
  const own=carSound(car,car,1);
  assert.equal(own.load,.22+.78*car.throttle);
  assert.equal(own.load,rivalSound(car,new Session(2)).load);
  car.tick(0);
  assert.equal(carSound(car,car,1).load,.22);
 }
});

test('A deslot cuts commutation. Doppler follows the slide and the rear axle winds down independently',()=>{
 const car=new Session(2,tunedProfile('es32'));
 car.v=car.wheelSpeed=6;
 car.deslot();
 const b=car.loose;
 b.yaw=Math.atan2(b.vz,b.vx)+Math.PI;
 const a=carSound(car,car,1);
 assert.ok(a.detached&&!a.powered&&a.hiss>0&&a.shaftHz>0);
 b.yaw-=Math.PI;
 assert.equal(carSound(car,car,1).base,a.base);
 car.tick(1);
 assert.ok(carSound(car,car,1).shaftHz<a.shaftHz);
 while(car.out)car.tick(0);
 const stopped=carSound(car,car,0);
 assert.equal(stopped.shaftHz,0);
 assert.equal(stopped.level,0);
 assert.ok(!stopped.detached&&!stopped.powered);
});

test('Only moving rivals attenuate the field across a deslot, service or finish',()=>{
 const grid=Array.from({length:7},(_,i)=>({rival:new Session(i)}));
 const [lead,other]=grid.map(o=>o.rival);
 assert.equal(fieldGain([]),1);
 for(const {rival} of grid)rival.v=4;
 assert.equal(fieldGain(grid),1/1.6);
 for(const {rival} of grid.slice(1))rival.v=0;
 assert.equal(fieldGain(grid),1);
 other.v=1;
 const slow=fieldGain(grid);
 assert.ok(slow<1);
 other.v=7;
 assert.ok(fieldGain(grid)<slow);
 other.deslot();
 assert.ok(fieldGain(grid)<1);
 other.loose.vx=other.loose.vz=0;
 assert.equal(fieldGain(grid),1);
 other.loose=null;other.out=0;other.v=5;other.pitTime=10;
 assert.equal(fieldGain(grid),1);
 other.clock=10;
 assert.ok(fieldGain(grid)<1);
 lead.finish=0;
 assert.equal(fieldGain(grid),1);
});

test('Each opponent uses its own live trigger, gearing and axle speed relative to the player',()=>{
 const player=new Session(0),car=new Session(4,tunedProfile('es24',null,{unit:'p12',drive:'bldc',esc:'soft'}));
 car.tick(1);
 assert.ok(car.throttle>0&&car.throttle<1);
 const first=rivalSound(car,player);
 assert.equal(first.load,.22+.78*car.throttle);
 car.v=car.wheelSpeed=9;
 const atSpeed=rivalSound(car,player);
 assert.ok(atSpeed.base>first.base);
 assert.notEqual(atSpeed.pan,rivalSound(car,car).pan);
 car.tick(0);
 assert.equal(rivalSound(car,player).load,.22);
 car.deslot();assert.ok(rivalSound(car,player).slip>=.6);
});

test('Bot commutation follows motor pole pairs and axle rotation. A loose car retains tyre noise',()=>{
 for(const id of ['es24','es32','prod24','f132']){
  const player=new Session(0,tunedProfile(id));
  const rivals=['d6','d12'].map(unit=>{
   const profile=tunedProfile(id,null,{drive:'bldc',unit});
   assert.equal(profile.setup.unit,unit);
   const r=new Session(3,profile);
   r.v=8;r.wheelSpeed=8;r.throttle=.6;
   return r;
  });
  const [low,high]=rivals.map(r=>rivalSound(r,player));
  assert.equal(low.electrical,3*low.base);
  assert.equal(high.electrical,6*high.base);
  assert.equal(high.electrical,2*low.electrical);
  assert.equal(high.meshHz,low.meshHz);
  const r=rivals[0];
  assert.ok(low.powered&&high.powered);
  r.wheelSpeed=12;
  const slip=rivalSound(r,player);
  assert.ok(Math.abs(slip.electrical/low.electrical-1.5)<1e-8);
  assert.equal(slip.meshHz,slip.base*r.car.setup.pinion);
  assert.equal(slip.pan,low.pan);
  r.deslot();
  const loose=rivalSound(r,player);
  assert.ok(!loose.powered&&loose.hiss>0&&loose.slip>=.6);
 }
});

test('Brushed rivals retain three commutation events independent of magnet segmentation. A stopped shaft is silent',()=>{
 const player=new Session(1);
 for(const id of ['es32','es24','f132'])for(const segments of [4,12,24]){
  const r=new Session(3,tunedProfile(id,null,{drive:'dc',segments}));
  r.v=7;r.wheelSpeed=7;
  const on=rivalSound(r,player);
  assert.equal(on.electrical,on.base*3);
  assert.equal(on.powered,true);
  r.wheelSpeed=0;
  const braking=rivalSound(r,player);
  assert.ok(!braking.powered&&braking.hiss>0);
 }
});


import {rims,cuts,outerRadius} from './wheel-kit.js';
import {TyreSet,exposure} from './wear.js';
test('Matched cuts, rim masses, setup keys and online catalogue for all eight classes',()=>{
 for(const {id} of classes){
  const base=tunedProfile(id),keys=new Set();
  for(const rim of rims[id])for(const clearance of cuts){
   const car=tunedProfile(id,null,{rim:rim.code,clearance,treatment:'sticky'});
   const packet=packCar(car,liveryFor(id).id),opts={format:'club',limit:'any',model:id};
   assert.deepEqual(readCar(opts,packet).profile,car);
   assert.equal(car.kit.issues.length,Number(clearance<.8));
   assert.ok(!keys.has(car.setupKey));keys.add(car.setupKey);
   assert.ok(car.wheels.edge*2<=(id==='f132'?68:id.endsWith('32')?64:83));
   assert.ok(car.wheels.wall>clearance&&car.wheels.rim.width<=(id.endsWith('32')?16:20.7));
   assert.ok(Math.abs(car.rollout*car.ratio-2*Math.PI*outerRadius(id,clearance))<1e-8);
   const s=new Session(3,car);
   assert.equal(s.contact.width*1000,rim.width);
   assert.equal(s.tyres.diameter,2*car.wheels.radius);
   if(clearance!==.8)assert.equal(car.rollout<base.rollout,clearance<.8);
  }
  const bad=packCar(base,liveryFor(id).id);
  bad[bad.length-1]=999;
  assert.throws(()=>readCar({model:id,format:'club',limit:'any'},bad));
 }
});
test('Ageing by distance, slip and compound consumes 0.8 mm per reference hour, increasing as radius falls',()=>{
 for(const {id} of classes){
  const t=new TyreSet(id),dry=new TyreSet(id,{treatment:'dry'}),sticky=new TyreSet(id,{treatment:'sticky'});
  assert.ok(dry.grip<t.grip&&t.grip<sticky.grip&&sticky.drag>t.drag);
  assert.ok(Math.abs(t.reserve-3600)<1e-6);
  t.advance(1800);
  assert.ok(t.loss<.4&&t.loss>.37);
  t.advance(1800);assert.equal(t.clearance,0);assert.equal(t.reserve,0);
  dry.advance(600,exposure(600,4800));
  sticky.advance(600,exposure(600,4800,.6,.4));
  assert.ok(sticky.loss>dry.loss);
  sticky.replace();assert.equal(sticky.exposure,0);assert.equal(sticky.clearance,.8);
  const a=new TyreSet(id,{clearance:.55}),b=new TyreSet(id,{clearance:1.15});
  a.advance(800);b.advance(800);assert.ok(a.loss>b.loss);
 }
});
test('Mounted rear assemblies keep the catalogue dimensions and floor contact after truing and wear',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const rim of rims[id]){
   const clearance=rim.offset?.5:1.25,profile=tunedProfile(id,null,{rim:rim.code,clearance});
   const car=buildModel(id,'mint',false,'black',false,profile.setup);
   const wheels=car.getObjectByName('rear-wheels');
   const height=()=>new Box3().setFromObject(wheels.getObjectByName('rims'),true).getSize(new Vector3()).y;
   car.updateMatrixWorld(true);
   const metal=height();
   for(const mm of [0,.38,clearance,0]){
    car.setWear(mm);car.updateMatrixWorld(true);
    const box=new Box3().setFromObject(wheels.getObjectByName('tyres'),true);
    assert.ok(Math.abs(box.min.y)<.00001);
    assert.ok(Math.abs(1000*box.max.y-2*(profile.wheels.radius-mm))<.01);
    assert.ok(Math.abs(height()-metal)<.00001);
   }
  }
 }finally{delete globalThis.document}
});

test('14,400 approaches to a stranded car across all lanes, five venues and eight classes',()=>{
 const courseList=venues.map(v=>circuit(v.id));
 let count=0;
 for(const course of courseList)for(const car of classes)for(let lane=0;lane<8;lane++){
  for(const angle of [0,.45,Math.PI/2])for(const offset of [0,.36,.83])for(const speed of [1,3,7,13,22]){
   const a=new Session(lane,car,course),b=new Session(lane===7?6:lane+1,car,course);
   a.s=b.s=0;a.v=speed;b.deslot();b.tick(0);
   const p=guided(a.track.pose(0),0,car,0,a.track,0),[l,w]=footprint[car.id];
   const d=.22*car.scale,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
   const reach=l*Math.abs(Math.sin(angle))+w*Math.abs(Math.cos(angle));
   const z=offset?(reach+offset*w)*(lane<=3?1:-1)*a.track.direction:0;
   Object.assign(b.loose,{x:p.x+d*c-z*s,z:p.z+d*s+z*c,yaw:p.yaw-angle,y:p.y});
   const queue=new Contacts(),pair=[a,b];
   const tag=[course.id,car.id,lane,angle,offset,speed].join('/');
   for(let i=0;i<90;i++){
    a.tick(.22);b.tick(0);queue.resolve(pair);
    assert.ok(penetration(a,b)<.00025,tag);
   }
   assert.ok(a.impacts>0,tag);
   if(!offset)assert.equal(a.offs,1,tag);
   else if(speed<=3)assert.ok(a.s>.24&&a.offs===0,tag);
   count++;
  }
 }
 assert.equal(count,14400);
});

import {bendObstacle,doubleObstacle,penetration} from './contact-bend.js';
test('The guide cannot clear a blocked slot at a tight apex just because the impact normal is oblique',()=>{
 for(const course of venues.map(v=>circuit(v.id)))for(const {id} of classes){
  const car=tunedProfile(id);
  for(const sign of [-1,1])for(let lane=0;lane<8;lane++){
   const [a,b]=bendObstacle(course,lane,car,sign,.45,7);
   const queue=new Contacts(),pair=lane%2?[a,b]:[b,a];
   for(let i=0;i<80;i++){
    a.tick(.2);b.tick(0);queue.resolve(pair);
    assert.ok(penetration(a,b)<.00025);
   }
   assert.ok(a.impacts&&a.offs,[course.id,id,lane,sign].join('/'));
  }
 }
});

test('SC54 keeps each Production motor and removes incompatible parts on a SpeedFX',()=>{
 const opts={model:'prod24',format:'ru',limit:'dc'},keys=new Set();
 for(const frame of ['c26','c26t','c25','champion','flexi2'])for(const can of ['o','u','ul','ps16']){
  for(const timing of [38,40,42,44,45,46,47,48]){
   const p=tunedProfile('prod24',null,{frame,can,timing,motor:'torque'});
   assert.equal(p.setup.can,can);
   const packet=packCar(p,'mint');
   assert.deepEqual(readCar(opts,packet).profile,p);
   assert.deepEqual(p.kit.issues,[]);
   assert.equal(p.kit.can.group,can==='ps16'?16:12);
   if(can==='ps16'){
    assert.equal(p.setup.timing,undefined);assert.equal(p.setup.motor,undefined);
    assert.throws(()=>readCar(opts,[...packet,0]));
   }else assert.equal(p.setup.timing,timing);
   keys.add(p.setupKey);
   assert.equal(opponent(p,1,'motor',true).setup.can,can);
  }
 }
 assert.equal(keys.size,125);
 const build=can=>tunedProfile('prod24',null,{can});
 const x=build('o'),light=build('ul'),d=build('ps16');
 assert.ok(light.weight<x.weight&&x.weight<d.weight);
 assert.ok(d.kit.noLoad<x.kit.noLoad);
 const temp=car=>{
  const s=new Session(4,car);
  for(let i=0;i<60/dt;i++)s.thermal(.75);
  return s.motorTemp;
 };
 assert.ok(temp(light)<temp(x)&&temp(x)<temp(d));
 const bl=tunedProfile('prod24',null,{drive:'bldc',can:'ps16'});
 assert.ok(!bl.kit.can&&!('can' in bl.setup));
});
test('Production-24 group 12 rotor has clearance between two single-piece magnets and the can clears the axle',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const can of ['o','u','ul','ps16'])for(const pinion of [8,9,10]){
   const p=tunedProfile('prod24',null,{frame:'champion',can,pinion,spur:pinion===8?37:33});
   const car=buildModel('prod24','mint',false,'black',false,p.setup);
   car.updateMatrixWorld(true);
   const shaft=car.getObjectByName('motor-assembly'),axle=car.getObjectByName('rear-axle').position;
   const magnets=shaft.children.filter(m=>m.name==='ferrite');
   assert.equal(magnets.length,2);
   const iron=shaft.getObjectByName('poles').geometry;
   iron.computeBoundingBox();
   assert.ok(Math.abs(iron.boundingBox.max.z-iron.boundingBox.min.z-p.kit.can.stack)<.002);
   let radius=0,gap=Infinity;
   const measure=(mesh,fn)=>{
    const a=mesh.attributes.position;
    for(let i=0;i<a.count;i++)fn(Math.hypot(a.getX(i),a.getY(i)));
   };
   measure(iron,r=>radius=Math.max(radius,r));
   assert.ok(Math.abs(radius*2-p.kit.can.diameter)<.01);
   for(const m of magnets)measure(m.geometry,r=>gap=Math.min(gap,r-radius));
   assert.ok(gap>.14&&gap<.22);
   const caseBox=new Box3();
   for(const m of shaft.children.filter(m=>m.name==='can-cheek'))caseBox.expandByObject(m,true);
   assert.ok(caseBox.min.x*1000-axle.x>p.wheels.axle/2);
   assert.ok(caseBox.min.y*1000>.8);
   for(let j=0;j<20;j++){
    car.setWheelTravel(.003*j);car.updateMatrixWorld(true);
    const edge=new Box3().setFromObject(car.getObjectByName('drive-pinion'),true).min.z;
    assert.ok(1000*edge+p.wheels.edge-p.wheels.rim.width>.05,can+' '+pinion);
   }
  }
 }finally{delete globalThis.document}
});
test('The inspection sheet and the Russian race gate agree, including the Production axle datum',()=>{
 for(const {id} of classes)for(const drive of ['dc','bldc'])for(const clearance of [.55,.8,1.35]){
  const p=tunedProfile(id,null,{drive,clearance});
  const bad=p.kit.checks.filter(row=>row.issue);
  assert.equal(!!bad.find(row=>row.section==='4.2.12'),clearance<.8);
  assert.deepEqual(bad.map(row=>row.issue),p.kit.issues);
  const check=()=>readCar({model:id,format:'ru',limit:'any'},packCar(p,liveryFor(id).id));
  if(bad.length)assert.throws(check);else assert.deepEqual(check().profile,p);
  if(id.startsWith('prod')||id==='junior32')assert.ok(p.wheels.radius+p.wheels.axle/2-clearance>=8.6);
 }
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,max] of [['prod32',160],['prod24',178],['es24',165],['es32',142]]){
   const car=buildModel(id);
   car.updateMatrixWorld(true);
   const body=new Box3().setFromObject(car.getObjectByName('rear-ride-height'),true);
   assert.ok((body.max.x-body.min.x)*1000<=max,id+' length');
  }
 }finally{delete globalThis.document}
});
test('Lane spots follow all 40 slots without repainting the mould or persisting in the desk model',()=>{
 let numeral,transform;
 const ctx=new Proxy({setTransform:(...v)=>{transform=v},fillText:value=>{numeral=value}},{get:(target,key)=>target[key]??(()=>ctx)});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const car=buildModel(id,'mint',false,null,true,undefined,{number:1,color:colors[0]});
   const surface=car.getObjectByName(id+'-lexan').material,paint=surface.map.version;
   const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <opaque_fragment>'};
   surface.onBeforeCompile(shader);
   assert.ok(shader.fragmentShader.includes('lanePrint'));
   for(const stage of [shader.vertexShader,shader.fragmentShader])assert.match(stage,/varying vec3 panelPos;/);
   const stamp=shader.uniforms.laneInk.value;
   for(const v of venues)for(let i=0;i<8;i++){
    const n=laneNumber(i,v.id);
    car.setLane(n,laneColor(i,v.id));
    assert.equal(numeral,String(n));assert.equal(car.userData.laneColor,colors[n-1]);
    assert.deepEqual(transform,[-1,0,0,-1,256,256]);
    const old=stamp.version;car.setLane(n,colors[n-1]);assert.equal(stamp.version,old);
   }
   assert.equal(surface.map.version,paint);
   let recycled=false;stamp.addEventListener('dispose',()=>recycled=true);surface.dispose();
   assert.ok(recycled);
   assert.equal(buildModel(id,'mint').setLane,undefined);
  }
 }finally{delete globalThis.document}
});

import {readObj,writeObj,scanObj,formGrid,pressTool,maxBytes} from './obj-mould.js';
import {points,encodeMould,decodeMould,canonicalMould,pressing} from './mould-profile.js';
const sampleMould=id=>pressTool(id,decodeMould(id),{front:3.4,middle:1.4,sides:3.8,back:1.6});

import {readFbx,combineMeshes} from './fbx-mould.js';
const fbxBytes=name=>readFile(new URL('./fixtures/'+name+'.fbx',import.meta.url));
function checkPart(id,mesh,code){
 const scan=scanObj(id,mesh,mesh.axis);
 assert.equal(scan.count,points);
 const shape=pressTool(id,scan.heights);
 assert.equal(shape,code);
 const car=tunedProfile(id,null,{},shape),paint=shape+':mint';
 const copy=readCar({model:id,format:'club',limit:'any'},JSON.parse(JSON.stringify(packCar(car,paint))));
 assert.equal(copy.paint,paint);assert.deepEqual(copy.profile,car);
}

test('FBX compressed Blender 7.4 meshes preserve names, parent scale, rotation, class grid and multiplayer setup',async()=>{
 const parts=await readFbx(await fbxBytes('blender-prod24'));
 assert.deepEqual(parts.map(m=>[m.name,m.axis]),[['prod24 · Матрица','y+x'],['prod24 · Спорт','y-z']]);
 checkPart('prod24',parts[0],encodeMould('prod24',decodeMould('prod24')));
 checkPart('prod24',parts[1],sampleMould('prod24'));
 const combined=combineMeshes(parts);
 assert.equal(combined.xyz.length,points*2);
 assert.equal(combined.faces.length,2688);
 assert.deepEqual(combined.faces[1344],parts[1].faces[0].map(x=>x+points));
 assert.deepEqual(combined.xyz[points],parts[1].xyz[0]);
});

test('FBX uncompressed Assimp 7.5 with wide node offsets matches the original ES-32 tool',async()=>{
 const bytes=await fbxBytes('assimp-es32');
 const [part]=await readFbx(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
 assert.equal(part.name,'es32');
 assert.equal(part.xyz.length,2688);
 checkPart('es32',part,sampleMould('es32'));
});

// Geometry and parent IDs deliberately differ by one above the safe integer
// range. A skipped material can contain arbitrary brackets, URLs and commas.
function asciiMesh(mesh){
 const verts=mesh.xyz.flatMap(([x,y,z])=>[x,-z,y]);
 const faces=mesh.faces.flatMap(([a,b,c])=>[a,b,-c-1]);
 return `; FBX 7.5
 FBXHeaderExtension: { FBXVersion: 7500 }
 GlobalSettings: { Properties70: { P: "UpAxis","int","Integer","",2 } }
 Objects: {
  Geometry: 9007199254740992,"Geometry::top","Mesh" {
   Vertices: *${verts.length} { a: ${verts.join(',\n')} }
   PolygonVertexIndex: *${faces.length} { a: ${faces.join(',')} }
  }
  Model: 9007199254740993,"Model::Корпус","Mesh" {
   Properties70: {
    P: "Lcl Scaling","Lcl Scaling","","A",0.001,0.001,0.001
    P: "Lcl Translation","Lcl Translation","","A",-100,102,-202
   }
  }
  Video: 5,"Video::ignore","Clip" { Filename: "https://example.invalid/{;,}" }
 }
 Connections: { C: "OO",9007199254740992,9007199254740993 }
 `;
}
const asciiFbx=s=>readFbx(new TextEncoder().encode(s));
test('FBX ASCII follows +Z up, exact IDs, units and translation through all eight OBJ templates',async()=>{
 for(const {id} of classes){
  const code=sampleMould(id),mesh=readObj(writeObj(id,code));
  const [part]=await asciiFbx(asciiMesh(mesh));
  assert.equal(part.axis,'z+x');assert.equal(part.name,'Корпус');
  assert.ok(Math.abs(part.xyz[0][0]+100-mesh.xyz[0][0]*.001)<1e-8);
  checkPart(id,part,code);
 }
});

test('FBX rejects corrupt headers, invalid compressed sizes, missing corners and cyclic hierarchies',async()=>{
 const compressed=await fbxBytes('blender-prod24'),wide=await fbxBytes('assimp-es32');
 const p=compressed.indexOf(Buffer.from('Verticesd'))+9;
 assert.ok(p>9);assert.equal(compressed.readUInt32LE(p+4),1);
 for(const n of [3,points*3-3,points*3+3,120003]){
  const broken=Buffer.from(compressed);broken.writeUInt32LE(n,p);
  await assert.rejects(readFbx(broken),/FBX/);
 }
 const w=Buffer.from(wide);w.writeUInt32LE(1,31);
 for(const bad of [w,wide.subarray(0,2000),compressed.subarray(0,p+200),new Uint8Array(maxBytes+1)]){
  await assert.rejects(readFbx(bad),/FBX/);
 }
 const base=asciiMesh({xyz:[[1,2,3],[2,1,1],[4,2,0]],faces:[[0,1,2]]});
 for(const bad of [
  base.replace('7500','6100'),base.replace('*9','*8'),base.replace('*9','*999999999'),
  base.replace('0,1,-3','0,1,2'),base.replace('0,1,-3','0,1,-4'),base.replace('0,1,-3','0,1,4294967293'),
  base.replace('0,1,-3','0,1,NaN'),base.replace('Connections: {','Connections: { C: "OO",9007199254740993,9007199254740993'),
  base.replace('0.001','0'),base.replace('a: 1,','a: NaN,'),base.slice(0,-4),'not an fbx'
 ])await assert.rejects(asciiFbx(bad),/FBX/);
});

test('OBJ upper moulds round-trip through Blender axes, translated and scaled triangles, across all eight classes',()=>{
 for(const {id} of classes){
  const code=sampleMould(id);
  assert.equal(code.length,734);assert.ok(canonicalMould(id,code));
  const obj=readObj(writeObj(id,code));
  assert.equal(obj.xyz.length,points);
  assert.equal(obj.faces.length,1344);
  const old=JSON.stringify(obj);
  for(const [axis,rotate] of [
   ['y+x',(x,y,z)=>[x,y,z]],['y-x',(x,y,z)=>[-x,y,-z]],
   ['z+x',(x,y,z)=>[x,-z,y]],['z-x',(x,y,z)=>[-x,z,y]],
   ['z+y',(x,y,z)=>[z,x,y]],['z-y',(x,y,z)=>[-z,-x,y]],
   ['y+z',(x,y,z)=>[-z,y,x]],['y-z',(x,y,z)=>[z,y,-x]]
  ]){
   const xyz=obj.xyz.map(v=>rotate(...v).map((a,i)=>i+a*.001));
   const scan=scanObj(id,{xyz,faces:obj.faces},axis);
   assert.equal(scan.count,points);
   assert.equal(pressTool(id,scan.heights),code,id+' '+axis);
  }
  assert.equal(JSON.stringify(obj),old);
  const raw=scanObj(id,readObj(writeObj(id)));
  assert.equal(pressTool(id,raw.heights),encodeMould(id,new Float64Array(points)));
  const h=pressing(id,code);
  assert.equal(h(.7,1),0);assert.equal(h(1,0),0);assert.equal(h(0,0),0);
  assert.ok(h(.79,.2)>.4);
  assert.equal(formGrid(id).length,points);
 }
});

test('OBJ extrema preserve the datum and fit the same gauge in the file and in-game',()=>{
 for(const {id} of classes)for(const d of [-2,4]){
  const code=pressTool(id,decodeMould(id),{front:d,middle:d,sides:d,back:d});
  const obj=readObj(writeObj(id,code));
  assert.equal(pressTool(id,scanObj(id,obj).heights),code);
  const y=obj.xyz.map(p=>p[1]),reference=formGrid(id).map(p=>p[1]);
  assert.ok(Math.abs(Math.min(...y)-Math.min(...reference))<.00001);
  assert.ok(Math.max(...y)<={es24:34.9,es32:32.4,prod24:34.95,prod32:29.25,f132:19,junior32:32.5,junior24:34.9,g7:33}[id]);
 }
});

test('OBJ import discards materials, handles relative index quads and checks invalid, oversized and sparse geometry',()=>{
 const obj=readObj('mtllib ignored.mtl\nv 0 0 0\nv 100 0 0\nv 100 4 50\nv 0 2 50\nusemtl yellow\nf -4//1 -3/2 -2 -1 # skin');
 assert.deepEqual(obj.faces,[[0,1,2],[0,2,3]]);
 assert.equal(scanObj('es24',obj).count,points);
 assert.deepEqual(Object.keys(obj),['xyz','faces']);
 for(const text of ['v 1 2 3\nf 1 2 3','v 1e500 0 0','v NaN 0 0','f -1 -2 -3','v 1 2 3\nf 1 1 0',
  'mtllib only','v 0 0 0\nf 1 1','x\0x',' '.repeat(maxBytes+1),'v 0 1 0\n'.repeat(40001)]){
  assert.throws(()=>readObj(text));
 }
 assert.throws(()=>scanObj('prod32',obj,'y+z'));
 assert.throws(()=>scanObj('prod32',{...obj,faces:[[0,1,1]]}));
 assert.throws(()=>scanObj('es32',{...obj,xyz:obj.xyz.map(([x,y,z])=>[x,0,z])}));
 assert.throws(()=>encodeMould('prod24',[1]));
});

test('SC54 shares eight full paint jobs and custom forms within one lobby packet, reconstructing the profile',()=>{
 const art=raceDesign();
 art.layers=art.layers.filter(l=>l.type===brush);
 art.layers[0].points=Array(986).fill(0);
 const coat=decodeArt(encodeArt(art));
 const name='Я'.repeat(16);
 for(const {id} of classes){
  const code=sampleMould(id),paint=finishId(coat,code),profile=tunedProfile(id,null,{},code);
  const packet=packCar(profile,paint);
  const opts={...twoPilots,t:'lobby',lane:0,model:id,tyres:id==='prod32'?'black':undefined,lanes:[0,1,2,3,4,5,6,7],
   names:Array(8).fill(name),outfits:Array(8).fill(138240),desks:Array(8).fill(presets[0]),cars:Array(8).fill(packet)};
  const bytes=Buffer.byteLength(JSON.stringify({...opts,layout:{version:1,name:name+name,nodes:Array(28).fill([-1000,800,350]),start:95,upper:1,reverse:true}}));
  assert.ok(bytes<32768,id+' '+bytes);
  const copy=checkedGrid(JSON.parse(JSON.stringify(opts)));
  assert.equal(copy.length,8);
  assert.deepEqual(copy[7],{profile,paint});
  assert.equal(liveryFor(id,copy[7].paint).shape,code);
  assert.equal(finishId(liveryFor(id,paint),0),coat.id);
  for(const broken of [code.slice(0,-1),code+'x',code.slice(0,3)+'!'+code.slice(4),code.slice(0,3)+'_'.repeat(points),
   sampleMould(id==='prod24'?'prod32':'prod24')]){
   assert.throws(()=>readCar(opts,packCar(profile,broken+':mint')),/paint/);
  }
 }
});

test('Moulding changes the upper skin for the race, the bench and opponents, leaving the axle and gears fixed',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [macro,rival] of [[false,false],[false,true],[true,false]]){
   const original=buildModel(id,'mint',macro,'black',rival);
   const other=buildModel(id,sampleMould(id)+':mint',macro,'black',rival);
   for(const name of ['rear-axle','drive-pinion','driven-gear','guide-pickup']){
    const at=car=>car.getObjectByName(name).getWorldPosition(new Vector3());
    assert.ok(at(original).distanceTo(at(other))<1e-10);
   }
   const skin=car=>car.getObjectByName(id+'-lexan').geometry;
   assert.deepEqual(skin(original).attributes.uv.array,skin(other).attributes.uv.array);
   const a=skin(original).attributes.position,b=skin(other).attributes.position;
   let max=0;
   for(let i=0;i<a.count;i++){
    assert.equal(a.getX(i),b.getX(i));assert.equal(a.getZ(i),b.getZ(i));
    max=Math.max(max,Math.abs(a.getY(i)-b.getY(i)));
    if(id!=='f132'&&(Math.abs(a.getZ(i))>=39||a.getX(i)===a.getX(0)||a.getX(i)===a.getX(a.count-1)))assert.equal(a.getY(i),b.getY(i));
   }
   assert.ok(max>.8&&max<6.2,id+' '+max);
  }
 }finally{delete globalThis.document}
});

import {airReading,trims,wingHeight,wings} from './aero.js';
test('At equal speed a taller wing loads the axle, improves steady cornering and gives up speed on a straight',()=>{
 for(const {id} of classes){
  const [stock,low,high]=trims.map(wing=>tunedProfile(id,'black',{wing}));
  const order=[low,stock,high];
  for(const p of order){
   const zero=airReading(p,0),a=airReading(p,8),b=airReading(p,16);
   assert.equal(zero.drag,0);assert.equal(zero.load,0);
   assert.equal(b.drag,4*a.drag);assert.equal(b.load,4*a.load);
   assert.ok(Math.abs(a.load-a.rear-a.front)<1e-10);
   assert.equal(p.power,stock.power);assert.equal(p.grip,stock.grip);
   assert.equal(p.kit.issues.length,0);
   assert.equal(p.wind.rear,wingHeight(id,p.setup.wing));
   assert.ok(p.wind.rear<=wings[id].max);
  }
  assert.equal(stock.wind.drag,id==='g7'?.048:.027);assert.equal(stock.wind.lift,1);
  assert.equal(stock.wind.balance,0);
  assert.equal(new Set(order.map(p=>p.setupKey)).size,3);
  const runs=order.map(p=>bench(p,circuit('ufa')));
  for(let i=1;i<3;i++){
   assert.ok(airReading(order[i],10).rear>airReading(order[i-1],10).rear);
   assert.ok(traction(order[i],9)>traction(order[i-1],9));
   assert.ok(runs[i].peak<runs[i-1].peak);
   assert.ok(runs[i].braking<runs[i-1].braking);
  }
 }
});
test('The wing inspection uses the actual pitch on fresh tyres, including the F1 wing tips and the Production roof',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const wing of trims)for(const clearance of [.8,1.35]){
   const p=tunedProfile(id,null,{wing,clearance}),f=id==='f132';
   const b=buildModel(id,'mint',false,'black',false,p.setup);
   b.updateMatrixWorld(true);
   const v=new Vector3();
   let peak=0,roof=0,forward=0,rear=0,tail=0;
   b.traverse(m=>{
    if(!m.isMesh||['shadow','frame-contact'].includes(m.name))return;
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
     if(id==='prod24'&&Math.abs(v.x+7)<.3&&Math.abs(v.z)<.1)roof=Math.max(roof,v.y);
     if(f&&v.x>55&&v.y>3)forward=Math.max(forward,Math.abs(v.z)*2);
     if(v.x>(f?-51:id==='g7'?-50:-68*b.scale.x*1000))continue;
     if(f&&v.y>16){
      tail=Math.min(tail,v.x);
      rear=Math.max(rear,2*Math.abs(v.z));
     }
     if(id!=='g7'||v.x>-52)peak=Math.max(peak,v.y);
    }
   });
   assert.ok(Math.abs(peak-p.wind.rear)<.02,id+' '+wing+' '+clearance+' '+peak+' '+p.wind.rear);
   if(id==='prod24'){
    assert.ok(roof>peak&&roof>=31);
    assert.ok(Math.abs(roof-p.wind.roof)<.04,roof+' '+p.wind.roof);
   }
   if(f){
    assert.ok(forward>57.99&&forward<58.01,'front '+forward);
    assert.ok(rear>33.99&&rear<34.01,'rear '+rear);
    assert.ok(-44+p.wheels.radius-tail<=30,'overhang '+tail);
   }
   const packet=packCar(p,'mint');
   const issue=peak>wings[id].max;
   assert.equal(p.kit.issues.length,Number(issue)+Number(id==='g7'&&p.wind.interceptor>50.8));
   const opt={model:id,format:'ru',limit:'any'};
   if(issue)assert.throws(()=>readCar(opt,packet),/inspection/);
   else assert.deepEqual(readCar(opt,packet).profile,p);
   assert.deepEqual(readCar({...opt,format:'club'},packet).profile,p);
  }
 }finally{delete globalThis.document}
});
test('SC54 reproduces aerodynamic trim, not client forces. Paint colour is neutral and the bounded shell travels with the model',()=>{
 for(const {id} of classes){
  const code=sampleMould(id),opts={model:id,format:'club',limit:'any'};
  const shapes=[0,1,2,code].map(shape=>{
   const p=tunedProfile(id,'black',{wing:'low'},shape);
   const packet=packCar(p,finishId(liveryFor(id,'mint'),shape));
   const copy=readCar(opts,packet).profile;
   assert.deepEqual(copy,p);
   assert.deepEqual(readCar(opts,packCar(p,finishId(liveryFor(id,'pink'),shape))).profile,p);
   assert.ok(id==='g7'?p.wind.drag>=.04&&p.wind.drag<.046:p.wind.drag>=.021&&p.wind.drag<=.033);
   assert.ok(p.wind.lift>.76&&p.wind.lift<1.24);
   const corrupt=[...packet];corrupt[corrupt.length-1]=.0001;
   assert.throws(()=>readCar(opts,corrupt));
   return p;
  });
  assert.equal(new Set(shapes.map(p=>p.setupKey)).size,4);
  assert.notDeepEqual(shapes.at(-1).wind,shapes[0].wind);
  const p=shapes.at(-1),entries=fieldEntries(p,8,2,'match',false,circuit('orsk'),0);
  for(const rival of entries.slice(1))assert.equal(rival.shell,code);
  assert.equal(tunedProfile(id,'black',{wing:'no'},'m1').shell,0);
 }
});

import {frontAxle,formulaParts,panEdge} from './formula-spec.js';
import {OrthographicCamera} from 'three';
import {setPlanLens,frameLabel} from './inspection.js';
test('The F1 plan view preserves a millimetre between the flag and the grid at every zoom',()=>{
 const camera=new OrthographicCamera(-1,1,1,-1,.015,1);
 for(const aspect of [1.32,1.77,2.4])for(const zoom of [.8,1,1.65]){
  setPlanLens(camera,aspect,'f132',Math.PI/2,1.56,zoom);
  const a=new Vector3(.001,0,0).project(camera);
  const b=new Vector3(.001,-.022,0).project(camera);
  const c=new Vector3(0,0,-.001).project(camera);
  assert.ok(Math.abs(a.x-b.x)<1e-10&&Math.abs(a.y-b.y)<1e-10);
  assert.ok(Math.abs(c.y-a.x*aspect)<1e-10&&c.y>0);
  assert.ok(Math.abs(c.y*(camera.top-camera.bottom)/2-.001)<1e-10);
  setPlanLens(camera,aspect,'f132',0,1.56,zoom);
  assert.ok(Math.abs(new Vector3(.001,0,0).project(camera).y+c.y)<1e-10);
 }
});
test('ZHB is fixed to Mack in the workshop, in same-motor fields and on both sides of SC54',()=>{
 const id='f132',open=tunedProfile(id),room={model:id,format:'ru',limit:'dc'};
 const closed=tunedProfile(id,null,{...open.setup,frame:'mack',airGap:.15,timing:24,motor:'rpm'});
 const full=catalogue(id,closed.setup);
 for(const k of ['airGap','rotor','timing','motor','unit','esc'])assert.ok(!(k in full)&&!(k in closed.setup));
 assert.equal(closed.kit.noLoad,45000);
 assert.ok(closed.weight>open.weight&&closed.power<open.power);
 assert.match(equipmentLine(closed,true),/Mack · ZHB/);
 const audio=car=>soundState(id,6,.45,0,lane(3).pose(10),3,undefined,undefined,6,car.setup);
 assert.equal(audio(closed).base,audio(open).base);
 assert.ok(audio(closed).brightness<audio(open).brightness);
 for(let i=0;i<7;i++){
  assert.equal(opponent(open,i,'motor').setup.frame,'horky');
  assert.equal(opponent(closed,i,'motor').setup.frame,'mack');
 }
 for(const pinion of [5,6,7])for(const spur of [25,26,27,28,29]){
  const p=tunedProfile(id,null,{...closed.setup,pinion,spur,ballast:4,position:'rear',flex:'hard'});
  const data=packCar(p,liveryFor(id).id);
  assert.deepEqual(readCar(room,data).profile,p);
  assert.throws(()=>readCar(room,[...data,0]));
  assert.throws(()=>readCar({...room,limit:'bldc'},data));
 }
 assert.equal(tunedProfile(id,null,{...closed.setup,drive:'bldc'}).setup.frame,'dubick');
});
test('F1-32 open, brushless and Falcon pans clear the wheels and share pin stations with the shell',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const lengths=new Set();
  for(const [frame] of frameList('f132')){
   const p=tunedProfile('f132',null,{frame}),{tail,tip,pins}=formulaParts(frame);
   const car=buildModel('f132','mint',true,null,false,p.setup);
   car.updateMatrixWorld(true);
   const get=k=>car.getObjectByName(k);
   const bounds=k=>new Box3().setFromObject(get(k),true);
   const stock=get('chassis').children.filter(o=>o.name==='hardware');
   const metalAt=(x,z)=>new Raycaster(new Vector3(x/1000,0,z/1000),new Vector3(0,1,0),0,.002)
    .intersectObjects(stock).length>0;
   assert.ok(p.kit.checks.every(r=>!r.issue));
   assert.ok(p.kit.checks.some(r=>r.label==='Длина боковин'&&r.value===(tip-tail)+' мм'));
   lengths.add(tip-tail);
   const front=bounds('front-axle'),back=bounds('rear-axle');
   assert.ok(front.min.x*1000>tip&&back.max.x*1000<tail);
   assert.ok(front.getSize(new Vector3()).z*1000<=frontAxle.edge*2+.01);
   assert.ok(Math.abs(front.getSize(new Vector3()).y*1000-2*frontAxle.radius)<.04);
   assert.ok(bounds('motor-spindle').min.x>-.0428);
   assert.ok(Math.abs(bounds('motor-spindle').min.x-bounds('drive-pinion').min.x)<.0001);
   for(const s of [-1,1]){
    assert.ok(metalAt(0,s*23)&&!metalAt(0,s*26));
    assert.ok(!metalAt(-44,s*2.5),'gear opening');
    assert.equal(metalAt(-39.7,s*7.6),frame==='dubick');
    for(const x of pins){
     assert.ok(metalAt(x,s*22));
     const ray=new Raycaster(new Vector3(x/1000,.0031,s*.03),new Vector3(0,0,-s),0,.01);
     assert.ok(ray.intersectObject(get('sill-pins')).length>0);
     assert.ok(ray.intersectObjects(stock).length>0);
    }
   }
   for(const part of stock){
    const points=part.geometry.attributes.position;
    for(let i=0;i<points.count;i++){
     const x=points.getX(i),z=Math.abs(points.getZ(i)),y=points.getY(i);
     if(y<2&&x>tail-.1&&x<tip+.1)assert.ok(z<=panEdge+.1);
     if(y<2&&x<tail-.1)assert.ok(z<=17);
     if(x>=39&&x<=47&&z>=13)assert.ok(y>=.8);
    }
   }
  }
  assert.equal(lengths.size,3);
 }finally{delete globalThis.document}
});
test('The inspection label handles bare stock network cars and player builds',()=>{
 for(const profile of classes){
  assert.equal(frameLabel(profile),'');
  const car=tunedProfile(profile.id);
  assert.ok(frameLabel(car).includes(car.kit.name));
 }
});
import {distanceTable} from './light.js';
import {sequence,section} from './lanes.js';
import {minRadius} from './layout.js';
test('Club plans preserve version 1 records and validate real widths, radii and pilot station lengths',()=>{
 const oldKeys=['local-y8w4qs-u2lnrg','local-1nfoybe-xffom6','local-14tpiwu-eqtlgk','local-y46hfy-8o3csw'];
 for(let i=0;i<templates.length;i++){
  const {lanes,spacing,...p}=template(i);
  const old=design({...p,version:1});
  assert.equal(old.id,oldKeys[i]);assert.equal(section(old.plan).halfDeck,.54);
  assert.notEqual(old.id,design(template(i)).id);
 }
 const club=template(0,4,104);
 for(const patch of [{lanes:3},{lanes:9},{lanes:'5'},{lanes:5.5},{spacing:103},{spacing:131},{spacing:104.5},{version:1}]){
  assert.throws(()=>design({...club,...patch}));
 }
 const compact=template(2,4,110);
 compact.nodes=[[-200,0,85],[200,0,85],[200,450,85],[-200,450,85]];
 assert.ok(design(compact));
 assert.throws(()=>design({...compact,lanes:5}),/пилотов/);
 for(let n=4;n<=8;n++)for(const p of [104,113,120,130]){
  const plan=template(2,n,p),r=minRadius(plan);
  assert.ok(r*10-(n-1)*p/2>=250&&r*10-(n-1)*p/2<260);
  plan.nodes[1][2]=r;assert.ok(design(plan));
  plan.nodes[1][2]--;assert.throws(()=>design(plan),/радиус/);
 }
});

test('Club plans keep red nearest and black furthest. Grooves, timing, mesh, ruler and transfers use the same lane count',()=>{
 for(let n=4;n<=8;n++)for(const reverse of [false,true]){
  const storage=layoutStorage(),{id}=saveTrack({...template(1,n,reverse?104:130),reverse},storage);
  try{
   const c=circuit(id),table=distanceTable(c),paths=[];
   assert.equal(c.lanes,n);
   assert.ok(Math.abs(c.rail-c.mid*c.pitch-.15)<1e-10);
   assert.equal(c.distances.length,n);
   const deck=groovedDeck(c.road,new MeshBasicMaterial({side:DoubleSide}),c);
   const stations=deckStations(c.road);
   assert.equal(deck.children[0].geometry.attributes.position.count,(n+1)*2*stations.length);
   assert.equal(deck.children[1].geometry.attributes.position.count,n*4*stations.length);
   assert.equal(stations.at(-1),count);
   assert.throws(()=>lane(n,c));
   for(let i=0;i<n;i++){
    const path=lane(i,c),point=path.groove(0);
    assert.equal(laneNumber(i,id),n-i);
    assert.equal(laneIndex(n-i,id),i);
    if(i)assert.ok(Math.abs(point[2]-paths.at(-1)[2]-c.pitch)<1e-6);
    paths.push(point);
    const ray=new Raycaster(new Vector3(point[0],point[1]+.01,point[2]),new Vector3(0,-1,0));
    const hit=ray.intersectObject(deck,true)[0];
    assert.equal(hit.object.name,'slot-lining');
    assert.ok(Math.abs(hit.distance-.019)<.00001);
    for(let mark=1;mark<100;mark++){
     const target=mark*path.length/100;
     const u=path.roadUV(target)*count,j=Math.floor(u),k=2*((count+1)*i+j);
     const metres=table[k]+(u-j)*(table[k+2]-table[k]);
     assert.ok(Math.abs(metres-target)<.003,'Hundredth error '+Math.abs(metres-target));
     assert.ok(Math.abs(table[k+1]-path.length)<.00001);
    }
   }
   const rows=boardRows(id,new Session(n-1,classes[0],c),[],[],false);
   assert.equal(rows.length,n);assert.ok(rows[0].local);
   assert.equal(rows[0].color,colors[0]);assert.equal(rows.at(-1).color,colors[7]);
   assert.equal(new Set(rows.map(r=>r.color)).size,n);
   const lanes=[0];while(lanes.length<n)lanes.push(nextLane(lanes,n));
   const opts={course:id,model:'es24',laps:5,lanes};
   assert.equal(nextLane(lanes,n),undefined);
   assert.ok(validHeat(opts));assert.ok(!validHeat({...opts,lanes:[n,0]}));
   const payload={...opts,layout:shareLayout(id)};
   forgetLayout(id);assert.equal(receiveLayout(payload),id);
   assert.deepEqual(circuit(id).distances,c.distances);
   assert.throws(()=>receiveLayout({...payload,layout:{...payload.layout,lanes:n===4?5:4}}));
   forgetLayout(id);loadTracks(storage);assert.equal(circuit(id).lanes,n);
  }finally{forgetLayout(id)}
 }
});

test('A turning ES-24 wedged against the rail cannot be phased through by a slow bot. The same graze toward the centre is passable',()=>{
 const {id}=saveTrack({...template(3,4,104),reverse:false},layoutStorage());
 try{
  const c=circuit(id),car=tunedProfile('es24',null,{frame:'horky',wing:'high'});
  for(const side of [1,-1])for(const swap of [true,false]){
   const a=new Session(3,car,c),b=new Session(2,car,c);
   a.v=3;b.deslot();b.tick(0);
   const p=guided(a.track.pose(0),0,car,0,a.track,0),[l,w]=footprint[car.id];
   Object.assign(b.loose,{x:p.x+.22*car.scale,z:p.z+side*1.83*w,yaw:0,y:p.y});
   const pair=swap?[a,b]:[b,a],queue=new Contacts();
   for(let i=0;i<90;i++){
    a.tick(.22);b.tick(0);queue.resolve(pair);
    const q=a.loose??guided(a.track.pose(a.s),a.slide,car,a.drift,a.track,a.s,a.overload);
    const r=b.loose;
    const projected=(body,t)=>l*Math.abs(Math.cos(body.yaw-t))+w*Math.abs(Math.sin(body.yaw-t));
    const overlap=Math.min(...[q.yaw,r.yaw,q.yaw+Math.PI/2,r.yaw+Math.PI/2].map(t=>
     projected(q,t)+projected(r,t)-Math.abs((q.x-r.x)*Math.cos(t)+(q.z-r.z)*Math.sin(t))));
    assert.ok(overlap<.0005,'Residual penetration in m '+overlap);
   }
   assert.ok(a.impacts>0);
   if(side>0)assert.equal(a.offs,1);
   else assert.ok(!a.offs&&a.s>.24);
  }
 }finally{forgetLayout(id)}
});

test('Club finals, Russian semi-finals and Production groups rotate every pilot once per actual slot, even on odd grids',()=>{
 for(let n=4;n<=8;n++){
  const {id}=saveTrack(template(0,n,110),layoutStorage());
  try{
   const course=circuit(id);
   assert.throws(()=>createSeries({course:id,count:n+1,lane:1}));
   assert.throws(()=>createSeries({course:id,count:n,lane:n+1}));
   for(const [russian,model] of [[false,'es32'],[true,'es24'],[true,'prod24']])for(const count of [n,2*n]){
    let series=createSeries({course:id,model,russian,level:1,count,lane:n,duration:1,qual:1});
    const banks=[freshLanes(),freshLanes()];
    const profile=tunedProfile(model);
    const semi=count>n&&(!russian||model==='es24');
    for(let i=0;!series.done;i++){
     assert.ok(i<=2*n);
     const race=new TimedHeat(series,course,profile,banks,cleanRun);
     for(const grid of race.grids){
      const ids=grid.map(s=>s.index);
      assert.equal(new Set(ids).size,race.qual?1:n);
      assert.ok(ids.every(k=>k>=0&&k<n));
     }
     for(const s of race.sessions)if(s){
      s.started=true;s.clock=4;s.laps.push({time:3+s.pilotId*.01,offs:0});
      s.s=s.track.length*(.85-.03*s.pilotId);
     }
     race.complete();
     const free=freeLanes(series);
     if(free.length)assert.ok(pickLane(series,free.at(-1)));
     series=JSON.parse(JSON.stringify(series));
    }
    const order=sequence(n);
    for(const p of series.pilots){
     assert.equal(p.history[0].lane,n);
     const finalist=!semi||!russian||p.id<n;
     assert.equal(p.history.length,1+n*(Number(semi)+Number(finalist)));
     for(let j=1;j<p.history.length;j+=n){
      const step=p.history.slice(j,j+n).map(h=>h.lane);
      const start=order.indexOf(step[0]);
      assert.deepEqual(step,[...order,...order].slice(start,start+n));
     }
    }
    const rows=protocol(series).split('\r\n');
    assert.equal(rows.length,1+series.pilots.reduce((sum,p)=>sum+p.history.length,0));
    if(!russian&&semi)assert.deepEqual(series.groups[0],Array.from({length:n},(_,i)=>i));
   }
  }finally{forgetLayout(id)}
 }
});

test('Russian stint timer allows each whole minute from one to twenty and restores the default on invalid data',()=>{
 const heat=duration=>createSeries({course:'ufa',russian:true,duration,lane:1,count:8}).config.duration;
 for(let i=1;i<=20;i++)assert.equal(heat(60*i),60*i);
 for(const invalid of [-60,0,15,61,1260,NaN])assert.equal(heat(invalid),60);
});

import {stagesRU,placesRU,validField,splitRU} from './ru-race.js';
import {stopZone,checkMarshal} from './marshal.js';
import {loadCup,saveCup,raceLabel} from './tour-ui.js';
test('Every Russian bracket from two to forty entrants keeps the weakest partial group and a complete classification',()=>{
 for(let n=4;n<=8;n++){
  for(const count of [1,2.5,41,'8',null])assert.ok(!validField(n,true,count));
  for(let count=2;count<=40;count++)for(const cut of ['full','short','direct'])for(const model of ['es32','prod24']){
   const config={count,cut,laneCount:n,model};
   const pilots=Array.from({length:count},(_,id)=>({id}));
   const s={config,pilots,phase:'qual'};
   const stages=stagesRU(config);
   const qualified=pilots.map(p=>({id:p.id,times:[4+p.id*.01]}));
   splitRU(s,[qualified]);
   let survivors=count;
   if(model==='prod24')assert.deepEqual(stages,['final']);
   for(const stage of stages){
    assert.equal(s.phase,stage);
    assert.equal(s.groups.length,Math.ceil(survivors/n));
    assert.equal(s.groups.at(-1).length,survivors%n||n);
    assert.deepEqual(s.groups.flat(),Array.from({length:survivors},(_,i)=>i));
    if(stage==='final')break;
    const take=placesRU(s,stage);
    assert.ok(take<survivors);
    splitRU(s,s.groups.map(g=>g.map(id=>({id,laps:count-id,part:0}))));
    survivors=take;
    assert.deepEqual(s.eliminated,Array.from({length:count-take},(_,i)=>take+i));
   }
   assert.equal(survivors,model==='prod24'?count:Math.min(count,n));
  }
 }
});
test('In every class and format a quicker lap beats a longer qualifying distance, live and in the CSV',()=>{
 for(const {id:model} of classes)for(const russian of [true,false]){
  const cfg={course:'ufa',russian,model,count:8,byDistance:true,lane:3,level:1,qual:60,duration:60};
  const series=createSeries(cfg,cleanRun),course=circuit(),car=tunedProfile(model);
  assert.equal(series.config.byDistance,false);
  const banks=[freshLanes()];
  const next=()=>new TimedHeat(series,course,car,banks,cleanRun);
  const q=next();
  const add=(id,times,fraction)=>{
   const s=q.sessions[id];s.started=true;s.clock=60;s.laps=times.map(time=>({time}));s.s=fraction*s.track.length;
  };
  add(0,[5,6,6,6],.95);
  add(1,[3],.1);
  add(2,[4.0002,5.9,6],.99);
  add(3,[4.0004,5.7],.05);
  add(4,[],.999);
  const expected=[1,3,2,0];
  assert.deepEqual(q.rows().slice(0,4).map(r=>r.id),expected);
  q.complete();
  assert.deepEqual(q.rows().slice(0,4).map(r=>r.id),expected);
  if(russian&&model==='g7'){
   assert.equal(series.phase,'qual');
   const repeat=next();
   assert.deepEqual(repeat.rows().slice(0,4).map(r=>r.id),expected);
   repeat.player.laps=[{time:5.5},{time:5.6}];
   repeat.complete();
   assert.deepEqual(repeat.rows().slice(0,4).map(r=>r.id),expected);
  }
  assert.equal(series.phase,'final');
  assert.deepEqual(series.groups[0].slice(0,4),expected);
  const table=protocol(series);
  assert.doesNotMatch(table,/Сходы|Удары/);
  assert.deepEqual(table.split('\r\n').slice(1,5).map(s=>s.split(';')[3]),expected.map(id=>'"'+series.pilots[id].name+'"'));
  assert.ok(series.pilots.every(p=>!p.credit&&!p.score.laps&&!p.score.part));
  const final=next();
  assert.ok(final.player.s<0&&!final.player.started);
  final.sessions[1].laps=[{time:3}];final.player.laps=[{time:6},{time:7}];
  assert.equal(final.rows()[0].id,0);
 }
});
test('Saved Production finals keep credited distance without counting it a second time',()=>{
 const {series,next}=ruFixture('prod24');
 series.config.byDistance=true;
 for(const p of series.pilots)p.credit=0;
 series.pilots[0].credit=1750;
 const heat=next();
 heat.player.started=true;heat.player.s=heat.player.track.length*.25;
 heat.player.laps=[{time:5}];
 heat.complete();
 const r=heat.rows().find(r=>r.id===0);
 assert.equal(r.laps+r.part,3);
 assert.equal(next().rows().find(r=>r.id===0).laps,3);
});
test('Russian call order survives no result, a quarter-final exit and subsequent rounds as spectator',()=>{
 const cfg={course:'ufa',russian:true,model:'es32',count:33,lane:3,level:1};
 const series=createSeries(cfg,()=>0),course=circuit(),car=tunedProfile(cfg.model);
 const next=()=>new TimedHeat(series,course,car,series.groups.map(freshLanes),cleanRun);
 const q=next();
 assert.equal(q.rows().at(-1).id,0);
 // Best qualifier loses in the quarter-final. Last qualifier wins the prelim.
 q.sessions.forEach((s,i)=>s.laps=[{time:4+i/100}]);q.complete();
 for(const phase of ['prelim','quarter','semi','final']){
  assert.equal(series.phase,phase);
  for(let j=0;j<8;j++){
   const heat=next();
   assert.equal(heat.spectator,['semi','final'].includes(phase));
   for(const s of heat.sessions)if(s){
    const id=s.pilotId;
    s.started=true;s.s=(id===0&&phase==='prelim'?.98:id/40)*s.track.length;
   }
   heat.complete();
  }
  if(phase==='prelim')assert.deepEqual(series.eliminated,[1]);
 }
 const order=career.classification(series);
 assert.equal(order[0],32);assert.equal(order.indexOf(0)+1,32);assert.equal(order.at(-1),1);
 const csv=protocol(series).split('\r\n');
 assert.equal(csv.filter(row=>row.endsWith(';"32"')).length,1);
 assert.ok(csv.some(row=>row.startsWith('"Четвертьфинал А"')&&row.endsWith(';"32"')));
});
test('Large compressed cup preserves full precision, track lock and old uncompressed channels',()=>{
 const storage=layoutStorage(),{id}=saveTrack(template(0,4),storage);
 try{
  const s=createSeries({course:id,russian:true,model:'prod24',count:40,lane:1,level:1});
  splitRU(s,[s.pilots]);
  const roads=s.groups.map(freshLanes);
  const lane=roads.at(-1)[1];
  lane.lastPass[7]=Math.PI;lane.warmth[17]=.418;lane.film[8190]=.159;
  for(const p of s.pilots)p.history=[{times:Array.from({length:550},(_,i)=>Math.sin(i))}];
  assert.ok(saveCup(s,roads,storage));
  assert.ok(storage.getItem('club-cup-v1').length<500000);
  assert.throws(()=>removeTrack(id,storage),/кубка/);
  const saved=loadCup(storage);
  assert.deepEqual(saved.series,JSON.parse(JSON.stringify(s)));
  for(const key of ['film','warmth','lastPass'])assert.deepEqual(saved.banks.at(-1)[1][key],lane[key]);
  const legacy=roads[9].map(l=>[l.time,...[l.film,l.warmth,l.lastPass].map(a=>Buffer.from(a.buffer).toString('base64'))]);
  assert.equal(readSurface(legacy)[1].lastPass[7],Math.PI);
  const corrupt=saveSurface(roads[9]);corrupt[1][1]='!abc';
  assert.throws(()=>readSurface(corrupt));
 }finally{forgetLayout(id)}
});
test('The judge distinguishes upper deck, tunnel, timing gate and open road in each of the five halls',()=>{
 for(const {id} of venues.filter(v=>!v.plan)){
  const s=new Session(3,tunedProfile('prod24'),circuit(id)),zones=new Set();
  for(s.s=0;s.s<s.track.length;s.s+=.075)zones.add(stopZone(s));
  assert.deepEqual(zones,new Set(['','Датчики','На мосту','Под мостом','У пилотов']),id);
  s.s=s.track.length-.03;assert.equal(stopZone(s),'Датчики');
 }
});
test('Marshal freezes time, temperature, road and work, reseats only affected guides and leaves axles and tyres alone',()=>{
 const {series,next}=ruFixture('prod24');
 series.config.marshal=true;
 const h=next(),[me,inPit,fine]=h.cars;
 h.tick=0;
 me.started=true;me.s=.02;me.deslot();me.damage={brush:.22,axle:.15,body:.1};
 me.tyres.advance(912);fine.damage.body=.13;
 assert.ok(requestPit(h,inPit));
 for(let j=0;j<40&&!h.stoppage;j++)h.step(1,.55);
 assert.match(raceLabel(h),/СТОП · Датчики/);
 assert.equal(h.stops[0].length,1);assert.equal(h.stops[1].length,0);
 assert.ok(h.cars.every(s=>!s.v));assert.ok(!canPit(h,fine));
 const before=()=>h.sessions.map(s=>[s.s,s.clock,s.motorTemp,s.laps.length,s.contact.lane.time,s.tyres.seconds,s.servicing,s.pitTime]);
 const state=before(),tick=h.tick;
 for(let j=0;j<3/dt;j++)h.step(1,.55);
 assert.equal(h.stoppage,null);assert.equal(h.tick,tick);assert.deepEqual(before(),state);
 assert.equal(me.out,0);assert.equal(me.loose,null);assert.equal(me.s,.02);
 assert.deepEqual(me.damage,{brush:0,body:0,axle:.15});assert.equal(fine.damage.body,.13);
 assert.equal(me.offs,1);assert.equal(me.tyres.seconds,912);
 h.step(1,.55);assert.ok(me.v>0);assert.ok(!fine.v);
 assert.equal(h.tick,tick+1);assert.equal(inPit.servicing,'repair');
 h.complete();assert.match(protocol(series),/Датчики/);
});
test('Only a pile-up stops an otherwise open bend, with identical consequences in unseen groups',()=>{
 for(const enabled of [false,true]){
  const {series,next}=ruFixture('prod32');series.config.marshal=enabled;
  const h=next();h.tick=0;
  h.player.s=.45;h.player.deslot();
  for(let i=0;i<42;i++)h.step(0,.55);
  assert.ok(!h.stoppage&&h.player.out);
  if(!enabled){
   h.cars[1].s=0;h.cars[1].deslot();
   for(let j=0;j<40;j++)h.step(0,.55);
   assert.ok(!h.stoppage);continue;
  }
  for(const [i,grid] of h.grids.entries()){
   const [a,b]=obstacle(circuit(),tunedProfile('prod32'),12);
   h.contacts[i].resolve([a,b]);
   assert.ok(a.out&&b.out);
   grid[0]=a;grid[1]=b;
   a.s=b.s=.42;a.out=b.out=1.36;grid[2].v=8;
  }
  checkMarshal(h);
  assert.equal(h.stoppage.reason,'Завал');assert.equal(h.stoppage.lanes.length,2);
  assert.deepEqual(h.stops[0],h.stops[1]);assert.ok(!h.grids[1][0].out);
  for(const grid of h.grids)assert.equal(grid[2].v,0);
 }
});

import {productionCuts,productionMounts} from './production.js';
import {withBareFrame} from './inspection.js';

test('Production-24 Parma 595 adds a sixth frame and the mass and moments of the two flat steel blanks',()=>{
 function blank(frame){
  const out={grams:0,moment:0,vertical:0};
  for(const {outline,holes,depth,y} of productionCuts('prod24',frame)){
   for(const path of [outline,...holes]){
    let area=0,moment=0;
    for(const [i,[x,z]] of path.entries()){
     const [u,v]=path[(i+1)%path.length],q=(x*v-z*u)/2;
     area+=q;moment+=q*(x+u)/3;
    }
    const g=(path===outline?1:-1)*Math.abs(area)*(depth+.15)*.00785;
    out.grams+=g;out.moment+=g*moment/area;out.vertical+=g*(y+depth/2);
   }
  }
  return out;
 }
 const id='prod24',frame='flexi2';
 assert.deepEqual(frameList(id).map(f=>f[0]),['c26','c95','c25','champion','c26t',frame]);
 const a=blank(frame),b=blank('champion');
 for(const k of Object.keys(a))assert.ok(Math.abs(a[k]-b[k]-flexiDelta[k])<.000001,k);
 const first=tunedProfile(id),p=tunedProfile(id,null,{frame}),ref=tunedProfile(id,null,{frame:'champion'});
 assert.equal(first.setup.frame,'c26');
 assert.ok(!p.kit.jBars&&!p.kit.bar&&!p.kit.brushless&&p.kit.issues.length===0);
 assert.ok(p.power<ref.power&&p.pitchHeight<ref.pitchHeight);
 assert.deepEqual(tunedProfile(id,null,{frame,frontBar:.8,rearBar:1.3,torsion:1.4}),p);
 const near=(x,y)=>assert.ok(Math.abs(x-y)<.00001);
 near(p.weight-ref.weight,a.grams-b.grams);
 near((p.balance.guide-ref.balance.guide)*115,(a.grams-b.grams)*51+a.moment-b.moment);
 near(p.pitchHeight*p.weight-ref.pitchHeight*ref.weight,a.vertical-b.vertical);
});

test('Production stampings leave each catalogue window open after triangulation',()=>{
 const area=path=>Math.abs(path.reduce((sum,[x,z],i)=>{
  const [a,b]=path[(i+1)%path.length];
  return sum+x*b-a*z;
 },0))/2;
 for(const id of ['prod24','prod32'])for(const [frame] of frameList(id)){
  const plans=productionCuts(id,frame);
  for(const {outline,holes,depth} of plans){
   const part=stamping(outline,holes,depth,0);
   const p=part.attributes.position;
   const projected=area(outline)-holes.reduce((s,h)=>s+area(h),0);
   let triangles=0;
   for(let i=0;i<p.count;i+=3){
    const tri=[i,i+1,i+2];
    if(tri.every(j=>p.getY(j)>depth-.0001))triangles+=area(tri.map(j=>[p.getX(j),p.getZ(j)]));
   }
   assert.ok(projected>0&&Math.abs(projected-triangles)<.001,frame+' '+outline[0]);
   part.dispose();
  }
 }
});

test('All stripped frames are visible on the mat and restore the entire worn assembly after rendering',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const profile=tunedProfile(id,null,{frame});
   const car=buildModel(id,'mint',true,null,false,profile.setup);
   car.showChassis(true);car.setWear(.62);
   const pivot=car.getObjectByName('rear-ride-height'),rake=pivot.rotation.z;
   const snapshot=()=>{
    const parts=[];
    car.traverse(o=>parts.push([o.id,o.visible,o.geometry?.drawRange.start,o.geometry?.drawRange.count]));
    return parts;
   };
   const before=snapshot();
   let count=0;
   withBareFrame(car,()=>{
    assert.equal(pivot.rotation.z,0);
    car.traverseVisible(o=>{
     if(!o.isMesh)return;
     assert.equal(o.name,'hardware',frame);
     const {index,drawRange}=o.geometry;
     assert.ok(drawRange.count>0&&drawRange.count<=index.count);
     assert.equal(drawRange.count%3,0);
     // The front axle spacers belong to the wheel assembly, not to the frame.
     if(id==='f132'){
      const p=o.geometry.attributes.position;
      for(let i=0;i<drawRange.count;i++){
       const v=index.getX(i);
       if(p.getX(v)>40)assert.ok(Math.abs(p.getZ(v))<18,frame+' loose front spacer');
      }
     }
     count+=drawRange.count;
    });
   });
   assert.ok(count>9000,frame+' visible metal');
   assert.equal(pivot.rotation.z,rake);assert.deepEqual(snapshot(),before);
   assert.throws(()=>withBareFrame(car,()=>{throw new Error('redraw')}),/redraw/);
   assert.equal(pivot.rotation.z,rake);assert.deepEqual(snapshot(),before);
  }
 }finally{delete globalThis.document}
});

test('Production frame-only view exposes the guide and axle bores, plate openings and matching body tubes',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['prod24','prod32'])for(const [frame] of frameList(id)){
   const profile=tunedProfile(id,null,{frame});
   const car=buildModel(id,'mint',true,null,false,profile.setup);
   const get=k=>car.getObjectByName(k),group=get('chassis');
   const {xs,y}=productionMounts(id,frame);
   car.showChassis(true);car.setWear(.53);
   withBareFrame(car,()=>{
    car.updateMatrixWorld(true);
    const metal=group.children.filter(o=>o.visible);
    const ray=(x,y,z,dx,dy,dz,d=25)=>new Raycaster(group.localToWorld(new Vector3(x,y,z)),
     new Vector3(dx,dy,-dz),0,d*car.scale.z);
    const above=(x,z)=>ray(x,20,z,0,-1,0).intersectObjects(metal).length>0;
    assert.ok(!above(64,0)&&above(64,3.8),frame+' guide eye');
    assert.ok(!above(-39,0),frame+' motor window');
    if(['c26','c26t','c95'].includes(frame)){
     assert.equal(above(-39,6),frame==='c95',frame+' rear rib');
     assert.ok(!above(-39,10)&&!above(31,27));
    }
    if(frame==='c1'||frame==='c5')assert.equal(above(40,0),frame==='c5',frame+' front link');
    if(frame==='flexi2'){
     assert.ok(!above(39,0)&&!above(19,0)&&above(32,0)&&!above(-5,0));
     const axle=get('rear-axle').position;
     const through=(x,y,z,s=1)=>!ray(x,y,z,0,0,s,2.1).intersectObjects(metal).length;
     for(const s of [-1,1]){
      assert.ok(!above(-52.9,4*s)&&above(-52.9,0));
      for(const x of [50.6,47.42,44.24])assert.ok(through(x,6.35,20.8*s,s)&&!through(x,7.99,20.8*s,s));
     }
     let pairs=0;
     for(const module of gearChoices(id,{frame}).module[1]){
      for(const cut of gearChoices(id,{frame,module}).cut?.[1]??[0]){
       const opts=gearChoices(id,{frame,module,cut});
       for(const pinion of opts.pinion[1])for(const spur of opts.spur[1]){
        const s={frame,module,cut,pinion,spur,drive:'dc'},pair=gearDimensions(id,s);
        const angle=shaftAngle(id,s,pair);
        // Trace the true inclined motor shaft through the drive-side upright.
        const x=axle.x+pair.center+(sideGear.plane-14)*Math.tan(angle);
        const point=group.localToWorld(new Vector3(x,axle.y,14));
        const hits=new Raycaster(point,new Vector3(-Math.sin(angle),0,-Math.cos(angle)),0,2.5*car.scale.z);
        assert.equal(hits.intersectObjects(metal).length,0,[module,cut,pinion,spur].join(' '));
        pairs++;
       }
      }
     }
     assert.ok(pairs>=99);
     assert.ok(!through(axle.x+10,axle.y+3.46,14));
     for(const s of [-1,1]){
      assert.ok(!above(-20,31*s)&&above(-20,25*s));
      assert.ok(!above(19,6.45*s)&&above(19,9.4*s)&&!above(19,12.35*s));
      assert.ok(!above(15,24*s)&&above(15,33*s));
      const layers=ray(.5,10,9.4*s,0,-1,0).intersectObjects(metal);
      const heights=layers.map(h=>group.worldToLocal(h.point.clone()).y);
      assert.ok(heights.some(y=>y>4.1)&&heights.some(y=>y>3&&y<3.2),'separate tine and strap');
     }
    }
    if(frame==='champion')assert.ok(!above(-30.3,30.4)&&!above(-19.8,30.4));
    for(const s of [-1,1]){
     const axle=get('rear-axle').position;
     const across=(x,h,z,len)=>ray(x,h,z*s,0,0,s,len).intersectObjects(metal).length>0;
     assert.ok(!across(axle.x,axle.y,12,6)&&across(axle.x,axle.y+2.35,12,6),frame+' bush');
     for(const x of xs){
      assert.ok(ray(x+.11,y+.08,28*s,0,0,s,14).intersectObject(get('sill-pins')).length,frame+' pin '+x);
      assert.ok(!across(x,y,33.2,6.8)&&across(x,y+.67,33.2,6.8),frame+' tube '+x);
     }
    }
    const wheel=get('driven-gear');
    const gearEdge=-new Box3().setFromObject(wheel,true).max.z/car.scale.z;
    let lowest=Infinity;
    for(const {geometry:g} of metal)for(let i=0;i<g.drawRange.count;i++){
     const v=g.index.getX(i),p=g.attributes.position;
     lowest=Math.min(lowest,p.getY(v)*1000*car.scale.y);
     if(p.getX(v)<-39)assert.ok(Math.abs(p.getZ(v))<gearEdge,frame+' spur and tyre clearance');
    }
    assert.ok(Math.abs(lowest-.8)<.001,frame+' ground clearance '+lowest);
   });
  }
 }finally{delete globalThis.document}
});

import {spectrum} from './motor.js';
import {motorDisplay,motorLabel} from './motor-view.js';
import {wireDiameter} from './winding.js';

test('Brushed commutation and a six-pole bell sound distinct even at an identical pitch for the player and rivals',()=>{
 const course=circuit(),p=new Session(3,tunedProfile('es32'),course);
 for(const id of ['es24','es32','prod24','prod32','f132']){
  const samples=['dc','bldc'].map(drive=>{
   const profile=tunedProfile(id,null,{drive,unit:'d6'});
   const r=new Session(2,profile,course);
   r.v=r.wheelSpeed=7;r.throttle=.84;
   const a=soundState(id,7,.84,0,r.track.pose(r.s),3,course.station,course.stationX,7,profile.setup,course.mid);
   const rival=rivalSound(r,p);
   assert.equal(a.brushless,drive==='bldc');
   assert.equal(a.brushless,rival.brushless);
   assert.ok(a.texture>0);
   const s=spectrum(a);
   assert.deepEqual(spectrum(rival),s);
   assert.ok(s.pulse>spectrum({...a,load:.22}).pulse);
   for(const rate of [22050,44100,48000]){
    const redline=spectrum({...a,base:4100},rate);
    assert.equal(redline.pulse+redline.mesh+redline.harmonic+redline.ring,0);
   }
   return [a,s];
  });
  const [[dc,d],[bl,b]]=samples;
  assert.equal(dc.base,bl.base);
  if(!['prod32','junior32','junior24'].includes(id))assert.equal(dc.events,bl.events);
  assert.ok(b.rasp>0&&d.rasp===0&&b.ring===0&&d.ring>0);
  assert.equal(d.resonance,650+1.25*dc.base);
  assert.equal(b.resonance,1780+1.6*bl.base);
  assert.equal(d.mesh,b.mesh);
 }
});

test('Catalogue winding, shaft and timing follow each armature through custom grids and motor-matched AI',()=>{
 const id='es32',opts={...twoPilots,model:id};
 const large=tunedProfile(id,null,{rotor:'h300',motor:'t26g26',shaft:1.25,timing:28});
 assert.deepEqual([large.kit.coil.turns,large.kit.coil.gauge,large.kit.shaft],[26,26,1.25]);
 const short=tunedProfile(id,null,{...large.setup,rotor:'h240'});
 assert.equal(short.setup.motor,'stock');assert.equal(short.kit.shaft,1.5);
 assert.equal(short.kit.coil.turns,22);
 const ai=opponent(large,1,'motor');
 assert.deepEqual(ai.kit.coil,large.kit.coil);assert.equal(ai.setup.shaft,1.25);
 const message=packCar(large,'mint');
 assert.deepEqual(readCar(opts,message).profile,large);
 const idx=Object.keys(catalogue(id,large.setup)).indexOf('shaft');
 message[3+idx]=3;
 assert.throws(()=>readCar(opts,message));
 for(const key of ['torque','rpm']){
  const legacy=tunedProfile('f132',null,{motor:key});
  assert.equal(legacy.setup.motor,key);assert.equal(legacy.kit.coil,null);
 }
 for(const p of [tunedProfile('f132',null,{frame:'mack'}),tunedProfile('es24',null,{drive:'bldc'}),tunedProfile('prod24')]){
  assert.equal(p.kit.coil,null);assert.ok(!('shaft' in p.setup));
 }
});

test('Koford grind choices match pole stock, identification and the SC54 extension, leaving old winds in place',()=>{
 const opts=id=>({model:id,format:'ru',limit:'dc'});
 for(const [id,rotor,diameter,code] of [
  ['f132','h470',470,9],['f132','s455',455,10],['f132','s456',456,11],['f132','s465',465,12],
  ['es24','s456',456,2]
 ]){
  const options=catalogue(id,{rotor});
  const fields=id==='es24'?[2,4]:[2];
  assert.deepEqual(options.segments?.[1]??[2],fields);
  for(const segments of fields)for(const timing of options.timing[1]){
   const p=tunedProfile(id,null,{rotor,segments,timing});
   const packet=packCar(p,'mint');
   assert.equal(packet[5],code);
   assert.deepEqual(readCar(opts(id),packet).profile,p);
   assert.ok(p.setupKey.includes(rotor));
   const other=opponent(p,3,'motor',true);
   assert.deepEqual(other.kit.armature,p.kit.armature);
   assert.deepEqual(other.kit.field,p.kit.field);
   const mm=(diameter*.0254).toFixed(2).replace('.',',');
   for(const line of [roomDetails(p),motorLabel(p),equipmentLine(p)])assert.ok(line.includes(mm),line);
   if(rotor==='s456'){
    const f=p.kit.field;
    assert.equal(f.code,id==='f132'?'M277ES-250':segments===4?'M277EQ-300':'M277ES-300');
    assert.equal(f.can,id==='f132'?'M652':'M728');
    assert.equal(f.shares.length,segments/2);
   }else assert.equal(p.kit.field,null);
  }
  assert.ok(!tunedProfile(id,null,{rotor,drive:'bldc'}).kit.armature);
 }
 const small=tunedProfile('f132',null,{rotor:'s455'}),large=tunedProfile('f132',null,{rotor:'s465'});
 assert.ok(large.kit.inertiaRatio>small.kit.inertiaRatio&&large.kit.noLoad<small.kit.noLoad);
 assert.ok(large.weight>small.weight);
 const a=small.kit.coil,b=large.kit.coil;
 assert.ok(Math.abs((a.resistance/b.resistance)-(a.ohms20/b.ohms20))<1e-10);
 const trial=motorTrials(small,true).find(t=>t.code==='rotor=s465');
 assert.ok(trial.name.includes('11,81')&&trial.original.includes('11,56'));
 const list=catalogue('es32',{rotor:'h300'}).motor[1];
 assert.deepEqual(list,['stock','t23g25','t26g26','torque','rpm','t18g24','t19g24_5']);
 for(const motor of list){
  const p=tunedProfile('es32',null,{rotor:'h300',motor});
  assert.equal(p.setup.motor,motor);
  assert.deepEqual(readCar(opts('es32'),packCar(p,'mint')).profile,p);
  if(['t18g24','t19g24_5'].includes(motor)){
   assert.equal(p.kit.coil.turns,motor==='t18g24'?18:19);
   assert.equal(p.kit.coil.gauge,motor==='t18g24'?24:24.5);
   assert.equal(tunedProfile('es32',null,{rotor:'h240',motor}).setup.motor,'stock');
  }
 }
 assert.deepEqual(catalogue('f132',{rotor:'h240'}).timing[1],[28,24,26,20,22,21,23,25,27]);
});

test('Bare copper area, pole resistance, inertia, braking and heating change together',()=>{
 assert.ok(Math.abs(wireDiameter(25)-.45466)<.0001);
 const id='es32',course=circuit();
 const [ref,quick,thin]=['stock','t20g25','t45g29'].map(motor=>tunedProfile(id,null,{motor}));
 assert.equal(ref.kit.coil.massRatio,1);assert.equal(ref.kit.coil.circuit,1);
 assert.ok(Math.abs(quick.kit.coil.ohms20/ref.kit.coil.ohms20-20/22)<1e-8);
 assert.ok(thin.kit.coil.ohms20>ref.kit.coil.ohms20&&quick.kit.inertiaRatio<ref.kit.inertiaRatio);
 const [a,b,c]=[ref,quick,thin].map(profile=>bench(profile,course,true));
 assert.ok(b.peak>a.peak&&c.peak<a.peak&&b.temperature>a.temperature&&b.braking>a.braking);
 assert.ok(b.sprint<c.sprint&&a.temperature>c.temperature);
 assert.ok(tunedProfile(id,null,{shaft:2}).weight>ref.weight);
});

test('Armature copper stays under the shoes and the bound leads rotate on stationary supports',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,setup] of [['es24',{rotor:'s300',motor:'t23g25'}],['es32',{rotor:'z25'}],
    ['f132',{rotor:'s235',motor:'t50g30'}],['g7',{}],['prod24',{arm12:'ps'}]]){
   const profile=tunedProfile(id,null,setup);
   const car=buildModel(id,'mint',false,'black',false,profile.setup);
   car.setWheelTravel(.074);
   const original=car.getObjectByName('armature'),phase=original.rotation.z;
   const d=motorDisplay(car,profile,false,'rotorSide'),get=name=>d.group.getObjectByName(name);
   const a=get('armature'),zero=a.rotation.z;
   d.group.updateMatrixWorld(true);
   const v=get('v-block'),block=v.matrixWorld.clone();
   const spec=profile.kit.armature??profile.kit.can;
   const mm=car.getObjectByName('motor-assembly').userData.mm;
   assert.equal(get('winding').userData.turns,profile.kit.coil?.turns??spec.turns);
   assert.ok(get('segments').visible===false&&original.getObjectByName('segments').visible);
   const binding=get('binding').geometry;
   binding.computeBoundingBox();
   for(const name of ['winding','connections','binding','terminals','commutator','comm-core']){
    const piece=get(name),g=piece.geometry,points=g.attributes.position;
    assert.equal(piece.parent,a);
    for(let i=0;i<points.count;i++){
     const radius=Math.hypot(points.getX(i),points.getY(i))*mm;
     assert.ok(radius<spec.diameter/2-.02,id+' '+name);
    }
    if(name==='winding'){
     g.computeBoundingBox();
     assert.ok(g.boundingBox.min.z>binding.boundingBox.max.z);
    }
   }
   for(const degrees of [73,360,0]){
    d.turn(degrees);d.group.updateMatrixWorld(true);
    assert.ok(Math.abs(a.rotation.z-zero-degrees*Math.PI/180)<1e-10);
    assert.equal(get('motor-spindle').rotation.z,degrees*Math.PI/180);
    assert.ok(v.matrixWorld.equals(block));
    assert.equal(original.rotation.z,phase);
   }
   d.dispose();
   const dial=motorDisplay(car,profile,false,'rotorEnd');
   const arm=dial.group.getObjectByName('armature'),datum=arm.rotation.z;
   dial.turn(45);
   assert.equal(arm.rotation.z,datum);
   dial.dispose();
  }
 }finally{delete globalThis.document}
});

test('Brush track follows collector service on the car and inspection copy without dirtying another motor',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const p=tunedProfile('es32'),state={damage:intact(),mechanics:newMechanics()};
  const make=()=>buildModel(p.id,'mint',false,'black',false,p.setup);
  const car=make(),other=make(),d=motorDisplay(car,p,false,'rotorSide');
  const track=model=>model.getObjectByName('commutator').material.collectorWear.value;
  state.mechanics.collector=.82;
  car.setDamage(state.damage,state.mechanics);
  assert.equal(track(car),.82);assert.equal(track(d.group),.82);
  assert.equal(track(other),0);
  assert.ok(overhaul(state.mechanics,p,'brushes'));
  car.setDamage(displayCondition(state,true));
  assert.equal(track(d.group),.82);
  assert.ok(overhaul(state.mechanics,p,'collector'));
  car.setDamage(displayCondition(state));
  assert.equal(track(d.group),0);
  d.dispose();
 }finally{delete globalThis.document}
});

test('Inspecting an armature shows actual winding count and shaft size without mutating a car or its BLDC bell',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,config] of [['es24',{shaft:2,motor:'t18g24'}],['es32',{motor:'t45g29'}],
   ['f132',{rotor:'s235',motor:'t50g30',shaft:1.25}],['prod24',{drive:'bldc'}],
   ['prod32',{}],['f132',{frame:'mack'}]]){
   const p=tunedProfile(id,null,config),car=buildModel(id,undefined,false,null,false,p.setup);
   const original=car.getObjectByName('armature');
   const parent=original.parent,spin=original.rotation.z;
   const display=motorDisplay(car,p),get=name=>display.group.getObjectByName(name);
   assert.ok(display.length>.017&&display.floor<0);
   assert.ok(get('pinion'));assert.notEqual(original,get('armature'));
   if(p.kit.coil){
    const w=get('winding');
    assert.equal(w.userData.turns,p.kit.coil.turns);
    assert.notEqual(w.geometry,car.getObjectByName('winding').geometry);
    assert.match(motorLabel(p),/вит/);
    const shaft=new Box3().setFromObject(get('motor-spindle'),true);
    assert.ok(Math.abs((shaft.max.y-shaft.min.y)*1000-p.setup.shaft)<.001);
    assert.ok(get('connections')&&get('terminals'));
   }
   if(p.kit.brushless){
    assert.ok(get('stator-windings')&&get('rotor-bell'));
    assert.ok(get('armature').position.z<0);
   }
   display.dispose();
   assert.equal(original.parent,parent);assert.equal(original.rotation.z,spin);
   assert.equal(original.position.z,0);
  }
 }finally{delete globalThis.document}
});

test('One-piece JK pan bridges and return hooks clear the centre rails on both sides. C1 stays split',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const frame of ['c26','c26t','c95','c25','c5','c1']){
   const id=frame.length===2?'prod32':'prod24',aeolos=['c26','c26t','c95'].includes(frame);
   const plans=productionCuts(id,frame);
   assert.equal(plans.filter(p=>p.bend).length,frame==='c1'?2:1);
   const p=tunedProfile(id,null,{frame}),car=buildModel(id,undefined,false,null,false,p.setup);
   const chassis=car.getObjectByName('chassis');
   car.updateMatrixWorld(true);
   const meshes=chassis.children.filter(c=>c.name==='hardware');
   const heights=(x,z)=>new Raycaster(chassis.localToWorld(new Vector3(x,15,z)),new Vector3(0,-1,0))
    .intersectObjects(meshes).map(hit=>chassis.worldToLocal(hit.point).y);
   const x=aeolos?7:39.7;
   const center=heights(x,0);
   if(frame==='c1')assert.equal(center.length,0);
   else assert.ok(center.length&&center[0]>2.5);
   for(const side of [-1,1]){
    for(const pos of aeolos?[[x,5]]:frame==='c1'?[[33.9,9]]:[[33.9,9],[x,9]]){
     const y=heights(pos[0],pos[1]*side);
     assert.ok(y.length>=2&&y[0]-y.at(-1)>1.1,frame+' '+y);
    }
    const opening=new Raycaster(chassis.localToWorld(new Vector3(aeolos?42.25:44,3.2,side*1.1)),new Vector3(-1,0,0),0,2.1*car.scale.x);
    assert.equal(opening.intersectObjects(meshes).length,0,frame);
   }
  }
 }finally{delete globalThis.document}
});

import {gearChoices,gearDimensions} from './gearing.js';
import {pairDisplay} from './inspection.js';

test('Gear module and cut form one matched pair and follow drivers into the grid and the Russian inspection',()=>{
 const room={...twoPilots,model:'prod24'};
 for(const module of [.3,.35,.4])for(const cut of [0,2,6,15,16]){
  const opts=gearChoices(room.model,{module,cut});
  if(!(opts.cut?.[1]??[0]).includes(cut))continue;
  for(const spur of opts.spur[1]){
   const p=tunedProfile(room.model,null,{module,cut,spur});
   assert.equal(p.setup.module,module);assert.equal(p.setup.spur,spur);
   assert.equal(p.setup.cut??0,cut);
   assert.deepEqual(readCar(room,packCar(p,'mint')).profile,p);
  }
 }
 const straight=tunedProfile('prod24',null,{module:.35,spur:42,pinion:9});
 const tilted=tunedProfile('prod24',null,{module:.35,cut:16,spur:42,pinion:9});
 assert.equal(tilted.ratio,straight.ratio);
 assert.notEqual(tilted.setupKey,straight.setupKey);
 const mixed=tunedProfile('prod32',null,{module:.35,cut:16,spur:42,pinion:9});
 const code=packCar(mixed,'mint');
 assert.ok(mixed.kit.issues.some(v=>v.includes('4.3.9')));
 assert.throws(()=>readCar({...room,model:'prod32',format:'ru'},code));
 assert.equal(readCar({...room,model:'prod32'},code).profile.setup.cut,16);
 assert.equal(gearDimensions('f132',{}),null);
 assert.ok(!gearChoices('es32',{module:.35}).cut);
 assert.ok(!gearChoices('prod24',{module:.3}).cut);
 assert.deepEqual(gearChoices('es24',{module:.3,shaft:2}).pinion[1],[8]);
 assert.equal(tunedProfile('prod24').setupKey,'');
 assert.equal(tunedProfile('prod32').setup.module,.4);
});

test('The 72 pitch cone tapers toward the hub. Its wide side sets tyre clearance and the motor follows the mesh',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const motors=[];
  for(const cut of [0,6,15,16]){
   const p=tunedProfile('prod24',null,{module:.35,cut,pinion:9,spur:42});
   const spec=gearDimensions(p.id,p.setup),tyres=new TyreSet(p.id,p.setup);
   const car=buildModel(p.id,undefined,false,null,false,p.setup);
   const pair=pairDisplay(car),get=name=>pair.group.getObjectByName(name);
   const origin=name=>get(name).getWorldPosition(new Vector3());
   assert.ok(Math.abs(1000*origin('driven-gear').distanceTo(origin('drive-pinion'))-spec.center)<1e-5);
   motors.push(car.getObjectByName('motor-assembly').getWorldPosition(new Vector3()).x);
   const pos=get('teeth').geometry.attributes.position;
   const radii=[0,0];
   for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i);
    if(Math.abs(z)<spec.width/2-.05)continue;
    const k=Number(z>0);
    radii[k]=Math.max(radii[k],Math.hypot(pos.getX(i),pos.getY(i)));
   }
   assert.ok(Math.abs(radii[0]-spec.radius)<.04);
   assert.ok(Math.abs(radii[0]-radii[1]-spec.width*Math.tan(cut*Math.PI/180))<.035);
   assert.ok(Math.abs(tyres.gearGap-(p.wheels.radius-spec.radius))<1e-6);
   if(cut===16)assert.equal(tyres.gearRadius,7.75);
   pair.dispose();
  }
  assert.equal(new Set(motors).size,4);
 }finally{delete globalThis.document}
});

import {frameOptions} from './workshop.js';
import {targets as benchTargets} from './bench-targets.js';
import {tray,spareClass} from './drawer.js';

test('Rail paint stays distinct from the collision boundary in every hall and on custom tracks',()=>{
 const expected={ufa:0x171b22,orsk:0x115fc4,anaconda:0x243b62,kuznetsk:0x64b22d,umelets:0xb8a684};
 function check(c,color){
  assert.equal(c.railColor,color);
  assert.ok(c.rail>0&&c.rail<1);
  const root=new Group();hall(root,()=>{},c);
  const rails=root.children.filter(n=>n.material?.color.getHex()===color);
  assert.ok(rails.length>=4,c.id);
  if(c.id==='orsk'){
   const positions=rails.find(n=>!n.geometry.index).geometry.getAttribute('position');
   for(const x of [-5.55,3.94]){
    let count=0;
    for(let i=0;i<positions.count;i++){
     if(Math.abs(positions.getX(i)-x)<.17&&Math.abs(positions.getZ(i)-c.station-.11)<.17&&
       Math.abs(positions.getY(i)+.275)<.025)count++;
    }
    assert.ok(count>=40,'blue stool at '+x);
   }
  }
 }
 for(const [id,color] of Object.entries(expected))check(circuit(id),color);
 const v=saveTrack(template(1),layoutStorage());
 try{check(circuit(v.id),0x163746)}finally{forgetLayout(v.id)}
});
test('Drawer previews preserve each compatible setup without touching the model on the bench',()=>{
 let total=0;
 for(const id of slots){
  const original=tunedProfile(id,'colour',{module:.35,clearance:.6,ballast:2});
  const before=JSON.stringify(original);
  const candidates=frameOptions(original);
  assert.equal(JSON.stringify(original),before);
  assert.deepEqual(candidates.map(p=>p.setup.frame),frameList(id).map(f=>f[0]));
  for(const p of candidates){
   assert.equal(p.setup.drive,frameDrive(id,p.setup.frame)??original.setup.drive);
   assert.equal(p.setup.ballast,2);assert.equal(p.setup.clearance,.6);
   assert.equal(p.tyres,original.tyres);
   total++;
  }
 }
 assert.deepEqual(frameList('junior24').map(f=>f[0]),['one','split','kolhoza']);
 assert.deepEqual(frameList('g7').map(f=>f[0]),['wide','narrow','m531r']);
 assert.equal(total,28);
});
test('Opening bench drawers preserves pointer bounds and moving individual parts resets cleanly',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const data of presets){
   const o=checkDesk(data),main=new Group(),spare=new Group();
   const root={bench:workbench(o,'Пилот',2,'blue',true),main,spare};
   const actions=benchTargets(root,null,o);
   for(const key of ['case','motor','gear','tyres','body','repair','inspect'])assert.ok(actions.items.some(a=>a.action===key),o.box+' '+key);
   const drawer=actions.items.find(a=>a.action==='case');
   const ray=new Ray(drawer.pos.clone().add(new Vector3(0,0,500)),new Vector3(0,0,-1));
   assert.equal(actions.pick(ray)===drawer,true);
   actions.step(drawer,160);assert.ok(drawer.mesh.position.z>30);
   assert.equal(actions.pick(ray)===drawer,true);
   actions.reset();assert.equal(drawer.mesh.position.z,0);
   const bottle=actions.items.find(a=>a.action.startsWith('ink-'));
   if(o.box!==2){
    actions.step(bottle,200);assert.ok(bottle.mesh.position.y>0);
    actions.reset();assert.equal(bottle.mesh.position.y,0);
   }
  }
  const opts=frameOptions(tunedProfile('prod24'));
  const box=tray(opts,'frame-c26',()=>Object.assign(new Group(),{showChassis(){}}),true);
  assert.ok(new Box3().setFromObject(box).getSize(new Vector3()).x>=opts.length*88+12);
  const actions=benchTargets(null,box,null);
  for(const [i,p] of opts.entries()){
   const ray=new Ray(new Vector3((i-(opts.length-1)/2)*88,500,40),new Vector3(0,-1,0));
   assert.equal(actions.pick(ray).action,'frame-'+p.setup.frame);
  }
  const car=buildModel('es32');
  const coat=car.getObjectByName('sill-pins');
  assert.ok(coat);
  const y=coat.position.y;
  car.liftCover(12);assert.ok(coat.position.y>y);car.liftCover(0);assert.equal(coat.position.y,y);
 }finally{delete globalThis.document}
});

import {planPath} from './rail.js';
import {contactResistance} from './mechanics.js';
import {technicalChecks} from './technical.js';

test('Home rail uses each real circuit, including custom lane counts and reversed layouts',()=>{
 const paths=new Set();
 for(const v of venues.filter(v=>!v.plan)){
  const track=circuit(v.id),path=planPath(track);
  assert.match(path,/^M[\d. L]+Z$/);
  for(const [i,n] of path.slice(1,-1).split(/[L ]/).entries()){
   assert.ok(+n>=5&&+n<=(i%2?105:235),v.id);
  }
  paths.add(path);
 }
 assert.equal(paths.size,5);
 for(const n of [4,5,6,7,8]){
  const spec=template(2,n,120);
  for(const reverse of [true,false]){
   const track=circuit(saveTrack({...spec,reverse},layoutStorage()).id);
   try{
    assert.match(planPath(track),/^M[\d. L]+Z$/);
    for(let i=0;i<n;i++)assert.equal(laneIndex(laneNumber(i,track.id),track.id),i);
   }finally{forgetLayout(track.id)}
  }
 }
});

test('Hawk and Cheetah 11 options survive a room round trip, with the same Russian admission check',()=>{
 const id='prod32',opts={model:id,format:'ru',limit:'dc'};
 assert.equal(tunedProfile(id).setupKey,'');
 for(const frame of ['c1','c5','parma'])for(const arm of ['m3','ps','hk']){
  for(const torsion of [1.1,1.2,1.3,1.4])for(const endbell of ['m3e','ps4011'])for(const shunts of ['stock','braid']){
   const car=tunedProfile(id,'black',{frame,torsion,arm,endbell,shunts});
   assert.deepEqual(car.kit.issues,[]);
   assert.equal(car.kit.hawk.ps,arm!=='m3'&&endbell==='ps4011');
   assert.equal(car.kit.hawk.shunts,shunts==='braid');
   assert.equal(car.setup.torsion,frame==='parma'?undefined:torsion);
   const other=readCar(opts,packCar(car,'mint')).profile;
   assert.deepEqual(other.setup,car.setup);
   assert.equal(other.setupKey,car.setupKey);
  }
 }
 const a=tunedProfile(id,'black',{arm:'ps'}),b=tunedProfile(id,'black',{arm:'hk',endbell:'ps4011'});
 for(const key of ['power','emf','braking','grip'])assert.equal(a[key],b[key]);
 for(const frame of ['c1','c5','parma']){
  const car=tunedProfile(id,'black',{frame,drive:'bldc',arm:'ps',endbell:'ps4011',shunts:'braid',torsion:1.4});
  assert.equal(car.kit.hawk,null);
  assert.equal(car.setup.shunts,undefined);
  assert.equal(car.setup.endbell,undefined);
  assert.deepEqual(readCar({...opts,format:'club',limit:'any'},packCar(car,'mint')).profile.setup,car.setup);
  assert.throws(()=>readCar(opts,packCar(car,'mint')));
 }
 const base=tunedProfile(id);
 for(const patch of [{arm:'invalid'},{endbell:'ps4011'},{motor:'torque'},{torsion:1.5}]){
  const checks=technicalChecks(id,{...base.setup,...patch},base.kit,base.wheels,base.wind);
  assert.ok(checks.some(r=>r.issue));
 }
 for(let i=0;i<8;i++)assert.deepEqual(opponent(base,i,'mixed',true).kit.issues,[]);
});

test('The JK torsion bar changes the rate of transient load transfer only. Shunts bypass worn brush contacts only',()=>{
 const make=torsion=>tunedProfile('prod32','black',{torsion});
 const cars=[1.1,1.2,1.4].map(make);
 assert.equal(cars[1].kit.bar.response,1);
 for(const c of cars){
  assert.equal(c.grip,cars[1].grip);assert.equal(c.power,cars[1].power);
  assert.equal(c.kit.bar.stiffness,(c.setup.torsion/1.2)**4);
 }
 const runs=cars.map(c=>new Session(3,c));
 let s=0;while(s<runs[0].track.length&&Math.abs(runs[0].track.pose(s).k)<.5)s+=.05;
 assert.ok(s<runs[0].track.length);
 for(const r of runs){r.s=s;r.v=2.2;r.started=true;r.tick(0)}
 assert.ok(Math.abs(runs[0].slide)<Math.abs(runs[1].slide)&&Math.abs(runs[1].slide)<Math.abs(runs[2].slide));
 assert.equal(runs[0].v,runs[2].v);
 const m=newMechanics();m.collector=.6;
 assert.equal(contactResistance(m),contactResistance(m,true));
 m.carbon=.72;
 assert.ok(contactResistance(m)>contactResistance(m,true));
 const speed=(shunts,wear)=>{
  const game=new Session(3,tunedProfile('prod32','black',{shunts}));
  game.mechanics.carbon=wear;
  for(let i=0;i<35;i++)game.tick(.3);
  return game.v;
 };
 assert.ok(Math.abs(speed('stock',0)-speed('braid',0))<1e-8);
 assert.ok(speed('stock',.72)<speed('braid',.72));
});

test('M3S rotor turns independently of the visible Hawk cover, screws, brush springs and optional copper braid',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const swap of [false,true]){
   const p=tunedProfile('prod32','black',swap?{arm:'hk',endbell:'ps4011',shunts:'braid'}:{});
   const car=buildModel(p.id,'mint',false,'black',false,p.setup),shaft=car.getObjectByName('motor-assembly');
   const bell=shaft.getObjectByName('hawk-endbell');
   assert.deepEqual(bell.userData,p.kit.hawk);
   assert.equal(shaft.getObjectByName('armature').userData.rotor,p.kit.hawk.rotor);
   assert.equal(!!bell.getObjectByName('hawk-shunts'),swap);
   for(const name of ['brushes','bushing','hoods','springs','terminal','resin']){
    const mesh=bell.getObjectByName('hawk-'+name);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
   }
   const brush=bell.getObjectByName('hawk-brushes').geometry.attributes.position;
   const tip=Math.min(...Array.from({length:brush.count},(_,i)=>Math.hypot(brush.getX(i),brush.getY(i))));
   assert.ok(tip>=2.39&&tip<2.44);
   const stand=motorDisplay(car,p),copy=stand.group.getObjectByName('hawk-endbell');
   assert.ok(copy.position.z<bell.position.z-8);assert.notEqual(copy,bell);
   assert.ok(motorLabel(p).includes(p.kit.hawk.bell));
   assert.ok(stand.group.getObjectByName('winding').userData.illustrative);
   assert.ok(stand.group.getObjectByName('laminations').scale.x>1);
   assert.equal(shaft.getObjectByName('laminations').scale.x,1);
   if(!swap)assert.equal(stand.group.getObjectByName('binding').material,bell.getObjectByName('hawk-resin').material);
   car.setWheelTravel(.013);
   assert.equal(bell.rotation.z,0);assert.notEqual(shaft.getObjectByName('armature').rotation.z,0);
   stand.dispose();
  }
 }finally{delete globalThis.document}
});

test('The three Russian bottle labels and the inspection drawer survive bench batching and keep their separate actions',()=>{
 const printed=new Set();
 const ctx=new Proxy({fillText:t=>printed.add(t)},{get:(target,key)=>target[key]??(()=>ctx)});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const extras of [0,1,2]){
   printed.clear();
   const o={...checkDesk(presets[3]),extras};
   const table=workbench(o,'Пилот',2,'blue',true);
   const labels=table.children.map(m=>m.userData.tool).filter(t=>t?.label);
   const paints=pigments.map(([,name],i)=>[inkAction(i),name]);
   const supplies=extras?[]:[['service','Масло'],['wheels','Намазка'],['motor','Флюс']];
   assert.deepEqual(labels.map(t=>[t.action,t.label]),[...paints,...supplies]);
   for(const t of labels)assert.ok(printed.has(t.label.toUpperCase()));
   assert.ok(printed.has('ТЕХКОМ'));
  }
 }finally{delete globalThis.document}
});

import {fieldLabel} from './euro-field.js';
test('Koford short and long packs follow the selected blank, and 1° timing steps round trip through SC54',()=>{
 for(const [id,rotor,name,top] of [['es24','k300','M277E24-300',26],['es24','s300',null,28],
  ['es32','h240','M277E32-250',28],['es32','h300','M277E24-300',28]]){
  const opts=catalogue(id,{rotor});
  const all=opts.timing[1].slice().sort((x,y)=>x-y);
  assert.deepEqual(all,Array.from({length:top-19},(_,i)=>i+20));
  for(const timing of all)for(const segments of opts.segments[1]){
   const p=tunedProfile(id,null,{rotor,segments,timing});
   const f=p.kit.field;
   assert.equal(f.shares.length,segments/2);
   assert.ok(Math.abs(f.shares.reduce((a,b)=>a+b,0)-1)<1e-10);
   if(segments===24){
    assert.equal(f.code,name);
    assert.ok(fieldLabel(p).includes(name??'Клубная сборка'));
   }
   const other=readCar({model:id,format:'club',limit:'dc'},packCar(p,'mint')).profile;
   assert.equal(other.setup.timing,timing);
   assert.deepEqual(other.kit.field,f);
  }
  assert.equal(tunedProfile(id,null,{rotor,timing:top+1}).setup.timing,24);
  assert.equal(tunedProfile(id,null,{rotor,drive:'bldc',segments:24}).kit.field,null);
 }
 for(const id of ['f132','prod32','prod24'])assert.equal(tunedProfile(id).kit.field,null);
});

test('Two fixed poles retain their count, length and running clearance on the mat and the racing motor',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32'])for(const segments of catalogue(id).segments[1]){
   const p=tunedProfile(id,null,{segments,airGap:.15}),pack=p.kit.field;
   const car=buildModel(id,undefined,false,null,false,p.setup);
   const mm=car.scale.y*1000;
   const poles=car.getObjectByName('motor-assembly').children.filter(m=>m.name==='field-segments');
   assert.equal(poles.length,2);
   for(const pole of poles){
    assert.equal(pole.userData.count,segments/2);
    const at=pole.geometry.attributes.position;
    let r=Infinity,z=0;
    for(let i=0;i<at.count;i++){
     r=Math.min(r,Math.hypot(at.getX(i),at.getY(i))*mm);
     z=Math.max(z,Math.abs(at.getZ(i))*mm);
    }
    assert.ok(Math.abs(r-p.kit.armature.diameter/2-.15)<.01);
    assert.ok(Math.abs(2*z-(id==='es24'?7.62:6.35))<.001);
   }
   if(segments!==24)continue;
   const display=motorDisplay(car,p,true);
   const sides=display.group.children.filter(m=>m.name==='field-segments');
   assert.equal(sides.length,2);
   assert.ok(sides.every((m,i)=>m.geometry===poles[i].geometry&&m.position.x*m.userData.side>0));
   assert.ok(display.group.getObjectByName('field-strap'));
   display.dispose();
   assert.ok(poles.every(pole=>pole.position.x===0));
   if(id==='es24')assert.ok(pack.shares[0]>pack.shares.at(-1)&&pack.shares.at(-1)>pack.shares[1]);
  }
 }finally{delete globalThis.document}
});

test('The segmented field changes the torque constant, back EMF and heating, retaining the stock six-piece reference',()=>{
 const course=circuit('ufa');
 for(const id of ['es24','es32']){
  const [single,stock,fine]=[2,6,24].map(segments=>tunedProfile(id,null,{segments}));
  assert.equal(stock.kit.field.gain,1);assert.equal(stock.kit.field.loss,1);
  assert.ok(single.power<stock.power&&stock.power<fine.power);
  assert.ok(single.kit.noLoad>stock.kit.noLoad&&stock.kit.noLoad>fine.kit.noLoad);
  const a=bench(single,course,true),b=bench(fine,course,true);
  assert.ok(a.temperature>b.temperature&&a.braking>b.braking&&a.sprint>b.sprint);
 }
});

import {PracticeCase,changePracticeLane,finishPracticeDeslot} from './practice.js';

test('Taking a solo car to the desk during a deslot preserves the complete slide, lap penalty and repair state',()=>{
 let damaged=0;
 for(const {id} of venues.filter(v=>!v.plan)){
  const c=circuit(id);
  for(const entry of classes)for(let i=0;i<c.lanes;i++){
   const profile=tunedProfile(entry.id);
   const make=()=>{
    const s=new Session(i,profile,c);
    s.laps.push({time:6.4,offs:0});
    for(let n=0;n<5/dt&&!s.out;n++)practiceTick(s,1,.55,0,false);
    assert.ok(s.out>0&&s.started,id+' / '+entry.id+' / '+i);
    return s;
   };
   const normal=make();
   while(normal.out>0)practiceTick(normal,0,.55,0,false);
   if(normal.damage.body>0)damaged++;
   for(const ticks of [0,42,335]){
    const s=make();
    for(let n=0;n<ticks;n++)practiceTick(s,0,.55,0,false);
    assert.ok(s.out>0);
    const at=s.s;
    finishPracticeDeslot(s);
    assert.equal(s.out,0);assert.equal(s.loose,null);
    assert.equal(s.s,at);assert.equal(s.v,0);assert.equal(s.wheelSpeed,0);
    assert.equal(s.laps.length,1);assert.equal(s.lapOffs,1);
    for(const k of ['damage','clock','lapTime','motorTemp','mechanics','driveTravel','laps','offs','tyres'])
     assert.deepEqual(s[k],normal[k],id+' / '+i+' / '+ticks+' / '+k);
    const time=s.clock;
    s.damage.body=0;
    finishPracticeDeslot(s);assert.equal(s.clock,time);assert.equal(s.damage.body,0);
    practiceTick(s,0,.55,0,false);assert.equal(s.damage.body,0);assert.equal(s.out,0);
   }
  }
 }
 assert.ok(damaged>0);
});

test('Going to the desk with an on-slot car preserves a paused training run exactly',()=>{
 const s=new Session(3,tunedProfile('prod24'));
 for(let i=0;i<30;i++)practiceTick(s,.45,.55,0,false);
 assert.ok(s.v>0&&!s.out);
 const {clock,s:distance,v,lapTime}=s;
 finishPracticeDeslot(s);
 assert.deepEqual([s.clock,s.s,s.v,s.lapTime],[clock,distance,v,lapTime]);
});
import {pilotStation} from './lanes.js';

test('Practice follows the labelled station on every lane while keeping the car, timing and rubber separate',()=>{
 for(const {id} of venues){
  const c=circuit(id),root=new Group(),bank=Array.from({length:c.lanes},()=>new RubberLane());
  hall(root,()=>{},c);
  let s=new Session(laneIndex(1,id),tunedProfile('es24'),c,bank[laneIndex(1,id)]);
  for(let n=1;n<=c.lanes;n++){
   const i=laneIndex(n,id);
   s=changePracticeLane(s,i,bank);
   const post=pilotStation(c,i),sign=root.getObjectByName('driver-station-'+n);
   assert.ok(sign&&Math.abs(sign.position.x-post.x)<1e-8);
   assert.ok(Math.abs(post.eyeZ-sign.position.z-.539)<1e-8);
   const pan=soundState(s.car.id,2,.25,0,{p:[post.x,0,post.z],yaw:0},i,c.station,c.stationX,2,s.car.setup,c.mid);
   assert.equal(pan.pan,0);
   assert.equal(s.contact.lane,bank[i]);
   assert.equal(s.index,i);
   assert.equal(s.started,false);
   assert.equal(s.otherLaps??0,n-1);
   assert.equal(s.laps.length,0);
   s.laps.push({time:3+.01*n,offs:0});
  }
  s.clock=74;s.started=true;s.lapStart=70;s.motorTemp=55;
  s.damage.axle=.1;s.roll(.6);s.deslot();
  const back=changePracticeLane(s,laneIndex(1,id),bank);
  assert.equal(back.laps[0].time,3.01);
  assert.equal(back.otherLaps+back.laps.length,c.lanes);
  for(const key of ['clock','mechanics','damage','tyres','driveTravel','motorTemp','car'])assert.equal(back[key],s[key]);
  assert.equal(back.loose,null);assert.equal(back.previous.s,undefined);
  for(const key of ['v','wheelSpeed','lapTime','out','spin','slide','command'])assert.equal(back[key],0);
  assert.ok(back.s<0);assert.equal(back.started,false);
  const rows=boardRows(id,back,[],[],false);
  assert.equal(rows[0].last,'3,010');assert.equal(rows.at(-1).last,'3,080');
  assert.equal(rows.filter(row=>row.active).length,1);
  assert.equal(changePracticeLane(back,back.index,bank),back);
  assert.throws(()=>changePracticeLane(back,c.lanes,bank));
  for(let j=0;j<240;j++)back.tick(.32);
  assert.ok(back.started&&back.lapTime<1);
  assert.equal(back.laps.length,1);
 }
});
test('Custom practice circuits retain slot numbers and physical pilot positions for either running direction',()=>{
 for(let n=4;n<=8;n++)for(const reverse of [false,true]){
  const storage=layoutStorage(),{id}=saveTrack({...template(1,n,112),reverse},storage);
  try{
   const c=circuit(id),surfaces=Array.from({length:n},()=>new RubberLane());
   let s=new Session(0,tunedProfile('f132'),c,surfaces[0]);
   for(let number=1;number<=n;number++){
    s=changePracticeLane(s,laneIndex(number,id),surfaces);
    const x=pilotStation(c,s.index).x;
    assert.ok(Math.abs(x-(c.stationX+(n-number-c.mid)*.51))<1e-9);
    assert.equal(laneNumber(s.index,id),number);
   }
  }finally{forgetLayout(id)}
 }
});

import {barResponse,jSizes} from './torsion.js';
test('SC54 and Russian §4.4.5 cover C26J and X25 without changing a stock profile or other frames',()=>{
 const opts={model:'prod24',format:'ru',limit:'any'};
 const make=data=>tunedProfile(opts.model,null,data);
 const keys=new Set();
 assert.equal(make({}).setupKey,'');
 for(const frame of ['c26','c26t','c95']){
  const base=make({frame});
  assert.equal(base.setup.frontBar,1);assert.equal(base.setup.rearBar,1.2);
  assert.deepEqual(make({frame,frontBar:'wrong',rearBar:1.4,torsion:1.3}),base);
  for(const frontBar of jSizes)for(const rearBar of jSizes){
   const p=make({frame,frontBar,rearBar});
   assert.deepEqual(p.kit.issues,[]);
   assert.equal(p.setup.torsion,undefined);
   assert.equal(p.setup.frontBar,frontBar);assert.equal(p.setup.rearBar,rearBar);
   assert.equal(p.kit.checks.filter(row=>row.section==='4.4.5').length,2);
   assert.equal(p.grip,base.grip);assert.equal(p.power,base.power);
   assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
   keys.add(p.setupKey);
  }
  const data=packCar(base,'mint');
  data[5]=jSizes.length;assert.throws(()=>readCar(opts,data));
  const invalid=technicalChecks('prod24',{...base.setup,rearBar:1.15},base.kit,base.wheels,base.wind);
  assert.ok(invalid.some(row=>row.section==='4.4.5'&&row.issue));
 }
 for(const torsion of [1.1,1.2,1.3,1.4]){
  const p=make({frame:'c25',frontBar:.8,rearBar:.9,torsion});
  assert.equal(p.setup.frontBar,undefined);assert.equal(p.setup.rearBar,undefined);
  assert.equal(p.kit.bar.diameter,torsion);
  assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
  keys.add(p.setupKey);
 }
 assert.equal(keys.size,112);
 assert.deepEqual(make({frame:'champion',frontBar:1.3,rearBar:1.2,torsion:1.4}),make({frame:'champion'}));
 assert.ok(Math.abs(make({frame:'c26t'}).weight-make({}).weight-4.49)<.01);
});

test('C26J front and rear response follows guide load under braking and never grants static grip',()=>{
 const make=(frontBar,rearBar)=>tunedProfile('prod24',null,{frontBar,rearBar});
 const stock=make(1,1.2),front=make(.8,1.2),rear=make(1,.8);
 assert.equal(barResponse(stock.kit,.24),1);
 assert.ok(barResponse(front.kit,.56)<barResponse(front.kit,.26));
 assert.ok(barResponse(rear.kit,.56)>barResponse(rear.kit,.26));
 for(const index of [0,7]){
  const runs=[front,stock,make(1.3,1.3)].map(p=>new Session(index,p));
  let s=0;while(s<runs[0].track.length&&Math.abs(runs[0].track.pose(s).k)<.5)s+=.05;
  for(const r of runs){r.s=s;r.v=2.2;r.started=true;r.tick(0)}
  assert.ok(Math.abs(runs[0].slide)<Math.abs(runs[1].slide));
  assert.ok(Math.abs(runs[1].slide)<Math.abs(runs[2].slide));
  assert.equal(runs[0].v,runs[2].v);
  assert.equal(runs[0].gripFactor,runs[2].gripFactor);
 }
});

test('Production-24 inspection measures both steel wires, the uncut centre section and pan gauge in mm',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const frame of ['c26','c26t','c95','c25'])for(const [frontBar,rearBar,torsion] of [[.8,1.3,1.4],[1.3,.8,1.1]]){
   const p=tunedProfile('prod24',null,{frame,frontBar,rearBar,torsion});
   const car=buildModel('prod24','mint',false,null,false,p.setup);
   withBareFrame(car,()=>{
    car.updateMatrixWorld(true);
    const chassis=car.getObjectByName('chassis');
    const metal=chassis.children.filter(c=>c.visible);
    const wire=metal.find(c=>c.material.color.getHex()===0x544d42);
    const near=(a,b)=>assert.ok(Math.abs(a-b)<.003,frame+' '+a+' vs '+b);
    const vertices=wire.geometry.attributes.position;
    for(const [x,y,d] of frame==='c25'?[[-19,3.13,torsion]]:[[43,3.01,frontBar],[-21,3.01,rearBar]]){
     let points=0;
     for(let i=0;i<vertices.count;i++){
      const deltaX=vertices.getX(i)-x;
      if(Math.abs(deltaX)>1||Math.abs(vertices.getZ(i))>12)continue;
      near(2*Math.hypot(deltaX,vertices.getY(i)-y),d);
      points++;
     }
     if(frame!=='c25')assert.ok(points>50);
     wire.geometry.computeBoundingBox();
     const bounds=wire.geometry.boundingBox;
     if(frame==='c25')near(bounds.max.y-bounds.min.y,d);
    }
    if(frame==='c25')return;
    const through=(x,z,up)=>{
     const ray=new Raycaster(chassis.localToWorld(new Vector3(x,up?0:20,z)),new Vector3(0,up?1:-1,0));
     return ray.intersectObjects(metal)[0]?.point.y*1000;
    };
    for(const sign of [-1,1])near(through(10,36*sign,false)-through(10,36*sign,true),frame==='c26t'?1.016:.82);
   });
  }
 }finally{delete globalThis.document}
});

import {flexiDelta,braceSizes,nineGauges,nineKv} from './production-kit.js';
test('SC54 transfers Production rear braces, changes static loading and protects only the rear during an impact',()=>{
 for(const id of ['prod24','prod32'])for(const [frame] of frameList(id)){
  const make=brace=>tunedProfile(id,null,{frame,brace});
  const plain=make(0),hit=(car,x)=>{
   const s=new Session(0,car);impact(s,6,x);return s.damage;
  };
  assert.deepEqual(make(1.7),plain);
  assert.deepEqual(make(undefined),plain);
  let prev=plain;
  for(const diameter of braceSizes.slice(1)){
   const p=make(diameter),support=p.kit.brace;
   assert.equal(support.diameter,diameter);
   assert.ok(p.weight>prev.weight&&p.guideShare<prev.guideShare);
   assert.ok(p.power<prev.power);assert.equal(p.grip,plain.grip);
   assert.deepEqual(hit(p,1),hit(plain,1));
   assert.ok(hit(p,-1).axle<hit(prev,-1).axle&&hit(p,-1).axle>0);
   assert.equal(hit(p,-1).body,hit(plain,-1).body);
   assert.equal(p.kit.issues.length,0);
   const options={model:id,format:'ru',limit:'any'};
   const data=packCar(p,'mint');
   assert.deepEqual(readCar(options,data).profile,p);
   data[3+Object.keys(p.setup).indexOf('brace')]=braceSizes.length;
   assert.throws(()=>readCar(options,data));
   const bad=technicalChecks(id,{...p.setup,brace:1.7},p.kit,p.wheels,p.wind);
   assert.ok(bad.some(row=>row.label==='Усилитель стоек'&&row.issue));
   prev=p;
  }
 }
 for(const id of ['f132','es32','es24'])assert.deepEqual(tunedProfile(id,null,{brace:1.6}),tunedProfile(id));
});

test('Steel U stays behind both bushings, inside the posts and at axle height in 1/24 and 1/32',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['prod24','prod32'])for(const [frame] of frameList(id))for(const diameter of [1,1.6]){
   const p=tunedProfile(id,null,{frame,brace:diameter}),b=p.kit.brace;
   const car=buildModel(id,'mint',false,null,false,p.setup);
   const ch=car.getObjectByName('chassis');
   const axle=car.getObjectByName('rear-axle').position;
   const spring=ch.children.find(c=>c.material?.color.getHex()===0x544d42);
   const v=spring.geometry.attributes.position,box=new Box3();
   for(let i=0;i<v.count;i++){
    const dx=axle.x-v.getX(i);
    if(dx<2)continue;
    assert.ok(dx>2.97);
    box.expandByPoint(new Vector3(dx,v.getY(i),v.getZ(i)).multiplyScalar(b.scale));
   }
   const eq=(a,c)=>assert.ok(Math.abs(a-c)<.003,frame+' '+a+' differs from '+c);
   eq(box.max.y,b.height);eq(box.min.y,b.base-diameter/2);
   eq(box.max.z,b.half+diameter/2);eq(box.min.z,-box.max.z);
   eq(box.max.x-box.min.x,diameter);
   assert.ok(box.max.z<15*b.scale);
  }
 }finally{delete globalThis.document}
});

test('Production 9T keeps the 9/12 pole pair and measured Kv for either strand count under §4.4.6.2',()=>{
 const make=(wire9,measuredKv)=>tunedProfile('prod24',null,{frame:'c95',wire9,measuredKv});
 const heat={model:'prod24',format:'ru',limit:'bldc'},keys=new Set();
 assert.deepEqual(make(26,99999),make(29,9000));
 for(const gauge of nineGauges)for(const kv of nineKv){
  const p=make(gauge,kv),s=p.kit.bell.spec;
  assert.equal(s.gauge,gauge);assert.equal(s.strands,gauge===31?2:1);
  assert.equal(p.kit.noLoad,kv*12);
  assert.equal(s.turns,9);assert.equal(s.teeth,9);assert.equal(p.kit.poles,12);
  assert.deepEqual(p.kit.issues,[]);
  const data=packCar(p,'mint');
  assert.deepEqual(readCar(heat,data).profile,p);
  keys.add(p.setupKey);
 }
 assert.equal(keys.size,nineKv.length*nineGauges.length);
 const a=make(29),b=make(28),c=make(31);
 assert.ok(b.weight>a.weight&&Math.abs(c.weight-b.weight)<.001);
 assert.ok(Math.abs(b.kit.bell.loss-c.kit.bell.loss)<.001);
 const hot=p=>bench(p,circuit('ufa'),true).temperature;
 assert.ok(hot(a)>hot(b)&&Math.abs(hot(b)-hot(c))<.01);
 const base=make(31,9500);
 for(const [key,value] of Object.entries({teeth:12,depth:4.71,bore:1.5,bearing:4,stator:11.4,magnetLength:5.2,bell:13.6,wire:.25,turns:8})){
  const kit=structuredClone(base.kit);kit.bell.spec[key]=value;
  const rows=technicalChecks('prod24',base.setup,kit,base.wheels,base.wind);
  assert.ok(rows.some(row=>row.issue&&row.section==='4.4.6.2'),key);
 }
 assert.equal(opponent(base,2,'motor',true).setup.wire9,31);
 for(const unit of ['p9','d6','d12']){
  const p=tunedProfile('prod24',null,{frame:'c95',unit,wire9:31,measuredKv:9750});
  assert.equal(p.setup.wire9,undefined);assert.equal(p.setup.measuredKv,undefined);
  assert.ok(p.kit.issues.length);
 }
});

test('BSR conversion keeps the JK Aeolos centre, pan and torsion tuning on both drives in the drawer and SC54',()=>{
 const id='prod24',opts={model:id,format:'ru',limit:'bldc'};
 const make=o=>tunedProfile(id,null,o);
 const standard=make({drive:'bldc'});
 assert.equal(standard.setup.frame,'c95');
 assert.equal(make({}).setup.drive,'dc');
 const keys=new Set([standard.setupKey]);
 for(const frame of ['c26','c26t']){
  const chassis={frame,frontBar:.9,rearBar:1.3,brace:1.6};
  const dc=make(chassis);
  assert.equal(dc.setup.drive,'dc');
  assert.ok(dc.kit.can&&!dc.kit.bell);
  assert.equal(dc.kit.issues.length,0);
  assert.ok(!dc.kit.checks.some(c=>c.label==='Стойка мотора'));
  assert.throws(()=>readCar(opts,packCar(dc,'mint')));
  for(const wire9 of [29,28,31]){
   const p=make({...chassis,drive:'bldc',unit:'ru9',wire9,measuredKv:9750,board:'ec15',program:'Y'});
   for(const [key,value] of Object.entries(chassis))assert.equal(p.setup[key],value);
   assert.ok(p.kit.brushless&&!p.kit.can);
   assert.equal(p.kit.kv,9750);
   assert.equal(p.kit.bell.spec.gauge,wire9);
   assert.deepEqual(p.kit.jBars,dc.kit.jBars);
   assert.equal(p.kit.issues.length,0);
   assert.ok(p.kit.checks.some(c=>c.label==='Стойка мотора'&&c.section==='4.4.5'));
   assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
   assert.ok(!keys.has(p.setupKey));keys.add(p.setupKey);
   const tray=frameOptions(p);
   assert.deepEqual(tray.filter(x=>x.kit.brushless).map(x=>x.setup.frame),['c26','c95','c26t']);
   assert.ok(tray.find(x=>x.setup.frame==='c26t').weight>tray.find(x=>x.setup.frame==='c26').weight);
   for(let i=0;i<3;i++){
    const bot=opponent(p,i,'motor',true);
    assert.equal(bot.setup.frame,['c26','c95','c26t'][i]);
    assert.deepEqual(bot.kit.bell,p.kit.bell);
    assert.equal(bot.kit.issues.length,0);
   }
  }
  for(const unit of ['p9','d6','d12']){
   const p=make({...chassis,drive:'bldc',unit});
   assert.equal(p.setup.frame,frame);
   assert.ok(p.kit.issues.some(x=>x.includes('4.4.6.2')));
   assert.throws(()=>readCar(opts,packCar(p,'mint')));
   assert.deepEqual(readCar({...opts,format:'club'},packCar(p,'mint')).profile,p);
  }
 }
 for(const frame of ['champion','flexi2','c25'])assert.equal(make({frame,drive:'bldc'}).setup.frame,'c95');
});

test('The 9T windings fit their tooth sectors and close-up of the BSR fork restores all installed parts',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const frame of ['c95','c26','c26t'])for(const wire9 of nineGauges){
   const p=tunedProfile('prod24',null,{frame,drive:'bldc',wire9,brace:1.6});
   const car=buildModel('prod24','mint',false,null,false,p.setup);
   car.showChassis(true);car.updateMatrixWorld(true);
   const get=k=>car.getObjectByName(k);
   const wire=get('stator-windings'),v=wire.geometry.attributes.position;
   const strands=wire9===31?2:1;
   assert.equal(v.count,9*9*strands*29*9);
   for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),r=Math.hypot(x,y);
    assert.ok(r>2.15&&r<5.5);
    const tooth=Math.floor(i/(v.count/9));
    assert.ok(Math.cos(Math.atan2(y,x)-tooth*2*Math.PI/9)>Math.cos(Math.PI/9));
   }
   const bracket=get('outrunner-bracket'),seat=get('motor-assembly').parent;
   const screw=get('stator-screw'),stator=get('stator');
   const land=get('mount-solder').userData;
   if(frame==='c95')assert.equal(land.edge,undefined);
   else{
    assert.equal(land.edge,'outer');
    assert.ok(land.rail[1]>13.2&&land.rail[1]<14.5);
    assert.ok(land.rear[0]<-53.1&&land.rear[0]>-56);
   }
   assert.throws(()=>withBareFrame(car,()=>{
    assert.ok(seat.visible&&bracket.visible);
    assert.ok(!stator.visible&&!screw.visible&&!wire.visible);
    throw Error('redraw');
   },'mount'),/redraw/);
   withBareFrame(car,()=>assert.ok(!seat.visible));
   assert.ok(seat.visible&&stator.visible&&screw.visible&&wire.visible);
  }
 }finally{delete globalThis.document}
});

import {leadDensity} from './ballast.js';

test('SC54 transmits every lead cut and each gram is accounted for on the two supports of every frame',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
 for(const {id} of classes)for(const [frame] of frameList(id)){
  const opts={model:id,format:'club',limit:'any'};
  const base=tunedProfile(id,null,{frame});
  assert.equal(base.kit.lead,null);
  assert.deepEqual(tunedProfile(id,null,{frame,ballast:7}),base);
  const keys=new Set();
  for(let ballast=1;ballast<=6;ballast++){
   let prev=1;
   for(const position of ['front','middle','rear']){
    const p=tunedProfile(id,null,{frame,ballast,position});
    const b=p.kit.lead;
    assert.equal(b.grams,ballast);
    assert.ok(b.share>0&&b.share<prev);
    prev=b.share;
    assert.equal(b.cuts.length,Math.ceil(ballast/2));
    near(p.weight-base.weight,ballast);
    const guide=p.guideShare*p.weight-base.guideShare*base.weight;
    near(guide*b.span,b.fromAxle*ballast);
    near((1-p.guideShare)*p.weight-(1-base.guideShare)*base.weight,ballast-guide);
    near(p.pitchHeight*p.weight-base.pitchHeight*base.weight,b.height*ballast);
    assert.ok(b.cuts.every(c=>c.length>0&&c.bottom>b.seat));
    assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
    if(id.startsWith('prod')||id.startsWith('junior'))assert.ok(p.kit.checks.some(r=>r.label==='Балласт на боковинах'&&!r.issue));
    keys.add(p.setupKey);
   }
  }
  assert.equal(keys.size,18);
 }
});

test('The actual 3D lead volume, centroid and load agree after ES and Production scaling, even for an odd gram',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const p=tunedProfile(id,null,{frame,ballast:5,position:'front'});
   const b=p.kit.lead;
   const car=buildModel(id,'mint',false,null,false,p.setup);
   const get=k=>car.getObjectByName(k);
   car.showChassis(true);car.updateMatrixWorld(true);
   const mesh=get('lead-strips'),tape=get('lead-tape'),group=get('ballast');
   withBareFrame(car,()=>assert.ok(!group.visible));
   withBareFrame(car,()=>assert.ok(group.visible&&mesh.visible&&tape.visible),'ballast');
   assert.ok(group.visible);
   const g=mesh.geometry,v=g.attributes.position;
   const point=(i,x)=>x.fromBufferAttribute(v,g.index?g.index.getX(i):i)
    .add(group.position).multiply(car.scale).multiplyScalar(1000);
   const a=new Vector3(),u=new Vector3(),w=new Vector3(),sum=new Vector3(),cross=new Vector3();
   let volume=0;
   for(let i=0;i<(g.index?.count??v.count);i+=3){
    point(i,a);point(i+1,u);point(i+2,w);
    const tetra=a.dot(cross.crossVectors(u,w))/6;
    volume+=tetra;
    sum.addScaledVector(a.add(u).add(w),tetra/4);
   }
   sum.divideScalar(volume);
   const near=(x,y)=>assert.ok(Math.abs(x-y)<.001,frame+' '+x+' != '+y);
   near(volume*leadDensity,5);
   near(sum.y,b.height);near(sum.z,0);
   const axle=get('rear-axle').position.x*car.scale.x*1000;
   const guide=get('guide-pickup').position.x*car.scale.x*1000;
   near((sum.x-axle)/(guide-axle),b.share);
  }
 }finally{delete globalThis.document}
});

test('Same speed on R400, front and rear placements change guide loading, braking transfer and slide',()=>{
 const run=(position,gas)=>{
  const p=tunedProfile('prod24',null,{frame:'c95',ballast:5,position});
  const s=new Session(3,p);
  s.track={...s.track,pose:()=>({slope:0,k:2.5})};
  s.started=true;s.s=0;s.v=s.wheelSpeed=3;
  s.contact.sample=()=>1;s.contact.deposit=()=>{};
  for(let i=0;i<Math.round(.05/dt);i++)s.tick(gas,.55);
  assert.equal(s.offs,0);
  return s;
 };
 for(const gas of [.65,0]){
  const front=run('front',gas),mid=run('middle',gas),rear=run('rear',gas);
  assert.ok(front.guideLoad>mid.guideLoad&&mid.guideLoad>rear.guideLoad);
  for(const s of [front,mid,rear])assert.ok(gas?s.guideLoad<s.guideShare:s.guideLoad>s.guideShare);
  assert.ok(front.slide<rear.slide);
 }
});

test('SC54 restores the moments at all three supports, enforces available layers and preserves old records',()=>{
 for(const {id} of classes)for(const [frame] of frameList(id)){
  const opts={model:id,format:'club',limit:'any'};
  for(let ballast=0;ballast<=6;ballast++){
   const base=tunedProfile(id,null,{frame,ballast});
   assert.equal(base.setup.bias,0);
   assert.ok(!base.setupKey.includes('bias'));
   const shifts=catalogue(id,base.setup).bias[1];
   assert.equal(shifts.length,1+2*Math.min(ballast,6-ballast));
   for(const bias of shifts)for(const position of ['front','middle','rear']){
    const p=tunedProfile(id,null,{frame,ballast,position,bias});
    const {guide,left,right,difference}=p.balance,b=p.kit.lead;
    assert.ok(Math.abs(guide+left+right-p.weight)<1e-10);
    assert.ok(Math.abs((left-right)*p.wheels.offset-2*bias*(b?.z??0))<1e-9);
    assert.ok(Math.abs(left-right-difference)<1e-10);
    if(b){
     assert.equal(b.left+b.right,ballast);
     assert.equal(b.leftCuts.length,Math.ceil(b.left));
     assert.equal(b.rightCuts.length,Math.ceil(b.right));
     assert.ok(b.left<=3&&b.right<=3&&b.left>=0&&b.right>=0);
     assert.ok(!p.kit.checks.some(r=>r.label==='Балласт на боковинах'&&r.issue));
    }
    assert.equal(p.setupKey.includes('bias'),bias!==0);
    const packet=packCar(p,'mint');
    assert.deepEqual(readCar(opts,packet).profile,p);
    packet[packet.length-1]=shifts.length;
    assert.throws(()=>readCar(opts,packet),/part/);
   }
   assert.deepEqual(tunedProfile(id,null,{frame,ballast,bias:9}),base);
  }
 }
});

test('Left and right are driving directions on every frame, including reflected chassis. Wear follows the same sides',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [frame] of frameList(id))for(const side of [-1,1]){
   const p=tunedProfile(id,null,{frame,ballast:3,bias:-1.5*side});
   const car=buildModel(id,'mint',false,'black',false,p.setup);
   car.showChassis(true);car.updateMatrixWorld(true);
   const mesh=car.getObjectByName('lead-strips');
   const v=mesh.geometry.attributes.position,pt=new Vector3();
   for(let i=0;i<v.count;i++)assert.ok(pt.fromBufferAttribute(v,i).applyMatrix4(mesh.matrixWorld).z*side>0,id+frame);
   const t=new TyreSet(id,p.setup);
   const tyre=car.getObjectByName('rear-wheels').getObjectByName('tyres');
   t.advance(2200,2200,-.8*side);
   for(const changed of [false,true]){
    if(changed)t.replace();
    car.setWear(t);car.updateMatrixWorld(true);
    const pos=tyre.geometry.attributes.position;
    for(const z of [-1,1]){
     let radius=0,min=Infinity;
     for(let i=0;i<pos.count;i++){
      pt.fromBufferAttribute(pos,i);
      if(pt.z*z<=0)continue;
      radius=Math.max(radius,Math.hypot(pt.x,pt.y)*car.scale.y*1000);
      min=Math.min(min,pt.applyMatrix4(tyre.matrixWorld).y*1000);
     }
     assert.ok(Math.abs(radius-(t.freshRadius-(z<0?t.leftLoss:t.rightLoss)))<.001);
     assert.ok(Math.abs(min)<.05,id+' '+min);
    }
   }
  }
 }finally{delete globalThis.document}
});

test('R400 corner loads, grip, tyre wear and slide mirror with handed ballast, and the guide carries the rest',()=>{
 function corner(k,bias){
  const p=tunedProfile('prod24',null,{frame:'c95',ballast:3,bias});
  const s=new Session(3,p);
  // Mirror the motor with the lead. A fixed-handed shaft would now
  // bias one side during the acceleration part of this comparison.
  if(k<0)s.moments.roll*=-1;
  for(const side of ['left','right'])assert.ok(Math.abs(s[side+'Load']*p.weight-p.balance[side])<1e-9);
  s.track={...s.track,pose:()=>({k,slope:0})};
  s.started=true;s.s=0;s.v=s.wheelSpeed=3;
  s.contact.sample=()=>1;s.contact.deposit=()=>{};
  for(let i=0;i<12;i++){
   s.tick(.75,.55);
   assert.ok(Math.abs(s.leftLoad+s.rightLoad+s.guideLoad-1)<1e-10);
   assert.ok(s.leftLoad>=0&&s.rightLoad>=0);
  }
  assert.equal(s.offs,0);
  return s;
 }
 for(const bias of [-1.5,0,1.5]){
  const a=corner(2.5,bias),b=corner(-2.5,-bias);
  assert.ok(a.leftLoad>a.rightLoad&&b.leftLoad<b.rightLoad);
  assert.ok(a.tyres.leftLoss>a.tyres.rightLoss);
  assert.equal(a.tyres.leftLoss,b.tyres.rightLoss);
  assert.equal(a.v,b.v);assert.equal(a.slide,-b.slide);
  assert.ok(Math.abs(a.rightLoad-b.leftLoad)<1e-10);
  if(!bias)assert.equal(a.gripFactor,b.gripFactor);
 }
 assert.ok(corner(2.5,1.5).gripFactor<corner(2.5,-1.5).gripFactor);
 assert.ok(corner(2.5,1.5).slide>corner(2.5,-1.5).slide);
});

test('Outer tyre lays down a stronger trace regardless of track orientation. A fresh set clears the differential',()=>{
 for(const venue of venues){
  const track=lane(3,circuit(venue.id)),mat=new RubberLane();
  const t=new TyreContact(track,classes[0],mat);
  t.sample(1,0,0,0,.4);t.deposit(.04,0,0);
  let l=0,r=0;
  mat.film.forEach((v,i)=>{if((i%columns+.5-columns/2)*track.direction<0)l+=v;else r+=v});
  assert.ok(l>2*r&&r>0,venue.id);
  assert.ok(t.sample(1,0,0,0,.4)>t.sample(1,0,0,0,-.4));
 }
 const series=createSeries({model:'prod24',count:8,lane:1,level:2,russian:true});
 const heat=()=>new TimedHeat(series,circuit(),tunedProfile('prod24'),[freshLanes()],cleanRun);
 const race=heat(),a=race.player.tyres;
 a.advance(300,300,.5);
 race.complete();
 const car=heat().player,b=car.tyres;
 assert.ok(b.leftLoss>b.rightLoss);
 assert.equal(a.leftLoss,b.leftLoss);assert.equal(a.rightLoss,b.rightLoss);
 car.replaceTyres();assert.equal(b.leftLoss,0);assert.equal(b.rightLoss,0);assert.equal(b.split,0);
});

import {leadSupport} from './lead-support.mjs';
test('Every strip sits entirely on the stamping, clear of pins, crossbars and motor. Reject the old overhanging C95 cut',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const setup={frame,ballast:6,brace:1.6,frontBar:1.3,rearBar:1.3,torsion:1.4};
   const car=buildModel(id,'mint',false,null,false,tunedProfile(id,null,setup).setup);
   car.updateMatrixWorld(true);
   for(const position of ['front','middle','rear']){
    const b=tunedProfile(id,null,{...setup,position}).kit.lead;
    for(const side of [-1,1]){
     const {area,clashes}=leadSupport(car,b,side);
     assert.deepEqual(clashes,[],[id,frame,position,side,clashes].join('/'));
     assert.ok(area>1-1e-9,[id,frame,position,side,area].join('/'));
     if(frame==='c95'&&position==='front'){
      const overhang={...b,x:24,z:21.1,angle:0};
      assert.ok(leadSupport(car,overhang,side).area<.97);
     }
    }
   }
  }
 }finally{delete globalThis.document}
});

test('E-Com firmware follows the magnet count, Kv calibration and board generation',()=>{
 const make=(unit,kv,program='Y',board='ec15')=>tunedProfile('es32',null,{frame:'dubick',unit,measuredKv:kv,program,board});
 for(const board of ['ec15','ec1']){
  for(const [unit,kv,allowed] of [['d6',17500,['N','NS','NA','Y']],['d12',18500,['W']],['zh12',11000,['W','Y']],['zh12',11250,['W']]]){
   const p=make(unit,kv,'Y',board);
   assert.deepEqual(catalogue(p.id,p.setup).program[1],allowed);
   assert.equal(p.setup.program,allowed.at(-1));
   assert.equal(p.setup.escBrake,undefined);
   assert.equal(p.setup.esc,undefined);
   assert.equal(p.kit.board.minV,1.7);
  }
 }
 for(const unit of ['d6','zh12'])assert.equal(make(unit,11000,'Y','ec2').setup.program,'W');
 const stock=make('d6',17500,'N','club'),old=tunedProfile('es32',null,{frame:'dubick',unit:'d6'});
 assert.equal(stock.setupKey,old.setupKey);assert.equal(stock.setup.program,undefined);
 assert.ok(!stock.setupKey.includes('board'));
 assert.deepEqual(make('d6',17500,'Y','bogus').setup,stock.setup);
 const dc=tunedProfile('es32',null,{drive:'dc',board:'ec15',program:'NA'});
 assert.ok(!dc.kit.board);assert.equal(dc.setup.program,undefined);assert.equal(dc.setup.board,undefined);
});

test('SC54 validates the chosen E-Com program and preserves the 9T motor rule',()=>{
 const room={model:'prod24',format:'ru',limit:'bldc'};
 const p=tunedProfile('prod24',null,{frame:'c95',board:'ec15',program:'Y',measuredKv:9750});
 const data=packCar(p,'mint');
 assert.deepEqual(readCar(room,data).profile.setup,p.setup);
 const pos=3+Object.keys(catalogue(p.id,p.setup)).indexOf('program');
 const bad=data.slice();bad[pos]=2;
 assert.throws(()=>readCar(room,bad));
 const custom=tunedProfile('prod24',null,{...p.setup,unit:'d6',program:'NA'});
 assert.throws(()=>readCar(room,packCar(custom,'mint')));
 assert.equal(readCar({...room,format:'club'},packCar(custom,'mint')).profile.kit.board.program,'NA');
 const stale=tunedProfile('prod24',null,{frame:'c95',board:'ec15',unit:'f32',program:'Y'});
 assert.equal(stale.setup.unit,'ru9');assert.equal(stale.setup.measuredKv,9000);
 assert.deepEqual(readCar(room,packCar(stale,'mint')).profile.setup,stale.setup);
 const copy=opponent(p,3,'motor',true);
 assert.equal(copy.setup.board,p.setup.board);assert.equal(copy.setup.program,p.setup.program);
 assert.match(equipmentLine(copy),/E-Com 1,5 · Y/);
 const field=Array.from({length:8},(_,i)=>opponent(p,i,'field',true));
 assert.ok(field.some(q=>q.kit.board&&q.kit.issues.length===0));
});

test('E-Com start voltage applies only to pull-away and follows the pickup',()=>{
 const p=tunedProfile('es32',null,{frame:'dubick',unit:'d6',board:'ec15'});
 const s=new Session(3,p);s.started=true;s.s=0;
 s.track={...s.track,pose:()=>({k:0,slope:0})};
 const power=v=>{for(let i=0;i<60;i++)s.tick(v/12,1)};
 power(1.69);assert.equal(s.v,0);assert.equal(s.command,0);
 s.damage.brush=.5;power(1.71);assert.equal(s.v,0);
 s.damage.brush=0;power(1.71);assert.ok(s.v>.1);
 power(1.55);assert.ok(s.throttle>0&&s.v>0);
 power(0);assert.equal(s.command,0);
});

test('E-Com launch response, load distribution, heat and braking reach the race integrator',()=>{
 const make=(program,board='ec15')=>tunedProfile('es32',null,{frame:'dubick',unit:'d6',board,program});
 const run=(program,board)=>bench(make(program,board),circuit(),true);
 const n=run('N'),soft=run('NS'),sharp=run('NA'),y=run('Y'),double=run('W','ec2');
 assert.ok(soft.launch<y.launch&&y.launch<n.launch&&n.launch<sharp.launch);
 assert.ok(soft.sprint>sharp.sprint);
 assert.ok(y.temperature<double.temperature);
 assert.ok(n.braking<double.braking);
 assert.equal(make('NS').kit.noLoad,make('NA').kit.noLoad);
 assert.notEqual(make('NS').setupKey,make('NA').setupKey);
 const a=make('N','ec1'),b=make('W','ec2');
 assert.ok(Math.abs((b.weight-a.weight)-.6)<1e-10);
 assert.ok(b.guideShare>a.guideShare);
});

test('Both faces of E-Com are inspectable in actual millimetres, without detaching the mounted part',()=>{
 const prev=globalThis.document,ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,frame,board] of [['prod24','c95','ec15'],['es32','genesis','ec1'],['f132','dubick','ec2']]){
   const p=tunedProfile(id,null,{frame,board});
   const car=buildModel(id,'mint',false,null,false,p.setup);
   const esc=car.getObjectByName('esc'),spec=esc.userData.spec;
   const ch=car.getObjectByName('chassis');
   const state=ch.children.map(o=>o.visible);
   const inspect=back=>withBareFrame(car,()=>{
    assert.deepEqual(ch.children.filter(o=>o.visible).map(o=>o.name),['esc']);
    assert.equal(esc.rotation.x,back?Math.PI:0);
    car.updateMatrixWorld(true);
    const size=new Box3().setFromObject(esc,true).getSize(new Vector3()).multiplyScalar(1000);
    assert.ok(Math.abs(size.x-spec.length)<.01&&Math.abs(size.z-spec.width)<.01);
    if(board==='ec2')assert.ok(Math.abs(size.y-4.5)<.01);
    if(back)throw Error('interrupt');
   },back?'escBack':'escTop');
   inspect(false);assert.throws(()=>inspect(true),/interrupt/);
   assert.equal(esc.rotation.x,0);assert.deepEqual(ch.children.map(o=>o.visible),state);
  }
 }finally{globalThis.document=prev}
});

import {stopBench} from './bench.js';
import {generation,detachedBrake} from './brake.js';

test('LSP controller catalogue follows motor limits, fixed angles and class',()=>{
 const make=(unit,measuredKv,board='plus')=>tunedProfile('es32',null,{frame:'dubick',unit,measuredKv,board,program:2,escAuto:'off'});
 const p=make('zh12',19000);
 assert.deepEqual(catalogue(p.id,p.setup).program[1],[10,2,20,30]);
 assert.equal(p.setup.escAuto,'off');assert.equal(p.kit.board.minV,2);
 const fast=make('zh12',19250);
 assert.equal(fast.setup.board,'club');assert.equal(fast.setup.program,undefined);
 assert.ok(!catalogue(fast.id,fast.setup).board[1].includes('auto'));
 assert.equal(make('zh6',24000).setup.board,'plus');
 assert.equal(make('zh6',16000,'isra').setup.board,'club');
 for(const [board,on] of [['auto',true],['lsp',false],['isra',true]]){
  const q=tunedProfile('prod24',null,{frame:'c95',board,program:30,escAuto:'off'});
  assert.equal(q.setup.program,board==='isra'?10:30);
  assert.equal(q.setup.escAuto,undefined);assert.equal(q.kit.board.autoBrake,on);
  assert.equal(q.kit.issues.length,0);
 }
 const limit=tunedProfile('prod24',null,{frame:'c95',board:'isra',unit:'d12'});
 assert.equal(limit.setup.board,'club');assert.ok(limit.kit.issues.length);
});

test('SC54 keeps the Auto-Brake Plus switch explicit for both peers and matching opponents',()=>{
 const room={model:'prod24',format:'ru',limit:'bldc'};
 const make=escAuto=>tunedProfile('prod24',null,{frame:'c95',board:'plus',program:20,escAuto});
 const on=make('on'),off=make('off');
 assert.notEqual(on.setupKey,off.setupKey);
 for(const p of [on,off]){
  const data=packCar(p,'mint');
  assert.deepEqual(readCar(room,data).profile,p);
  assert.equal(opponent(p,1,'motor',true).setup.escAuto,p.setup.escAuto);
  const index=3+Object.keys(catalogue(p.id,p.setup)).indexOf('escAuto');
  data[index]=2;assert.throws(()=>readCar(room,data));
 }
});

test('A speed-dependent ESC cutout, pickup loss and drivetrain friction govern independent braking paths',()=>{
 const dc=tunedProfile('prod24',null,{frame:'c26'});
 const bl=tunedProfile('prod24',null,{frame:'c95',board:'plus'});
 const c=circuit('orsk');
 assert.equal(generation(dc,.01),1);
 assert.equal(generation(bl,.01),0);assert.equal(generation(bl,8),1);
 const mid=.27*bl.kit.board.minV*bl.kit.kv*bl.rollout/60000;
 assert.ok(generation(bl,mid)>0&&generation(bl,mid)<1);
 assert.ok(generation(bl,mid,1.08)>generation(bl,mid));
 const a=stopBench(dc,c),b=stopBench(bl,c);
 assert.ok(b.coasting>a.coasting&&b.braking>a.braking&&b.braking<b.coasting);
 const s=new Session(3,bl,c);
 s.s=0;s.started=true;s.track={...s.track,pose:()=>({k:0,slope:0})};
 for(let i=0;i<60;i++)s.tick(1.99/12,1);
 assert.equal(s.v,0);
 for(let i=0;i<60;i++)s.tick(2.01/12,1);
 assert.ok(s.v>.2);
 const brake=damage=>{
  s.damage.brush=damage;s.v=s.wheelSpeed=6;s.tick(0,1);
  return s.v;
 };
 assert.ok(brake(0)<brake(.9));
});

test('Auto-brake only acts after deslot, independently of controller, brushes and track',()=>{
 const make=escAuto=>tunedProfile('prod24',null,{frame:'c95',board:'plus',escAuto});
 const on=make('on'),off=make('off');
 const c=circuit('umelets');
 const s=new Session(1,on,c);
 const full=detachedBrake(s,8);assert.ok(full>0);
 s.damage.brush=1;assert.equal(detachedBrake(s,8),full);
 assert.equal(detachedBrake(s,0),0);
 for(const speed of [4,8,16]){
  const a=stopBench(on,c,false,speed),b=stopBench(off,c,false,speed);
  assert.deepEqual(a.on,b.on);assert.deepEqual(a.free,b.free);
  assert.ok(a.detached<b.detached&&a.looseTime<b.looseTime);
  assert.deepEqual(stopBench(on,circuit('orsk'),false,speed,0).off,a.off);
  for(const sample of [a,b])for(const field of ['on','off','free']){
   const {curve}=sample[field];
   assert.ok(curve.every((v,i)=>Number.isFinite(v)&&v>=0&&(!i||v<=curve[i-1])));
  }
 }
 const timing=[2,10,20,30].map(program=>bench(tunedProfile('prod24',null,{...on.setup,program}),c));
 for(let k=1;k<timing.length;k++)assert.ok(timing[k-1].launch>timing[k].launch);
});

test('Auto-Brake Plus settles once and returns to the original guide on all forty lanes',()=>{
 for(const venue of venues)for(let i=0;i<8;i++){
  const c=circuit(venue.id);
  for(const escAuto of ['on','off']){
   const p=tunedProfile('es32',null,{frame:'genesis',board:'plus',escAuto});
   const s=new Session(i,p,c);
   const start=s.s=s.track.length*(i+1)/9;
   s.v=s.wheelSpeed=i%2?7:13;s.slide=i%2?-1:1;s.drift=s.slide*.2;
   s.deslot();
   const b=s.loose;
   let rest=false;
   while(s.out){
    const {x,y,z,roll,pitch,yaw}=b;
    s.tick(1,1);
    assert.ok(Number.isFinite(s.wheelSpeed+s.motorTemp+b.yaw));
    if(b.rest&&s.out>=b.rest.duration){
     rest=true;assert.deepEqual([x,y,z,roll,pitch,yaw],[b.x,b.y,b.z,b.roll,b.pitch,b.yaw]);
    }
   }
   assert.ok(rest&&!s.loose&&s.s===start&&s.wheelSpeed===0);
  }
 }
});

test('X-12 catalogue preserves old keys, restricts hand winds and transfers the identical rotor in SC54',()=>{
 const id='prod24',room={model:id,format:'ru',limit:'dc'};
 assert.equal(tunedProfile(id).setupKey,'');
 assert.equal(tunedProfile(id,null,{timing:45}).setupKey,'-t1-timing-45');
 const keys=new Set();
 for(const can of ['o','u','ul'])for(const [arm12,allowed] of [
  ['box',[38,40,42,44,45,46,47,48]],['hand',[45,48]],['ps',[30]]
 ]){
  assert.deepEqual(catalogue(id,{can,arm12}).timing[1].slice().sort(),allowed);
  for(const timing of allowed){
   const p=tunedProfile(id,null,{can,arm12,timing});
   assert.equal(p.setup.timing,timing);assert.equal(p.kit.can.timing,timing);
   assert.equal(p.setup.motor,arm12==='box'?'stock':undefined);
   assert.equal(p.kit.can.turns,50);assert.equal(p.kit.can.gauge,29);
   keys.add(p.setupKey);
   const packet=packCar(p,'mint');
   assert.deepEqual(readCar(room,packet).profile,p);
   const i=Object.keys(catalogue(id,p.setup)).indexOf('timing')+3;
   packet[i]=allowed.length;
   assert.throws(()=>readCar(room,packet));
   const other=opponent(p,1,'motor',true);
   assert.deepEqual(other.kit.can,p.kit.can);
   assert.ok(equipmentLine(other).includes(p.kit.can.label)&&motorLabel(p).includes(p.kit.can.label));
  }
 }
 assert.equal(keys.size,33);
 const hand={arm12:'hand',motor:'rpm',timing:40};
 assert.equal(tunedProfile(id,null,hand).setup.timing,45);
 assert.equal(tunedProfile(id,null,{arm12:'constructor'}).setup.arm12,'box');
 for(const extra of [{can:'ps16'},{drive:'bldc'}]){
  const p=tunedProfile(id,null,{...hand,...extra});
  for(const key of ['arm12','timing','motor'])assert.ok(!(key in p.setup));
  if(extra.can)assert.deepEqual(['timing','turns','gauge'].map(k=>p.kit.can[k]),[30,60,28]);
 }
});
test('X-12 hand-wound end turns change copper, inertia and current without a free RPM increase',()=>{
 for(const timing of [45,48]){
  const [ref,hand]=['box','hand'].map(arm12=>tunedProfile('prod24',null,{arm12,timing}));
  const m=hand.kit.can;
  assert.ok(Math.abs(m.ohms20/ref.kit.can.ohms20-.97)<1e-8);
  assert.ok(hand.weight<ref.weight&&hand.kit.inertiaRatio<ref.kit.inertiaRatio);
  assert.equal(hand.kit.noLoad,ref.kit.noLoad);
  assert.ok(hand.power>ref.power&&hand.braking>ref.braking);
  assert.ok(Math.abs(hand.power/hand.emf-ref.power/ref.emf)<1e-8);
  for(const hot of [false,true]){
   const [a,b]=[ref,hand].map(p=>bench(p,circuit(),hot));
   assert.ok(b.launch>a.launch&&b.sprint<a.sprint&&b.braking<a.braking);
   if(hot)assert.ok(a.temperature>b.temperature);
  }
 }
});
test('X-12 magnet sizes enforce both ends of the 4.4.6.1 tolerance independently',()=>{
 const p=tunedProfile('prod24',null,{arm12:'ps'});
 const {kit}=p,{can}=kit;
 for(const [key,n] of Object.entries(can.magnet))for(const d of [-.1001,-.1,0,.1,.1001]){
  const magnet={...can.magnet,[key]:n*(1+d)};
  const rows=technicalChecks(p.id,p.setup,{...kit,can:{...can,magnet}},p.wheels,p.wind);
  assert.equal(rows.filter(r=>r.section==='4.4.6.1'&&r.issue).length,Number(Math.abs(d)>.1));
 }
});
test('X-12 viewer shows windings, balance, timing, supports and an unmodified race model',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const arm12 of ['box','hand','ps']){
   const p=tunedProfile('prod24',null,{arm12,timing:48}),m=p.kit.can;
   const car=buildModel(p.id,'mint',false,'black',false,p.setup);
   car.setWheelTravel(.031);
   const original=car.getObjectByName('armature'),phase=original.rotation.z;
   assert.equal(original.userData.rotor,m.label);
   const race=original.getObjectByName('winding').geometry;
   car.scale.multiplyScalar(1000);
   for(const view of ['rotorSide','rotorEnd']){
    const d=motorDisplay(car,p,false,view),get=name=>d.group.getObjectByName(name);
    assert.ok(!get('drive-pinion')&&get('motor-spindle'));
    assert.equal(get('winding').userData.turns,50);
    assert.ok(get('connections')&&get('binding')&&get('shims'));
    assert.equal(!!get('balance-marks'),arm12==='ps');
    assert.equal(!!get('timing-dial'),view==='rotorEnd');
    assert.equal(!!get('v-block'),view==='rotorSide');
    const tip=new Vector3(0,0,-1).applyQuaternion(d.group.quaternion);
    assert.ok(view==='rotorEnd'?tip.y>.999:tip.x<-.999);
    if(view==='rotorEnd'){
     assert.ok(d.floor<=-20&&d.floor>-21);
     const phase=get('segments').rotation.z;
     const rule=get('timing-marks').geometry.attributes.position;
     const vertices=get('segments').geometry.attributes.position;
     // Both the radial slot and the dial's pointer must line up
     // when seen from the commutator end. Box faces have 24 vertices.
     const firstBox=a=>{
      let x=0,y=0;
      for(let j=0;j<24;j++){x+=a.getX(j);y+=a.getY(j)}
      return Math.atan2(y,x);
     };
     const gap=firstBox(vertices)+get('armature').rotation.z+phase;
     assert.ok(Math.abs(firstBox(rule)-gap)<1e-6);
    }
    assert.ok(Math.abs(get('segments').rotation.z-m.timing*Math.PI/180)<1e-8);
    assert.ok(d.floor<0&&Number.isFinite(d.length));
    const a=get('winding').geometry.attributes.position;
    for(let i=0;i<a.count;i++)assert.ok(Math.hypot(a.getX(i),a.getY(i))<m.diameter/2+.1);
    let freed=0;
    get('winding').geometry.addEventListener('dispose',()=>freed++);
    d.dispose();
    assert.equal(freed,1);assert.equal(original.getObjectByName('winding').geometry,race);
    assert.equal(original.rotation.z,phase);
   }
  }
 }finally{delete globalThis.document}
});

test('A stalled display catches up without mistaking queued input for a disconnected pilot or replaying full throttle',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make();
 const push=(local,remote,own,t)=>{
  const sent=[];
  assert.ok(!local.missing(own,t));
  local.submit(own,t,1,.55,0,data=>{
   assert.ok(remote.enqueue(own,data,t));sent.push(data);
  });
  assert.ok(sent.length<=16);
  return sent;
 };
 // Both clients arrive late to the first green frame. After that,
 // one still redraws just once every two seconds for 20 seconds.
 for(let t=12;t<=32;t+=2){
  const data=push(a,b,3,t);
  if(t===12)assert.ok(data.every(p=>p[1]===0));
  else assert.ok(data.slice(0,-1).every(p=>p[1]===0));
  push(b,a,4,t);
  b.drain();a.drain();
 }
 assert.equal(a.tick,32/dt);assert.equal(a.tick,b.tick);
 for(const key of ['v','s','offs','clock','driveTravel'])assert.deepEqual(a.cars.map(c=>c[key]),b.cars.map(c=>c[key]));
 assert.ok(!a.missing(3,41)&&a.missing(3,41.01));
 assert.ok(!a.enqueue(4,[99,1,.55,0],41.2));
 assert.ok(a.missing(3,41.2));
 a.cars[1].finish=31;
 assert.ok(!a.missing(3,90));
});
test('A silent pilot cannot make the local WebRTC queue grow without limit',()=>{
 const q=new HeatQueue([new Session(3),new Session(4)],0);
 let count=0;
 for(let t=0;t<27;t+=.25){
  q.submit(3,t,1,.5,0,()=>{count++});q.drain();
 }
 assert.equal(q.tick,0);
 assert.equal(count,32);
 assert.equal(q.sent(3),8/dt);
});

import {brushLabel,contactKeys} from './contacts.js';
import {brushDisplay} from './brush-view.js';
import {conductance,overrun} from './brake.js';

test('Brush fit follows the selected endbell and motor family, keeping pre-SC53 setups',()=>{
 for(const id of ['prod24','prod32','es24','es32','f132']){
  const ref=tunedProfile(id,null);
  assert.ok(ref.kit.brushes&&!ref.kit.brushes.modified);
  assert.equal(brushLabel(ref.kit),'');
  assert.equal(ref.setupKey,'');
  const noise={spring:'x',preload:999,carbon:'x',shunts:'x'};
  assert.deepEqual(tunedProfile(id,null,noise),ref);
  for(const [frame] of frameList(id)){
   const cfg={frame,drive:frameDrive(id,frame)??'dc'};
   const car=tunedProfile(id,null,{...cfg,shunts:'braid',preload:90});
   const editable=cfg.drive==='dc'&&frame!=='mack';
   assert.equal(!!car.kit.brushes,editable);
   for(const k of contactKeys)assert.equal(Object.hasOwn(car.setup,k),editable);
  }
  const bl=tunedProfile(id,null,{drive:'bldc',spring:'c255',carbon:'k768',shunts:'silver',preload:110});
  assert.equal(bl.kit.brushes,null);
  assert.deepEqual(bl,tunedProfile(id,null,{drive:'bldc'}));
 }
 assert.equal(tunedProfile('prod32',null,{shunts:'braid'}).setupKey,'-t1-shunts-braid');
 assert.equal(tunedProfile('prod24',null,{can:'ps16',carbon:'k476'}).setup.carbon,'std');
 assert.equal(tunedProfile('prod24',null,{carbon:'k768'}).setup.carbon,'c351');
});

test('SC54 sends brush indices and rejects missing and invalid contact settings',()=>{
 for(const id of ['prod24','prod32','es24','es32','f132']){
  const room={model:id,format:'ru',limit:'dc'};
  const cat=catalogue(id);
  const p=tunedProfile(id,null,Object.fromEntries(contactKeys.map(k=>[k,cat[k][1].at(-1)])));
  const packet=packCar(p,'mint');
  assert.deepEqual(readCar(room,packet).profile,p);
  assert.ok(brushLabel(p.kit).includes('SL7219'));
  for(const k of contactKeys){
   const data=packet.slice(),i=3+Object.keys(catalogue(id,p.setup)).indexOf(k);
   data[i]=cat[k][1].length;
   assert.throws(()=>readCar(room,data));
   data.splice(i,1);
   assert.throws(()=>readCar(room,data));
  }
 }
});

test('Brush pressure trades contact loss against drag, heating and carbon wear',()=>{
 const stock=tunedProfile('prod24',null);
 const stiff=tunedProfile('prod24',null,{spring:'c255'});
 const light=tunedProfile('prod24',null,{preload:90});
 assert.equal(stiff.kit.brushes.pressure,1.08);
 const fresh=newMechanics();
 assert.equal(conductance(stock,22,fresh),1);
 assert.ok(conductance(light,22,fresh)<1&&conductance(stiff,22,fresh)>1);
 assert.ok(overrun(light,8)<overrun(stock,8)&&overrun(stiff,8)>overrun(stock,8));
 const cycle=p=>{
  const s=new Session(3,p);s.v=s.wheelSpeed=8;
  for(let i=0;i<600;i++)s.thermal(.5);
  runGear(s.mechanics,p,s.tyres,100,.5,52,0);
  return s;
 };
 const [a,b]=[cycle(stock),cycle(stiff)];
 assert.ok(b.motorTemp>a.motorTemp);
 assert.ok(Math.abs(b.mechanics.carbon/a.mechanics.carbon-1.08)<1e-10);
 assert.ok(b.mechanics.collector>a.mechanics.collector);
 const soft=cycle(tunedProfile('prod24',null,{can:'ps16',carbon:'k768'}));
 const hard=cycle(tunedProfile('prod24',null,{can:'ps16',carbon:'k485'}));
 assert.ok(soft.mechanics.carbon>hard.mechanics.carbon&&soft.mechanics.collector<hard.mechanics.collector);
 const {collector}=soft.mechanics;
 assert.ok(overhaul(soft.mechanics,soft.car,'brushes'));
 assert.equal(soft.mechanics.carbon,0);
 assert.equal(soft.mechanics.collector,collector);
 assert.equal(soft.car.setup.carbon,'k768');
});

test('Brush stand repeats actual drive and braking losses at fixed initial wear',()=>{
 const c=circuit(),p=tunedProfile('prod24',null,{can:'ps16'});
 const wire=tunedProfile('prod24',null,{can:'ps16',shunts:'silver'});
 const copper=tunedProfile('prod24',null,{can:'ps16',shunts:'braid'});
 assert.ok(Math.abs(wire.kit.brushes.bypass-(1-55.08/56.47))<1e-10);
 for(const warm of [false,true]){
  const fresh=bench(p,c,warm),used=bench(p,c,warm,.7),bypass=bench(wire,c,warm,.7);
  assert.ok(used.launch<fresh.launch&&used.braking>fresh.braking);
  assert.ok(bypass.launch>used.launch&&bypass.braking<used.braking);
  assert.equal(bypass.braking,stopBench(wire,c,warm,8,1,.7).braking);
  assert.deepEqual(bypass,bench(copper,c,warm,.7));
 }
 const bl=tunedProfile('prod24',null,{drive:'bldc'});
 assert.deepEqual(bench(bl,c),bench(bl,c,false,.9));
});

test('Sliding carbons retain the contact radius and move the spring and braid on all eight classes',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const p=tunedProfile(id,'black',{drive:'dc',carbon:id==='prod24'?'k476':'slot',shunts:'braid'});
   const car=buildModel(id,'mint',false,'black',false,p.setup);
   const moving=[];
   car.traverse(o=>{if(o.userData.slidingBrush)moving.push(o)});
   const hawk=!!car.getObjectByName('hawk-endbell');
   assert.equal(moving.length,hawk?3:6,id);
   const v=new Vector3();
   for(const amount of [0,.5,1]){
    car.setDamage(intact(),newMechanics({carbon:amount}));
    for(const piece of moving){
     const carbon=/carbon|brushes/.test(piece.name),spring=/spring/.test(piece.name);
     const pos=piece.geometry.attributes.position;
     let radius=Infinity,travel=0,fixed=0;
     for(let i=0;i<pos.count;i++){
      piece.getVertexPosition(i,v);
      const shift=Math.abs(pos.getX(i))-Math.abs(v.x);
      assert.ok(shift>=-1e-6&&shift<1.7,id);
      travel=Math.max(travel,shift);
      radius=Math.min(radius,Math.hypot(v.x,v.y));
      if(carbon?Math.abs(v.x)<2.45:spring?v.y>2.32:v.y<-1.5){
       fixed++;
       assert.equal(shift,0,piece.name);
      }
     }
     assert.ok(fixed>0&&travel>=amount,id+' '+piece.name);
     if(carbon)assert.ok(radius>2.41&&radius<2.44,id);
    }
   }
  }
 }finally{delete globalThis.document}
});

test('Brush comparison is local to the fixture and service leaves the commutator and pickups alone',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es32','prod24','prod32']){
   const p=tunedProfile(id,'black',{shunts:'silver'});
   const car=buildModel(id,'mint',false,'black',false,p.setup);
   const state={damage:{...intact(),brush:.23},mechanics:newMechanics({carbon:.87,collector:.42})};
   car.setDamage(displayCondition(state));
   const part=id==='prod32'?'hawk-brushes':'brush-carbon';
   const weight=root=>root.getObjectByName(part).morphTargetInfluences[0];
   const closed=brushDisplay(car),open=brushDisplay(car,true);
   const copper=car.getObjectByName('commutator');
   assert.notEqual(open.group.getObjectByName('commutator').geometry,copper.geometry);
   assert.equal(weight(open.group),.87);
   open.wear(0);assert.equal(weight(open.group),0);
   open.wear(2);assert.equal(weight(open.group),1);
   assert.equal(weight(car),.87);assert.equal(weight(closed.group),.87);
   assert.equal(state.mechanics.carbon,.87);
   closed.dispose();open.dispose();
   overhaul(state.mechanics,p,'brushes');
   car.setDamage(displayCondition(state));
   assert.equal(weight(car),0);
   assert.equal(state.mechanics.collector,.42);
   assert.equal(state.damage.brush,.23);
  }
  for(const [id,setup] of [['prod24',{drive:'bldc'}],['f132',{frame:'mack'}]]){
   const p=tunedProfile(id,'black',setup),car=buildModel(id,'mint',false,'black',false,p.setup);
   car.setDamage(intact(),newMechanics({carbon:1}));
   car.traverse(o=>assert.ok(!o.userData.slidingBrush));
  }
 }finally{delete globalThis.document}
});

test('Brush pairs stay outside the turning collector, with independent inspection covers and actual spring turns',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,config] of [
   ['prod24',{carbon:'k476',spring:'c255'}],['prod24',{can:'ps16',spring:'fx'}],
   ['es24',{spring:'cam'}],['es32',{spring:'c160'}],['f132',{spring:'d600'}],
   ['prod32',{carbon:'slot'}]
  ]){
   const p=tunedProfile(id,null,{...config,shunts:'silver'});
   const car=buildModel(id,'mint',false,'black',false,p.setup);
   const assembly=car.getObjectByName('motor-assembly'),hawk=id==='prod32';
   const brushes=assembly.children.filter(o=>o.name==='brush-carbon');
   if(hawk)brushes.push(assembly.getObjectByName('hawk-brushes'));
   else{
    assert.equal(brushes.length,2);
    for(const key of ['spring','shunt','cup','hood','screws']){
     const pair=assembly.children.filter(o=>o.name==='brush-'+key);
     assert.equal(pair.length,2);
     if(key==='spring')assert.ok(pair.every(o=>o.userData.turns===p.kit.brushes.turns));
    }
   }
   for(const b of brushes){
    const pts=b.geometry.attributes.position;
    let r=Infinity;
    for(let i=0;i<pts.count;i++)r=Math.min(r,Math.hypot(pts.getX(i),pts.getY(i)));
    assert.ok(r>=2.41&&r<2.44,id+' '+r);
   }
   const name=hawk?'hawk-hoods':'brush-hood';
   const closed=brushDisplay(car),open=brushDisplay(car,true);
   const hood=assembly.getObjectByName(name);
   assert.ok(closed.group.getObjectByName(name).visible&&!open.group.getObjectByName(name)?.visible);
   assert.ok(hood.visible&&closed.group.getObjectByName(name)!==hood);
   const arm=assembly.getObjectByName('armature');
   const turn=arm.rotation.z,poses=brushes.map(o=>o.rotation.z);
   car.setWheelTravel(.023);
   assert.notEqual(arm.rotation.z,turn);
   assert.deepEqual(brushes.map(o=>o.rotation.z),poses);
   let count=0;
   hood.geometry.addEventListener('dispose',()=>count++);
   closed.dispose();open.dispose();assert.equal(count,0);
  }
 }finally{delete globalThis.document}
});

import {connection as directRoom} from './link.js';
test('Exiting directly queues one leave message and ignores late race data, an error never sends a leave',async()=>{
 const saved=globalThis.RTCPeerConnection,packets=[],channels=[];
 class LocalPeer{
  createDataChannel(label){
   const ch={label,readyState:'open',send:s=>packets.push(JSON.parse(s)),close(){this.closed=true;this.onclose()}};
   channels.push(ch);return ch;
  }
  async setLocalDescription(){
   this.localDescription={type:'offer',sdp:'v=0\r\na=candidate:1 1 UDP 1 127.0.0.1 9000 typ host\r\n'};
   this.iceGatheringState='complete';
  }
  close(){this.closed=true}
 }
 globalThis.RTCPeerConnection=LocalPeer;
 try{
  let errors=0;
  const make=()=>directRoom(false,assert.fail,()=>{},()=>errors++);
  const a=make();await a.offer();
  a.close(true);a.close(true);
  channels[0].onmessage({data:'{"t":"ready"}'});channels[0].onerror();
  assert.equal(errors,0);
  assert.deepEqual(packets,[{t:'leave'}]);
  const b=make();await b.offer();channels[1].onerror();b.close();
  assert.equal(errors,1);assert.equal(packets.length,1);
  assert.equal(channels[1].closed,true);
  await new Promise(resolve=>setTimeout(resolve,560));
  assert.equal(channels[0].closed,true);
  assert.equal(errors,1);
 }finally{if(saved===undefined)delete globalThis.RTCPeerConnection;else globalThis.RTCPeerConnection=saved}
});

test('Exiting a nickname room releases its name and only notifies admitted peers',async()=>{
 let server,resolve;
 const ready=new Promise(r=>resolve=r),sent=[];
 class Peer extends EventEmitter{
  constructor(){super();server=this;queueMicrotask(()=>this.emit('open'))}
  disconnect(){this.offline=true;this.emit('disconnected')}
  destroy(){this.destroyed=true}
 }
 const room=online({host:true,owner:'Пилот'},{
  ready:resolve,fail:assert.fail,canJoin:()=>true,cancel(){},admit(){},
  ask:(p,accept)=>{if(p.name==='А')accept(true)},left:assert.fail,receive:assert.fail
 },async()=>({Peer}));
 await ready;
 for(const name of ['А','Б']){
  const ch=Object.assign(new EventEmitter(),{open:true,label:'slotcar-54',serialization:'raw',
   dataChannel:{bufferedAmount:0},send:s=>sent.push([name,JSON.parse(s)]),close(){this.emit('close')}});
  server.emit('connection',ch);ch.emit('open');ch.emit('data',JSON.stringify({t:'knock',name}));
 }
 room.close(true);room.close(true);
 assert.ok(server.offline);
 assert.deepEqual(sent,[['А',{t:'leave'}]]);
 await new Promise(resolve=>setTimeout(resolve,560));
 assert.ok(server.destroyed);
});

import {axialKeys,axialLabel,hotPlay,bearingDrag} from './axial.js';
import {axialDisplay} from './bearing-view.js';

test('Motor supports follow the actual shaft, protect old records and stay off sealed and brushless cars',()=>{
 for(const id of ['prod24','prod32','es24','es32','f132']){
  const p=tunedProfile(id,null);
  assert.equal(p.setupKey,'');
  assert.equal(axialLabel(p.kit),'');
  assert.equal(bearingDrag(p,8,90),0);
  assert.ok(p.kit.axial);
  for(const key of axialKeys)assert.ok(key in p.setup);
  const bl=tunedProfile(id,null,{drive:'bldc',driveSeat:'d606',coverShim:100});
  assert.equal(bl.kit.axial,null);
  assert.ok(axialKeys.every(key=>!(key in bl.setup)));
 }
 const falcon=tunedProfile('f132',null,{frame:'mack',driveShim:180});
 assert.equal(falcon.kit.axial,null);
 for(const id of ['es24','es32','f132']){
  for(const key of catalogue(id).rotor[1])for(const shaft of [1.25,1.5,2]){
   const p=tunedProfile(id,null,{rotor:key,shaft,driveSeat:'d606',coverSeat:'m764'});
   const k=p.kit.axial;
   for(const b of [k.cover,k.drive])assert.equal(b.bore,p.setup.shaft);
   assert.equal(k.drive.key==='d606',p.setup.shaft===2);
   assert.equal(k.cover.key==='m764',p.setup.shaft===1.5);
  }
 }
});

test('End stops retain running clearance and distinguish thrust from the amount of free travel',()=>{
 const make=(coverShim,driveShim,id='prod24')=>tunedProfile(id,null,{coverShim,driveShim}).kit.axial;
 const m=make(76,100);
 assert.deepEqual([m.gapCover,m.gapDrive,m.shift,m.play],[124,100,0,224]);
 const left=make(76,300),right=make(300,76);
 assert.deepEqual([left.gapCover,left.gapDrive,left.shift,left.play],[24,0,-100,24]);
 assert.deepEqual([right.gapCover,right.gapDrive,right.shift,right.play],[0,24,100,24]);
 assert.ok(hotPlay(left,80)<left.play&&hotPlay(left,80)>0);
 assert.equal(make(300,300).right,0);
 assert.equal(make(300,76,'prod32').right,0);
 assert.equal(make(180,100,'prod32').shift,45);
 assert.equal(make(100,180,'prod32').shift,0);
 for(const id of ['prod24','prod32','es24','es32','f132']){
  for(const coverShim of catalogue(id).coverShim[1]){
   const opts=catalogue(id,{coverShim});
   for(const driveShim of opts.driveShim[1]){
    const b=make(coverShim,driveShim,id);
    assert.ok(b.play>=20&&b.gapCover>=0&&b.gapDrive>=0);
    assert.equal(b.gapCover+b.gapDrive,b.play);
   }
  }
 }
});

test('SC54 validates both motor supports and washer stacking before accepting a grid or a matching opponent',()=>{
 for(const id of ['prod24','prod32','es24','es32','f132']){
  const room={model:id,format:'ru',limit:'dc'};
  const p=tunedProfile(id,null,{shaft:2,driveSeat:'d606',coverSeat:'grw',coverShim:100,driveShim:180});
  assert.ok(axialLabel(p.kit).includes('Dubick 606'));
  assert.ok(equipmentLine(p).includes('Dubick 606'));
  const opts=catalogue(id,p.setup);
  const pack=packCar(p,'mint');
  assert.deepEqual(readCar(room,pack).profile,p);
  for(const key of axialKeys){
   const bad=pack.slice();
   bad[3+Object.keys(opts).indexOf(key)]=opts[key][1].length;
   assert.throws(()=>readCar(room,bad));
  }
  const guest=opponent(p,1,'motor',true);
  assert.deepEqual(guest.kit.axial,p.kit.axial);
 }
});

test('Washer preload affects coasting, bearing life and temperature while the stock curve stays calibrated',()=>{
 const c=circuit(),p=tunedProfile('prod24',null);
 const build=extra=>tunedProfile('prod24',null,{driveSeat:'d606',coverSeat:'d606',...extra});
 const free=build({coverShim:100,driveShim:100}),tight=build({coverShim:300,driveShim:76});
 const fresh=bench(p,c,true),a=bench(free,c,true),b=bench(tight,c,true);
 assert.ok(a.peak>fresh.peak&&fresh.peak>b.peak&&b.temperature>a.temperature);
 assert.ok(bearingDrag(tight,8,80)>bearingDrag(tight,8,22));
 assert.equal(bearingDrag(tight,0,80),0);
 const stop=q=>stopBench(q,c,false,8);
 assert.ok(stop(tight).coasting<stop(free).coasting&&stop(tight).detached<stop(free).detached);
 const wear=q=>{
  const m=newMechanics();
  runGear(m,q,new TyreSet('prod24',q.setup),500,.6,80,0);return m;
 };
 const worn=wear(tight);
 assert.ok(worn.bearing>wear(free).bearing);
 const old=worn.carbon;overhaul(worn,tight,'bearings');
 assert.equal(worn.bearing,0);assert.equal(worn.carbon,old);
 assert.equal(tight.kit.axial.shift,100);
});

test('The inspection jig moves the shaft between stationary supports and its washers meet both inner races',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['prod24','prod32','es24','es32','f132']){
   const p=tunedProfile(id,null,{shaft:2,driveSeat:'d606',coverSeat:'grw',coverShim:100,driveShim:180});
   const car=buildModel(id,'mint',false,'black',false,p.setup),shaft=car.getObjectByName('motor-assembly');
   car.updateMatrixWorld(true);
   const pin=shaft.getObjectByName('drive-pinion'),spindle=shaft.getObjectByName('motor-spindle');
   const original=[pin.position.z,spindle.position.z];
   const k=p.kit.axial,seats=[],positions=[];
   const near=(a,b)=>assert.ok(Math.abs(a-b)<.002,id+' '+a+' != '+b);
   for(const mode of ['axialCover','axialRest','axialDrive','axialParts']){
    const jig=axialDisplay(car,p,mode),g=jig.group;
    g.updateMatrixWorld(true);
    const get=n=>g.getObjectByName(n);
    const box=n=>new Box3().setFromObject(get(n),true);
    if(mode!=='axialParts'){
     const x=mode==='axialCover'?k.lo:mode==='axialDrive'?k.hi:k.shift;
     const a=box('cover-bearing'),b=box('drive-bearing');
     near(1000*(a.max.x-a.min.x),k.cover.width);
     near(1000*(b.max.x-b.min.x),k.drive.width);
     near(1e6*(box('cover-washer').min.x-a.max.x),x-k.lo);
     near(1e6*(b.min.x-box('drive-washer').max.x),k.hi-x);
     seats.push(a.min.x);positions.push(box('motor-spindle').min.x);
     const comm=box('commutator');
     assert.ok(comm.min.x>a.max.x&&comm.max.x<b.min.x);
    }else{
     assert.ok(get('cover-washer').parent===g&&get('drive-washer').parent===g);
     assert.equal(get('drive-bearing').userData.od,6);
    }
    jig.dispose();
   }
   near(1e6*(seats[2]-seats[0]),0);
   near(1e6*(positions[2]-positions[0]),k.play);
   assert.deepEqual([pin.position.z,spindle.position.z],original);
   const cover=shaft.getObjectByName('cover-bearing');
   car.setWheelTravel(.0007);
   assert.equal(cover.getObjectByName('outer-race').rotation.z,0);
   assert.equal(cover.getObjectByName('inner-race').rotation.z,pin.rotation.z);
   const fraction=cover.getObjectByName('balls').rotation.z/pin.rotation.z;
   assert.ok(fraction>0&&fraction<1&&Math.abs(fraction-cover.userData.orbit)<1e-10);
   assert.equal(Math.sign(pin.rotation.z),id==='f132'?-1:1);
   assert.equal(cover.getObjectByName('balls').rotation.z,cover.getObjectByName('cage').rotation.z);
  }
 }finally{delete globalThis.document}
});

test('Orsk Cup snake has a tighter entry and deeper middle U on all eight slots',()=>{
 const course=circuit('orsk');
 assert.equal(course.lanes,8);
 for(let i=0;i<8;i++){
  const path=lane(i,course),shift=(i-3.5)*.12;
  // Walk the snake in race order. Locate the crowns independently of lap length.
  const turns=[];
  let prev=path.at(3.98),p=path.at(3.99);
  for(let n=400;n<1900;n++){
   const next=path.at(n/100);
   if((p[2]-prev[2])*(next[2]-p[2])<0&&p[0]<-1.6)turns.push(p);
   prev=p;p=next;
  }
  assert.equal(turns.length,3,'slot '+i);
  const [a,b,c]=turns;
  assert.ok(a[0]<b[0]&&b[0]<c[0]);
  assert.ok(Math.abs((b[0]-a[0])-1.934)<.02);
  assert.ok(Math.abs((c[0]-b[0])-2.143)<.02);
  assert.ok(Math.abs(a[2]-c[2]-.156)<.01);
  assert.ok(Math.abs(b[2]+shift-.400)<.01);
 }
});

test('ES-32U uses §4.8 for an open body and the Hawk with a free gear pair',()=>{
 const model='junior32',room={model,format:'ru',limit:'any'};
 const pair={module:.35,pinion:7,spur:37};
 assert.ok(tunedProfile('prod32',null,pair).kit.issues.some(x=>x.includes('4.3.9')));
 assert.deepEqual(frameList(model).map(([id])=>id).sort(),['c1','c5','parma']);
 for(const [frame] of frameList(model))for(const arm of ['m3','ps','hk']){
  const p=tunedProfile(model,null,{...pair,frame,arm,endbell:arm==='m3'?'m3e':'ps4011'});
  assert.equal(p.setup.pinion,7);assert.equal(p.setup.arm,arm);
  assert.equal(p.wheels.axle,2.36);assert.ok(p.wheels.solid&&p.wheels.bushings);
  assert.deepEqual(p.kit.issues,[]);
  assert.ok(p.kit.checks.every(r=>!/^4\.[34]\./.test(r.section)));
  assert.deepEqual(readCar(room,packCar(p,'lime')).profile,p);
  for(const [part,value] of [['cockpit',29.9],['archLow',13.49],['archHigh',17.51],['rollBar',23.99],['shellLength',142.1]]){
   const rows=technicalChecks(model,p.setup,p.kit,p.wheels,{...p.wind,[part]:value});
   assert.ok(rows.some(r=>r.section==='4.8.2'&&r.issue),part);
  }
  for(let i=0;i<7;i++)assert.deepEqual(opponent(p,i,'field',true).kit.issues,[]);
 }
 const b=tunedProfile(model,null,{drive:'bldc'}),packet=packCar(b,'lime');
 assert.equal(allowedRoom({...room,limit:'bldc'}),false);
 assert.throws(()=>readCar(room,packet),/inspection/);
 assert.equal(readCar({...room,format:'club'},packet).profile.setup.drive,'bldc');
});

test('ES-32U has a sixth foam well and leaves saved empty desks empty',()=>{
 assert.equal(spareClass(5),undefined);assert.equal(spareClass(6),'junior32');
 assert.equal(slots.length,8);assert.equal(spareClass(7),'junior24');assert.equal(spareClass(8),'g7');
 globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})};
 try{
  const box=tray(slots.map(id=>tunedProfile(id)),'junior32',()=>Object.assign(new Group(),{showChassis(){}}));
  let edge=-308;
  for(const id of slots){
   const well=box.children.find(n=>n.userData.well===id);
   assert.equal(well.position.x-well.userData.wellWidth/2,edge);
   edge+=well.userData.wellWidth;
  }
  assert.equal(edge,308);
 }finally{delete globalThis.document}
});

import {hallDoors,doorPose,hallScale} from './hall-plan.js';
test('All eight entrances have a recessed leaf, continuous jamb and a break in the skirting',()=>{
 let count=0;
 for(const id of ['orsk','ufa','anaconda','umelets','kuznetsk']){
  const course=circuit(id),{sx,sz}=hallScale(course),root=new Group();
  hall(root,()=>{},course);root.updateMatrixWorld(true);
  const club=root.getObjectByName('club-interior');
  for(const d of hallDoors(id)){
   const [x,z,a]=doorPose(d,sx,sz);
   function depth(u,h){
    const p=new Vector3(x+.12*Math.sin(a)+u*Math.cos(a),h-.76,z+.12*Math.cos(a)-u*Math.sin(a));
    const inward=new Vector3(-Math.sin(a),0,-Math.cos(a)).transformDirection(club.matrixWorld);
    const ray=new Raycaster(club.localToWorld(p),inward,0,.26);
    const hit=ray.intersectObject(club,true)[0];
    assert.ok(hit,id+' opening at '+d.at);
    return .12-hit.distance;
   }
   for(const u of [-.35,0,.35]){
    for(const h of [.07,.57,1.96])assert.ok(Math.abs(depth(u,h)+.024)<.0001,[id,d.at,u,h,depth(u,h)]);
   }
   for(const s of [-1,1]){
    assert.ok(Math.abs(depth(.503*s,.66)-.015)<.0001);
    assert.ok(Math.abs(depth(.55*s,.66))<.0001);
    assert.ok(Math.abs(depth(.55*s,.07)-.018)<.0001);
   }
   assert.ok(Math.abs(depth(0,2.088)-.015)<.0001);
   count++;
  }
 }
 assert.equal(count,8);
});

import {boardPlans} from './laminate-frame.js';
test('ES-24U keeps the centre solid except for the guide and motor and uses full FR4 bridges',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const frame of ['one','split','kolhoza']){
   const p=tunedProfile('junior24',null,{frame}),plan=boardPlans(frame),glass=p.kit.laminate;
   assert.equal(glass.parts,frame==='one'?2:3);
   assert.equal(plan.filter(a=>a.name!=='strap').length,glass.parts);
   assert.equal(plan[0].holes.length,2);
   assert.ok(plan.slice(1).every(a=>a.holes.length===0));
   assert.ok(plan.every(a=>a.gauge===glass.gauge&&a.gauge<=2.2));
   for(const {x,width} of glass.bridges){
    const part=plan.find(a=>['strap','wrap'].includes(a.name)&&a.outline.some(([u])=>Math.abs(u-x-width/2)<.01));
    assert.ok(width>=4&&part);
    const xs=part.outline.filter(([u])=>Math.abs(u-x)<=width/2+.001).map(pt=>pt[0]);
    assert.ok(Math.abs(Math.max(...xs)-Math.min(...xs)-width)<1e-6);
   }
   const car=buildModel(p.id,'mint',false,'black',false,p.setup);
   let ferrites=0;
   car.traverse(o=>{
    if(o.name==='ferrite')ferrites++;
    if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
   });
   assert.equal(ferrites,2);
  }
 }finally{delete globalThis.document}
});

test('ES-24U checks Russian admission and keeps motor and frame through SC54',()=>{
 const model='junior24',room={model,format:'ru',limit:'any'};
 const stock=tunedProfile(model);
 assert.deepEqual([stock.setup.module,stock.setup.pinion,stock.setup.spur],[.4,8,35]);
 assert.equal(stock.wheels.axle,2.36);
 assert.ok(stock.wheels.solid&&!stock.wheels.bushings);
 for(const frame of ['one','split','kolhoza'])for(const can of ['ps16','d16'])for(const [module,pinion,spur] of [[.3,8,43],[.35,7,37],[.4,8,35]]){
  const p=tunedProfile(model,null,{frame,can,module,pinion,spur});
  assert.deepEqual(p.kit.issues,[]);
  assert.deepEqual([p.setup.frame,p.setup.can,p.setup.module,p.setup.pinion,p.setup.spur],[frame,can,module,pinion,spur]);
  assert.deepEqual(readCar(room,packCar(p,'lime')).profile,p);
 }
 for(let i=0;i<7;i++)assert.deepEqual(opponent(stock,i,'field',true).kit.issues,[]);
 const {kit,wheels,wind,setup}=stock;
 function reject(section,change={},w={},body={}){
  assert.ok(technicalChecks(model,setup,{...kit,...change},{...wheels,...w},{...wind,...body}).some(r=>r.section===section&&r.issue),section);
 }
 reject('4.9.4',{laminate:{...kit.laminate,gauge:2.21}});
 reject('4.9.4',{laminate:{...kit.laminate,bridges:[{width:3.99}]}});
 reject('4.9.5',{can:{...kit.can,magnet:{material:'neo',segments:4}}});
 reject('4.9.6',{axial:{...kit.axial,drive:{od:6.1}}});
 reject('4.9.7',{},{solid:false});
 reject('4.9.7',{},{spindle:{...wheels.spindle,channel:1.52}});
 reject('4.9.2',{},{axle:2.35});
 for(const bad of [{sideWindow:39.9},{roof:25.9},{shellLength:165.1},{archHigh:18.1},{archLow:14.9}])reject('4.9.3',{},{},bad);
 const b=tunedProfile(model,null,{drive:'bldc',unit:'p9'}),packet=packCar(b,'lime');
 assert.ok(!b.kit.can&&b.kit.brushless);
 assert.equal(allowedRoom({...room,limit:'bldc'}),false);
 assert.throws(()=>readCar(room,packet),/inspection/);
 assert.equal(readCar({...room,format:'club'},packet).profile.setup.unit,'p9');
});

test('ES-24U ProSlot windings change load, speed and thermal response at the same ratio',()=>{
 const [a,b]=['ps16','d16'].map(can=>tunedProfile('junior24',null,{can}));
 assert.equal(a.ratio,b.ratio);
 assert.deepEqual([a,b].map(p=>[p.kit.can.turns,p.kit.can.gauge,p.kit.can.timing]),[[60,28,30],[70,30,30]]);
 assert.ok(b.kit.can.resistance>a.kit.can.resistance);
 assert.ok(a.power>b.power&&a.power/a.emf>b.power/b.emf);
 const hot=p=>{
  const session=new Session(3,p);
  for(let i=0;i<2400;i++)session.thermal(.68);
  return session.motorTemp;
 };
 assert.ok(hot(a)>hot(b));
});

import {wingFrame} from './wing-spec.js';
import {wingCut,wingFittings,wingMetal} from './wing-plate.js';

test('M531R milled windows, fork and bearing bores stay open in the actual stampings',()=>{
 const {shape,holes}=wingCut('m531r');
 const {braces,posts}=wingFittings('m531r',9.652);
 assert.equal(holes.length,4);
 assert.equal(posts.length,2);
 assert.notDeepEqual(posts[0].shape,posts[1].shape);
 assert.equal(braces.length,1);
 const area=loop=>Math.abs(loop.reduce((s,[x,y],i)=>{
  const [a,b]=loop[(i+1)%loop.length];return s+x*b-y*a;
 },0))/2;
 function face(outline,windows,thickness){
  const g=stamping(outline,windows,thickness,0);
  const p=g.attributes.position;
  let actual=0;
  for(let i=0;i<p.count;i+=3){
   const tri=[i,i+1,i+2];
   if(tri.every(j=>p.getY(j)>thickness-.0001))actual+=area(tri.map(j=>[p.getX(j),p.getZ(j)]));
  }
  g.dispose();
  const nominal=area(outline)-windows.reduce((sum,h)=>sum+area(h),0);
  assert.ok(Math.abs(actual-nominal)<.001,actual+' / '+nominal);
  return actual*thickness;
 }
 const blank=face(shape,holes,25.4*.063);
 const steel=posts.reduce((s,p)=>s+face(p.shape,[p.bore],p.gauge),0)+face(braces[0],[],.72);
 assert.ok(Math.abs(blank*.0027+steel*.00785-wingMetal('m531r').grams)<.00001);
});

test('M531R guide pressure follows the metal moment about the axle, including a shorter support span',()=>{
 const wide=wingMetal('wide'),omo=wingMetal('m531r');
 assert.ok(omo.base<wide.base&&omo.pillars>wide.pillars);
 const a=tunedProfile('g7'),b=tunedProfile('g7',null,{frame:'m531r'});
 assert.equal(a.setup.frame,'wide');
 assert.ok(Math.abs(b.weight-a.weight-(omo.grams-wide.grams))<1e-8);
 const load=p=>p.weight*p.guideShare;
 assert.ok(load(b)>load(a));
 const moment=p=>load(p)*wingFrame(p.setup.frame).lead;
 assert.ok(Math.abs(moment(b)-moment(a)-(omo.moment-wide.moment))<1e-8);
 assert.ok(Math.abs(b.pitchHeight*b.weight-a.pitchHeight*a.weight-(omo.vertical-wide.vertical))<1e-8);
 assert.notEqual(a.setupKey,b.setupKey);
});
test('G-7 §4.11 checks the clear lip, wheel and two interceptor stations independently',()=>{
 const stock=tunedProfile('g7');
 assert.equal(stock.wind.rear,60);
 assert.equal(stock.wind.interceptor,47.28);
 assert.equal(stock.wind.frontDisc,13.2);
 for(const [key,value] of Object.entries({rear:63.6,interceptor:50.9,spoiler:13.1,frontDisc:12.6,shellLength:200.1})){
  const rows=technicalChecks('g7',stock.setup,stock.kit,stock.wheels,{...stock.wind,[key]:value});
  assert.deepEqual(rows.filter(r=>r.issue).map(r=>r.section),['4.11.2'],key);
 }
 for(const frame of ['wide','narrow','m531r']){
  const opts={model:'g7',format:'ru',limit:'any'};
  for(const drive of ['dc','bldc']){
   assert.ok(allowedRoom({...opts,limit:drive}));
   for(const motor of drive==='dc'?[{rotor:'g330',segments:24,timing:42},{rotor:'g350',segments:20,timing:30}]:
     catalogue('g7',{drive}).unit[1].map(unit=>({unit}))){
    const p=tunedProfile('g7',null,{frame,wing:'high',spoiler:12.7,drive,...motor});
    for(const [key,x] of Object.entries({frame,drive,...motor}))assert.equal(p.setup[key],x);
    assert.deepEqual(inspection(opts,p),[]);
    assert.deepEqual(readCar(opts,packCar(p,'mint')).profile,p);
   }
  }
  const short=tunedProfile('g7',null,{frame,spoiler:8}),long=tunedProfile('g7',null,{frame,spoiler:12.7});
  assert.ok(airReading(long,15).front>airReading(short,15).front&&long.wind.drag>short.wind.drag);
  assert.ok(long.wind.balance>short.wind.balance);
  assert.equal(short.wind.rear,long.wind.rear);
  assert.equal(inspection(opts,tunedProfile('g7',null,{frame,clearance:.6})).length,1);
 }
});

test('G-7 physical chassis lead, collision limits and interceptor profile match the viewed meshes',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [frame,inch,thickness] of [['wide',4.409,.063],['narrow',3.850,.080],['m531r',4.110,.063]]){
   for(const [drive,segments,spoiler,unit] of [['dc',20,8],['dc',24,10],['bldc',0,12.7],['bldc',0,10,'p20']]){
    const p=tunedProfile('g7',null,{frame,drive,segments,spoiler,unit,wing:'high'});
    const m=buildModel('g7','mint',false,'black',false,p.setup);
    const origin=o=>o.getWorldPosition(new Vector3()).x;
    const lead=origin(m.guide)-origin(m.getObjectByName('rear-wheels'));
    assert.ok(Math.abs(lead-inch*.0254)<1e-8);
    assert.ok(Math.abs(new Session(0,p).wheelbase-lead)<1e-8);
    assert.equal(wingFrame(frame).thickness,thickness*25.4);
    // The saddle follows the thickness, the shaft remains at axle height.
    const shaft=m.getObjectByName('motor-assembly');
    assert.equal(shaft.parent.position.y,m.getObjectByName('rear-axle').position.y);
    const mounts=shaft.children.filter(o=>o.name===(drive==='dc'?'motor':'outrunner-bracket'));
    const sole=Math.min(...mounts.map(o=>{
     o.geometry.computeBoundingBox();
     return o.position.y+o.geometry.boundingBox.min.y;
    }));
    assert.ok(Math.abs(sole+shaft.parent.position.y-(.8+thickness*25.4+.03))<1e-5,frame+' '+drive+' '+sole);
    if(drive==='bldc'){
     if(unit)assert.equal(p.setup.unit,unit);
     const points=mounts[0].geometry.attributes.position;
     const v=new Vector3(),seat=shaft.parent;
     let reach=-Infinity;
     for(let i=0;i<points.count;i++){
      v.fromBufferAttribute(points,i).applyEuler(shaft.rotation).multiply(seat.scale).add(seat.position);
      reach=Math.max(reach,v.z);
     }
     assert.ok(Math.abs(reach-13.25)<1e-4);
    }
    const poles=m.getObjectsByProperty('name','field-segments');
    assert.deepEqual(poles.map(o=>o.userData.count),segments?[segments/2,segments/2]:[]);
    assert.equal(!!m.getObjectByName('esc'),drive==='bldc');
    const box=new Box3(),v=new Vector3();
    let ahead=0,clear=false;
    m.updateMatrixWorld(true);
    m.traverse(o=>{
     if(!o.isMesh||['shadow','frame-contact'].includes(o.name))return;
     if(o.material.name==='clear-interceptors')clear=o.material.transparent&&o.material.opacity<.5;
     const pos=o.geometry.attributes.position;
     for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).multiplyScalar(1000);
      if(Math.abs(v.x-42.5)<.001)ahead=Math.max(ahead,v.y);
      box.expandByPoint(v);
     }
    });
    const [l,w,c]=bodyBox(p);
    for(const [actual,mm] of [[box.max.x,84+spoiler],[box.min.x,-85.19],[box.max.x,(l+c)*1000],[box.min.x,(c-l)*1000],
     [box.max.z,w*1000],[box.min.z,-w*1000],[ahead,p.wind.interceptor],[box.max.y,p.wind.rear],[box.max.x-box.min.x,p.wind.shellLength]]){
     assert.ok(Math.abs(actual-mm)<.001,[frame,drive,actual,mm].join('/'));
    }
    assert.ok(clear);
   }
  }
 }finally{delete globalThis.document}
});

test('G-7 §2.4.5 scores both starts, handles absence, ranks ties and resumes on the original lane',()=>{
 const cfg={course:'ufa',russian:true,model:'g7',count:6,lane:6,level:2,qual:120,duration:60};
 const car=tunedProfile('g7'),course=circuit('ufa'),storage=layoutStorage();
 const first=createSeries(cfg,()=>.999);
 const heat=new TimedHeat(first,course,car,[freshLanes()],cleanRun);
 assert.equal(heat.remaining,60);
 assert.match(raceLabel(heat),/1\/2/);
 const post=(heat,groups)=>{
  for(const [i,times] of groups.entries()){
   const s=heat.sessions[i];s.laps=times.map(time=>({time}));
   if(times.length){s.s=.6*s.track.length;s.started=true;s.clock=60;s.lapStart=58;s.lapOffs=1;s.tyres.advance(60)}
  }
  heat.complete();
 };
 post(heat,[[4.8,4.0],[4.0,4.6],[],[4.4],[],[]]);
 assert.equal(first.phase,'qual');assert.equal(first.round,1);
 assert.ok(first.pilots.every(p=>p.seed==null));
 assert.deepEqual(heat.rows().map(r=>r.id),[1,0,3,2,4,5]);
 assert.ok(saveCup(first,[freshLanes()],storage));
 const {series,banks}=loadCup(storage);
 const again=new TimedHeat(series,course,car,banks,cleanRun);
 assert.match(raceLabel(again),/2\/2/);
 assert.equal(again.remaining,60);
 assert.ok(again.sessions.every(s=>s.s===-.24&&!s.started&&s.lapOffs===0&&s.index===heat.player.index));
 assert.equal(again.player.tyres.seconds,60);
 assert.equal(again.rows().find(r=>r.id===0).best,4);
 post(again,[[4.2],[4.3],[3.9],[],[],[]]);
 assert.deepEqual(again.rows().map(r=>r.id),[2,0,1,3,4,5]);
 assert.equal(series.phase,'final');assert.equal(series.round,0);
 assert.deepEqual(series.pilots.map(p=>p.seed),[2,3,1,4,5,6]);
 assert.ok(series.pilots.every(p=>p.score.laps===0&&p.score.best==null&&p.score.part===0));
 const csv=protocol(series).slice(1).split('\r\n').map(s=>s.slice(1,-1).split('";"'));
 assert.equal(csv.length,13);
 assert.deepEqual(csv.slice(7).map(r=>r[3]),again.rows().map(r=>r.name));
 const me=csv.filter(r=>r[3]===series.pilots[0].name);
 assert.deepEqual(me.map(r=>[r[1],r[7],r[13]]),[['1','4,000','4,800 4,000'],['2','4,000','4,200']]);
 assert.equal(series.pilots[0].history[1].stint,1.6);
});
test('G-7 §2.4.1 runs for two distinct minutes at 240 Hz, preserving one free club attempt',()=>{
 const cfg={course:'orsk',model:'g7',count:8,lane:1,level:1,qual:120,duration:60};
 for(const russian of [true,false]){
  const series=createSeries({...cfg,russian},cleanRun);
  for(let k=0;k<(russian?2:1);k++){
   const h=new TimedHeat(series,circuit('orsk'),tunedProfile('g7'),[freshLanes()],cleanRun);
   const length=russian?60:120;
   assert.equal(h.remaining,length);
   for(let j=0;j<(3+length)*240-1;j++)h.step(0,.55,0);
   assert.ok(!h.results);assert.equal(h.remaining,1);
   h.step(0,.55,0);assert.ok(h.results);assert.equal(h.remaining,0);
   assert.ok(h.sessions.slice(1).every(s=>s.laps.length));
   assert.equal(series.phase,russian&&!k?'qual':'final');
  }
  assert.equal(series.pilots[0].history.length,russian?2:1);
  assert.equal(series.pilots[0].score.laps,0);
 }
});

import {youthClasses,youthCalendar,youthGrid} from './youth.js';
const juniorData=async()=>JSON.parse(await readFile(new URL('../docs/youth-0440/ru-2026-apr-u14.json',import.meta.url),'utf8'));
test('U14 uses the published April fields, two group finals and eligible equipment in all five classes',async()=>{
 const state=career.newCareer('u14');state.short=false;
 const data=await juniorData();
 assert.equal(career.scheduleFor(state).length,5);
 assert.throws(()=>career.startCareer(state,'prod32','prod32'),/entry/);
 assert.equal(state.entries.u14,undefined);
 for(const [i,spec] of data.classes.entries()){
  const current=career.nextEvent(state);
  assert.equal(current.model,spec.id);
  assert.equal(current.date,spec.day+' апреля');
  const {series,banks}=career.startCareer(state,'prod32','junior24');
  const {config,pilots}=series;
  assert.equal(config.qual,60);assert.equal(config.duration,60*spec.minutes);
  assert.equal(config.count,spec.participants);assert.equal(config.laneCount,8);
  assert.equal(config.course,'anaconda');
  assert.equal(new Set(pilots.map(p=>p.name)).size,config.count);
  assert.deepEqual(pilots.map(p=>p.name),career.careerNames(state,spec.id));
  const levels=config.opponents.slice(1).map(s=>s.level);
  assert.equal(new Set(levels).size,levels.length);
  assert.ok(levels.every(v=>v>=0&&v<=2));
  for(const s of config.opponents.slice(1))assert.deepEqual(tunedProfile(spec.id,s.tyres,s.setup).kit.issues,[]);
  assert.deepEqual(stagesRU(config),['final']);
  const heat=new TimedHeat(series,circuit(config.course),career.careerCar(state,spec.id),banks,cleanRun);
  heat.sessions.forEach((s,j)=>s.laps=[{time:5+j/100}]);heat.complete();
  assert.equal(series.phase,'final');
  assert.deepEqual(series.groups.map(g=>g.length),[8,config.count-8]);
  state.results.push({order:series.groups.flat(),index:i});
 }
 assert.equal(career.nextEvent(state),undefined);
 assert.ok(career.nextSeason(state));assert.equal(state.season,2);
 assert.equal(state.archives[0].teamPlaces.length,1);
 assert.equal(state.omit,undefined);assert.deepEqual(state.entries,{});
 assert.equal(career.nextEvent(state).model,'prod24');
});
test('U14 all 20 class choices give four distinct stable team pilots and at most one nominee per class',()=>{
 for(const chosen of youthClasses)for(const omit of youthClasses.filter(m=>m!==chosen)){
  const s=career.newCareer('u14');s.entries.u14=chosen;s.omit=omit;
  const lineups=Array.from({length:6},()=>[]);
  for(const model of youthClasses){
   const {numbers,ids}=youthGrid(s,model);
   assert.equal(numbers.length,youthCalendar.find(r=>r.model===model).count);
   assert.equal(new Set(numbers).size,numbers.length);
   const entered=ids.filter(id=>id!==null);assert.equal(entered.length,new Set(entered).size);
   assert.equal(ids[0]===0,model===chosen);assert.equal(ids[0]===null,model===omit);
   for(const [team,id] of ids.entries())if(id!==null)lineups[team].push(numbers[id]);
  }
  assert.deepEqual(lineups.map(l=>new Set(l).size),[4,4,4,4,3,1]);
  assert.equal(new Set(lineups.flat()).size,20);
 }
});
test('U14 anonymous results reproduce the 30 published team cells and all six totals, counting nominees only',async()=>{
 const data=await juniorData(),s=career.newCareer('u14');
 s.entries.u14='prod24';s.omit='f132';s.name='-Пилот';
 assert.deepEqual(data.teamColumns.slice(0,-1),youthClasses);
 for(const [index,spec] of data.classes.entries()){
  const col=youthClasses.indexOf(spec.id),order=Array(spec.participants).fill(-1);
  const {ids}=youthGrid(s,spec.id);
  for(const [team,id] of ids.entries())if(id!==null){
   const rank=data.table1.indexOf(data.scores[team][col]);
   order[spec.teamNomineePlacements[rank]-1]=id;
  }
  const rest=order.map((_,i)=>i).filter(i=>!order.includes(i));
  s.results.push({index,order:order.map(id=>id<0?rest.shift():id),short:false});
 }
 const rows=career.teamTable(s,'u14');
 assert.deepEqual(rows.map(t=>[...t.cells.map(c=>c.pts),t.total]),data.scores);
 assert.deepEqual(rows.map(t=>t.rank),[1,2,3,4,5,6]);
 const first=rows[0].cells.find(c=>c.model==='junior24');
 assert.equal(first.place,7);assert.equal(first.scoringPlace,1);assert.equal(first.pts,400);
 const csv=career.careerProtocol(s);
 assert.match(csv,/Место среди заявленных/);assert.match(csv,/"Вираж";"1";"400"/);
 assert.ok(csv.includes("'-Пилот"));assert.doesNotMatch(csv,/undefined|NaN/);
 // Invert the top two nominees of Production-24 in ES-32U to force equal totals.
 s.results=s.results.slice(0,2);
 const order=s.results[1].order,[firstId,secondId]=[0,1].map(t=>career.appointment(s,'u14','junior32',t));
 order.splice(0,order.length,firstId,secondId,...order.filter(id=>id!==firstId&&id!==secondId));
 const tied=career.teamTable(s,'u14').filter(t=>['Вираж','Вектор'].includes(t.name));
 assert.equal(tied[0].total,tied[1].total);assert.ok(tied[0].sum<tied[1].sum);
 assert.ok(tied[0].rank<tied[1].rank);
});
test('U14 and adult checkpoints are isolated, including the same event index and a live qualifying session',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const adult=career.newCareer(),junior=career.newCareer('u14');
 const a=career.startCareer(adult),b=career.startCareer(junior,'junior24','prod32');
 career.checkpointCareer(adult,a.series,a.banks);career.saveCareer(adult,storage);
 const before=data.get('slotcar-career-v1');
 career.checkpointCareer(junior,b.series,b.banks);career.saveCareer(junior,storage);
 assert.equal(data.size,2);assert.equal(data.get('slotcar-career-v1'),before);
 const copy=career.loadCareer(storage,'u14');
 assert.deepEqual(career.resumeCareer(copy).series,JSON.parse(JSON.stringify(b.series)));
 assert.equal(career.loadCareer(storage).active.series.config.course,'ufa');
 assert.equal(copy.omit,'prod32');assert.equal(copy.entries.u14,'junior24');
 career.checkpointCareer(copy,a.series,a.banks);
 assert.equal(copy.active.series.config.course,'anaconda');
 career.checkpointCareer(adult,{...b.series,done:true},[]);
 assert.equal(adult.active.series.config.course,'ufa');
 data.set('slotcar-career-u14-v1',before);
 assert.throws(()=>career.loadCareer(storage,'u14'),/career/);
});

test('U14 final pace changes corner entry by trigger alone and leaves straight-line throttle available',()=>{
 const course=circuit('anaconda'),index=laneIndex(5,course.id);
 for(const [i,r] of youthCalendar.entries()){
  const entry=career.newCareer('u14');entry.results.length=i;
  const {series}=career.startCareer(entry,'prod24','f132',cleanRun);
  const opponents=series.config.opponents.slice(1);
  const {level,cornerPace}=opponents.sort((a,b)=>b.level-a.level)[0];
  assert.ok(cornerPace>=.5&&cornerPace<1);
  const car=career.careerCar(entry,r.model);
  const lap=pace=>{
   const s=new Session(index,car,course);
   const control=autoDriver(s,level,cleanRun,pace);
   let max=0;
   for(let j=0;j<40/dt&&s.laps.length<2;j++){
    const gas=control(j);max=Math.max(max,gas);s.tick(gas,.55);
   }
   assert.equal(s.offs,0);assert.equal(s.laps.length,2);
   return [s.laps[1].time,max];
  };
  const [qual,max]=lap(1),[final,peak]=lap(cornerPace);
  assert.equal(peak,max);assert.ok(final>qual);
 }
});

import {boardMass} from './fr4.js';
test('KOLHOZA keeps all drilled holes on the stock, matching straps and recessed heads above the 0.8 mm floor',()=>{
 const plans=boardPlans('kolhoza');
 const inside=(poly,[x,z])=>poly.reduce((inside,[a,b],i)=>{
  const [u,v]=poly[(i+1)%poly.length];
  return (z>b)!==(z>v)&&x<a+(u-a)*(z-b)/(v-b)?!inside:inside;
 },false);
 assert.deepEqual(plans.map(p=>p.bores.length),[6,6,6,4,4]);
 for(const p of plans){
  assert.equal(p.gauge,1.5);
  for(const bore of p.bores){
   assert.ok(bore.every(q=>inside(p.outline,q)&&p.holes.every(h=>!inside(h,q))));
   if(p.name==='strap')assert.ok(plans.slice(1,3).some(q=>q.bores.some(h=>h[0][0]===bore[0][0]&&h[0][1]===bore[0][1])));
  }
 }
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const p=tunedProfile('junior24',null,{frame:'kolhoza'});
  const model=buildModel(p.id,'mint',false,'black',false,p.setup);
  let min=100;
  const frame=model.getObjectByName('chassis');
  // The rotating races have their local origin at the axle. Measure
  // all hardware in the same chassis coordinates as the laminate.
  const point=new Vector3();
  for(const part of frame.children)if(part.name==='hardware'&&part.userData.frameCount){
   const geo=part.geometry;
   part.updateMatrix();
   for(let i=0;i<part.userData.frameCount;i++){
    point.fromBufferAttribute(geo.attributes.position,geo.index?geo.index.getX(i):i);
    min=Math.min(min,point.applyMatrix4(part.matrix).y);
   }
  }
  assert.ok(Math.abs(min-.8)<1e-5,'min height '+min);
 }finally{delete globalThis.document}
});
test('KOLHOZA plate area and first moment account for guide load, inertia and independent tuning records',()=>{
 const id='junior24',stock=tunedProfile(id),milled=tunedProfile(id,null,{frame:'kolhoza'});
 const a=boardMass('one'),b=boardMass('kolhoza'),d=b.grams-a.grams;
 assert.ok(d<0&&Math.abs(milled.weight-stock.weight-d)<1e-8);
 assert.ok(milled.power>stock.power&&milled.guideShare<stock.guideShare);
 const change=milled.guideShare*milled.weight-stock.guideShare*stock.weight;
 assert.ok(Math.abs(115*change-51*d-b.moment+a.moment)<1e-7);
 assert.match(milled.setupKey,/frame-kolhoza/);
 assert.equal(stock.setupKey,'');
 assert.equal(tunedProfile(id,null,{frame:'split'}).weight,106);
 const room={model:id,format:'club',limit:'bldc'};
 for(const board of ['ec1','ec15','ec2','lsp','auto','plus']){
  const p=tunedProfile(id,null,{frame:'kolhoza',drive:'bldc',unit:'ru9',board});
  assert.equal(p.kit.board.x,8.5);
  assert.equal(p.kit.board.code,board);
  assert.ok(p.kit.board.x-p.kit.board.length/2>-6.2&&p.kit.board.x+p.kit.board.length/2<23.2);
  assert.deepEqual(readCar(room,packCar(p,'lime')).profile,p);
 }
});

import {cupPodium,podiumLayout,racePaint,sprintPodium} from './podium.js';
test('Sprint podium follows the finish snapshot and never awards an unfinished network heat',()=>{
 const course=circuit('orsk');
 const cars=[1,8,2,7].map(n=>new Session(laneIndex(n,'orsk'),tunedProfile('prod24'),course));
 const award=online=>sprintPodium(cars,s=>'Пилот '+s.index,s=>'paint'+s.index,online);
 cars[1].finish=37;
 assert.equal(award(),undefined);assert.equal(award(true),undefined);
 cars[0].finish=39;
 cars[1].laps=[{time:5.97},{time:5.82}];
 cars[3].laps=[{time:7.7}];
 const snapshot=award();
 assert.ok(snapshot.snapshot);
 assert.deepEqual(snapshot.drivers.map(e=>e.lane),[8,1,7]);
 assert.equal(snapshot.drivers[0].paint,'paint'+cars[1].index);
 assert.equal(snapshot.drivers[0].best,5.82);
 assert.equal(snapshot.drivers[2].finish,null);
 assert.equal(award(true),undefined);
 cars[3].finish=45;cars[2].finish=44;
 assert.deepEqual(award(true).drivers.map(e=>e.lane),[8,1,2]);
 assert.equal(award(true).snapshot,false);
 assert.equal(snapshot.drivers[2].finish,null);
});
test('Only the final gets a podium, Russian groups are pooled, club A takes precedence over B',()=>{
 const series=createSeries({count:16,model:'prod24',course:'orsk',lane:1,russian:true,paint:'s1:#aa2299#11ddff',shell:1,
  opponents:[null,{tyres:'black',setup:{frame:'c26'},shell:2}]});
 assert.equal(cupPodium(series),undefined);
 series.phase='final';series.round=7;
 series.groups=[[0,1,2,3,4,5,6,7],[8,9,10,11,12,13,14,15]];
 for(const p of series.pilots){
  p.seed=p.id+1;
  p.score.laps=p.id===9?102:100-p.id;
  p.score.part=.123;p.score.best=5.1;
  p.history.push({lane:p.id%8+1});
 }
 assert.equal(cupPodium(series),undefined);series.done=true;
 const {drivers}=cupPodium(series);
 assert.deepEqual(drivers.map(d=>d.name),[9,0,1].map(i=>series.pilots[i].name));
 assert.deepEqual(career.classification(series).slice(0,3),[9,0,1]);
 assert.equal(drivers[1].paint,series.config.paint);assert.equal(drivers[2].setup.frame,'c26');
 assert.ok(drivers[2].paint.startsWith('s2:'));
 assert.equal(drivers[0].paint,racePaint(series,9));
 assert.equal(drivers[0].lane,2);
 series.config.russian=false;
 assert.deepEqual(cupPodium(series).drivers.map(d=>d.name),[0,1,2].map(i=>series.pilots[i].name));
 series.phase='qual';assert.equal(cupPodium(series),undefined);
});
test('Two-car Russian final retains its tie break and finish paints across a saved cup',()=>{
 const series=createSeries({count:2,model:'prod32',course:'ufa',lane:2,russian:true,paint:'s1:sky',shell:1,tyres:'colour'});
 series.phase='final';series.round=7;series.done=true;
 for(const p of series.pilots){
  p.seed=2-p.id;p.history=[{lane:p.id+1}];p.score.laps=9;p.score.best=p.id?6:5;
 }
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,[],store));
 const {drivers}=cupPodium(loadCup(store).series);
 assert.equal(drivers.length,2);
 assert.equal(drivers[0].name,series.pilots[1].name);
 assert.equal(drivers[1].tyres,'colour');assert.equal(drivers[1].paint,'s1:sky');
 assert.notEqual(drivers[0].paint,'sky');
});
test('Podium tiers fit the rotating footprint without overlap for both scales and two or three entrants',()=>{
 for(const count of [2,3])for(const x of [126,176,210]){
  const boxes=Array.from({length:count},(_,i)=>({x:x-10*i,z:83-i*6}));
  const tiers=podiumLayout(boxes);
  for(const [i,t] of tiers.entries()){
   assert.ok(Math.min(t.depth,t.width)>=Math.hypot(boxes[i].x,boxes[i].z));
   for(const u of tiers.slice(i+1)){
    assert.ok(t.height>u.height);assert.ok(Math.abs(t.x-u.x)>(t.width+u.width)/2);
   }
  }
  assert.ok(Math.abs(tiers.reduce((sum,t)=>sum+t.x,0))<1e-6);
 }
});

import {buildCircuit} from './track.js';
import {crossing,previewFit} from './layout-view.js';

test('Keyboard travel recalls old presets per public lane, reduces immediately and clears on focus loss',()=>{
 const storage={'key-gas-orsk-1':'[18,46,74]','key-gas-orsk-2':'[20,40,60,999999]'};
 const keys=new StagedThrottle(storage);
 keys.select('orsk',1);assert.equal(keys.rise,0);assert.equal(keys.sample(1,0),1);
 keys.clear();keys.setRise(400);keys.set(1,50);
 keys.press('KeyX');
 for(let i=0;i<24;i++)keys.sample(keys.gas,dt);
 assert.ok(Math.abs(keys.level-.25)<1e-10);
 keys.press('KeyV');assert.equal(keys.sample(keys.gas,.20),.74);
 keys.release('KeyV');assert.equal(keys.sample(keys.gas,0),.5);
 assert.equal(keys.sample(1,.2),1);
 keys.release('KeyX');assert.equal(keys.sample(keys.gas,0),0);
 keys.press('KeyZ');keys.sample(keys.gas,.04);keys.clear();
 assert.equal(keys.level,0);assert.equal(keys.gas,0);
 keys.select('orsk',2);assert.equal(keys.rise,0);
 keys.select('ufa',1);assert.equal(keys.rise,0);keys.setRise(175);
 keys.select('orsk',1);assert.deepEqual(keys.values,[18,50,74]);assert.equal(keys.rise,400);
});
test('Linear keyboard ramp reaches its target on the same physics tick at 30, 75 and 144 Hz on all classes',()=>{
 function run(id,fps){
  const k=new StagedThrottle({});k.select('ufa',1);k.setRise(400);
  const car=new Session(7,tunedProfile(id),circuit('ufa'));
  const samples=[];let tick=0;
  for(let f=1;f<=fps;f++)while(tick<Math.round(240*f/fps)){
   const gas=k.sample(tick<96?1:0,dt);
   samples.push(gas);car.tick(gas,.55,0);tick++;
  }
  assert.equal(samples[95],1);assert.equal(samples[96],0);
  assert.ok(Math.abs(samples[47]-.5)<1e-10);
  return [car.clock,car.v,car.s,car.offs,car.driveTravel,car.motorTemp];
 }
 for(const {id} of classes){
  const base=run(id,30);
  for(const fps of [75,144])assert.deepEqual(run(id,fps),base);
 }
});
test('SC54 transmits sampled trigger ramps without profile sync or stale throttle after a stalled frame',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make(),key=new StagedThrottle({});
 key.select('ufa',4);key.setRise(500);
 const ramp=n=>key.sample(1,n*dt);
 for(const t of [.25,.5,.75,1]){
  const packets=[];
  a.submit(3,t,ramp,.55,0,data=>{packets.push(data);assert.ok(b.enqueue(3,data,t))});
  b.submit(4,t,.12,.55,0,data=>assert.ok(a.enqueue(4,data,t)));
  assert.equal(packets.length,15);assert.ok(packets.every(p=>p[0]===4));
  assert.ok(Math.abs(packets.at(-1)[1]-Math.min(t*2,1))<1e-10);
  a.drain();b.drain();
 }
 for(const field of ['s','v','clock','driveTravel','offs'])assert.deepEqual(a.cars.map(s=>s[field]),b.cars.map(s=>s[field]));
 key.clear();const stalled=make(),data=[];
 stalled.submit(3,10,ramp,.55,0,d=>data.push(d));
 assert.equal(data.length,16);assert.ok(data.every(p=>p[1]===0));assert.equal(key.level,0);
});
test('3D draft keeps unsaved geometry isolated and fits pilot stations, both rails and the bridge in both overview cameras',()=>{
 const initial=venues.map(v=>v.id);
 for(const lanes of [4,5,6,7,8])for(let n=0;n<templates.length;n++)for(const reverse of [true,false]){
  const plan=template(n,lanes,lanes===4?104:120);plan.reverse=reverse;
  const v=design(plan),c=buildCircuit(v);
  assert.equal(c.lanes,lanes);assert.equal(laneColor(laneIndex(1,c),c),colors[0]);
  assert.throws(()=>circuit(c.id),/Unknown track/);
  const points=c.road.flatMap((p,i)=>[-1,1].map(s=>new Vector3(...edge(i,c.halfDeck*s,.032,c.road))));
  for(let i=0;i<lanes;i++){
   const p=pilotStation(c,i);points.push(new Vector3(p.x,-.075,p.z+.095));
   assert.equal(c.distances[i].at(-1),lane(i,c).length);
  }
  for(const aspect of [1.32,2.1,3.55])for(const top of [true,false]){
   const f=previewFit(c,aspect,top);
   const h=f.height/2;
   const lens=top?new OrthographicCamera(-aspect*h,aspect*h,h,-h,.01,100):new PerspectiveCamera(f.fov,aspect,.006,180);
   if(top){lens.up.set(0,0,-1);lens.position.set(0,35,0)}
   else lens.position.setFromSphericalCoords(f.distance,Math.PI/2-f.pitch,0);
   lens.lookAt(0,0,0);lens.updateMatrixWorld();
   const pt=new Vector3();
   for(const p of points){
    pt.copy(p).project(lens);
    assert.ok(Math.max(Math.abs(pt.x),Math.abs(pt.y),Math.abs(pt.z))<=1);
   }
  }
 }
 assert.deepEqual(venues.map(v=>v.id),initial);
});
test('3D editor swaps bridge directions, retains its 142 mm gap and draws exactly the requested number of stations',()=>{
 assert.equal(crossing(buildCircuit(design(template()))),undefined);
 for(const n of [4,8]){
  const a=buildCircuit(design(template(1,n))),b=buildCircuit(design({...template(1,n),upper:1}));
  const first=crossing(a),second=crossing(b);
  assert.ok(Math.abs(first.upper.nx-second.lower.nx)<.001);
  assert.ok(Math.abs(second.upper.nx-first.lower.nx)<.001);
  for(const c of [a,b]){
   const {upper,lower}=crossing(c);
   assert.ok(Math.hypot(upper.x-lower.x,upper.z-lower.z)<.03);
   assert.equal(Math.round((upper.y-deckThickness-lower.y)*1000),142);
   const root=new Group();hall(root,null,c,null,true);
   assert.equal(root.children.filter(o=>o.name.startsWith('driver-station-')).length,n);
   assert.ok(root.getObjectByName('running-surface'));
   assert.ok(root.getObjectByName('slot-lining'));
   root.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
  }
 }
});
test('ES-24 keyboard travel softens the initial guide lift on opposite SYuT turns without cutting full throttle',()=>{
 for(const [index,at] of [[0,7.3],[7,28]]){
  function run(ms){
   const keys=new StagedThrottle({});keys.select('ufa',laneNumber(index,'ufa'));keys.setRise(ms);
   const s=new Session(index,tunedProfile('es24'),circuit('ufa'));
   s.s=at;s.v=2.2;s.turn=s.slide=s.v**2*s.track.pose(at).k/s.car.grip;
   s.peak=0;
   for(let j=0;j<20&&!s.out;j++){
    s.tick(keys.sample(1,dt),.55,0);
    s.peak=Math.max(s.peak,s.guideRise);
   }
   assert.equal(keys.sample(1,.1),1);assert.equal(keys.sample(0,0),0);
   return s;
  }
  const instant=run(0),gradual=run(100);
  assert.equal(instant.offs,0);assert.ok(instant.peak>.001);
  assert.ok(instant.peak>gradual.peak&&instant.v>gradual.v);
  assert.equal(gradual.offs,0);assert.ok(gradual.v>3.5&&gradual.v<4);
 }
});

import {loadBench} from './bench.js';
import {driveMoments,supportReaction,shaftAngle} from './reaction.js';
import {pairInertia} from './wheel-kit.js';

test('3D contact on the driven gear and pinion moves in the same direction on every frame, including the F1 crown',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const p=tunedProfile(id,null,{frame});
   const car=buildModel(id,undefined,false,null,false,p.setup);
   const get=n=>car.getObjectByName(n);
   const gear=get('driven-gear'),pinion=get('drive-pinion');
   assert.ok(Math.abs(-get('motor-assembly').rotation.y-driveMoments(p).rake)<1e-10);
   car.updateMatrixWorld(true);
   // Project the opposite centre into each rotating gear's XY plane.
   // Its direction identifies a contact point without assuming the
   // motor sign or a fixed orientation of the car on the track.
   const radial=(a,b)=>{
    const v=a.worldToLocal(b.getWorldPosition(new Vector3()));
    // Compare the travel of points at the same physical radius. A
    // full-size X-12 on ES-32 has a different grid from its rear gear.
    v.z=v.y=0;return v.normalize().multiplyScalar(.001/Math.abs(a.getWorldScale(new Vector3()).x));
   };
   const g=radial(gear,pinion),t=radial(pinion,gear);
   const y=(m,v)=>m.localToWorld(v.clone()).y;
   const y1=y(gear,g),y2=y(pinion,t);
   car.setWheelTravel(get('rear-wheels').userData.radius*.001);
   car.updateMatrixWorld(true);
   const dg=y(gear,g)-y1,dp=y(pinion,t)-y2;
   assert.ok(dg*dp>0&&Math.abs(dp/dg-p.ratio)<.0001,id+' '+frame);
   assert.equal(get('armature').rotation.z,pinion.rotation.z);
  }
 }finally{delete globalThis.document}
});

test('Rotor and tyres apply opposite pitch moments. No support couple remains at fixed speed or on a deslot',()=>{
 for(const {id} of classes)for(const [frame] of frameList(id)){
  const p=tunedProfile(id,null,{frame}),s=new Session(3,p);
  const {pitch,rotor,roll}=s.moments;
  assert.ok(rotor>0&&roll>0);
  assert.ok(Math.abs(Math.hypot(pitch,roll)-rotor*p.ratio)<1e-8);
  assert.equal(pitch===0,id==='f132');
  const r=s.tyres.diameter/2;
  const guide=supportReaction(s,30),load=s.rollDelta;
  // Convert the measured fractions back to moments in g mm²/s².
  const norm=9.81*p.weight*1e6/(30000/r);
  assert.ok(Math.abs(guide*s.wheelbase*norm+pairInertia(p.wheels.rim,r)-pitch)<1e-8);
  assert.ok(Math.abs(load*s.contact.halfGauge*norm+roll)<1e-8);
  assert.ok(load<0);
  assert.equal(supportReaction(s,-30),-guide);assert.equal(s.rollDelta,-load);
  assert.ok(supportReaction(s,0)===0&&s.rollDelta===0);
  s.tick(1);
  assert.ok(s.rollDelta<0);
  s.deslot();
  assert.ok(s.rollDelta===0&&s.pitchDelta===0);
  assert.ok(Math.abs(s.leftLoad*p.weight-p.balance.left)<1e-9);
 }
});

test('A 300 ms pulse and 300 ms braking show the live three supports and reproduce on both sides of SC54',()=>{
 for(const {id} of classes)for(const [frame] of frameList(id)){
  const p=tunedProfile(id,null,{frame});
  const room={model:id,format:'ru',limit:p.setup.drive};
  const copy=readCar(room,packCar(p,'mint')).profile;
  const run=loadBench(p,circuit());
  assert.deepEqual(run,loadBench(copy,circuit()));
  const {points,pulse}=run;
  assert.equal(pulse*dt,.3);assert.equal(points.length,pulse*2+1);
  assert.equal(points[0].speed,0);assert.equal(points[0].pitch,0);
  assert.ok(points[6].roll<0&&points[pulse+3].roll>0,id+' '+frame);
  for(const v of points){
   assert.ok(v.left>=0&&v.right>=0&&v.guide>=0);
   assert.ok(Math.abs(v.left+v.right+v.guide-p.weight)<1e-9);
   if(p.balance.difference===0)assert.ok(Math.abs(v.left-v.right-v.roll)<1e-9);
  }
 }
});

test('Changing the rotor inertia, rear wheels and remaining radius changes the load couple at a fixed acceleration',()=>{
 const p=tunedProfile('es24'),base=new Session(3,p);
 const heavier=new Session(3,{...p,kit:{...p.kit,inertiaRatio:1.2}});
 const guide=supportReaction(base,20);
 assert.ok(supportReaction(heavier,20)>guide);
 assert.ok(Math.abs(heavier.rollDelta/base.rollDelta-1.2)<1e-9);
 const r=base.rollDelta;
 base.tyres.advance(2800);
 assert.ok(supportReaction(base,20)>guide&&base.rollDelta<r);
 const f=new Session(3,tunedProfile('f132')),light=new Session(3,tunedProfile('f132',null,{rim:'sk105'}));
 assert.ok(supportReaction(f,20)<0&&supportReaction(light,20)>f.pitchDelta);
});

import {openYouthClasses,openYouthCalendar} from './youth.js';
const openYouthData=async()=>JSON.parse(await readFile(new URL('../docs/youth-0490/ru-2026-apr-u18.json',import.meta.url),'utf8'));
test('U18 April general youth series has all 120 starts, correct durations and three or four complete final groups',async()=>{
 const data=await openYouthData(),state=career.newCareer('u18');
 assert.deepEqual(career.meetingsFor(state),['u18']);
 assert.deepEqual(career.scheduleFor(state),openYouthCalendar);
 assert.deepEqual(data.age,[6,17]);state.short=false;
 assert.throws(()=>career.startCareer(state,'junior24','prod32'),/entry/);
 assert.throws(()=>career.startCareer(state,'es32','junior32'),/entry/);
 assert.throws(()=>career.startCareer(state,'es32','es32'),/entry/);
 assert.deepEqual(state.entries,{});
 assert.equal(data.classes.reduce((n,r)=>n+r.participants,0),120);
 for(const [index,spec] of data.classes.entries()){
  const r=career.nextEvent(state);
  assert.equal(r.model,spec.id);assert.equal(r.date,spec.day+' апреля');
  const {series,banks}=career.startCareer(state,'es24','f132',()=>.5);
  const {config,pilots}=series;
  assert.equal(config.qual,60);assert.equal(config.duration,spec.minutes*60);
  assert.equal(config.count,spec.participants);assert.equal(config.course,'anaconda');
  assert.equal(config.career.category,'u18');
  assert.equal(new Set(pilots.map(p=>p.name)).size,config.count);
  assert.deepEqual(pilots.map(p=>p.name),career.careerNames(state,r.model));
  assert.deepEqual(stagesRU(config),['final']);
  const specs=config.opponents.slice(1);
  assert.equal(new Set(specs.map(p=>p.level)).size,specs.length);
  for(const s of specs){
   assert.ok(s.level>=0&&s.level<=2&&s.cornerPace>0&&s.cornerPace<=1);
   assert.deepEqual(tunedProfile(r.model,s.tyres,s.setup).kit.issues,[]);
  }
  assert.equal(specs.filter(s=>s.qualPace).length,r.model==='es24'?1:0);
  const heat=new TimedHeat(series,circuit(r.course),career.careerCar(state,r.model),banks,cleanRun);
  heat.sessions.forEach((s,j)=>s.laps=[{time:5+j/100}]);heat.complete();
  const expected=[[8,8,8,4],[8,8,8,3],[8,8,7],[8,8,1],[8,8,8,1]];
  assert.deepEqual(series.groups.map(g=>g.length),expected[index]);
  assert.equal(series.phase,'final');
  assert.equal(series.groups.flat().length,r.count);
  state.results.push({order:series.groups.flat(),index});
 }
 assert.equal(career.nextEvent(state),undefined);
 assert.ok(career.nextSeason(state));assert.equal(state.season,2);
 assert.equal(state.archives[0].teamPlaces.length,1);
 assert.equal(state.category,'u18');assert.deepEqual(state.entries,{});
 assert.equal(career.nextEvent(state).model,'prod24');
});
test('U18 published 45 entries reproduce all nine team totals and break the 1325 tie on individual places 22 and 24',async()=>{
 const data=await openYouthData(),s=career.newCareer('u18');
 career.startCareer(s,'prod24');
 assert.equal(s.omit,'es24');assert.deepEqual(data.teamColumns.slice(0,-1),openYouthClasses);
 for(const [index,spec] of data.classes.entries()){
  const col=openYouthClasses.indexOf(spec.id);
  const {ids}=youthGrid(s,spec.id);
  const order=Array(spec.participants).fill(-1);
  assert.equal(ids.length,data.scores.length);
  for(const [team,id] of ids.entries()){
   const pts=data.scores[team][col];
   assert.equal(id===null,pts===0);
   if(id!==null)order[spec.teamNomineePlacements[data.table1.indexOf(pts)]-1]=id;
  }
  const rest=order.map((_,i)=>i).filter(i=>!order.includes(i));
  s.results.push({index,order:order.map(id=>id<0?rest.shift():id),short:false});
 }
 const rows=career.teamTable(s,'u18');
 assert.deepEqual(rows.map(t=>[...t.cells.map(c=>c.pts),t.total]),data.scores);
 assert.deepEqual(rows.map(t=>t.rank),[1,2,3,4,5,6,7,8,9]);
 assert.deepEqual(rows.slice(0,2).map(t=>t.sum),[22,24]);
 assert.equal(rows[1].cells[0].place,6);assert.equal(rows[1].cells[0].scoringPlace,1);
 assert.equal(rows[1].cells[0].pts,400);assert.equal(rows[0].cells[3].id,null);
 const csv=career.careerProtocol(s);
 assert.match(csv,/6–17 лет/);assert.match(csv,/Место среди заявленных/);
 assert.match(csv,/"Вираж";"22";"1325";"1"/);
 assert.doesNotMatch(csv,/undefined|NaN|junior/);
 assert.equal(csv.split('\r\n').filter(line=>line.startsWith('"1";')).length,120);
});
test('U18 covers every pair of team picks and keeps the same teammate identity across large grids',()=>{
 for(const chosen of openYouthClasses)for(const omit of openYouthClasses.filter(m=>m!==chosen)){
  const s=career.newCareer('u18');
  s.entries.u18=chosen;s.omit=omit;
  const seen=new Set();
  for(const model of openYouthClasses){
   const {numbers,ids}=youthGrid(s,model);
   assert.equal(numbers.length,openYouthCalendar.find(r=>r.model===model).count);
   assert.equal(new Set(numbers).size,numbers.length);
   assert.equal(ids[0]===0,model===chosen);
   assert.equal(ids[0]===null,model===omit);
   for(const [club,id] of ids.entries())if(id!==null){
    assert.ok(id>=0&&id<numbers.length);
    assert.equal(Math.floor(numbers[id]/4),club);
    assert.ok(!seen.has(numbers[id]));seen.add(numbers[id]);
    assert.equal(career.appointment(s,'u18',model,club),id);
   }
  }
  assert.equal(seen.size,29);
 }
});
test('Adult, U14 and U18 active rounds have independent saves, entries, budgets and recovery',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const states=['adult','u14','u18'].map(cat=>career.newCareer(cat));
 const packets=states.map((s,i)=>{
  s.name='Пилот '+i;s.lane=i+1;s.short=i!==2;
  if(i===2)assert.ok(career.purchase(s,'tyre'));
  const x=career.startCareer(s,'prod24','f132');
  career.checkpointCareer(s,x.series,x.banks);career.saveCareer(s,storage);
  return x;
 });
 assert.equal(data.size,3);
 states.forEach((s,i)=>{
  const copy=career.loadCareer(storage,s.category);
  assert.equal(copy.name,s.name);assert.equal(copy.lane,s.lane);
  assert.equal(copy.balance,s.balance);assert.deepEqual(copy.parts,s.parts);
  assert.equal(copy.active.series.config.count,[16,13,28][i]);
  assert.equal(career.checkpointCareer(copy,packets[(i+1)%3].series,[]),undefined);
  assert.equal(career.resumeCareer(copy).series.config.career.category,s.category);
 });
 data.set('slotcar-career-u18-v1',data.get('slotcar-career-u14-v1'));
 assert.throws(()=>career.loadCareer(storage,'u18'),/career/);
});

import {stopLines} from './stop-zones.js';
import {stopPaint,unpainted,stopWidth} from './stop-paint.js';
import {cautionLanes,cautionLocation,meters,trackVolts} from './instruments.js';

function verifyStopLines(course){
 const lines=stopLines(course);
 assert.equal(lines.length,course.lanes);
 for(const [index,list] of lines.entries()){
  const track=lane(index,course);
  const zone=s=>stopZone({course,track,s});
  assert.equal(list.length%2,0);
  assert.ok(list.length>=2);
  assert.equal(zone(0),'Датчики');
  for(const {s,u,entry,zone:label} of list){
   assert.ok(s>0&&s<track.length&&u>=0&&u<=1);
   assert.equal(zone(s-.001),entry?'':label);
   assert.equal(zone(s+.001),entry?label:'');
   const j=Math.floor(u*count),frac=u*count-j,off=(index-course.mid)*course.pitch;
   const a=edge(j,off,0,course.road),b=edge(j+1,off,0,course.road);
   assert.ok(Math.hypot(...track.at(s).map((v,k)=>v-a[k]-frac*(b[k]-a[k])))<.0005);
  }
  // Recover the entire restricted mask from the rendered boundaries.
  for(let j=0;j<count;j++){
   const s=track.length*j/count;
   if(list.some(x=>Math.abs(x.s-s)<.00001))continue;
   assert.equal(list.filter(x=>x.s<s).length%2===0,!!zone(s));
  }
 }
 const paint=stopPaint(course),pos=paint.geometry.getAttribute('position');
 assert.ok(pos.count>0&&Array.from(pos.array).every(Number.isFinite));
 assert.equal(stopWidth,.010);assert.ok(unpainted>=slotWidth/2+.007);
 const indices=paint.geometry.index.array;
 assert.ok(Array.from(indices).every(i=>i<pos.count));
 // Middle quad of each triplet is yellow. Measure across the stripe
 // in world space including the sloped bridge and the two guard faces.
 const at=i=>new Vector3().fromBufferAttribute(pos,i);
 for(let k=6;k<indices.length;k+=18){
  const a=indices[k],b=indices[k+2];
  const direction=at(b).sub(at(a)).add(at(b+1).sub(at(a+1))).normalize();
  for(const p of [a,b]){
   const w=at(p+1).sub(at(p)).cross(direction).length();
   assert.ok(Math.abs(w-stopWidth)<.00025,course.id+' '+w);
  }
 }
 // Both top and inner face of the guard must be marked.
 assert.ok(Array.from(pos.array).some((v,i)=>i%3===1&&Math.abs(v-.0323)<1e-5));
 paint.material.dispose();paint.geometry.dispose();
}
test('Stop lines match both ends of all protected stretches on 40 lanes, including the short lip of SYuT',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id);verifyStopLines(c);
  for(const [index,list] of stopLines(c).entries()){
   const names=new Set(list.map(m=>m.zone));
   for(const zone of ['У пилотов','Датчики','На мосту','Под мостом'])assert.ok(names.has(zone));
   const track=lane(index,c);
   const pilots=list.filter(m=>m.zone==='У пилотов');
   const ends=pilots.map(m=>track.at(m.s)[0]).sort((a,b)=>a-b);
   assert.ok(Math.abs(ends[0]-pilotStation(c,0).x+.255)<1e-5);
   assert.ok(Math.abs(ends[1]-pilotStation(c,7).x-.255)<1e-5);
  }
 }
 const c=circuit('ufa');
 assert.equal(stopLines(c)[laneIndex(8,c)].filter(m=>m.zone==='На мосту').length,4);
});
test('Custom venue stop lines use the course slot count, direction and physical pitch',()=>{
 for(let n=4;n<=8;n++)for(const reverse of [false,true]){
  const {id}=saveTrack({...template(1,n,reverse?104:130),reverse},layoutStorage());
  try{verifyStopLines(circuit(id))}finally{forgetLayout(id)}
 }
});
test('A deslot in front of the pilots freezes the judged heat but does not stop ordinary racing',()=>{
 for(const marshal of [false,true]){
  const {series,next}=ruFixture('prod24');
  series.config.marshal=marshal;
  const h=next(),s=h.player;
  h.tick=0;
  const entry=stopLines(s.course)[s.index].find(m=>m.entry&&m.zone==='У пилотов');
  s.s=entry.s+.04;s.deslot();
  for(let j=0;j<40&&!h.stoppage;j++)h.step(1,.55);
  assert.equal(!!h.stoppage,marshal);
  if(marshal){
   assert.equal(h.stoppage.reason,'У пилотов');
   assert.deepEqual(h.stoppage.lanes,[laneNumber(s.index,s.course)]);
   assert.ok(h.cars.every(a=>a.volts===0));
  }
 }
});
test('Rail meter reads controller output before damaged contacts or ESC ramp and shows loaded choke drop',()=>{
 const course=circuit('orsk');
 assert.equal(trackVolts(.5),6);
 assert.equal(trackVolts(1,.2,-.4),12);
 for(const {id} of classes){
  const free=new Session(3,tunedProfile(id),course),choked=new Session(3,tunedProfile(id),course);
  assert.deepEqual(meters(free),{kmh:0,volts:0});
  free.damage.brush=.55;
  free.tick(.5);
  assert.equal(free.volts,6);assert.ok(free.throttle<.5);
  choked.tick(1,.55,6);
  assert.ok(choked.volts>0&&choked.volts<12,id);
  const first=choked.volts;
  for(let i=0;i<34;i++)choked.tick(1,.55,6);
  assert.ok(choked.volts>first,id);
  assert.deepEqual(meters(choked,true),{kmh:0,volts:0});
  choked.tick(0,.55,6);assert.equal(choked.volts,0);
  choked.v=10;choked.wheelSpeed=11.2;
  assert.equal(meters(choked).kmh,36);
  choked.deslot();choked.tick(.5,.55,6);
  assert.equal(meters(choked).volts,6);
  assert.equal(meters(choked).kmh,Math.round(3.6*Math.hypot(choked.loose.vx,choked.loose.vz)));
  choked.servicing='repair';assert.deepEqual(meters(choked),{kmh:0,volts:0});
 }
});
test('Caution shows the occupied pilot lane numbers only while cars are out, independently of lap counts',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id);
  const grid=Array.from({length:8},(_,i)=>new Session(laneIndex(i+1,c),tunedProfile('prod32'),c));
  const others=grid.slice(1).map(rival=>({rival}));
  const mask=()=>cautionLanes(grid[0],others);
  assert.equal(mask(),0);
  for(const i of [0,2,7])grid[i].deslot();
  assert.equal(mask(),133);
  grid[7].finish=0;assert.equal(mask(),5);
  grid[2].pitTime=2;assert.equal(mask(),1);
  while(grid[0].out)grid[0].tick(0);
  assert.equal(mask(),0);
 }
});

import {marshalPosts,nearestPost,postRadius,travel} from './marshal-posts.js';
import {marshalDuty} from './post-map.js';
test('Marshal posts are numbered in travel order and clear both decks and driver stations',()=>{
 function check(c){
  const posts=marshalPosts(c);
  assert.equal(posts.length,c.lanes);
  assert.equal(marshalPosts(c),posts);
  const scale=Math.min(240/c.halfWidth,93/c.halfDepth);
  for(const [i,p] of posts.entries()){
   assert.equal(p.number,i+1);
   if(i)assert.ok(travel(c,p.u)>travel(c,posts[i-1].u));
   assert.equal(nearestPost(c,p.u),p);
   for(const q of posts.slice(i+1)){
    const distance=Math.hypot(p.x-q.x,p.z-q.z);
    assert.ok(distance>=.8&&distance*scale>=31,c.id);
   }
   for(const q of c.road)assert.ok((p.x-q.x)**2+(p.z-q.z)**2>=(c.halfDeck+postRadius)**2);
   for(let j=0;j<c.lanes;j++){
    const seat=pilotStation(c,j);
    assert.ok(Math.abs(p.x-seat.x)>.27+postRadius||p.z<=seat.z-.13-postRadius||p.z>=seat.z+.86+postRadius);
   }
  }
 }
 for(const v of venues.filter(v=>!v.plan))check(circuit(v.id));
 for(const i of templates.keys())for(let n=4;n<=8;n++)for(const pitch of [104,130]){
  for(const reverse of [true,false])check(buildCircuit(design({...template(i,n,pitch),reverse})));
 }
});
test('Marshal numbers stay on the duty map, keeping bends clear and retaining pilot stations and stop lines',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id),scene=new Group();
  hall(scene,()=>{},c);
  assert.equal(scene.getObjectByName('marshal-posts'),undefined);
  assert.equal(scene.userData.sightline,undefined);
  assert.ok(scene.getObjectByName('marshal-stop-lines'));
  assert.equal(marshalPosts(c).length,c.lanes);
  for(let n=1;n<=c.lanes;n++)assert.ok(scene.getObjectByName('driver-station-'+n));
  scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
 }
});
test('Caution locates a single deslot at its original slot, defers to stop zones and omits ambiguous locations',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const course=circuit(v.id),car=tunedProfile('prod24');
  const player=new Session(0,car,course),rival=new Session(1,car,course),others=[{rival}];
  const location=()=>cautionLocation(player,others,cautionLanes(player,others));
  assert.equal(location(),'');
  rival.s=0;rival.deslot();assert.equal(location(),'Датчики');
  for(let i=1;i<count&&stopZone(rival);i++)rival.s=i*rival.track.length/count;
  const post=nearestPost(course,rival.track.roadUV(rival.s));
  assert.equal(location(),'Пост '+post.number);
  rival.loose.x=100;rival.loose.z=-40;assert.equal(location(),'Пост '+post.number);
  player.s=0;player.deslot();assert.equal(location(),'');
  rival.finish=0;assert.equal(location(),'Датчики');
  player.servicing='repair';assert.equal(location(),'');
 }
});
test('Post assignments use the finishing grid even after a semifinal reshuffle and never fill vacant posts',()=>{
 for(const [model,size] of [['prod24',17],['prod24',8],['es24',17]]){
  const car=tunedProfile(model),course=circuit('orsk'),rng=()=>.9999;
  const series=createSeries({course:'orsk',model,lane:2,setup:car.setup,count:size,russian:true,level:1,duration:60,name:'Вираж'},rng);
  let stages=0;
  for(let step=0;step<28&&!series.done;step++){
   const h=new TimedHeat(series,course,car,series.groups.map(freshLanes),rng);
   assert.equal(marshalDuty(h,h.active),null);
   for(const [j,s] of h.sessions.entries())if(s)s.laps=[{time:5.76+.04*j}];
   h.complete();
   if(h.qual||h.round<7){assert.equal(marshalDuty(h,h.active),null);continue}
   stages++;
   for(const [i,grid] of h.grids.entries()){
    const d=marshalDuty(h,i);
    assert.equal(d.pilots.length,8);
    assert.equal(d.pilots.filter(Boolean).length,grid.length);
    assert.equal(d.next,h.grids.length===1?null:(i+h.grids.length-1)%h.grids.length);
    for(const s of grid){
     const n=laneNumber(s.index,course);
     assert.equal(d.pilots[n-1],series.pilots[s.pilotId]);
     if(s.pilotId===0)assert.equal(d.own,n);
    }
    if(i!==h.active)assert.equal(d.own,0);
   }
   assert.equal(marshalDuty({...h,trial:true},0),null);
   assert.equal(marshalDuty({...h,series:{config:{russian:false}}},0),null);
  }
  assert.equal(series.done,true);
  assert.ok(stages>=(model==='es24'?2:1));
 }
});

import {readKnots,setKnot,triggerGas} from './trigger.js';
test('Trigger curves keep the entire existing dial scale, endpoints and calibrated midpoint',()=>{
 assert.equal(prefs.triggerCurve,'linear');
 const p=readKnots(null);
 for(let i=0;i<=100;i++){
  const dial=i/100;
  for(const shape of ['linear','root','square','custom']){
   assert.equal(triggerGas(0,shape,dial,p),0);
   assert.equal(triggerGas(1,shape,dial,p),1);
   let last=-1;
   for(let j=0;j<=1000;j++){
    const x=j/1000,y=triggerGas(x,shape,dial,p);
    assert.ok(y>last&&y<=1);
    if(shape==='linear')assert.equal(y,response(x,dial));
    last=y;
   }
  }
 }
 assert.equal(triggerGas(.5,'square',.5,p),.25);
 assert.equal(triggerGas(.5,'root',.5,p),Math.SQRT1_2);
 assert.equal(triggerGas(.5,'stale',.5,p),.5);
 assert.equal(triggerGas(NaN,'root',.5,p),0);
 assert.equal(triggerGas(-.1,'root',.5,p),0);
 assert.equal(triggerGas(1.1,'square',.5,p),1);
});
test('Custom trigger control points are ordered, recover from malformed data and do not stack a second speed dial',()=>{
 const p=readKnots('[12,37,81]');
 for(const dial of [0,.5,1]){
  const at=x=>triggerGas(x,'custom',dial,p);
  assert.deepEqual([0,.125,.25,.375,.5,.625,.75,.875,1].map(at),[0,.06,.12,.245,.37,.59,.81,.905,1]);
 }
 setKnot(p,0,90);setKnot(p,2,0);assert.deepEqual(p,[37,37,37]);
 setKnot(p,1,98);assert.deepEqual(p,[37,37,37]);
 setKnot(p,0,-2);setKnot(p,2,102);setKnot(p,1,42.7);
 assert.deepEqual(readKnots(JSON.stringify(p)),[0,43,100]);
 for(const bad of [null,'','{}','[10,30]','[99,10,99]','[-1,0,0]','[1,2,101]','[0,0,null]','[0,20.1,50]']){
  assert.deepEqual(readKnots(bad),[25,50,75]);
 }
});
test('Trigger profiles apply after pad calibration and inverted VSC, with hardware control exclusive to Pico',()=>{
 const p=readKnots('[12,37,81]');
 const gas=normalize(.5075,0,1),usb=throttleSource(.1,90,170,10,30);
 assert.ok(Math.abs(gas-.5)<1e-12);assert.equal(usb.gas,.5);
 for(const mode of ['linear','square','root','custom']){
  const out=x=>triggerGas(x,mode,.5,p);
  assert.ok(Math.abs(out(gas)-out(usb.gas))<1e-12);
  assert.equal(out(throttleSource(.3,90,170,10,450).gas),0);
  for(const cartridge of [25,100])for(const turbo of [true,false])for(const speed of [0,.5,1]){
   const pico={cartridge,speed,turbo,trim:1};
   for(const x of [0,.18,.5,.94,.99,1])assert.equal(triggerGas(x,mode,1,p,pico),picoGas(x,pico));
  }
 }
});
test('Trigger command reaches the simulation before choke and zero always initiates braking',()=>{
 for(const v of venues.filter(v=>!v.plan))for(const model of classes){
  for(const shape of ['linear','square','root','custom']){
   const c=circuit(v.id),car=tunedProfile(model.id),session=new Session(0,car,c);
   const at=x=>triggerGas(x,shape,.5,[12,37,81]);
   session.tick(at(.5),.55,0);
   assert.ok(Math.abs(session.volts-12*at(.5))<1e-12);
   const choked=new Session(0,car,c);
   choked.tick(at(.5),.55,6);
   assert.ok(choked.volts<=session.volts);
   session.tick(at(1),.55,0);assert.equal(session.volts,12);
   session.tick(at(0),.55,0);
   assert.equal(session.volts,0);assert.equal(session.throttle,0);
  }
 }
});

import {entryNumber} from './ru-race.js';
test('Technical control separates entry numbers from calls, lane assignments and older saves',()=>{
 for(let count=2;count<=40;count++)for(let entry=1;entry<=count;entry++){
  const config={russian:true,count,entry};
  const numbers=Array.from({length:count},(_,i)=>entryNumber(config,i));
  assert.equal(numbers[0],entry);
  assert.deepEqual(numbers.sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i+1));
  assert.equal(entryNumber(config,count),undefined);
 }
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 const series=createSeries({count:8,model:'es24',course:'orsk',russian:true,lane:3});
 assert.ok(saveCup(series,[freshLanes()],store));
 const {config}=loadCup(store).series;
 for(const entry of [undefined,0,9,2.5,'5'])
  assert.equal(entryNumber({...config,entry},3),4);
 assert.equal(entryNumber({...config,russian:false},0),undefined);
 assert.doesNotMatch(protocol({...series,config:{...config,russian:false}}),/Номер участника/);
});

test('Technical control preserves both marks in the Russian cup through all rotations, CSV and podium',()=>{
 const c=circuit('orsk'),car=tunedProfile('prod24'),rng=()=>.9999;
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 let series=createSeries({entry:12,course:'orsk',russian:true,model:car.id,count:17,level:1,lane:2,
  duration:60,name:'Вираж',setup:car.setup},rng);
 assert.equal(series.pilots[0].call,1);
 const lanes=new Set();
 for(let j=0;j<=8;j++){
  const h=new TimedHeat(series,c,car,series.groups.map(freshLanes),rng);
  assert.equal(h.player.entry,12);
  if(!h.qual)lanes.add(laneNumber(h.player.index,c));
  assert.equal(new Set(h.sessions.map(s=>s.entry)).size,17);
  for(const s of h.sessions){
   assert.equal(s.entry,s.pilotId===11?1:s.pilotId===0?12:s.pilotId+1);
   s.laps=Array.from({length:s.pilotId?1:2},()=>({time:5+s.pilotId/10}));
  }
  h.complete();
  if(j===3){
   assert.ok(saveCup(series,series.groups.map(freshLanes),store));
   series=loadCup(store).series;
  }
 }
 assert.ok(series.done);assert.equal(lanes.size,8);
 const [columns,...rows]=protocol(series).slice(1).split('\r\n').map(s=>s.slice(1,-1).split('";"'));
 assert.equal(columns.at(-2),'Номер участника');
 assert.equal(rows.length,17*9);
 for(const r of rows){
  assert.equal(r.length,columns.length);
  const id=series.pilots.find(p=>p.name===r[3]).id;
  assert.equal(+r.at(-2),entryNumber(series.config,id));
 }
 const win=cupPodium(series).drivers[0];
 assert.equal(win.entry,12);assert.equal(win.name,'Вираж');
 assert.equal(win.lane,series.pilots[0].history.at(-1).lane);
});

test('Technical control on all 28 chassis coexists with changing lane ink and releases its two maps',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 let total=0;
 try{
  for(const id of Object.keys(drives))for(const [frame] of frameList(id)){
   const p=tunedProfile(id,null,{frame,drive:frameDrive(id,frame)??'dc'});
   const car=buildModel(id,'mint',false,p.tyres,true,p.setup,{entry:34,number:2,color:colors[1]});
   const mats=new Set(),marks=new Set();let disposed=0;
   car.traverse(m=>{
    if(!m.material)return;
    if(m.material.customProgramCacheKey().endsWith('-checked-under'))assert.ok(m.userData.frameCount);
    mats.add(m.material);
   });
   for(const mat of mats){
    if(!mat.customProgramCacheKey().includes('-checked-'))continue;
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <opaque_fragment>'};
    mat.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/checkPoint/);
    const map=shader.uniforms.controlMark.value;
    map.addEventListener('dispose',()=>disposed++);
    marks.add(map);
   }
   assert.equal(marks.size,2);
   const versions=[...marks].map(m=>m.version);
   car.setLane(8,colors[7]);car.setWear(.6);
   assert.equal(car.userData.entry,34);assert.equal(car.userData.lane,8);
   assert.deepEqual([...marks].map(m=>m.version),versions);
   for(const mat of mats)mat.dispose();
   assert.equal(disposed,2);
   total++;
  }
  assert.equal(total,28);
 }finally{delete globalThis.document}
});

import {raceNumber,printArt} from './stencils.js';
test('Technical control changes race numerals only on the registered copy, leaving saved stencil layers intact',()=>{
 const scheme={base:'#113344',accent:'#00ff00',stock:true,layers:[
  {type:number,x:0,y:0,color:'#fff000',size:450,angle:0,alpha:85,mirror:true,num:77}
 ]};
 const art=encodeArt(scheme),copy={...scheme,entry:12};
 const digits=[];
 const ctx=new Proxy({fillText:t=>digits.push(t)},{get:(o,key)=>o[key]??(()=>{})});
 printArt(ctx,copy);
 assert.equal(raceNumber(copy,'24'),'12');
 assert.deepEqual(digits,['12','12']);
 assert.equal(raceNumber(scheme,'24'),'77');assert.equal(encodeArt(scheme),art);
});

import {callPlan,custodyNote} from './custody.js';
import {canPrepare,preparationLimit} from './ru-race.js';
function issueFixture(model,count=8,settings={}){
 const car=tunedProfile(model),course=circuit('orsk');
 const series=createSeries({course:course.id,count,russian:true,lane:2,level:1,
  model,entry:count,setup:car.setup,paint:'mint',...settings},()=>.4);
 const next=(mode=false)=>new TimedHeat(series,course,car,series.groups.map(freshLanes),cleanRun,mode);
 const finish=(heat=next(),lose=false)=>{
  for(const s of heat.sessions)if(s){
   s.laps=[{time:5+(!s.pilotId&&lose?6:s.pilotId/20)}];
   if(!s.pilotId&&lose)s.laps=[];
   s.clock=heat.limit*dt;
  }
  heat.tick=heat.limit;heat.complete();return heat;
 };
 return {series,car,course,next,finish};
}

test('Custody calls follow the qualifying draw and a second return for G-7, not the entry number',()=>{
 const {series,next,finish}=issueFixture('g7',17);
 const first=callPlan(series);
 assert.equal(first.number,17);assert.equal(first.attempts,2);
 assert.deepEqual(first.ids.map(i=>series.pilots[i].call),Array.from({length:17},(_,i)=>i+1));
 assert.equal(first.ids[first.call-1],0);
 assert.ok(!first.warmup&&!first.practice);
 assert.throws(()=>next(true),/Пробная/);
 const one=finish();one.complete();
 assert.match(custodyNote(one),/повторному/);
 assert.deepEqual(callPlan(series),first);
 const two=finish();
 assert.equal(series.phase,'quarter');
 assert.match(custodyNote(two),/закрытую/);
 assert.deepEqual(series.handover.map(r=>[r.action,r.round,r.slots[0]]),[['qual',0,2],['qual',1,2]]);
 assert.equal(callPlan(series).warmup,true);assert.equal(callPlan(series).practice,false);
 assert.throws(()=>next('practice'),/Тренировка/);
});

test('Custody grants a preparation window only to ES-24, ES-32 and F1-32 before semis and finals',()=>{
 for(const id of Object.keys(drives)){
  const {series,finish,next}=issueFixture(id,16);
  assert.ok(!canPrepare(series));
  finish();if(id==='g7')finish();
  const plan=callPlan(series);
  assert.equal(plan.practice,['es24','es32','f132'].includes(id),id);
  assert.ok(plan.warmup&&!plan.qual);
  if(!plan.practice)assert.throws(()=>next('practice'),/Тренировка/);
  if(id.startsWith('prod')){
   assert.equal(series.phase,'final');assert.match(custodyNote(next()),/на трассе/);
  }
 }
 const {series,finish}=issueFixture('es24',24);
 finish();assert.equal(series.phase,'quarter');assert.ok(!canPrepare(series));
 for(let i=0;i<8;i++)finish();
 assert.equal(series.phase,'semi');assert.ok(canPrepare(series));
});

test('Custody practice locks the selected lane, keeps wear, heat, damage and grip but awards no laps or service',()=>{
 const {series,course,car,finish}=issueFixture('es32');
 finish();assert.ok(pickLane(series,7));
 const banks=[freshLanes()],next=type=>new TimedHeat(series,course,car,banks,cleanRun,type);
 const p=next('practice');
 assert.equal(p.remaining,1800);assert.equal(p.remaining,preparationLimit);
 assert.equal(laneNumber(p.player.index,course),7);
 p.tick=0;
 for(let j=0;j<4/dt;j++)p.step(.26,.55,0);
 assert.ok(p.player.tyres.seconds>0);
 p.player.damage.axle=.12;p.player.mechanics.dry=.8;
 assert.equal(requestPit(p,p.player,'oil'),false);
 assert.equal(requestPit(p,p.player),false);
 p.player.laps.push({time:3.1});
 const prior=protocol(series),road=p.player.contact.lane;
 p.complete();p.complete();
 assert.equal(protocol(series),prior);
 assert.equal(series.handover.length,2);
 assert.deepEqual(series.prepared,{phase:'final',lane:7,seconds:4});
 assert.equal(series.tried,false);
 assert.equal(series.pilots[0].history.length,1);
 assert.equal(series.pilots[0].score.laps,0);
 assert.ok(!pickLane(series,3));assert.deepEqual(freeLanes(series),[]);
 assert.throws(()=>next('practice'),/Тренировка/);
 const trial=next(true);
 assert.equal(trial.remaining,60);
 assert.equal(trial.player.index,p.player.index);
 assert.equal(trial.player.contact.lane,road);
 assert.equal(trial.player.tyres.seconds,p.player.tyres.seconds);
 assert.equal(trial.player.damage.axle,.12);
 assert.equal(trial.player.motorTemp,p.player.motorTemp);
 assert.equal(trial.player.mechanics.dry,.8);
 finish(trial);
 assert.throws(()=>next(true),/Пробная/);
 assert.ok(!callPlan(series));
 const race=next(false);
 assert.equal(race.player.index,p.player.index);
 assert.equal(race.player.laps.length,0);assert.equal(race.round,0);
 assert.match(custodyNote(finish(race)),/Смена дорожки/);
 assert.ok(!callPlan(series));
});

test('Custody log and sealed setup survive resuming after practice, warm-up, lane transfer and stage cut',()=>{
 const {series,finish,next,car,course}=issueFixture('f132',16);
 finish();finish(next('practice'));
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,series.groups.map(freshLanes),store));
 const {series:s,banks}=loadCup(store);
 const play=mode=>new TimedHeat(s,course,car,banks,cleanRun,mode);
 assert.deepEqual(s.handover,series.handover);
 assert.equal(s.config.paint,'mint');assert.deepEqual(s.config.setup,car.setup);
 assert.ok(!callPlan(s).practice&&callPlan(s).warmup);
 finish(play(true));
 for(let j=0;j<8;j++){
  assert.equal(callPlan(s),undefined);
  finish(play(),true);
 }
 assert.equal(s.phase,'final');assert.ok(s.eliminated.includes(0));
 assert.equal(s.prepared,undefined);
 assert.ok(!canPrepare(s)&&!callPlan(s));
 assert.throws(()=>play('practice'),/Тренировка/);
 const last=finish(play());
 assert.match(custodyNote(last),/наблюдение/);
 assert.equal(s.handover.at(-1).slots[0],0);
 assert.equal(s.handover.filter(r=>r.slots[0]).length,11);
 assert.deepEqual(s.handover.slice(0,4).map(r=>r.action),['qual','practice','warmup','start']);
 assert.equal(s.handover.at(-2).action,'return');
});

test('Custody starts afresh at the next stage but skips reissue during rotation, for legacy and club events too',()=>{
 const {series,finish,next}=issueFixture('es24',16);
 finish();delete series.handover;
 const training=next('practice');training.tick=training.limit-1;training.step(0,.55,0);
 assert.equal(series.handover[0].seconds,1800);
 for(let j=0;j<8;j++){
  if(j)assert.equal(callPlan(series),undefined);
  finish();
 }
 assert.equal(series.phase,'final');assert.ok(callPlan(series).practice);
 assert.equal(series.handover.at(-1).action,'return');
 for(let j=0;j<8;j++){
  const heat=finish();
  if(j===7)assert.match(custodyNote(heat),/можно забрать/);
 }
 assert.equal(series.done,true);assert.equal(callPlan(series),undefined);
 const club=issueFixture('es24',8,{russian:false,qual:60,duration:60});
 assert.equal(callPlan(club.series),undefined);
 assert.equal(custodyNote(club.finish()),'');
 assert.equal(club.series.handover,undefined);
});

test('Custody rechecks each axle independently at a new series, never between qualifying and the first series',()=>{
 const car=tunedProfile('es24','black',{clearance:1});
 const {series,course,finish}=issueFixture('es24',16,{setup:car.setup});
 const next=mode=>new TimedHeat(series,course,car,series.groups.map(freshLanes),cleanRun,mode);
 const q=next();
 q.player.tyres.advance(1250);
 assert.ok(q.player.tyres.clearance<.8);
 finish(q);
 assert.equal(series.pilots[0].wear,1250);
 finish(next('practice'));
 finish(next(true));
 assert.equal(series.pilots[0].wear,1250);
 for(let j=0;j<8;j++){
  const race=next();
  assert.equal(race.player.tyres.seconds,1250);
  if(!j)race.sessions[1].tyres.advance(60);
  finish(race);
 }
 assert.equal(series.phase,'final');
 assert.equal(series.pilots[0].wear,0);
 assert.equal(series.pilots[1].wear,60);
 assert.deepEqual(Object.keys(series.handover.at(-1).newPair),['0']);
 const practice=next('practice');
 assert.equal(practice.player.tyres.clearance,1);
 practice.sessions[1].tyres.advance(1500);finish(practice);
 assert.equal(series.pilots[1].wear,0);
 assert.deepEqual(Object.keys(series.handover.at(-1).newPair),['1']);
 const trial=next(true);
 trial.player.tyres.advance(1200);finish(trial);
 assert.equal(next().player.tyres.seconds,1200);
 assert.equal(series.handover.at(-1).newPair,undefined);
});

import {finalRows} from './competition.js';
import {childEntry} from './post-race.js';

function finishInspection(field,tamper=()=>{}){
 const {series,next,finish}=field;
 while(!series.done){
  assert.equal(series.inspection,undefined);
  const heat=next();
  if(series.phase==='final'&&series.round===7){
   for(const s of heat.sessions){
    s.tyres.advance(500);
    s.started=true;
    s.s=s.track.length*(1-(s.pilotId+1)/42);
   }
   tamper(heat);
  }
  finish(heat);
  if(series.done)return heat;
 }
}

test('Post-race §2.3.13 merges the two Production-32 lists by entry after every group finishes',()=>{
 const field=issueFixture('prod32',24,{juniors:[24,2,7,10,12,14,16,18,20,22,1]});
 const {series}=field;
 const heat=finishInspection(field);
 const {records,children}=series.inspection;
 assert.deepEqual(records.map(r=>r.entry),[24,2,3,4,5,6,7,8,10,12,14,16,18]);
 assert.equal(children,11);
 assert.equal(records[0].child,1);assert.equal(records.at(-1).child,8);
 assert.equal(records.at(-1).overall,18);
 assert.equal(records[2].child,null);
 assert.equal(series.groups.length,3);
 for(const r of records){
  assert.ok(r.clearance<.8&&r.diameter<heat.sessions[r.id].car.wheels.radius*2);
  assert.ok(!r.dsq);
  assert.ok(r.checks.every(c=>!c.issue&&!/Клиренс|шины|по крылу/.test(c.label)));
  assert.deepEqual(new Set(r.checks.map(c=>c.section)),new Set(['4.3.2','4.3.4','4.3.5','4.3.6','4.3.7','4.3.8','4.3.9']));
 }
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,[],store));const copy=loadCup(store).series;
 assert.deepEqual(copy.inspection,series.inspection);
 const csv=protocol(series);
 assert.equal(protocol(copy),csv);
 assert.equal(csv.match(/"Пройден"/g).length,13);
 assert.ok(csv.includes('"Место в детском зачёте"'));
 heat.complete();assert.equal(series.inspection.records,records);
 delete copy.inspection;
 assert.doesNotMatch(protocol(copy),/Итоговый Техком/);
});

test('Post-race review reads the fitted components, excludes only the offender, and preserves earlier laps',()=>{
 const field=issueFixture('prod32',17,{juniors:[17,2,12]});
 const {series}=field;
 const heat=finishInspection(field,h=>{
  // Change the running car, leaving its pre-start admission sheet untouched.
  h.player.car={...h.player.car,setup:{...h.player.car.setup,module:.35}};
  h.sessions[1].car={...h.sessions[1].car,wheels:{...h.sessions[1].car.wheels,solid:false}};
  h.sessions[11].car={...h.sessions[11].car,setup:{...h.sessions[11].car.setup,frame:'invalid'}};
 });
 const failed=series.inspection.records.filter(r=>r.dsq);
 assert.deepEqual(failed.map(r=>r.id),[0,1,11]);
 assert.deepEqual(failed.map(r=>r.checks.find(c=>c.issue).section),['4.3.9','4.3.8','4.3.4']);
 assert.equal(heat.rows().at(-1).dsq,true);
 assert.equal(ruTable(heat.results)[0].id,2);
 assert.equal(finalRows(series).length,14);
 assert.equal(cupPodium(series).drivers[0].entry,3);
 assert.equal(career.classification(series)[0],2);
 const [header,...rows]=protocol(series).slice(1).split('\r\n').map(s=>s.slice(1,-1).split('";"'));
 assert.ok(rows.every(row=>row.length===header.length));
 const pilot=rows.filter(r=>r.at(-2)==='17');
 assert.deepEqual(pilot.map(r=>r[2]),[...Array(8).fill('1'),'ДСК']);
 assert.deepEqual(pilot.map(r=>r[26]),[...Array(8).fill('1'),'ДСК']);
 assert.equal(pilot.at(-1).at(-1),'ДСК');
 assert.ok(pilot.at(-1)[13]);assert.equal(pilot.at(-1)[6],'8,976');
 assert.equal(rows.find(r=>r.at(-2)==='3'&&r.at(-1)).at(-1),'1');
 assert.equal(rows.find(r=>r.at(-2)==='12'&&r.at(-1))[30],'ДСК');
});

test('Post-race scope covers 2–40 entrants and does not impose Russian Production-32 checks on other cups',()=>{
 for(const [n,expected] of [[2,2],[8,8],[40,16]]){
  const field=issueFixture('prod32',n,{juniors:Array.from({length:8},(_,i)=>i+13)});
  finishInspection(field);
  assert.equal(field.series.inspection.records.length,expected);
 }
 const club=issueFixture('prod32',8,{russian:false,duration:30,qual:30});
 const other=issueFixture('prod24');
 for(const field of [club,other]){
  finishInspection(field);assert.equal(field.series.inspection,undefined);
 }
 const noPodium=issueFixture('prod32',2);
 finishInspection(noPodium,h=>{for(const s of h.sessions)s.car=tunedProfile('prod32','black',{drive:'bldc'})});
 assert.deepEqual(finalRows(noPodium.series),[]);
 assert.equal(cupPodium(noPodium.series),undefined);
});

test('Post-race decisions persist in youth seasons, with no prize, place or team credit for an excluded driver',()=>{
 for(const category of ['u14','u18']){
  const state=career.newCareer(category);
  const entry='prod32',omit=career.defaultOmission(state,entry);
  while(career.nextEvent(state).model!=='prod32'){
   const {series}=career.startCareer(state,entry,omit);
   state.results.push({index:state.results.length,order:series.pilots.map(p=>p.id)});
  }
  const {series}=career.startCareer(state,entry,omit);
  const {model,course}=series.config,profile=career.careerCar(state,model);
  const {xp,balance}=state;
  while(!series.done){
   const h=new TimedHeat(series,circuit(course),profile,series.groups.map(freshLanes),cleanRun);
   for(const s of h.sessions)s.laps=[{time:5+s.pilotId/20}];
   if(h.round===7)h.player.car=tunedProfile('prod32','black',{motor:'hot',module:.35});
   h.complete();
  }
  assert.ok(series.pilots.every(p=>childEntry(series.config,p.id)));
  assert.equal(series.inspection.records.length,8);
  const r=career.checkpointCareer(state,series,[]);
  assert.equal(r.place,0);assert.equal(r.prize,0);assert.equal(r.xp,0);
  assert.equal(state.xp,xp);assert.equal(state.balance,balance);
  assert.ok(!r.order.includes(0));
  assert.equal(r.order.length,series.pilots.length-1);
  const cell=career.teamTable(state,category).flatMap(t=>t.cells).find(c=>c.id===0&&c.model===model);
  assert.equal(cell.pts,0);
  assert.equal(career.checkpointCareer(state,series,[]),undefined);
  const storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
  career.saveCareer(state,storage);
  const copy=career.loadCareer(storage,category);
  assert.deepEqual(copy.results.at(-1).inspection,series.inspection);
  assert.equal(career.careerProtocol(copy).match(/"ДСК"/g).length,1);
 }
});

import {afterGate,countedPart,pitPlan,pitSeconds,servicing} from './pit-service.js';

function serviceFixture(seconds=5){
 const field=issueFixture('prod32',2);
 field.finish();
 const h=field.next(),s=h.player;
 h.tick=h.limit-Math.round(seconds/dt);
 s.clock=h.tick*dt;
 s.tyres.advance(600);s.damage={brush:.33,body:.24,axle:.28};
 s.started=true;s.s=s.track.length*.625;s.lapStart=s.clock-4;
 s.laps=[{time:5.21},{time:5.9}];
 s.mechanics.dry=.4;s.mechanics.support=.5;
 return {...field,h,s};
}

test('Pit §2.5.15 on-site work preserves the unfinished lap and changes only the selected parts',()=>{
 for(const job of ['adjust','tyres','oil']){
  const {h,s,series}=serviceFixture();
  const from=s.s,seconds=pitSeconds(h,job);
  const plan=pitPlan(h,s,job);
  assert.equal(plan.bench,false);assert.equal(plan.carry,0);
  assert.ok(requestPit(h,s,job));
  for(let i=0;i<Math.round(seconds/dt);i++)h.step(1,.55,0);
  assert.equal(s.v,0);assert.equal(s.s,from);
  assert.equal(s.tyres.seconds,job==='tyres'?0:600);
  assert.equal(s.damage.axle,.28);
  assert.equal(s.damage.brush,job==='adjust'?0:.33);
  assert.equal(s.damage.body,job==='adjust'?0:.24);
  assert.equal(s.mechanics.dry,job==='oil'?0:.4);
  assert.equal(s.pitLog[0].to,from);
  assert.ok(Math.abs(s.lapTime-4-seconds)<1e-8);
  assert.ok(Math.abs(countedPart(s)-.625)<1e-9);
  h.complete();
  assert.equal(series.pilots[0].history.at(-1).pit,seconds);
  assert.match(protocol(series),/на месте/);
 }
});

test('Pit bench return beyond the sensors gives no free distance, ghost sweep, short lap or tyre rotation',()=>{
 const {series,h,s}=serviceFixture(30);
 const previous=s.s;
 s.v=6;s.drift=.3;s.slide=.28;s.previous.s=s.s;
 const before=[s.driveTravel,s.rollTravel];
 assert.ok(requestPit(h,s));
 for(let i=0;i<720;i++)h.step(1,.55,0);
 assert.equal(s.s,afterGate);assert.notEqual(stopZone(s),'Датчики');
 assert.equal(s.laps.length,2);assert.equal(s.previous.s,s.s);
 for(const f of [0,.25,.99,1])assert.equal(playback(s,f).s,s.s);
 assert.equal(countedPart(s),0);
 assert.equal(h.rows().find(r=>!r.id).part,0);
 assert.deepEqual([s.driveTravel,s.rollTravel],before);
 assert.deepEqual(s.damage,intact());assert.equal(s.tyres.seconds,0);
 assert.equal(s.pitLog[0].from,previous);
 assert.ok(Math.abs(s.lapTime-7)<1e-8);
 s.s+=.72;h.complete();
 const p=series.pilots[0];
 assert.equal(p.score.laps,2);
 assert.ok(Math.abs(p.score.part-.72/s.track.length)<1e-10);
 assert.match(protocol(series),/за датчиками 0,110 м/);
 const reloaded=JSON.parse(JSON.stringify(series));
 const heat=new TimedHeat(reloaded,circuit('orsk'),s.car,reloaded.groups.map(freshLanes),cleanRun);
 const car=heat.player;
 assert.ok(Math.abs(countedPart(car)-p.score.part)<1e-10);
 assert.equal(car.gateOffset,afterGate);
 car.s=car.track.length-.001;car.v=1;car.tick(0);
 assert.equal(car.laps.length,1);
 assert.ok(car.laps[0].time>7&&car.laps[0].time<7.01);
 assert.equal(car.gateOffset,0);
 assert.equal(countedPart(car),car.s/car.track.length);
});

test('Pit carry-over bills exactly the active time, survives lane changes and returns only on the last tick',()=>{
 for(const job of ['supports','tyres']){
  const left=job==='tyres'?1:4;
  const {h,series,s}=serviceFixture(left);
  const span=pitSeconds(h,job)-left;
  assert.equal(canPit(h,s,job),false);
  assert.equal(pitPlan(h,s,job).carry,span);
  assert.ok(requestPit(h,s,job,true));
  while(!h.results)h.step(1,.55,0);
  const p=series.pilots[0],r=p.history.at(-1);
  assert.equal(p.score.part,0);assert.equal(p.score.laps,2);
  assert.equal(h.rows().find(row=>row.id===0).part,0);
  assert.equal(r.pit,left);assert.deepEqual(r.jobs,[]);
  assert.equal(p.wear,600);assert.equal(p.mechanics.support,.5);
  assert.equal(p.pendingRepair.ticks,Math.round(span/dt));
  assert.match(protocol(series),/снята до конца заезда/);
  const storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
  assert.ok(saveCup(series,series.groups.map(freshLanes),storage));
  const saved=loadCup(storage);
  const more=new TimedHeat(saved.series,circuit('orsk'),s.car,saved.banks,cleanRun);
  const car=more.player;
  assert.notEqual(s.index,car.index);assert.equal(car.servicing,job);
  while(more.tick<0)more.step(1,.55,0);
  assert.equal(car.clock,0);
  for(let j=1;j<p.pendingRepair.ticks;j++)more.step(1,.55,0);
  assert.equal(car.mechanics.support,.5);assert.equal(car.tyres.seconds,600);
  assert.equal(car.servicing,job);
  more.step(1,.55,0);
  assert.equal(car.servicing,false);
  assert.equal(car.mechanics.support,job==='supports'?0:.5);
  assert.equal(car.tyres.seconds,job==='tyres'?0:600);
  assert.equal(car.s,afterGate);
  assert.equal(car.serviced,span);assert.equal(countedPart(car),0);
  more.complete();
  assert.equal(saved.series.pilots[0].pendingRepair,undefined);
  assert.match(protocol(saved.series),/продолжение → за датчиками/);
 }
});

test('Pit finish on the exact tick counts a fraction. One tick short requires consent and freezes between lanes',()=>{
 for(const missing of [0,1]){
  const {h,s,series}=serviceFixture(2);
  h.tick+=missing;
  assert.equal(canPit(h,s,'oil'),!missing);
  assert.equal(pitPlan(h,s,'oil').carry,missing*dt);
  assert.ok(requestPit(h,s,'oil',true));
  while(!h.results)h.step(0,.55,0);
  const p=series.pilots[0];
  assert.equal(p.pendingRepair?.ticks??0,missing);
  assert.equal(p.mechanics.dry,missing?.4:0);
  assert.equal(p.damage.body,missing?.24:0);
  assert.equal(p.score.part,missing?0:.625);
  assert.equal(h.results[0].find(r=>!r.id).part,p.score.part);
 }
 const {h,s}=serviceFixture(1);
 h.round=7;
 assert.ok(!canPit(h,s,'tyres',true));
 assert.ok(!canPit(h,s,'repair',true));
 h.round=0;h.qual=true;
 assert.ok(!canPit(h,s,'oil',true));
 h.tick=0;
 assert.ok(!canPit(h,s,'tyres',true));
 assert.ok(canPit(h,s,'repair'));
});

test('Pit bots prioritise field fixes and tyre changes, reserving a bench for a damaged axle',()=>{
 for(const job of ['adjust','tyres','repair']){
  const {h}=serviceFixture(17),s=h.sessions[1];
  s.started=true;s.s=.36*s.track.length;
  if(job==='adjust')s.damage.brush=.44;
  if(job==='tyres')s.tyres.advance(3550);
  if(job==='repair')s.damage.axle=.49;
  h.step(0,.55,0);
  assert.equal(s.servicing,job);
  for(let i=1;i<Math.round(pitSeconds(h,job)/dt);i++)h.step(0,.55,0);
  assert.equal(s.servicing,false);
  assert.equal(s.s,job==='repair'?afterGate:.36*s.track.length);
  assert.equal(s.damage.brush,0);assert.equal(s.damage.axle,0);
  assert.equal(s.tyres.seconds,0);
 }
});

import {axleBush,bushDisplay} from './axle-view.js';

test('Production rear supports stay plain independently of motor bearings in all three rule sets',()=>{
 for(const [id,section] of [['prod24','4.4.7'],['prod32','4.3.8'],['junior32','4.8.8']]){
  for(const [frame] of frameList(id)){
   const p=tunedProfile(id,null,{frame,coverSeat:'grw',driveSeat:'d606'});
   const row=patch=>technicalChecks(id,p.setup,p.kit,{...p.wheels,...patch},p.wind)
    .find(r=>r.label==='Задняя ось и опоры');
   assert.equal(row({}).section,section);
   assert.equal(row({}).issue,null);
   for(const [key,word] of [['solid','Трубчатая'],['bushings','шариковые']]){
    const bad=row({[key]:false});
    assert.ok(bad.value.includes(word)&&bad.issue.includes(section));
   }
  }
 }
 const p=tunedProfile('junior24');
 assert.ok(!p.wheels.bushings&&!p.wheels.spindle.bush&&p.wheels.spindle.bearing);
 assert.ok(!p.kit.checks.some(r=>r.label==='Задняя ось и опоры'));
});

test('VITULA B1300 has a through bore, radial groove and two flipped views resting on the block',()=>{
 const {wheels}=tunedProfile('prod32'),spec=wheels.spindle.bush;
 const g=axleBush(spec),p=g.attributes.position;
 const b=new Box3().setFromBufferAttribute(p);
 assert.ok(Math.abs(b.max.z-b.min.z-2.4)<.00001);
 let min=10,groove=10,seat=0;
 for(let i=0;i<p.count;i++){
  const r=Math.hypot(p.getX(i),p.getY(i));
  min=Math.min(min,r);
  // Exclude the flange plane, including the rotation error around z=0.
  if(r>1.6&&p.getZ(i)<-.0001){seat=Math.max(seat,r);groove=Math.min(groove,r)}
 }
 assert.ok(min>1.18&&min<1.20&&groove<seat-.25);
 assert.ok(Math.abs(2*seat-4.76)<.00001);
 const display=bushDisplay(wheels);
 const parts=display.group.children.filter(m=>m.material.isMeshStandardMaterial);
 assert.equal(parts.length,2);
 assert.equal(parts[0].rotation.x,-parts[1].rotation.x);
 for(const m of parts){
  const box=new Box3().setFromObject(m,true);
  assert.ok(Math.abs(box.min.y)<.00001&&Math.abs(box.max.y-2.4)<.00001);
 }
 display.dispose();g.dispose();
});

test('JK A1 and A9 go through both B1300 bushes with all rim options and remain visible only in the bridge view of the bare frame',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['prod24','prod32','junior32'])for(const [frame] of frameList(id)){
   const length=id==='prod24'?55:50;
   for(const rim of rims[id]){
    const profile=tunedProfile(id,null,{frame,rim:rim.code,brace:1.6});
    const {wheels,setup}=profile;
    assert.equal(wheels.spindle.length,length);
    assert.ok(wheels.edge>length/2&&length/2>wheels.edge-rim.width);
    const car=buildModel(id,'mint',true,null,false,setup);
    const ch=car.getObjectByName('chassis'),hub=car.getObjectByName('rear-axle');
    const shaft=ch.children.find(m=>m.userData.spindleCount);
    const {frameCount,spindleCount}=shaft.userData;
    const g=shaft.geometry,mm=car.scale.z*1000;
    const end=new Box3();
    for(let i=frameCount;i<frameCount+spindleCount;i++){
     const point=new Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i));
     end.expandByPoint(point.sub(hub.position).multiplyScalar(mm));
    }
    for(const v of [end.max,end.min]){
     assert.ok(Math.abs(Math.abs(v.z)-length/2)<.00001);
     assert.ok(Math.abs(Math.abs(v.y)-1.18)<.00001&&Math.abs(Math.abs(v.x)-1.18)<.00001);
    }
    car.showChassis(true);car.updateMatrixWorld(true);
    for(const s of [-1,1]){
     const start=ch.localToWorld(hub.position.clone().add(new Vector3(.21,.15,s*50/mm)));
     const ray=new Raycaster(start,new Vector3(0,0,s),0,.05);
     assert.equal(ray.intersectObject(hub).length,0);
     for(const mode of ['posts','bridge']){
      withBareFrame(car,()=>{
       const hits=ray.intersectObjects(ch.children.filter(m=>m.visible));
       if(mode==='posts')assert.equal(hits.length,0,frame);
       else assert.ok(Math.abs(hits[0].distance*1000-(50-length/2))<.001,frame);
      },mode);
      assert.equal(g.drawRange.count,Infinity);
     }
    }
    car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
   }
  }
 }finally{delete globalThis.document}
});

import {bellDisplay,bellReadings,bellViews} from './bell-view.js';

test('Bench electrical frequency follows measured Kv, selected pole pairs and motor audio across all eight classes',()=>{
 for(const [id,motors] of Object.entries(bldc))for(const [unit,,kv,poles] of motors){
  const p=tunedProfile(id,null,{drive:'bldc',unit});
  const data=bellReadings(p.kit);
  assert.equal(data.rpm,p.kit.noLoad);
  assert.equal(data.hz,kv*12/60*(poles/2));
  assert.equal(data.pairs,soundState(id,0,0,0,{p:[0,0,0],yaw:0},3,2,0,0,p.setup).events);
  if(p.kit.bell.spec.custom||p.kit.bell.spec.nine){
   assert.ok(data.estimate);
   const measured=bellReadings(tunedProfile(id,null,{drive:'bldc',unit,measuredKv:kv+250}).kit);
   assert.equal(measured.rpm,data.rpm+3000);
   assert.equal(measured.hz-data.hz,50*data.pairs);
   assert.equal(measured.estimate,false);
  }
 }
});

test('Three slotted webs and individual magnets are real openings in both ZHUK rotors',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const unit of ['zh6','zh12']){
   const p=tunedProfile('es32',null,{drive:'bldc',unit});
   const car=buildModel(p.id,'mint',true,null,false,p.setup);
   const spec=p.kit.bell.spec;
   const trim=car.getObjectByName('bell-trim').clone();
   const magnets=car.getObjectByName('bell-magnets').clone();
   const mm=car.scale.y*1000;
   const trace=(obj,r,angle)=>new Raycaster(new Vector3(r*Math.cos(angle)/mm,
    r*Math.sin(angle)/mm,-12/mm),new Vector3(0,0,1)).intersectObject(obj).length>0;
   for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    assert.ok(trace(trim,3.13,a));
    assert.ok(!trace(trim,4.9,a));
    assert.ok(trace(trim,4.9,a+.16));
    assert.ok(!trace(trim,4.9,a+Math.PI/3));
   }
   const count=unit==='zh6'?6:12;
   // Find the real gaps around the circumference without assuming
   // an absolute orientation of the bell in its fixture.
   const scan=Array.from({length:360},(_,i)=>trace(magnets,6.1,i*Math.PI/180));
   const gaps=scan.flatMap((hit,i)=>!hit&&scan[(i+359)%360]?[i]:[]);
   assert.equal(gaps.length,count);
   for(let i=0;i<count;i++){
    assert.equal((gaps[(i+1)%count]-gaps[i]+360)%360,360/count);
   }
   const wind=car.getObjectByName('stator-windings').geometry.attributes.position;
   const runs=spec.turns*spec.strands;
   assert.equal(wind.count,9*runs*29*9);
   for(let i=0;i<wind.count;i++){
    const tooth=Math.floor(i/(runs*29*9)),a=tooth*2*Math.PI/9;
    const x=wind.getX(i)*mm,y=wind.getY(i)*mm,r=Math.hypot(x,y);
    assert.ok(r>2.15&&r<5.5);
    assert.ok(Math.cos(Math.atan2(y,x)-a)>Math.cos(Math.PI/9));
   }
  }
 }finally{delete globalThis.document}
});

test('Motor holders display the actual bell, spindle and stationary stack without adjusting the race assembly',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,list] of Object.entries(bldc))for(const [unit] of list){
   const p=tunedProfile(id,null,{drive:'bldc',unit});
   const car=buildModel(id,'mint',true,null,false,p.setup);
   const original=car.getObjectByName('armature'),material=car.getObjectByName('stator').material;
   original.rotation.z=.97;
   const parent=original.parent;
   for(const mode of bellViews){
    const view=bellDisplay(car,mode);
    const get=name=>view.group.getObjectByName(name);
    view.group.updateMatrixWorld(true);
    assert.ok(view.focus>0);
    assert.equal(!!get('motor-spindle'),mode!=='bellCore');
    assert.equal(!!get('stator'),['bellPair','bellCore','bellGap','bellBuilt'].includes(mode));
    if(mode==='bellBuilt'){
     assert.ok(get('lead-boot')&&get('bearing-shield')&&get('stator-hub'));
     assert.ok(new Box3().setFromObject(get('motor-on-stand'),true).min.y>.99);
     assert.equal(get('motor-spindle').position.z,0);
    }
    if(mode==='bellGap'){
     assert.ok(!get('stator-hub')&&!get('motor-bearing')&&!get('bearing-shield'));
     const diameter=name=>{
      const b=new Box3().setFromObject(get(name),true);
      return b.max.x-b.min.x;
     };
     const magnets=get('bell-magnets'),core=get('stator');
     const centre=magnets.getWorldPosition(new Vector3());
     assert.ok(centre.distanceTo(core.getWorldPosition(new Vector3()))<1e-6);
     const radial=(node,op)=>{
      const point=new Vector3(),v=node.geometry.attributes.position;
      let r=op===Math.min?Infinity:0;
      for(let i=0;i<v.count;i++){
       point.fromBufferAttribute(v,i).applyMatrix4(node.matrixWorld).sub(centre);
       r=op(r,Math.hypot(point.x,point.z));
      }
      return r;
     };
     const gap=radial(magnets,Math.min)-radial(core,Math.max);
     assert.ok(gap>.16&&Math.abs(gap-bellReadings(p.kit).gap)<.003,unit+' gap '+gap);
     assert.ok(diameter('bell-magnets')>diameter('stator'));
    }
    for(const key of ['loose-bell','loose-stator'])if(get(key)){
     assert.ok(new Box3().setFromObject(get(key),true).min.y>=.99);
    }
    if(get('rotor-bell')){
     const box=new Box3().setFromObject(get('rotor-bell'),true);
     assert.ok(Math.abs(box.max.x-box.min.x-p.kit.bell.spec.bell)<.025);
    }
    if(get('stator')){
     assert.equal(get('stator').geometry,car.getObjectByName('stator').geometry);
     assert.notEqual(get('stator').material,material);
    }
    view.dispose();
    assert.equal(original.parent,parent);assert.equal(original.rotation.z,.97);
    assert.equal(car.getObjectByName('stator').material,material);
   }
   car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
  }
 }finally{delete globalThis.document}
});

test('Open armature stand reads the copper slots at both timing limits on every blank',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const direction=box=>{
  const a=box.geometry.attributes.position;
  let x=0,y=0;
  for(let i=0;i<24;i++){x+=a.getX(i);y+=a.getY(i)}
  return Math.atan2(y,x);
 };
 let n=0;
 try{
  for(const id of ['es32','es24','g7','f132'])for(const rotor of catalogue(id).rotor[1]){
   const options=catalogue(id,{rotor});
   for(const edge of [Math.min,Math.max]){
    const timing=edge(...options.timing[1]),shaft=edge(...options.shaft[1]);
    const p=tunedProfile(id,null,{rotor,timing,shaft});
    const car=buildModel(id,'mint',false,null,false,p.setup);
    car.scale.multiplyScalar(1000);car.setWheelTravel(.028);
    const original=car.getObjectByName('armature'),spin=original.rotation.z;
    const copper=original.getObjectByName('commutator').geometry;
    for(const view of ['rotorSide','rotorEnd']){
     const d=motorDisplay(car,p,false,view),get=name=>d.group.getObjectByName(name);
     assert.equal(get('winding').userData.turns,p.kit.coil.turns);
     assert.ok(get('comm-core')&&get('terminals')&&!get('drive-pinion'));
     assert.ok(Number.isFinite(d.floor)&&d.floor<0&&d.length>20);
     const comm=get('commutator').geometry;
     assert.notEqual(comm,copper);
     if(view==='rotorEnd'){
      const lead=timing*Math.PI/180;
      const slot=direction(get('segments'))+get('armature').rotation.z+get('segments').rotation.z;
      assert.ok(Math.abs(slot-lead)<1e-6);
      assert.ok(Math.abs(direction(get('timing-marks'))-slot)<1e-6);
      // Copper must leave the central insulation channel clear at all
      // three pointer angles, including the small-diameter Formula arm.
      const points=comm.attributes.position;
      let closest=1;
      for(let i=0;i<points.count;i++){
       const angle=Math.atan2(points.getY(i),points.getX(i))+get('armature').rotation.z;
       closest=Math.min(closest,Math.abs(Math.sin(1.5*(angle-lead))));
      }
      assert.ok(closest>.024&&closest<.06);
      assert.ok(Math.abs(d.floor+20.25)<.01);
     }else{
      const pin=get('motor-spindle'),v=get('v-block');
      const back=pin.position.z-pin.geometry.parameters.height/2;
      assert.ok(v.position.z>back&&v.position.z+.8<get('commutator').position.z-1.5);
      const pts=v.geometry.attributes.position;
      let cut=-10;
      for(let i=0;i<pts.count;i++)if(Math.abs(pts.getX(i))<.06)cut=Math.max(cut,pts.getY(i));
      assert.ok(Math.abs(cut*car.scale.y+shaft/Math.SQRT2)<.08);
     }
     let freed=0;comm.addEventListener('dispose',()=>freed++);
     d.dispose();assert.equal(freed,1);
     assert.equal(original.getObjectByName('commutator').geometry,copper);
     assert.equal(original.rotation.z,spin);
    }
    n++;
   }
  }
  assert.equal(n,36);
 }finally{delete globalThis.document}
});

test('Bore check preserves the radial gap and both stationary pole stacks after separating them',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32','f132','g7'])for(const airGap of [.1,.3]){
   const p=tunedProfile(id,null,{airGap,segments:24,motor:airGap===.1?'rpm':'stock'});
   const car=buildModel(id,'mint',false,null,false,p.setup);
   car.scale.multiplyScalar(1000);
   const parts=car.getObjectByName('motor-assembly').children.filter(o=>o.name==='field-segments');
   assert.equal(parts.length,2);
   for(const mode of ['rotorSplit','rotorField']){
    const d=motorDisplay(car,p,false,mode);
    const copy=d.group.children.filter(o=>o.name==='field-segments');
    assert.equal(copy.length,2);
    assert.equal(copy.reduce((n,m)=>n+m.userData.count,0),id==='f132'?2:24);
    const winding=d.group.getObjectByName('winding');
    if(p.kit.coil)assert.equal(winding.userData.turns,p.kit.coil.turns);
    else{
     assert.ok(winding.userData.illustrative);
     assert.equal(winding.userData.turns,undefined);
     assert.notEqual(winding.geometry,car.getObjectByName('winding').geometry);
    }
    const supports=d.group.children.filter(o=>o.name==='pole-support');
    assert.equal(supports.length,4);
    for(const m of supports){
     // When looking down the bore no jaw may hide the measured gap.
     const v=m.geometry.attributes.position;
     for(let i=0;i<v.count;i++)assert.ok(Math.abs(v.getX(i))*car.scale.y>p.kit.armature.diameter/2+airGap);
    }
    assert.ok(d.group.getObjectByName('field-holder')&&!d.group.getObjectByName('drive-pinion'));
    assert.ok(new Vector3(0,0,-1).applyQuaternion(d.group.quaternion).y>.999);
    for(const [i,m] of copy.entries()){
     assert.equal(m.geometry,parts[i].geometry);
     assert.equal(parts[i].position.x,0);
     const a=m.geometry.attributes.position;
     let r=Infinity;
     for(let j=0;j<a.count;j++)r=Math.min(r,Math.hypot(a.getX(j)+m.position.x,a.getY(j))*car.scale.y);
     const gap=r-p.kit.armature.diameter/2;
     if(mode==='rotorField')assert.ok(Math.abs(gap-airGap)<.025,id+' bore '+gap);
     else assert.ok(gap>2);
    }
    d.dispose();
   }
  }
 }finally{delete globalThis.document}
});

import {bearingParts,bearingDisplay} from './euro-bearing.js';
import {euroPost} from './euro-frame.js';

test('Retainer pockets and shields clear the steel balls in full and assembled rear bearings',()=>{
 const center=new Vector3(),nearest=new Vector3(),face=new Triangle();
 for(const id of ['es32','es24','junior24','g7','f132']){
  const b=tunedProfile(id).wheels.spindle.bearing;
  const pitch=(b.bore+b.od)/4,ball=.43*(b.od-b.bore)/3;
  for(const detail of [false,true]){
   const parts=bearingParts(b,detail);
   assert.equal(parts.some(x=>x.name==='cage'),detail||!b.shield);
   for(const {name,g,z} of parts){
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
     assert.ok(Number.isFinite(uv.getX(i)+uv.getY(i)));
     const x=position.getX(i),y=position.getY(i),r=Math.hypot(x,y);
     const u=uv.getX(i),v=uv.getY(i);
     assert.ok(Math.abs(Math.hypot((u-Math.round(u))*8,v)-(r-b.bore/2))<.00051);
     if(name==='cage')assert.ok(Math.abs(r-pitch)<ball*.74);
    }
    if(name!=='balls'){
     let gap=Infinity;
     for(let i=0;i<g.index.count;i+=3){
      face.setFromAttributeAndIndices(position,g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2));
      for(let j=0;j<b.balls;j++){
       const a=Math.PI*2*j/b.balls;
       center.set(pitch*Math.cos(a),pitch*Math.sin(a),b.lip-b.length/2-z);
       gap=Math.min(gap,face.closestPointToPoint(center,nearest).distanceTo(center)-ball);
      }
     }
     assert.ok(gap>0,id+' '+name+' '+detail+' gap '+gap);
    }
    g.dispose();
   }
  }
 }
});

test('Both rear inner rings follow wheel travel and the cage stays circular throughout the orbit, including ES-32',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es32','es24','junior24','g7','f132','prod24','prod32','junior32']){
   const p=tunedProfile(id),car=buildModel(id,'mint',false,p.tyres,false,p.setup);
   const get=k=>car.getObjectByName(k),frame=get('chassis');
   const rings=frame.children.find(x=>x.userData.rearRings);
   const cage=frame.children.find(x=>x.userData.rearCages);
   const rotor=get('rear-wheels'),spec=p.wheels.spindle.bearing;
   assert.equal(!!rings,!!spec);assert.equal(!!cage,!!spec&&!spec.shield);
   car.setWear({leftLoss:.17,rightLoss:.31});
   const origin=new Vector3(),v=new Vector3();
   for(let i=-24;spec&&i<=24;i++){
    const angle=Math.PI*i/12;
    const orbit=(1-.43*(spec.od-spec.bore)/3/((spec.od+spec.bore)/4))/2;
    car.setWheelTravel(-angle*rotor.userData.radius/orbit);car.updateMatrixWorld(true);
    assert.equal(rings.rotation.z,rotor.rotation.z);
    if(cage)assert.ok(Math.abs(Math.sin((cage.rotation.z-angle)/2))<1e-8);
    for(const mesh of [rings,cage].filter(Boolean)){
     const pos=mesh.geometry.attributes.position;
     mesh.getWorldPosition(origin);
     assert.ok(origin.distanceTo(get('rear-axle').getWorldPosition(v))<1e-8);
     // A slot car body can have three different scale factors. Bearings
     // must preserve real millimetres both radially and along the shaft.
     const x=new Vector3(1,0,0).transformDirection(mesh.matrixWorld);
     const y=new Vector3(0,1,0).transformDirection(mesh.matrixWorld);
     assert.ok(Math.abs(x.dot(y))<1e-7);
     for(let j=0;j<pos.count;j+=43){
      const size=v.fromBufferAttribute(pos,j).length();
      assert.ok(Math.abs(v.applyMatrix4(mesh.matrixWorld).distanceTo(origin)*1000-size)<1e-5,id+' '+angle);
     }
    }
   }
   if(spec){
    for(const mode of id==='junior24'?['posts','bridge','playGear','playWheel']:['posts','bridge']){
     withBareFrame(car,()=>{
      assert.ok(rings.visible);assert.equal(rings.position.z,0);
      if(cage)assert.ok(cage.visible);
     },mode);
    }
   }
   car.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  }
 }finally{delete globalThis.document}
});

test('The bearing demonstration turns both faces together, uncovers one shield and leaves the exploded layout still',()=>{
 for(const id of ['es32','es24','junior24','g7','f132']){
  const b=tunedProfile(id).wheels.spindle.bearing;
  const pair=bearingDisplay(b,false),parts=bearingDisplay(b,true);
  assert.equal(parts.turn,undefined);
  const items=pair.group.children;
  assert.equal(items.filter(m=>m.name==='inner'&&m.getObjectByName('witness')).length,2);
  for(const side of [-1,1]){
   const marks=['inner','cage'].map(name=>{
    const mesh=items.find(m=>m.name===name&&Math.sign(m.position.x)===side);
    const dot=mesh.getObjectByName('witness');
    // Paint must not add anything to the measurement, even when
    // viewed from the back of a shielded bearing.
    if(name==='inner')assert.equal(dot.position.z,side*b.length/2);
    return Math.atan2(dot.position.y,dot.position.x);
   });
   assert.ok(Math.abs(marks[0]-marks[1])<1e-8);
  }
  for(const degrees of [0,210,360,70,0]){
   const actual=pair.turn(degrees,!!degrees);
   const expected=degrees*(1-.43*(b.od-b.bore)/3/((b.od+b.bore)/4))/2;
   assert.ok(Math.abs(actual-expected)<1e-8);
   for(const mesh of items.filter(m=>m.name)){
    const rotation=['balls','cage'].includes(mesh.name)?expected:mesh.name==='inner'?degrees:0;
    assert.ok(Math.abs(mesh.rotation.z+Math.sign(mesh.position.x)*rotation*Math.PI/180)<1e-8);
    assert.equal(mesh.visible,!(mesh.position.x>0&&mesh.name==='front-shield'&&degrees));
   }
  }
  pair.dispose();parts.dispose();
 }
});

test('GRW rings, shields and retainer fit the stationary seat and the two bench layouts',()=>{
 for(const id of ['es24','es32']){
  const spec=tunedProfile(id).wheels.spindle.bearing,shield=id==='es24';
  assert.equal(spec.name,shield?'GRW SSF682-ZZ':'GRW SSF682');
  assert.deepEqual([spec.bore,spec.od,spec.length],[2,5,shield?2.3:1.5]);
  const shapes=bearingParts(spec,true);
  for(const {name,g,z} of shapes){
   const p=g.attributes.position;
   let inner=Infinity,outer=0,first=Infinity,last=-Infinity;
   for(let i=0;i<p.count;i++){
    const h=z+p.getZ(i),r=Math.hypot(p.getX(i),p.getY(i));
    inner=Math.min(inner,r);outer=Math.max(outer,r);
    first=Math.min(first,h);last=Math.max(last,h);
    if(name==='outer'&&h<-.00001)assert.ok(r<=2.50001);
   }
   assert.ok(inner>1&&first>=spec.lip-spec.length-.00001&&last<=spec.lip+.00001);
   if(name==='outer')assert.ok(outer>2.75&&Math.abs(last-first-spec.length)<.00001);
   if(name==='inner')assert.ok(inner<1.02&&outer<1.42);
   if(name==='cage')assert.ok(inner>1.42&&outer<2.07);
   g.dispose();
  }
  for(const apart of [true,false]){
   const d=bearingDisplay(spec,apart);
   const parts=d.group.children.filter(m=>m.material.isMeshStandardMaterial);
   assert.equal(parts.length,(shield?6:4)*(apart?1:2));
   assert.equal(parts.filter(m=>m.name==='front-shield').length,shield?(apart?1:2):0);
   const rows=new Map();
   for(const m of parts){
    const box=new Box3().setFromObject(m,true);
    const x=m.position.x;
    if(!rows.has(x))rows.set(x,new Box3());
    rows.get(x).union(box);
   }
   const boxes=[...rows.values()].sort((a,b)=>a.min.x-b.min.x);
   assert.equal(boxes.length,apart?(shield?5:3):2);
   boxes.forEach((b,i)=>{
    assert.ok(Math.abs(b.min.y)<1e-5&&b.max.y<spec.length+.00001);
    if(i)assert.ok(b.min.x>boxes[i-1].max.x);
   });
   const geometries=new Set(d.group.children.map(m=>m.geometry));
   let freed=0;
   for(const g of geometries)g.addEventListener('dispose',()=>freed++);
   d.dispose();assert.equal(freed,geometries.size);
  }
 }
});

test('M639 stays concentric and 55 mm long across the seven ES chassis and all 32 frame and rim combinations',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 let total=0;
 try{
  for(const id of ['es24','es32'])for(const [frame] of frameList(id)){
   const {outline,bore}=euroPost(id,frame,id==='es32'?9.4:8.65);
   const area=points=>Math.abs(points.reduce((sum,[x,y],i)=>{
    const [nx,ny]=points[(i+1)%points.length];return sum+x*ny-nx*y;
   },0)/2);
   const g=stamping(outline,[bore],.76,0),p=g.attributes.position;
   let surface=0;
   for(let i=0;i<p.count;i+=3){
    if([0,1,2].every(k=>p.getY(i+k)>.759))surface+=area([0,1,2].map(k=>[p.getX(i+k),p.getZ(i+k)]));
   }
   assert.ok(Math.abs(surface-area(outline)+area(bore))<.0001);
   g.dispose();
   for(const rim of rims[id]){
    const profile=tunedProfile(id,null,{frame,rim:rim.code}),{setup,wheels}=profile;
    const {spindle,edge}=wheels;
    assert.equal(spindle.name,'Koford M639');assert.equal(spindle.length,55);
    assert.ok(wheels.solid&&!wheels.bushings&&wheels.axle===2);
    assert.ok(edge>27.5&&edge-rim.width<27.5);
    const car=buildModel(id,'mint',true,null,false,setup);
    car.showChassis(true);car.setWear(.39);
    const ch=car.getObjectByName('chassis'),hub=car.getObjectByName('rear-axle');
    const shaft=ch.children.find(m=>m.userData.spindleCount);
    const {frameCount,spindleCount}=shaft.userData;
    const {index,attributes:{position}}=shaft.geometry,box=new Box3();
    for(let i=frameCount;i<frameCount+spindleCount;i++){
     const v=new Vector3().fromBufferAttribute(position,index.getX(i));
     box.expandByPoint(v.sub(hub.position).multiply(car.scale).multiplyScalar(1000));
    }
    for(const v of [box.min,box.max]){
     assert.ok(Math.abs(Math.abs(v.z)-27.5)<.00001);
     assert.ok(Math.abs(Math.abs(v.x)-1)<.00001&&Math.abs(Math.abs(v.y)-1)<.00001);
    }
    const cage=ch.children.find(m=>m.userData.rearCages);
    assert.equal(!!cage,id==='es32');
    for(const sign of [-1,1]){
     car.setWheelTravel(sign*.005);
     if(cage){
      const rotation=car.getObjectByName('rear-wheels').rotation.z;
      assert.ok(cage.rotation.z*rotation>0&&Math.abs(cage.rotation.z)<Math.abs(rotation)*.5);
     }
     withBareFrame(car,()=>{
      car.updateMatrixWorld(true);
      const from=ch.localToWorld(hub.position.clone().add(new Vector3(.21,.15,sign*.05/car.scale.z)));
      const ray=new Raycaster(from,new Vector3(0,0,sign),0,.05);
      assert.equal(ray.intersectObjects(ch.children.filter(m=>m.visible)).length,0);
     },'posts');
     assert.equal(shaft.geometry.drawRange.count,Infinity);
    }
    car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});total++;
   }
  }
  assert.equal(total,32);
 }finally{delete globalThis.document}
});

import {spindleDisplay} from './axle-view.js';

test('MID520CF and both M697 shafts keep a working set screw, seated flanges and through bearings with all 24 rim fits',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 let count=0;
 try{
  for(const id of ['g7','f132'])for(const [frame] of frameList(id))for(const rim of rims[id]){
   const p=tunedProfile(id,null,{frame,rim:rim.code});
   const {spindle:s,solid,bushings,axle,edge}=p.wheels,wing=id==='g7';
   assert.equal(p.setup.rim,rim.code);
   assert.equal(s.name,wing?frame==='narrow'?'Koford M697N':'Koford M697F':'Mid America MID520CF');
   assert.equal(s.length,wing?frame==='narrow'?49.825:53:57.15);
   assert.equal(s.channel,wing?1.52:undefined);
   assert.equal(axle,2.36);assert.equal(s.bearing.bore,axle);
   assert.equal(s.bearing.shield,!wing);assert.equal(solid,!wing);assert.equal(bushings,false);
   assert.ok(s.length/2>edge-rim.width&&s.length/2<edge);
   const other=readCar({model:id,format:'club',limit:'any'},packCar(p,'mint')).profile;
   assert.deepEqual(other.wheels.spindle,s);
   const car=buildModel(id,'mint',true,null,false,p.setup);
   car.showChassis(true);car.setWear({leftLoss:.21,rightLoss:.34});
   const get=n=>car.getObjectByName(n),frame3=get('chassis'),shaft=get('rear-spindle');
   const screw=get('set-screw'),rotor=get('rear-wheels'),cage=frame3.children.find(m=>m.userData.rearCages);
   assert.equal(!!cage,wing);
   assert.deepEqual(shaft.position.toArray(),get('rear-axle').position.toArray());
   shaft.geometry.computeBoundingBox();
   assert.ok(Math.abs(shaft.geometry.boundingBox.max.z*2-s.length)<1e-5);
   for(const motion of [-.015,0,.031,1.6]){
    car.setWheelTravel(motion);car.updateMatrixWorld(true);
    assert.equal(shaft.rotation.z,rotor.rotation.z);
    if(wing&&motion)assert.ok(Math.abs(cage.rotation.z)>0);
    // The tip and screw axis are measured after gear reflection,
    // wheel rotation and unequal wear, in the moving shaft frame.
    // The screw's centre is translated into the geometry itself.
    screw.geometry.computeBoundingBox();
    const bottom=screw.geometry.boundingBox.getCenter(new Vector3());
    bottom.y=screw.geometry.boundingBox.min.y;
    const contact=shaft.worldToLocal(screw.localToWorld(bottom));
    assert.ok(Math.abs(contact.x)<.00001&&Math.abs(contact.y-(axle/2-s.depth))<.00001);
    assert.ok(s.flats.some(([at,width])=>Math.abs(contact.z-at)+.4<width/2));
    const pos=shaft.geometry.attributes.position;
    const [mid,w]=s.flats.find(([at,width])=>Math.abs(contact.z-at)<width/2);
    let y=-Infinity;
    for(let i=0;i<pos.count;i++)if(Math.abs(Math.abs(pos.getZ(i)-mid)-w/2)<1e-5)y=Math.max(y,pos.getY(i));
    assert.ok(Math.abs(contact.y-y)<1e-5);
   }
   for(const focus of ['bridge','posts']){
    withBareFrame(car,()=>{
     car.updateMatrixWorld(true);
     assert.equal(shaft.visible,focus==='bridge');
     for(const side of [-1,1]){
      const from=shaft.localToWorld(new Vector3(.23,.15,-side*40));
      const to=shaft.localToWorld(new Vector3(.23,.15,side*40));
      const ray=new Raycaster(from,to.sub(from).normalize(),0,.08);
      const hits=ray.intersectObjects(frame3.children.filter(m=>m.visible));
      assert.equal(hits.length>0,!wing&&focus==='bridge',id+' '+frame+' '+focus);
     }
    },focus);
    assert.ok(shaft.visible);
   }
   car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});count++;
  }
  assert.equal(count,24);
 }finally{delete globalThis.document}
});

test('The axle bench aligns zero with the end, keeps both Vs clear of the flats and releases the ruler',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['f132','g7','es24','es32','prod32','prod24','junior32','junior24']){
   const kit=tunedProfile(id).wheels;
   for(const end of [true,false]){
    const display=spindleDisplay(kit,end),group=display.group;
    const ruler=group.getObjectByName('scale'),shaft=group.getObjectByName('rear-spindle');
    const {position,color}=shaft.geometry.attributes;
    let inner=0;
    for(let i=0;i<position.count;i++){
     if(Math.hypot(position.getY(i),position.getZ(i))>kit.axle/2-.2)continue;
     assert.equal(color.getX(i)<.3,!!kit.spindle.channel);
     inner++;
    }
    assert.ok(inner>0);
    const box=new Box3().setFromObject(shaft,true);
    assert.ok(Math.abs(ruler.position.x-30-box.min.x)<1e-5);
    assert.ok(Math.abs(box.max.x-box.min.x-kit.spindle.length)<1e-5);
    assert.ok(Math.abs(display.detailX-(end?box.max.x-1.5:ruler.position.x))<1e-5);
    for(const block of group.children.filter(o=>o.name==='vee')){
     assert.ok((kit.spindle.flats??[]).every(([x,w])=>Math.abs(block.position.x-x)>w/2+1.1));
    }
    let count=0;
    const resources=new Set([ruler.material.map,...group.children.flatMap(m=>[m.geometry,m.material])]);
    for(const resource of resources)resource.addEventListener('dispose',()=>count++);
    display.dispose();
    assert.equal(count,resources.size);
   }
  }
 }finally{delete globalThis.document}
});

test('ES-24U uses five balls per U70, shields on both sides and a solid 55 mm JK A1',()=>{
 const {wheels}=tunedProfile('junior24');
 const {spindle:s}=wheels,b=s.bearing;
 assert.deepEqual([s.name,s.length,wheels.solid,b.name,b.od,b.bore],['JK A1',55,true,'JK U70',4.76,2.36]);
 assert.ok(!s.channel&&!s.bush&&b.shield&&b.knownBalls);
 const parts=bearingParts(b,true);
 assert.deepEqual(parts.map(p=>p.name),['outer','inner','rear-shield','front-shield','balls','cage']);
 const geo=parts.find(p=>p.name==='balls').g;
 // Each sphere is built from its own contiguous group of indexed vertices.
 const seen=new Set(),groups=new Map();
 const index=geo.index;
 for(let i=0;i<index.count;i+=3){
  const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
  for(const k of ids){
   if(!groups.has(k))groups.set(k,new Set());
   for(const j of ids)groups.get(k).add(j);
  }
 }
 let count=0;
 for(const i of groups.keys())if(!seen.has(i)){
  const todo=[i];count++;
  while(todo.length){
   const k=todo.pop();
   if(seen.has(k))continue;
   seen.add(k);todo.push(...groups.get(k));
  }
 }
 assert.equal(count,5);
 for(const {g} of parts)g.dispose();
});

import {axleReading,gaugeTarget,drawAxleGauge} from './axle-gauge.js';
test('The ES-24U inspection reads the installed tooth face and moves the whole axle without moving its bearings',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' versus '+b);
 try{
  for(const [frame,cut,spur,pinion] of [['one',0,35,8],['kolhoza',16,38,7],['split',16,38,9]]){
   const profile=tunedProfile('junior24',null,{frame,cut,pinion,spur,module:.4});
   const car=buildModel(profile.id,'mint',false,null,false,profile.setup);
   const get=k=>car.getObjectByName(k),ch=get('chassis');
   const shaft=get('rear-spindle'),bearing=get('gear-bearing'),gear=get('driven-gear');
   const wheels=get('rear-axle'),rings=ch.children.find(m=>m.userData.rearRings);
   car.showChassis(true);car.setWheelTravel(.076);
   car.setWear({leftLoss:.13,rightLoss:.28});
   const start=bearing.position.z,axle=get('rear-ride-height');
   const original=axle.quaternion.clone();
   const rest=axleReading(car);
   near(rest.washer,.122);near(rest.wheel,.038);
   if(!cut)near(rest.board,.275);
   else assert.ok(pinion===9?rest.board>.9:rest.board<.6);
   const target=gaugeTarget(rest,true,wheels.position.y);
   for(let i=-39;i<=123;i++){
    const request=i/1000,r=axleReading(car,request);
    const shift=Math.min(.122,Math.max(-.038,request));
    near(r.shift,shift);near(r.washer,.122-shift);near(r.wheel,.038+shift);
    near(r.board,rest.board-shift);
    near(gaugeTarget(r,true,wheels.position.y).z,target.z);
    withBareFrame(car,()=>{
     near(bearing.position.z,start-shift);near(shaft.position.z,-shift);
     near(wheels.position.z,shift);near(rings.position.z,0);
     assert.ok(shaft.visible&&gear.visible&&wheels.visible&&rings.visible);
     near(axle.rotation.x,0);near(axle.rotation.z,0);
    },'playRest',request);
    near(shaft.position.z,0);near(bearing.position.z,start);near(wheels.position.z,0);
    assert.deepEqual(axle.quaternion.toArray(),original.toArray());
   }
   car.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  }
 }finally{delete globalThis.document}
});

test('The axle dimension arrows span the projected gap at either stop and stay clear of the header at full zoom',()=>{
 for(const board of [false,true])for(const top of [.00151,.00225,.003,.0045,.006]){
  const coords=[],ctx={canvas:{width:1250,height:800},save(){},restore(){},beginPath(){},stroke(){},moveTo(){},lineTo(x,y){assert.ok(y>=180&&y<650);coords.push(x)}};
  const fixed=[];
  for(const shift of [-.038,0,.042,.122]){
   const r={shift,washer:.122-shift,board:.275-shift};
   coords.length=0;
   drawAxleGauge(ctx,r,board,top,1);
   const [x,y]=[Math.min(...coords),Math.max(...coords)];
   assert.ok(Math.abs((y-x)*2*top*1000/800-(board?r.board:r.washer))<1e-8);
   fixed.push(y);
  }
  assert.ok(Math.max(...fixed)-Math.min(...fixed)<1e-8);
 }
});

test('ES-24U end stops close opposite gaps and restore the fitted axle after all twelve rim and frame inspections',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const near=(x,y)=>assert.ok(Math.abs(x-y)<.00001,x+' vs '+y);
 let n=0;
 try{
  for(const [frame] of frameList('junior24'))for(const rim of rims.junior24){
   const p=tunedProfile('junior24',null,{frame,rim:rim.code});
   const car=buildModel('junior24','mint',false,null,false,p.setup);
   car.showChassis(true);car.setWear(.31);car.setWheelTravel(.36);
   const get=k=>car.getObjectByName(k),shaft=get('rear-spindle'),ch=get('chassis');
   const bearing=get('gear-bearing'),hub=get('rear-axle');
   const {stops}=shaft.userData;
   near(stops.total,.16);
   assert.deepEqual(stops.washers.map(w=>w.width),[.56,.56,4.06,.254]);
   car.updateMatrixWorld(true);
   const ends=new Box3().setFromObject(shaft,true);
   near(1000*(ends.max.z-ends.min.z),55);
   const gearZ=bearing.position.z;
   const rake=get('rear-ride-height').rotation.z;
   for(const view of ['posts','bridge','playGear','playWheel']){
    const play=view.startsWith('play');
    assert.throws(()=>withBareFrame(car,()=>{
     car.updateMatrixWorld(true);
     assert.equal(shaft.visible,view!=='posts');
     assert.equal(bearing.visible,play);
     assert.equal(hub.visible,play);
     near(shaft.position.z,bearing.position.z-gearZ);near(shaft.position.z,-hub.position.z);
     if(play){
      // Read the installed shoulders straight from the metal mesh.
      const a=shaft.geometry.attributes.position;
      const z=[];
      for(let i=0;i<a.count;i++)if(Math.hypot(a.getX(i),a.getY(i))>1.32)z.push(a.getZ(i)+shaft.position.z);
      const positive=z.filter(v=>v>0),negative=z.filter(v=>v<0);
      const gap=view==='playGear'?.16:0;
      near(Math.min(...positive)-15.598,gap);
      near(-Math.max(...negative)-15.598,.16-gap);
      const collar=new Box3().setFromBufferAttribute(get('collar').geometry.attributes.position);
      near(Math.max(...positive),bearing.position.z+collar.min.z);
      near(-Math.min(...negative),19.95+hub.position.z);
      // A washer can seat perfectly while the wider spur still cuts
      // into the glass below. Probe the actual bevel under the axle,
      // and use the inboard face of the entire rotating rim.
      const centre=hub.getWorldPosition(new Vector3());
      const probe=new Raycaster(new Vector3(centre.x,.0021,-.019),new Vector3(0,0,1),0,.004);
      const wall=probe.intersectObjects(ch.children.filter(o=>o.visible&&o.userData.frameCount),false)[0];
      assert.ok(wall);
      const teeth=new Box3().setFromObject(get('driven-gear').getObjectByName('teeth'),true);
      assert.ok((wall.point.z-teeth.max.z)*1000>.1,frame+' '+rim.code+' '+view);
     }else{
      const from=ch.localToWorld(hub.position.clone().add(new Vector3(.21,.15,49)));
      const ray=new Raycaster(from,new Vector3(0,0,1),0,.098);
      assert.equal(ray.intersectObjects(ch.children.filter(m=>m.visible)).length>0,view==='bridge');
     }
     throw new Error('end inspection');
    },view),/end inspection/);
    assert.equal(shaft.position.z,0);assert.equal(hub.position.z,0);
    assert.equal(bearing.position.z,gearZ);assert.equal(get('rear-ride-height').rotation.z,rake);
    assert.ok(bearing.visible&&hub.visible&&shaft.visible);
   }
   car.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});n++;
  }
  assert.equal(n,12);
 }finally{delete globalThis.document}
});

import {RaceView,raceViews,lensFor,raceKey,onTrack} from './race-view.js';

test('Camera selection cycles by displayed lane on all 40 slots and never transfers a car or the throttle',()=>{
 for(const {id} of venues){
  const course=circuit(id),view=new RaceView();
  const grid=Array.from({length:course.lanes},(_,index)=>new Session(index,tunedProfile('es24'),course));
  const own=grid[laneIndex(1,course)],others=grid.filter(s=>s!==own).reverse().map(rival=>({rival}));
  const initial=grid.map(s=>s.index);own.command=.67;
  for(const direction of [1,-1]){
   for(let i=1;i<=course.lanes;i++){
    const selected=view.select(own,others,course,direction);
    const number=(course.lanes+direction*i)%course.lanes+1;
    assert.equal(laneNumber(selected.index,course),number);
    assert.deepEqual(pilotStation(course,selected.index),pilotStation(course,laneIndex(number,course)));
    assert.equal(own.command,.67);
    if(selected!==own)assert.equal(selected.command,0);
   }
   assert.equal(view.current(own),own);
  }
  assert.deepEqual(grid.map(s=>s.index),initial);
  const first=view.select(own,others,course,1);
  first.out=1;assert.ok(onTrack(first));
  assert.equal(view.reconcile(own,others,course,false),false);
  first.pitTime=1;
  assert.equal(view.reconcile(own,others,course,false),true);
  assert.equal(view.current(own),own);
  const next=view.select(own,others,course,1);
  assert.equal(laneNumber(next.index,course),3);
  next.finish=0;assert.ok(view.reconcile(own,others,course,false));
  assert.equal(view.select(own,[],course,1),own);
  first.clock=1;assert.ok(onTrack(first));
  assert.equal(view.select(own,others,course,1),first);
  assert.equal(view.reconcile(own,[],course,false),true);
  view.alternate=true;view.reset();assert.equal(view.alternate,false);
 }
});

test('Spectators can follow a finalist and see that driver’s rank without changing heat focus, results or qualifying',()=>{
 const {series,next}=ruFixture();
 for(let n=0;n<8;n++){
  const heat=next();
  for(let i=8;i<16;i++)heat.sessions[i].laps=[{time:5}];
  heat.complete();
 }
 const heat=next(),own=heat.player,d=new RaceView();
 const others=heat.cars.filter(s=>s!==own).map(rival=>({rival}));
 const {focus}=heat,course=own.course;
 assert.ok(heat.spectator);heat.tick=0;
 const before=heat.rows();
 for(let i=0;i<8;i++){
  const selected=d.select(own,others,course,1);
  const {listener,field}=d.audio(own,others,true);
  assert.equal(listener,selected);
  assert.equal(field.length,7);
  const heard=[listener,...field.map(o=>o.rival)];
  assert.ok(heat.cars.every(car=>heard.includes(car)));
  assert.equal(d.audio(own,others,false).listener,own);
  assert.equal(d.audio(own,others,false).field,others);
  const label=raceLabel(heat,selected);
  assert.ok(label.includes(series.pilots[selected.pilotId].name));
  assert.ok(label.includes((before.findIndex(row=>row.id===selected.pilotId)+1)+' из 8'));
 }
 assert.equal(heat.player,own);assert.equal(heat.focus,focus);
 assert.deepEqual(before,heat.rows());
 own.pitTime=3;
 assert.ok(d.reconcile(own,others,course,true));assert.notEqual(d.current(own),own);
 const race=createSeries({count:8,model:'es24',course:'orsk',level:1,lane:1,qual:1,duration:1});
 const q=new TimedHeat(race,circuit('orsk'),own.car,[freshLanes()],cleanRun);
 assert.equal(q.cars.length,1);d.reset();
 assert.equal(d.select(q.player,[],q.player.course,1),q.player);
 assert.equal(raceLabel(q,q.sessions[1]),raceLabel(q));
});

test('Race keys and alternate camera presets leave saved lens, trigger keys and controller mappings alone',()=>{
 const prefs=Object.freeze({roadFov:64,chaseGap:29,chaseHeight:84});
 const names=['help','cycle','info','lens','next','mute'];
 names.forEach((action,i)=>{
  const code='F'+(i+1);
  assert.equal(raceKey({code}),action);
  for(const modifier of ['altKey','metaKey','ctrlKey','isComposing'])assert.equal(raceKey({code,[modifier]:true}),undefined);
 });
 assert.equal(raceKey({code:'F5',shiftKey:true}),'prev');
 assert.equal(raceKey({code:'Home'}),'home');assert.equal(raceKey({code:'KeyH'}),'hud');
 assert.equal(raceKey({code:'F9'}),'shot');
 for(const code of ['KeyL','Digit4','Escape','KeyZ','KeyX','KeyV','Space','KeyC','Tab'])assert.equal(raceKey({code}),undefined);
 for(const mode of raceViews)assert.deepEqual(lensFor(mode,false,1,prefs),{zoom:1,prefs});
 for(const zoom of [.8,1.4,2.1]){
  const z=lensFor('pilot',true,zoom,prefs).zoom;
  assert.ok(z>=.8&&z<=2.1&&z!==zoom);
 }
 assert.equal(lensFor('chase',true,1,prefs).prefs.chaseGap,41);
 assert.equal(lensFor('hood',true,1,prefs).prefs.roadFov,84);
 for(const [id,action] of [[4,'prev'],[5,'next'],[11,'rear'],[2,'inspect']]){
  const read=padReader(),pad=mock518();
  read(pad,'b'+id,0);pad.buttons[id].value=1;
  assert.ok(!read(pad,'b'+id,1).action);
  pad.buttons[id].value=0;read(pad,'b7',2);
  pad.buttons[id].value=1;assert.equal(read(pad,'b7',3).action,action);
  assert.ok(!read(pad,'b7',4).action);
 }
});

import {RaceStart} from './race-start.js';

test('SC54 waits for the host and all guests to render and uses the quickest clock sample across 2 to 8 lanes',()=>{
 for(let n=2;n<=8;n++)for(const hostLast of [false,true]){
  const lanes=[3,4,2,5,1,6,0,7].slice(0,n);
  const host=new RaceStart(true,3,lanes);
  const guests=lanes.slice(1).map(lane=>new RaceStart(false,lane,lanes));
  // Different performance time origins, with no shared system clock.
  const skew=lane=>10_000_000+lane*123.45;
  let now=997;
  let probes=[];
  if(!hostLast)assert.deepEqual(host.loaded(now),[]);
  for(const client of guests){
   const [[recipient,ready]]=client.loaded(now+skew(client.local));
   assert.equal(recipient,3);
   assert.equal(host.waiting,hostLast?3:client.local);
   now+=785;
   probes=host.receive(client.local,ready,now);
   if(hostLast||client!==guests.at(-1))assert.deepEqual(probes,[]);
   assert.deepEqual(host.receive(client.local,ready,now),[]);
   assert.equal(host.green,0);
  }
  if(hostLast)probes=host.loaded(now+=5200);
  assert.equal(probes.length,n-1);
  assert.equal(host.synced,1);
  let deliveries;
  for(const [lane,probe] of probes.reverse()){
   const client=guests.find(c=>c.local===lane);
   let packet=probe;
   for(const [out,back] of [[5600,10],[7,7],[200,70]]){
    assert.equal(packet.t,'clock');
    const [[,echo]]=client.receive(3,packet,(now+=out)+skew(lane));
    deliveries=host.receive(lane,echo,now+=back);
    if(deliveries.length)packet=deliveries[0][1];
   }
   if(host.synced<n){assert.deepEqual(deliveries,[]);assert.equal(host.green,0)}
  }
  assert.equal(deliveries.length,n-1);
  assert.equal(host.green,now+3000);
  for(const [lane,packet] of deliveries){
   assert.equal(packet.seq,2);
   const client=guests.find(c=>c.local===lane);
   const latency=lane%2?5600:28;
   client.receive(3,packet,now+skew(lane)+latency);
   assert.ok(Math.abs(client.green-skew(lane)-host.green)<.001);
   assert.ok(Math.abs(client.late-Math.max(0,latency-3000)/1000)<.0001);
  }
 }
});

test('SC54 uses plain start packets for earlier guests and accepts a plain start from an earlier host',()=>{
 const lanes=[7,3,5];
 const host=new RaceStart(true,7,lanes),guest=new RaceStart(false,5,lanes);
 host.loaded(102);
 host.receive(3,{t:'ready'},120);
 let batch=host.receive(5,guest.loaded(110)[0][1],150);
 for(let i=0;i<3;i++){
  assert.deepEqual(batch,[[5,{t:'clock',seq:i+1}]]);
  const [[,echo]]=guest.receive(7,batch[0][1],160+i*20);
  batch=host.receive(5,echo,170+i*20);
 }
 assert.deepEqual(batch[0],[3,{t:'start'}]);
 guest.receive(7,batch[1][1],220);
 assert.equal(host.green,guest.green);
 const oldHost=new RaceStart(false,5,lanes);
 oldHost.loaded(400);
 oldHost.receive(null,{t:'start'},940);
 assert.equal(oldHost.green,3940);
 const onlyOld=new RaceStart(true,7,[7,5]);
 onlyOld.receive(5,{t:'ready'},350);
 assert.deepEqual(onlyOld.loaded(860),[[5,{t:'start'}]]);
 assert.equal(onlyOld.green,3860);
});

test('SC54 rejects duplicate or invalid clock samples, bounds retries and cannot start twice',()=>{
 const host=new RaceStart(true,2,[2,7]),guest=new RaceStart(false,7,[2,7]);
 assert.throws(()=>guest.receive(null,{t:'start'},9));
 guest.loaded(15);
 assert.throws(()=>host.receive(1,{t:'ready'},20));
 assert.throws(()=>host.receive(7,{t:'echo',seq:1},25));
 host.loaded(10);
 host.receive(7,{t:'ready',sync:1},30);
 assert.throws(()=>host.receive(7,{t:'echo',seq:0},31));
 guest.receive(null,{t:'clock',seq:1},32);
 assert.throws(()=>guest.receive(null,{t:'clock',seq:1},33));
 for(const invalid of [{},{delay:3001,seq:2},{seq:1,delay:0},{seq:1,delay:1e9},{seq:1,delay:NaN}]){
  assert.throws(()=>guest.receive(null,{t:'start',...invalid},100));
  assert.equal(guest.green,0);
 }
 guest.receive(null,{t:'start',seq:1,delay:3001},101);
 assert.throws(()=>guest.receive(null,{t:'start'},102));
 for(let i=1;i<=4;i++){
  assert.equal(host.receive(7,{t:'echo',seq:i},30+4000*i)[0][1].seq,i+1);
 }
 assert.throws(()=>host.receive(7,{t:'echo',seq:5},20030),/clock timeout/);
 assert.equal(host.green,0);
});

test('SC54 late green catches up in neutral and preserves exact scoring on both clients',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make(),old=make();
 const late=2.625;
 // A start delayed by 5625 ms would put 4.25 seconds of host samples
 // ahead of a client still counting down from the time of delivery.
 let oldDrops=0,gasTicks=0;
 for(let j=1;j<=360;j++){
  const t=j/60+1e-9;
  a.submit(3,t,.18,.55,0,packet=>{
   if(!old.enqueue(3,packet,Math.max(0,t-late-3)))oldDrops++;
   assert.ok(b.enqueue(3,packet,Math.max(t,late)));
  });
  if(t>=late){
   b.submit(4,t,n=>{gasTicks+=n;return .21},.55,0,packet=>{
    if(a.sent(4)<late/dt)assert.equal(packet[1],0);
    assert.ok(a.enqueue(4,packet,t));
   },late);
  }
  a.drain();b.drain();
  if(j===158)assert.equal(gasTicks,2);
 }
 assert.ok(oldDrops>0);
 assert.equal(gasTicks,(6-late)/dt);
 assert.equal(a.tick,6/dt);assert.equal(a.tick,b.tick);
 for(const key of ['s','clock','v','driveTravel','offs','motorTemp','laps']){
  assert.deepEqual(a.cars.map(c=>c[key]),b.cars.map(c=>c[key]));
 }
});
test('SC54 waiting warning names the slow lane, clears on recovery and ignores a finished pilot',()=>{
 const q=new HeatQueue([new Session(0),new Session(1),new Session(2)],0);
 assert.equal(q.missing(1,3),false);
 assert.equal(q.missing(1,4),false);assert.equal(q.waiting,null);
 assert.ok(q.enqueue(2,[4,0,.5,0],4.2));
 assert.equal(q.missing(1,5),false);assert.deepEqual(q.waiting,{lane:0,seconds:2});
 assert.ok(q.enqueue(0,[4,0,.5,0],5));
 assert.equal(q.missing(1,5.2),false);assert.equal(q.waiting,null);
 q.submit(1,4*dt,0,.5,0,()=>{});q.drain();
 q.cars[2].finish=5;
 assert.ok(!q.missing(1,14));assert.ok(q.missing(1,14.01));assert.equal(q.waiting.lane,0);
});

test('SC54 background exchange covers a 14 second render pause without replaying gas or changing the result',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make();
 let backups=0;
 for(let j=0;j<=72;j++){
  const t=j/4,noFrame=j>4&&j<=60;
  assert.ok(a.exchange(3,t,.16,.55,0,p=>{
   if(noFrame){
    assert.ok(t>=2);assert.equal(p[1],0);
    backups++;
   }
   assert.ok(b.enqueue(3,p,t));
  },0,noFrame));
  assert.ok(b.exchange(4,t,.17,.55,0,p=>assert.ok(a.enqueue(4,p,t))));
  if(noFrame)assert.ok(t-a.sent(3)*dt<1);
  if(!noFrame)assert.ok(a.exchange(3,t,1,.55,0,()=>assert.fail('timer at frame rate'),0,true));
  assert.equal(b.waiting,null);
 }
 assert.ok(backups>40);
 a.drain();b.drain();
 assert.equal(a.tick,18/dt);assert.equal(b.tick,a.tick);
 for(const key of ['s','clock','v','driveTravel','offs','laps','motorTemp']){
  assert.deepEqual(a.cars.map(c=>c[key]),b.cars.map(c=>c[key]));
 }
});
test('SC54 can resume after 12 seconds of silence and stops waiting at 25 seconds on a live but silent channel',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make(),gone=make(),delayed=[];
 for(let i=0;i<=112;i++){
  const t=i/4;
  assert.equal(gone.exchange(3,t,.2,.55,0,()=>{}),t<=25);
  if(i===48)for(const data of delayed)assert.ok(a.enqueue(4,data,t));
  assert.ok(a.exchange(3,t,.2,.55,0,d=>assert.ok(b.enqueue(3,d,t))));
  assert.ok(b.exchange(4,t,.1,.55,0,d=>i<48?delayed.push(d):assert.ok(a.enqueue(4,d,t))));
  if(i===46)assert.ok(a.waiting.seconds>9&&a.waiting.lane===4);
 }
 assert.equal(gone.sent(3),8/dt);
 assert.equal(gone.tick,0);assert.equal(a.waiting,null);
 a.drain();b.drain();
 assert.equal(a.tick,28/dt);
 assert.equal(a.tick,b.tick);
 for(const k of ['s','clock','laps','driveTravel','tyres']){
  assert.deepEqual(a.cars.map(c=>c[k]),b.cars.map(c=>c[k]));
 }
});

test('SC54 receiving a burst is bounded by two pending windows and the race clock',()=>{
 const q=new HeatQueue([new Session(0),new Session(7)],0);
 assert.equal(q.enqueue(7,[60,0,.55,0],-4),false);
 for(let j=0;j<16;j++)assert.ok(q.enqueue(7,[60,0,.55,0],0));
 assert.equal(q.enqueue(7,[1,0,.55,0],0),false);
 for(let j=16;j<66;j++)assert.ok(q.enqueue(7,[60,0,.55,0],20));
 assert.equal(q.enqueue(7,[1,0,.55,0],100),false);
 assert.equal(q.tick,0);assert.equal(q.sent(7),3960);
});

import {timingRows,conditionData,covered,layoutTags,laneInk} from './race-panels.js';

test('Live panel retains laps with incidents and compares to this practice at displayed millisecond precision',()=>{
 const own=new Session(),course=own.course,board=()=>timingRows({own,course});
 assert.deepEqual(board().rows,[]);
 own.laps.push({time:4.0104},{time:5.123,offs:3},{time:4.0101});
 const rows=board().rows;
 assert.equal(rows[1].place,2);assert.equal(rows[1].first,'5,123');assert.equal(rows[1].second,'+1,113');
 assert.ok(rows[0].best&&rows[2].best);
 for(let i=0;i<10;i++)own.laps.push({time:5});
 assert.equal(board().rows.length,7);assert.equal(board().rows[0].place,13);
 assert.equal(board().rows[0].second,'+0,990');
});
test('Live panel follows quick and network standings, lane colours, finish order and camera independently on every track',()=>{
 for(const {id} of venues){
  const course=circuit(id),grid=Array.from({length:course.lanes},(_,i)=>new Session(i,classes[0],course));
  for(const [i,s] of grid.entries()){
   s.s=s.track.length*i/10;
   assert.equal(laneInk(laneNumber(i,course),course.lanes).background,laneColor(i,course));
  }
  const [own,watch,other]=grid,opponents=grid.slice(1).map(rival=>({rival}));
  own.laps=[{time:4.321,offs:1}];watch.laps=[{time:5.123}];other.finish=8;
  for(const network of [false,true]){
   const board=timingRows({own,watch,course,network,opponents,name:s=>'<'+s.index+'>'});
   assert.equal(board.rows[0].name,'<2>');assert.equal(board.rows[1].watch,true);
   assert.equal(board.rows[2].focus,true);assert.equal(board.rows[2].second,'4,321');
   assert.equal(board.rows[2].first,1);assert.equal(board.rows[2].lane,laneNumber(0,course));
  }
 }
});
test('Live panel uses the judges’ qualifying tie break, always includes the driver and keeps real positions after an omission',()=>{
 const course=circuit(),series=createSeries({course:'ufa',russian:true,count:16,model:'es24',lane:1,level:2,qual:30,duration:15});
 const heat=new TimedHeat(series,course,tunedProfile('es24'),[freshLanes(),freshLanes()],cleanRun);
 const own=heat.player,board=()=>timingRows({own,course,heat});
 for(const [i,s] of heat.sessions.entries())s.laps=[{time:i?5+i/10:8}];
 own.laps.push({time:12,offs:2},{time:12});
 const rows=board().rows;
 assert.deepEqual(rows.map(r=>r.place),[1,10,11,12,13,14,15,16]);
 assert.equal(rows[0].first,'5,100');assert.equal(rows[7].second,3);assert.ok(rows[7].focus);
 heat.sessions[1].laps=[{time:5.1002},{time:6.321}];
 heat.sessions[2].laps=[{time:5.1003},{time:6.320}];
 assert.equal(board().rows[0].name,series.pilots[2].name);
 assert.equal(board().rows[0].name,heat.rows()[0].name);
});
test('Live panel shows the credited competition distance and follows the selected pilot when spectating',()=>{
 const {series,next}=ruFixture('prod24');
 series.pilots[0].credit=2125;series.config.byDistance=true;
 const heat=next(),own=heat.player,course=own.course;
 own.laps=[{time:5}];
 const row=timingRows({own,course,heat}).rows.find(r=>r.focus);
 assert.equal(row.first,'3,125');assert.equal(row.second,'5,000');
 heat.spectator=true;
 const watch=heat.cars.find(s=>s!==own);
 const spectating=timingRows({own,watch,course,heat});
 assert.equal(spectating.rows.find(r=>r.focus).name,series.pilots[watch.pilotId].name);
});
test('Live panel reads independent tyre sizes, pickup damage and DC-only items without altering the drivetrain',()=>{
 for(const drive of ['dc','bldc']){
  const s=new Session(3,tunedProfile('es24',null,{drive}));
  const t=s.tyres;t.advance(1600,1800,.65);
  s.damage.brush=.3;s.mechanics.dry=.91;s.mechanics.gear=.4;s.motorTemp=53.49;
  const before=JSON.stringify([t,s.damage,s.mechanics]);
  const {dims,wear,damage}=conditionData(s);
  assert.equal(dims.find(([k])=>k==='Мотор')[1],'≈ 53,5 °C');
  assert.deepEqual(dims.at(-1),['Остаток смазки','9%',true]);
  const [l,r]=dims.find(([k])=>k==='Ø Л / П')[1].split(' / ');
  assert.notEqual(l,r.split(' ')[0]);
  assert.equal(wear.find(([k])=>k==='Трибка и ведомая')[1],.4);
  assert.equal(wear.filter(([k])=>['Коллектор','Щётки мотора'].includes(k)).length,drive==='dc'?2:0);
  assert.equal(damage.at(-1)[1],.3);
  assert.equal(JSON.stringify([t,s.damage,s.mechanics]),before);
 }
});
test('Live panel tags avoid the bridge, HUD, edges and other labels, keeping the followed car first',()=>{
 const course={halfDeck:.54,road:[{x:0,y:.2,z:0}]},eye={x:0,y:3,z:0};
 assert.ok(covered({x:0,y:.05,z:0},eye,course));
 assert.ok(!covered({x:0,y:.24,z:0},eye,course));
 assert.ok(!covered({x:1,y:.05,z:0},eye,course));
 const items=Array.from({length:8},(_,i)=>({x:340+i*2,y:200,width:76,i}));
 const tags=layoutTags(items,600,400,[{left:0,top:50,right:300,bottom:220}]);
 assert.ok(tags.length>=3);assert.equal(tags[0].i,0);
 for(const a of tags){
  assert.ok(a.left>300&&a.top>0&&a.left+a.width<600);
  for(const b of tags)if(a!==b)assert.ok(Math.abs(a.left-b.left)>=76||Math.abs(a.top-b.top)>=22);
 }
 assert.deepEqual(layoutTags([{x:0,y:15,width:50},{x:-1,y:120,width:50}],800,600),[]);
});
test('Live panel controls preserve throttle and lane keys and ignore repeats, reconnect and analogue stick',()=>{
 for(const [code,index,key] of [['KeyT',14,'showOrder'],['KeyI',15,'showCondition'],['KeyN',12,'showNames']]){
  assert.equal(raceKey({code}),key);assert.equal(raceKey({code,ctrlKey:true}),undefined);
  const read=padReader(),p=mock518();p.mapping='standard';
  p.buttons[index].value=1;assert.ok(!read(p,'b7',0).panel);
  p.buttons[index].value=0;read(p,'b7',1);
  p.buttons[index].value=1;assert.equal(read(p,'b7',10).panel,key);
  assert.ok(!read(p,'b7',900).panel);
  read(null,null,920);assert.ok(!read(p,'b7',1010).panel);
  p.buttons[index].value=0;p.axes[0]=1;assert.ok(!read(p,'b7',1200).panel);
  p.buttons[index].value=1;assert.ok(!read(p,'b'+index,1500).panel);
  p.mapping='';assert.ok(!read(p,'b7',1800).panel);
 }
});

import {LaneBrake,BrakeKeys} from './lane-brake.js';
import {laneBrakeTrial} from './bench.js';
import {brakePanel} from './brake-ui.js';

function brakeStorage(){
 const rows=new Map();
 return {getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)};
}
test('Lane brake inherits the previous controller and preserves separate settings for all 40 public lane numbers',()=>{
 const storage=brakeStorage();storage.setItem('control-brake',73);
 const control=new LaneBrake(storage);
 for(const [t,{id}] of venues.entries()){
  const c=circuit(id);
  for(let i=0;i<8;i++){
   const number=laneNumber(i,c);control.select(id,number);
   assert.equal(control.fraction(),.73);assert.ok(!control.local);
   control.set(t*8+number-1);
  }
 }
 assert.equal(storage.getItem('control-brake'),'73');
 const after=new LaneBrake(storage);
 for(const [t,{id}] of venues.entries())for(let number=1;number<=8;number++){
  after.select(id,number);assert.equal(after.percent,t*8+number-1);
 }
 after.select(venues[0].id,1);after.promote();
 assert.equal(storage.getItem('control-brake'),'0');
 after.select('new',1);assert.equal(after.percent,0);
 after.set(105);assert.equal(after.percent,100);after.set(-1);assert.equal(after.percent,0);
 assert.ok(!after.local);
 after.select(venues[0].id,2);assert.equal(after.percent,1);assert.ok(after.local);
 after.set(0);assert.ok(!after.local);
 after.select('new',2);after.set(88);after.promote();after.select(venues[0].id,2);
 assert.equal(after.percent,88);
});
test('Lane brake rejects invalid saves and treats a zero physical knob as an explicit command',()=>{
 const storage=brakeStorage();
 for(const invalid of ['',' ',null,undefined,'90%','101','-1','NaN','3.4','55A']){
  storage.setItem('control-brake',invalid);storage.setItem('lane-brake-orsk-1',invalid);
  const brake=new LaneBrake(storage);
  brake.select('orsk',1);assert.equal(brake.percent,55);assert.ok(!brake.local);
  brake.set(85);brake.set(NaN);assert.equal(brake.fraction({brake:0}),0);
  assert.equal(brake.fraction({brake:.265}),.265);assert.equal(brake.fraction(null),.85);
 }
});
test('Lane brake keys require B and a new arrow press during the active drive, including after a focus change',()=>{
 const keys=new BrakeKeys(),press=(code,opts={},live=true)=>keys.press({code,...opts},live);
 assert.equal(press('ArrowUp'),undefined);assert.equal(press('KeyB'),0);
 assert.equal(press('ArrowUp'),5);assert.equal(press('ArrowDown'),-5);
 assert.equal(press('ArrowUp',{repeat:true}),0);assert.equal(press('ArrowDown',{ctrlKey:true}),undefined);
 keys.release('ArrowUp');assert.equal(press('ArrowDown'),-5);
 keys.release('KeyB');assert.equal(press('ArrowDown'),undefined);
 press('KeyB');keys.clear();assert.equal(press('KeyB',{repeat:true}),undefined);
 assert.equal(press('ArrowUp'),undefined);
 press('KeyB');press('ArrowUp',{},false);assert.equal(press('ArrowUp'),undefined);
 for(const code of ['Digit1','KeyZ','KeyN','Space','ArrowLeft'])assert.equal(press(code),undefined);
});
test('Lane brake pad chord does not toggle names, accept stick movement or consume a trigger assigned to gas',()=>{
 for(const [index,command] of [[12,'brakeUp'],[13,'brakeDown']]){
  const pad=mock518(),read=padReader();pad.mapping='standard';
  const act=(t,c='b7')=>read(pad,c,t).panel;
  act(0);pad.buttons[6].value=1;pad.axes[1]=-1;
  assert.ok(!act(20));pad.buttons[index].value=1;
  assert.equal(act(40),command);assert.ok(!act(940));
  read(null,null,1000);assert.ok(!act(1100));
  pad.buttons[index].value=0;act(1200);
  pad.buttons[index].value=1;assert.ok(!act(1250,'b'+index));
  assert.notEqual(act(1300,'b6'),command);
  pad.buttons[index].value=0;act(1350);pad.buttons[index].value=1;pad.mapping='';
  assert.ok(!act(1400));
 }
});
test('Lane brake preview reproduces the in-slot workbench at 8 m/s for all classes and does not modify the car',()=>{
 const course=circuit('orsk');
 for(const {id} of classes){
  const car=tunedProfile(id),state=JSON.stringify(car);
  let previous=Infinity;
  for(const pct of [0,25,55,75,100]){
   const trial=laneBrakeTrial(car,course,pct);
   assert.ok(trial.distance>0&&trial.distance<previous&&trial.time>0,id);
   const reference=stopBench(car,course,false,8,pct/100);
   assert.equal(trial.distance,reference.braking);assert.equal(trial.time,reference.brakeTime);
   previous=trial.distance;
  }
  assert.equal(JSON.stringify(car),state);
 }
});
test('Lane brake panel updates only the assigned slot, retains overrides on promotion and protects Pico',()=>{
 const elements={},$=id=>elements[id]??={style:{}};
 const store=brakeStorage(),panel=brakePanel($,store),course=circuit('orsk');
 panel.select(course,2,'white');panel.adjust(5);panel.adjust(5);
 assert.equal(panel.fraction(),.65);assert.equal($('bl').textContent,'65%');
 panel.adjust(-5,{brake:0});assert.equal(panel.fraction(),.65);
 panel.preview(tunedProfile('prod24'));
 assert.notEqual($('brakeHereLength').textContent,$('brakeBaseLength').textContent);
 panel.select(course,5,'blue');assert.equal(panel.fraction(),.55);
 $('brake').valueAsNumber=80;$('brake').oninput();$('brakeCommon').onclick();
 panel.select(course,1,'red');assert.equal(panel.fraction(),.8);
 panel.select(course,2,'white');assert.equal(panel.fraction(),.65);
 $('brakeInherit').onclick();assert.equal(panel.fraction(),.8);
});
test('Lane brake changes travel with the SC54 command and both peers agree when the drivers use different values',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=make(),b=make(),brake=new LaneBrake(brakeStorage());
 brake.select('ufa',4);
 for(const t of [.1,.2,.3,.4,.5]){
  brake.set(t<.3?70:95);
  a.submit(3,t,t<=.1?.4:0,brake.fraction(),0,data=>{
   assert.equal(data[2],brake.fraction());assert.ok(b.enqueue(3,data,t));
  });
  b.submit(4,t,t<=.1?.4:0,.05,0,data=>assert.ok(a.enqueue(4,data,t)));
  a.drain();b.drain();
 }
 assert.ok(a.cars[0].v<a.cars[1].v);
 for(const k of ['v','clock','s','motorTemp'])assert.deepEqual(a.cars.map(s=>s[k]),b.cars.map(s=>s[k]));
});

test('Formula packs keep the original SC54 codes, record keys and stock calibration',()=>{
 const opts={model:'f132',format:'ru',limit:'dc'};
 const combinations=[['h235',2],['h240',2],['s235',2],['h240',4],['h240',6],
  ['h240',10],['h240',24],['s235',4],['s235',6]];
 const records=new Set();
 for(const [i,[rotor,segments]] of combinations.entries()){
  const p=tunedProfile('f132',null,{rotor,segments});
  const legacy=['mint',0,0,0,0,i,...Array(23).fill(0)];
  assert.deepEqual(packCar(p,'mint'),legacy);
  assert.deepEqual(readCar(opts,legacy).profile.setup,p.setup);
  records.add(p.setupKey);
  if(i<=2){
   assert.equal(p.setupKey,i?'-t1-rotor-'+rotor:'');
   assert.equal(p.kit.field,null);
   assert.ok(Math.abs(p.power-[43.2,43.307361107913,43.170218263971][i])<1e-10);
   assert.ok(Math.abs(p.emf-[2.27,2.336825928537,2.249366283176][i])<1e-10);
  }else{
   assert.equal(p.kit.field.count,segments);
   assert.equal(p.kit.field.shares.length,segments/2);
   assert.ok(Math.abs(p.kit.field.shares.reduce((a,b)=>a+b)-1)<1e-10);
   assert.equal(p.kit.field.length,6.35);
   assert.deepEqual(opponent(p,4,'motor',true).kit.field,p.kit.field);
  }
  for(const timing of catalogue('f132',{rotor}).timing[1]){
   const c=tunedProfile('f132',null,{rotor,segments,timing,airGap:.15,ballast:2,shaft:2});
   assert.deepEqual(readCar(opts,packCar(c,'mint')).profile.setup,c.setup);
  }
 }
 assert.equal(records.size,9);
 const bad=packCar(tunedProfile('f132'),'mint');
 for(const n of [-1,13,24]){
  bad[5]=n;
  assert.throws(()=>readCar(opts,bad),/part/);
 }
 assert.deepEqual(catalogue('f132',{rotor:'h240'}).segments[1],[2,4,6,10,24]);
 assert.deepEqual(catalogue('f132',{rotor:'s235'}).segments[1],[2,4,6]);
 for(const values of [{rotor:'h235'},{rotor:'s235'},{frame:'mack'},{frame:'dubick',drive:'bldc'}]){
  const p=tunedProfile('f132',null,{...values,segments:24});
  assert.equal(p.kit.field,null);assert.equal(p.kit.segments,2);
  if(values.rotor!=='s235')assert.equal(catalogue('f132',values).segments,undefined);
 }
 const grid=Array.from({length:7},(_,i)=>opponent(tunedProfile('f132'),i,'field',true));
 assert.deepEqual(grid.filter(c=>c.kit.field).map(c=>c.kit.armature.name),['M255F-E','M275EH']);
});

test('Formula magnets clear both armatures at the smallest and largest gaps in the car and on the stand',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const rotor of ['h240','s235'])for(const segments of catalogue('f132',{rotor}).segments[1].slice(1)){
   for(const airGap of [.1,.3]){
    const p=tunedProfile('f132',null,{rotor,segments,airGap});
    const car=buildModel('f132','mint',false,null,false,p.setup);
    const mm=1000*car.scale.y;
    const poles=car.getObjectByName('motor-assembly').children.filter(o=>o.name==='field-segments');
    assert.equal(poles.length,2);
    for(const piece of poles){
     assert.equal(piece.userData.count,segments/2);
     assert.equal(piece.userData.code,p.kit.field.code);
     const at=piece.geometry.attributes.position;
     let r=Infinity,z=0;
     for(let i=0;i<at.count;i++){
      r=Math.min(r,mm*Math.hypot(at.getX(i),at.getY(i)));
      z=Math.max(z,mm*Math.abs(at.getZ(i)));
     }
     assert.ok(Math.abs(r-p.kit.armature.diameter/2-airGap)<.01);
     assert.ok(Math.abs(2*z-6.35)<.001);
    }
    for(const mode of ['rotorField','rotorSplit']){
     const d=motorDisplay(car,p,false,mode);
     const sides=d.group.children.filter(o=>o.name==='field-segments');
     assert.equal(sides.length,2);
     assert.ok(sides.every((v,i)=>v.geometry===poles[i].geometry));
     assert.ok(sides.every(v=>mode==='rotorField'?v.position.x===0:v.position.x*v.userData.side>0));
     d.dispose();
    }
   }
  }
 }finally{delete globalThis.document}
});

test('Formula field affects torque, back EMF and speed losses while stationary copper heating and commutation stay unchanged',()=>{
 const course=circuit('ufa');
 for(const rotor of ['h240','s235']){
  const [a,b]=[2,rotor==='h240'?24:6].map(segments=>tunedProfile('f132',null,{rotor,segments}));
  const [s,t]=[a,b].map(p=>new Session(3,p,course));
  s.thermal(.8);t.thermal(.8);
  assert.equal(s.motorTemp,t.motorTemp);
  s.wheelSpeed=t.wheelSpeed=7;
  const audio=rivalSound(t,s);
  assert.equal(audio.electrical,3*audio.base);
  const lo=bench(a,course,true),hi=bench(b,course,true);
  assert.ok(b.power>a.power&&b.kit.noLoad<a.kit.noLoad);
  assert.ok(hi.temperature<lo.temperature&&hi.braking<lo.braking&&hi.peak<lo.peak);
 }
});

import {frontFoot,frontViews} from './formula-spec.js';
test('Formula front spindles pass through the dished hubs into both stationary retainers',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [frame] of frameList('f132')){
   const p=tunedProfile('f132',null,{frame});
   const car=buildModel('f132','mint',true,null,false,p.setup);
   car.showChassis(true);car.updateMatrixWorld(true);
   const get=n=>car.getObjectByName(n),axle=get('front-axle'),rotor=get('front-wheels');
   const bounds=part=>new Box3().setFromObject(part,true);
   assert.equal(rotor.children.length,2);
   for(const wheel of rotor.children){
    const side=wheel.userData.side;
    const at=name=>axle.children.find(o=>o.name===name&&o.userData.side===side);
    const span=o=>{
     const b=bounds(o);
     return [b.min.z,b.max.z].map(v=>v*side*1000).sort((a,b)=>a-b);
    };
    const stub=at('stub-shaft'),stop=at('front-retainer'),rim=wheel.getObjectByName('rims');
    const pos=rim.geometry.attributes.position,hub=[];
    for(let i=0;i<pos.count;i++)if(Math.hypot(pos.getX(i),pos.getY(i))<1.6)hub.push(pos.getZ(i));
    const [a,b]=span(stub),c=Math.min(...hub),d=Math.max(...hub),[e,f]=span(stop);
    assert.ok(a<frontAxle.post&&frontAxle.post<c&&c<d&&d<e&&e<f&&f<b);
    assert.ok(Math.abs(e-d-.10)<1e-4);
    const inner=o=>{
     const v=o.geometry.attributes.position;
     let r=Infinity;
     for(let i=0;i<v.count;i++)r=Math.min(r,Math.hypot(v.getX(i),v.getY(i)));
     return 2*r;
    };
    assert.ok(inner(rim)>frontAxle.shaft&&inner(rim)<1.8);
    assert.ok(Math.abs(inner(stop)-frontAxle.eye)<1e-5);
    const wheelSize=bounds(wheel.getObjectByName('tyres')).getSize(new Vector3());
    assert.ok(Math.abs(1000*wheelSize.z-frontAxle.width)<1e-4);
    assert.ok(Math.abs(1000*wheelSize.y-14.5)<1e-4);
    assert.ok(stub.parent===axle&&stop.parent===axle);
    car.setWheelTravel(0,.018);
    assert.notEqual(rotor.rotation.z,0);
    assert.ok(stub.rotation.z===0&&stop.rotation.z===0);
   }
   car.setWear({leftLoss:.6,rightLoss:.2});
   car.updateMatrixWorld(true);
   const before=rotor.matrixWorld.clone();
   for(const view of frontViews){
    assert.throws(()=>withBareFrame(car,()=>{
     assert.ok(axle.visible&&rotor.visible);
     car.updateMatrixWorld(true);
     const bb=bounds(axle);
     assert.ok(Math.abs(bb.max.z*1000-(view==='frontSplit'?48.45:33))<.01);
     assert.ok(Math.abs(bb.min.z+bb.max.z)<1e-8);
     throw Error('end inspection');
    },view),/end inspection/);
    car.updateMatrixWorld(true);
    assert.ok(before.equals(rotor.matrixWorld));
    assert.ok([...axle.children,...rotor.children].every(o=>o.position.z===0));
   }
   withBareFrame(car,()=>assert.ok(!axle.visible),'bridge');
   assert.ok(axle.visible);
  }
 }finally{delete globalThis.document}
});

test('Formula tyre contact and inspection of the front posts follow the cut and uneven rear wear',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [frame] of frameList('f132'))for(const clearance of [.4,.8,1.4]){
   const p=tunedProfile('f132',null,{frame,clearance});
   const car=buildModel('f132','mint',false,null,false,p.setup);
   const row=p.kit.checks.find(r=>r.label==='Клиренс под передними стойками');
   assert.equal(row.section,'4.5.2');assert.equal(row.limit,'≥ 0,8 мм');
   assert.equal(row.issue,null);
   assert.equal(Number.parseFloat(row.value.replace(',','.')),Number(frontFoot(.8-clearance).toFixed(2)));
   car.updateMatrixWorld(true);
   // Probe the *faces* across the post, since the vertices of the
   // bottom stamping lie beyond the footprint.
   const frameMeshes=car.getObjectByName('chassis').children.filter(o=>o.userData.frameCount);
   let lowest=Infinity;
   for(const sign of [-1,1])for(let x=frontAxle.back+.02;x<frontAxle.tip;x+=.25){
    const ray=new Raycaster(new Vector3(x*.001,0,sign*frontAxle.post*.001),new Vector3(0,1,0),0,.002);
    lowest=Math.min(lowest,ray.intersectObjects(frameMeshes)[0].distance*1000);
   }
   assert.ok(lowest>=.8&&Math.abs(lowest-frontFoot(.8-clearance))<.025,frame+' '+lowest);
   const axle=car.getObjectByName('front-wheels');
   for(const [l,r] of [[0,0],[.7,.7],[.7,.1],[.1,.7],[.36,.38]]){
    car.setWear({leftLoss:l*clearance,rightLoss:r*clearance});car.setWheelTravel(.046,.027);
    car.updateMatrixWorld(true);
    const ground=axle.children.map(w=>1000*new Box3().setFromObject(w,true).min.y);
    assert.ok(Math.abs(Math.min(...ground))<.01,ground.join(','));
    if(l!==r)assert.ok(ground[r>l?1:0]>ground[r>l?0:1]);
   }
  }
 }finally{delete globalThis.document}
});

import {euroMounts,pinViews,inspectPin} from './euro-mounts.js';

test('Euro pin tubes have a clear bore, supported solder feet and a coaxial pin on each sill',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32']){
   const layouts=new Set();
   for(const [frame] of frameList(id)){
    const k=euroMounts(id,frame),label=id+' '+frame;
    layouts.add(k.stations.map(p=>p.x).join(','));
    const profile=tunedProfile(id,null,{frame});
    const car=buildModel(id,'mint',true,null,false,profile.setup);
    const pins=car.getObjectByName('sill-pins'),chassis=car.getObjectByName('chassis');
    const hardware=chassis.children.filter(o=>o.name==='hardware');
    const point=(x,y,z)=>pins.parent.localToWorld(new Vector3(x,y,z));
    withBareFrame(car,()=>{
     car.updateMatrixWorld(true);
     const head=new Box3().setFromObject(pins,true),max=id==='es32'?.032:.0415;
     assert.ok(head.max.z<max&&head.min.z>-max,label);
     assert.equal(pins.geometry.groups.length,4);
     for(const {x,length,joints,edge,shaft} of k.stations)for(const s of [-1,1]){
      const ray=(dx,dy)=>new Raycaster(point(x+dx/k.sx,k.y+dy/k.sy,s*(edge+.5)),
       new Vector3(0,0,-s),0,(length+2.1)*.001);
      for(let a=0;a<8;a++){
       const dx=.31*Math.cos(a*Math.PI/4),dy=.31*Math.sin(a*Math.PI/4);
       assert.equal(ray(dx,dy).intersectObjects(hardware).length,0,label+' bore '+x);
       assert.ok(ray(dx*1.6,dy*1.6).intersectObjects(hardware).length,label+' rim '+x);
      }
      const wall=ray(0,0).intersectObject(car.getObjectByName(id+'-lexan'))[0];
      assert.ok(wall&&Math.abs(wall.distance/car.scale.z-.5)<.025,label+' skirt '+x);
      // Look from the inner end towards the point and measure its depth.
      const inside=new Raycaster(point(x+.01,k.y,s*(k.end-length/k.sz)),new Vector3(0,0,s),0,.001);
      const tip=inside.intersectObject(pins)[0];
      assert.ok(tip&&Math.abs(tip.distance*1000-.35)<.06,label+' point '+x);
      assert.ok(shaft>length);
      for(const z of joints){
       const up=new Raycaster(point(x,0,s*z),new Vector3(0,1,0),0,1.2*car.scale.y);
       assert.ok(up.intersectObjects(hardware).length,label+' pan '+x+' '+z);
      }
     }
    },'pinAll');
   }
   assert.equal(layouts.size,id==='es32'?4:3);
  }
 }finally{delete globalThis.document}
});

test('Euro pin inspection isolates one pulled pin and restores shell damage, wear and visibility on error',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32']){
   const car=buildModel(id,'mint',true,null,false,tunedProfile(id,null,{frame:'dubick'}).setup);
   const pins=car.getObjectByName('sill-pins'),pivot=car.getObjectByName('rear-ride-height');
   const snapshot=()=>[pins.position.toArray(),pins.visible,{...pins.geometry.drawRange},pivot.rotation.toArray()];
   for(const bare of [true,false]){
    car.setWear({leftLoss:.2,rightLoss:.55});car.showChassis(bare);
    car.setDamage({...intact(),body:.6});car.liftCover(13);
    const before=snapshot();
    for(const mode of pinViews){
     const view=inspectPin(car,mode);
     assert.throws(()=>withBareFrame(car,()=>{
      assert.ok(pins.visible&&pins.position.y===0);
      if(view.open){
       const i=mode==='pinFrontOpen'?3:1;
       const {start,count}=pins.geometry.groups[i];
       assert.deepEqual(pins.geometry.drawRange,{start,count});
       const attrs=pins.geometry.attributes.position;
       let min=Infinity;
       for(let j=start;j<start+count;j++)min=Math.min(min,attrs.getZ(pins.geometry.index.getX(j)));
       assert.ok(Math.abs((min+pins.position.z-view.p.edge)*car.scale.z-.0025)<1e-7);
      }else assert.ok(pins.geometry.drawRange.count===Infinity&&pins.position.z===0);
      throw Error('end draw');
     },mode),/end draw/);
     assert.deepEqual(snapshot(),before);
    }
   }
  }
 }finally{delete globalThis.document}
});

import {archFit,closedArch,shellShift,shellDrag} from './shell-fit.js';
import {shellCoast} from './bench.js';
import {adjust,straighten} from './damage.js';
import {coast} from './motion.js';

test('Shell shift follows both rail normals and both sides of a collision on every venue and class',()=>{
 for(const {id:venue} of venues)for(const {id} of classes){
  const course=circuit(venue),car=tunedProfile(id);
  const i=course.road.findIndex((a,j,road)=>j+1<road.length&&Math.abs(a.nx-road[j+1].nx)+Math.abs(a.nz-road[j+1].nz)<1e-6);
  assert.ok(i>=0,venue);
  const p=course.road[i],q=course.road[i+1],heading=Math.atan2(-p.nx,p.nz);
  const [l,w,centre=0]=bodyBox(car);
  for(const side of [-1,1]){
   const lane=new Session(3,car,course);lane.deslot();
   const angle=-side*.46;
   const reach=w*Math.cos(angle)+l*Math.abs(Math.sin(angle));
   const offset=side*(course.rail-reach-.001)-centre*Math.sin(angle);
   Object.assign(lane.loose,{x:(p.x+q.x)/2+p.nx*offset,z:(p.z+q.z)/2+p.nz*offset,
    section:i,vx:side*p.nx*13,vz:side*p.nz*13,omega:0,yaw:heading+angle});
   coast(lane,dt);
   const label=[venue,id,side].join(' ');
   assert.equal(lane.loose.hits,1,label);
   assert.ok(side*lane.damage.shift<0,label);
   assert.equal(!!lane.damage[side<0?'foldL':'foldR'],closedArch(id),label);
   assert.ok(!lane.damage[side<0?'foldR':'foldL']);
   const a=new Session(3,car,course),b=new Session(4,car,course);
   for(const s of [a,b])s.deslot();
   const set=(s,x,z,v)=>Object.assign(s.loose,{x:p.x+p.nz*x+p.nx*z,z:p.z-p.nx*x+p.nz*z,
    y:p.y,yaw:heading,vx:p.nx*v,vz:p.nz*v,omega:0,section:i});
   set(a,0,0,side*10);set(b,-1.2*l,side*(2*w-.00005),-side*10);
   new Contacts().resolve([a,b]);
   assert.ok(a.damage.shift*side<0&&b.damage.shift*side>0,label);
   assert.equal(!!a.damage[side<0?'foldL':'foldR'],closedArch(id),label);
   assert.ok(!b.damage.foldR&&!b.damage.foldL,label+' front');
  }
 }
});

test('Rear arch contact requires overlap and depth, respects the selected tyre and stops on repair',()=>{
 for(const {id} of classes){
  const car=tunedProfile(id),s=new Session(3,car);
  impact(s,1.6,-.6,1);
  assert.deepEqual(s.damage,intact());
  impact(s,12,-1,0);
  assert.equal(shellShift(id,s.damage),0);
  assert.equal(shellDrag(s,8),0);
  s.damage=intact();
  impact(s,9,-.65,1);
  const d=s.damage;
  assert.ok(shellShift(id,d)>0);
  assert.equal(shellDrag(s,0),0);
  if(!closedArch(id)){
   assert.equal(shellDrag(s,8),0);
   continue;
  }
  assert.ok(shellDrag(s,8)>0,id);
  const left=archFit(id,d,s.tyres,-1),right=archFit(id,d,s.tyres,1);
  assert.ok(left.compression>0&&!right.compression,id);
  assert.deepEqual(conditionData(s).dims.at(-1),['Трёт шину','Левая арка',true]);
  const first=d.foldL;
  impact(s,9,-.65,-1);
  assert.ok(d.foldL===first&&d.foldR===first,id);
  assert.ok(archFit(id,d,s.tyres,1).compression>0);
  assert.ok(Math.abs(d.shift)<1e-7,id+' opposite strikes');
  const axle=d.axle;
  adjust(d);
  assert.deepEqual(d,{...intact(),axle});
  assert.equal(shellDrag(s,8),0);
  for(const rim of rims[id])for(const clearance of cuts){
   const t=new TyreSet(id,{rim:rim.code,clearance});
   for(const side of [-1,1]){
    const fit=archFit(id,{...intact(),body:1,shift:side*.4},t,side);
    assert.equal(fit.compression,0);
   }
  }
 }
 const s=new Session(2,tunedProfile('es24'));
 impact(s,8,-.7,1);
 assert.ok(shellDrag(s,5)>0);
 const drag=shellDrag(s,5);
 s.tyres.advance(2800,2800,.9);
 assert.equal(shellDrag(s,5),0);
 s.tyres.replace();assert.equal(shellDrag(s,5),drag);
 s.archDrag=false;assert.equal(shellDrag(s,5),0);
 assert.ok(!conditionData(s).dims.some(r=>r[0]==='Трёт шину'));
});

test('Shell repair coast uses independent copies, preserving axle damage, heat and uneven tyres',()=>{
 const s=new Session(4,tunedProfile('es32'));
 s.tyres.advance(37,44,.34);s.motorTemp=56;s.mechanics.dry=.32;
 const snapshot=()=>JSON.stringify([s.damage,s.tyres,s.mechanics,s.motorTemp,s.s,s.clock]);
 for(const speed of [4,9]){
  s.damage=intact();impact(s,speed,-.65,-1);
  const was=snapshot(),r=shellCoast(s.car,s,s.damage,s.tyres);
  assert.equal(snapshot(),was);
  if(speed===4)assert.equal(r.before,r.after);
  else assert.ok(r.after>r.before);
  const axle=s.damage.axle;
  straighten(s.damage);
  assert.equal(s.damage.axle,axle);
  assert.equal(shellCoast(s.car,s,s.damage,s.tyres).before,r.after);
 }
});

test('SC54 agrees rolling resistance and motor heat independently before green',()=>{
 for(const [older,legacyHeat] of [[false,false],[false,true],[true,true]]){
  const lanes=[3,2,7],host=new RaceStart(true,3,lanes),guests=lanes.slice(1).map(lane=>new RaceStart(false,lane,lanes));
  host.loaded(0);
  let probes;
  for(const guest of guests){
   const ready=guest.loaded(0)[0][1];
   if(older&&guest.local===7)delete ready.arch;
   if(legacyHeat&&guest.local===7)delete ready.heat;
   probes=host.receive(guest.local,ready,10);
  }
  let delivery;
  for(const [lane,start] of probes){
   const g=guests.find(x=>x.local===lane);
   let packet=start;
   for(let j=0;j<3;j++){
    const echo=g.receive(3,packet,20+20*j)[0][1];
    delivery=host.receive(lane,echo,30+20*j);
    packet=delivery[0]?.[1];
   }
  }
  assert.equal(host.archDrag,!older);
  assert.equal(host.splitHeat,!legacyHeat);
  for(const [lane,packet] of delivery){
   const g=guests.find(x=>x.local===lane);
   g.receive(3,packet,125);
   assert.equal(g.archDrag,!older);
   assert.equal(g.splitHeat,!legacyHeat);
  }
 }
 const old=new RaceStart(false,4,[2,4]);
 old.loaded(0);old.receive(2,{t:'start'},5);
 assert.equal(old.archDrag,false);
 assert.equal(old.splitHeat,false);
});

test('Rear arch geometry folds only the struck lip and returns exactly after repeated repairs, even at low detail',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes.filter(c=>closedArch(c.id)))for(const rival of [false,true]){
   const s=new Session(3,tunedProfile(id));
   const car=buildModel(id,'mint',!rival,null,rival,s.car.setup);
   const get=k=>car.getObjectByName(k);
   const skin=get(id+'-lexan'),liner=get('shell-liner'),wheel=get('tyres');
   const meshes=[skin,liner,wheel];
   const coords=o=>o.geometry.attributes.position.array;
   const before=meshes.map(o=>coords(o).slice());
   const label=id+' '+rival;
   for(const side of [-1,1]){
    impact(s,10,-.6,side);
    car.setWear(s.tyres);car.setDamage(s.damage);
    const offset=shellShift(id,s.damage);
    assert.ok(offset*side>0&&Math.abs(skin.position.z*car.scale.z*1000-offset)<1e-7);
    for(const [k,o] of [skin,liner].entries()){
     let count=0;
     const a=coords(o),b=before[k];
     for(let j=2;j<a.length;j+=3){
      if(a[j]===b[j])continue;
      assert.ok(b[j]*side<0&&(a[j]-b[j])*side>0,label);
      assert.ok(a[j-1]<=b[j-1]&&Math.abs(a[j-2]+51)<10,label);
      count++;
     }
     assert.ok(count>0,label+' '+o.name);
    }
    assert.deepEqual(coords(wheel),before[2]);
    // The rendered lip actually meets the rubber at the axle centre,
    // including the coarse rival shell and the stretched ES-32 mould.
    const pos=liner.geometry.attributes.position,fit=archFit(id,s.damage,s.tyres,-side);
    let at=-1;
    for(let i=0;i<pos.count;i++){
     if(Math.abs(pos.getX(i)+51)>.0001||pos.getZ(i)*side>-36)continue;
     if(at<0||pos.getY(i)<pos.getY(at))at=i;
    }
    assert.ok(at>=0,label+' missing arch crown');
    const height=(pos.getY(at)-get('rear-axle').position.y)*1000*car.scale.y;
    const edge=-side*(pos.getZ(at)+liner.position.z)*1000*car.scale.z;
    assert.ok(Math.abs(height-s.tyres.wheels.radius+fit.relief)<.00001,label);
    assert.ok(Math.abs(s.tyres.wheels.edge-edge-fit.overlap)<.00001,label);
    const folded=coords(skin).slice();
    car.setDamage(s.damage);assert.deepEqual(coords(skin),folded);
    straighten(s.damage);car.setDamage(s.damage);
    assert.equal(skin.position.z,0);
    for(const [i,o] of meshes.entries())assert.deepEqual(coords(o),before[i],label);
   }
  }
 }finally{delete globalThis.document}
});

import {sealBodies} from './competition.js';
import {bodyCard,issuedPair,tear} from './body-entry.js';

function sealedField(model='es24',second=true,settings={}){
 const f=issueFixture(model,2,settings);
 const {series,car}=f;
 const card=bodyCard(car,series.config.paint,entryNumber(series.config,0));
 assert.ok(sealBodies(series,car,second?card:null));
 return f;
}
test('Body §4.2.8 · identical mould, paint, chassis and entry including private colours',()=>{
 const f=issueFixture('prod24',8,{paint:'#fa0301#fcfcfc',shell:1});
 const car=tunedProfile('prod24','black',f.car.setup,1);
 const card=bodyCard(car,f.series.config.paint,8);
 assert.equal(card.finish,'s1:#fa0301#fcfcfc');
 for(const changed of [{entry:3},{model:'es24'},{frame:'c95'},{finish:'s2:#fa0301#fcfcfc'},{finish:'s1:#fa0301#000000'}]){
  assert.equal(sealBodies(f.series,car,{...card,...changed}),false);
  assert.ok(f.series.pilots.every(p=>!p.shells));
 }
 assert.ok(!bodyCard({...car,kit:{issues:['отказ']}},'mint',8));
 assert.ok(sealBodies(f.series,car,card));
 assert.ok(!sealBodies(f.series,car,card));
 const h=new TimedHeat(f.series,f.course,car,[freshLanes()],cleanRun);
 h.tick=0;
 assert.ok(issuedPair(h,h.player));
 h.player.raceColour='s1:scarlet';assert.ok(!canPit(h,h.player,'swap'));
 h.player.raceColour=card.finish;
 h.player.entry=4;assert.ok(!canPit(h,h.player,'swap'));
 const solo=sealedField('es24',false),single=solo.next();
 single.tick=0;
 assert.ok(!requestPit(single,single.player,'swap'));
 assert.ok(!sealBodies(solo.series,solo.car,bodyCard(solo.car,'mint',2)));
 const old=issueFixture('es24',2);old.finish();
 assert.ok(!sealBodies(old.series,old.car,bodyCard(old.car,'mint',2)));
 const legacy=old.next();legacy.tick=0;
 assert.ok(!requestPit(legacy,legacy.player,'swap'));
 assert.ok(!requestPit(legacy,legacy.player,'patch'));
 const club=issueFixture('prod24',8,{russian:false});
 assert.ok(!sealBodies(club.series,club.car,bodyCard(club.car,'mint',8)));
});
test('Body §4.2.9 · reversible exchange isolates shell damage on every class and course',()=>{
 for(const {id} of classes)for(const venue of venues){
  const f=sealedField(id,true,{course:venue.id}),c=circuit(venue.id);
  const h=new TimedHeat(f.series,c,f.car,[freshLanes()],cleanRun),s=h.player;
  h.tick=0;s.started=true;s.s=8;s.tyres.advance(740);
  s.damage.brush=.19;s.damage.axle=.12;s.mechanics.gear=.25;
  impact(s,9,-.6,1);
  const original={...s.damage},wear=s.tyres.seconds;
  assert.ok(tear(original)>0&&original.tearL&&!original.tearR);
  assert.equal(canPit(h,s,'tyres'),false);
  assert.ok(requestPit(h,s,'swap'));
  assert.ok(!requestPit(h,s,'swap'));
  const wait=Math.round(pitSeconds(h,'swap')/dt);
  for(let i=1;i<wait;i++)h.step(1,.55,0);
  assert.deepEqual(s.damage,original);assert.equal(s.shells.active,1);
  h.step(1,.55,0);
  assert.equal(s.s,afterGate);assert.equal(countedPart(s),0);
  assert.equal(s.tyres.seconds,wear);assert.equal(s.mechanics.gear,.25);
  assert.deepEqual(s.damage,{body:0,brush:original.brush,axle:original.axle});
  assert.equal(s.shells.active,2);assert.equal(s.shells.other.tearL,original.tearL);
  assert.equal(f.series.pilots[0].shells.active,1);
  impact(s,8,0,-1);
  const right=s.damage.tearR;
  assert.ok(right>0);
  assert.ok(requestPit(h,s,'swap'));
  for(let i=0;i<wait;i++)h.step(0,.55,0);
  assert.equal(s.shells.active,1);assert.deepEqual(s.damage,original);
  assert.equal(s.shells.other.tearR,right);assert.equal(s.serviced,8);
  assert.equal(s.shells.other.axle,undefined);
 }
});
test('Body §2.5.11–15 · no spare issued during a stop, transfer or warm-up, one swap on the last tick',()=>{
 const {series,car,course,finish,next}=sealedField();
 const q=next(),p=q.player;
 assert.ok(!requestPit(q,p,'swap'));
 q.tick=q.limit-1;assert.ok(!requestPit(q,p,'swap',true));
 finish(q);
 const warm=next(true);warm.tick=0;
 assert.ok(!requestPit(warm,warm.player,'swap'));finish(warm);
 const h=next(),s=h.player;
 h.tick=h.limit-Math.round(1/dt);s.clock=h.tick*dt;
 s.started=true;s.s=s.track.length/2;s.laps=[{time:5}];
 impact(s,9,-.7,1);
 h.stoppage={};assert.ok(!requestPit(h,s,'swap',true));h.stoppage=null;
 assert.ok(!requestPit(h,s,'swap'));assert.ok(requestPit(h,s,'swap',true));
 while(!h.results)h.step(0,.5,0);
 const pilot=series.pilots[0];
 assert.equal(pilot.shells.active,1);assert.equal(pilot.pendingRepair.target,2);
 assert.equal(pilot.score.part,0);assert.equal(pilot.score.laps,1);
 assert.equal(pilot.history.at(-1).pit,1);
 const storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,series.groups.map(freshLanes),storage));
 const saved=loadCup(storage);
 const resumed=new TimedHeat(saved.series,course,car,saved.banks,cleanRun),r=resumed.player;
 assert.equal(r.servicing,'swap');assert.equal(r.shells.active,1);
 while(resumed.tick<0)resumed.step(0,.5,0);
 for(let i=1;i<Math.round(3/dt);i++)resumed.step(0,.5,0);
 assert.equal(r.shells.active,1);
 resumed.step(0,.5,0);
 assert.equal(r.shells.active,2);assert.equal(r.s,afterGate);
 assert.equal(r.serviced,3);assert.ok(r.shells.other.tearL>0);
 resumed.complete();
 assert.equal(saved.series.pilots[0].shells.active,2);
 assert.equal(saved.series.pilots[0].pendingRepair,undefined);
 assert.ok(saved.series.pilots[0].shells.other.tearL>0);
 assert.match(protocol(saved.series),/Замена кузова → запасной/);
});
test('Body mounting damage survives free adjustment, costs high-speed grip and is repairable with a single shell',()=>{
 const {next}=sealedField('es32',false),h=next(),s=h.player;
 h.tick=0;
 impact(s,20,0,.2);assert.equal(tear(s.damage),0);
 impact(s,10,0,-1);adjust(s.damage);
 assert.ok(s.damage.tearR>0);assert.equal(s.damage.body,0);
 const fresh=next().player;
 for(const sample of [fresh,s]){sample.v=sample.wheelSpeed=14;sample.tick(1,.5,0)}
 assert.ok(s.gripFactor<fresh.gripFactor);
 assert.ok(requestPit(h,s,'repair'));
 for(let i=0;i<Math.round(pitSeconds(h,'repair')/dt);i++)h.step(0,.55,0);
 assert.ok(s.damage.tearR>0);
 assert.ok(requestPit(h,s,'patch'));
 for(let i=0;i<Math.round(pitSeconds(h,'patch')/dt);i++)h.step(0,.55,0);
 assert.equal(tear(s.damage),0);assert.equal(s.shells.active,1);
 assert.ok(!canPit(h,s,'patch'));
});
test('Body · bots retain inspection paint and choose a healthy spare after a hard side impact',()=>{
 const f=sealedField(),h=f.next(),s=h.sessions[1];
 const paint=racePaint(f.series,1);
 h.tick=0;impact(s,10,0,1);h.step(0,.55,0);
 assert.equal(s.servicing,'swap');
 for(let i=1;i<Math.round(4/dt);i++)h.step(0,.55,0);
 assert.equal(s.shells.active,2);assert.equal(s.damage.body,0);
 f.finish(h);assert.equal(racePaint(f.series,1),paint);
 const next=f.next(),bot=next.sessions[1];
 next.tick=0;impact(bot,10,0,-1);next.step(0,.55,0);
 assert.equal(bot.servicing,'patch');
});

test('ES field housings match the selected can, including the .620 M652 and the shorter .430 M729',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,rotor,parts,can,width,height,magnet] of [
   ['es24','k300',6,'M521',.654,.480,.480],
   ['es24','k300',2,'M728',.602,.450,.430],
   ['es24','s300',4,'M496',.639,.450,.400],
   ['es32','h240',2,'M652',.620,.430,.430],
   ['es32','h240',24,'M729',.602,.430,.430],
   ['es32','h300',24,'M728',.602,.450,.450],
   ['es32','z25',12,'ZHB',.601,.450,.450]
  ]){
   const profile=tunedProfile(id,null,{rotor,segments:parts});
   const car=buildModel(id,undefined,false,null,false,profile.setup);
   const mm=car.scale.y*1000,motor=car.getObjectByName('motor-assembly');
   for(const name of ['field-strap','field-segments']){
    const box=new Box3(),strap=name==='field-strap';
    for(const obj of motor.children.filter(m=>m.name===name)){
     box.union(new Box3().setFromBufferAttribute(obj.geometry.attributes.position));
     if(strap)assert.equal(obj.userData.can,can);
    }
    const size=box.getSize(new Vector3()).multiplyScalar(mm);
    assert.ok(Math.abs(size.y-25.4*(strap?height:magnet))<.001,can);
    if(strap)assert.ok(Math.abs(size.x-25.4*width)<.001,can);
   }
   if(parts===2){
    car.updateMatrixWorld(true);
    const ray=new Raycaster(motor.localToWorld(new Vector3(3/mm,25,0)),new Vector3(0,-1,0));
    assert.equal(ray.intersectObject(motor,true)[0].object.parent,motor.getObjectByName('armature'));
   }
  }
 }finally{delete globalThis.document}
});

test('The axle relief follows the drive end of the M521 and leaves the magnetic material intact',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,frame,module,pinion,spur,cut] of [
   ['es24','horky',.35,7,36,true],['es24','h16',.3,6,44,true],
   ['es24','h16',.4,9,37,false],['es32','horky',.35,7,38,false]
  ]){
   const p=tunedProfile(id,null,{frame,module,pinion,spur});
   const car=buildModel(id,undefined,false,null,false,p.setup);
   car.updateMatrixWorld(true);
   const axle=car.getObjectByName('rear-axle').getWorldPosition(new Vector3());
   for(const part of car.getObjectByName('motor-assembly').children.filter(o=>o.name==='field-strap')){
    const {side,relief}=part.userData;
    assert.equal(relief>0,cut&&side===-1,id+' '+module);
    const a=part.geometry.attributes.position;
    let end=Infinity;
    for(let i=0;i<a.count;i++){
     const v=new Vector3().fromBufferAttribute(a,i);
     if(v.z>0)end=Math.min(end,v.z*car.scale.y*1000);
     v.applyMatrix4(part.matrixWorld).sub(axle);
     assert.ok(Math.hypot(v.x,v.y)*1000>p.wheels.axle/2+.15);
    }
    assert.ok(end>p.kit.field.length/2);
   }
  }
 }finally{delete globalThis.document}
});

test('G-7 M735 selects the .485 arm, 28 pieces and two compatible 5 mm bearings on every frame',()=>{
 const opts={model:'g7',limit:'dc',format:'ru'};
 for(const frame of catalogue('g7').frame[1])for(const shaft of [1.5,2]){
  const values={rotor:'g485',frame,shaft,segments:24,coverSeat:'mini',driveSeat:'d606'};
  const p=tunedProfile('g7',null,values);
  const {armature,field,axial}=p.kit;
  assert.equal(p.setup.rotor,'g485');
  assert.equal(p.setup.segments,28);
  assert.equal(field.can,'M735');
  assert.equal(field.shares.length,14);
  assert.ok(Math.abs(field.shares.reduce((a,b)=>a+b,0)-1)<1e-10);
  assert.ok(Math.abs(field.shares[1]*field.height-.032*25.4)<.001);
  assert.equal(armature.diameter,.485*25.4);
  assert.equal(field.length,.350*25.4);
  assert.equal(field.height,.465*25.4);
  for(const seat of [axial.cover,axial.drive]){
   assert.equal(seat.od,5);assert.equal(seat.bore,shaft);
   assert.equal(seat.key,shaft===2?'d605':'m764');
  }
  assert.deepEqual(inspection(opts,p),[]);
  assert.deepEqual(readCar(opts,packCar(p,'sky')).profile,p);
  assert.notEqual(p.setupKey,tunedProfile('g7',null,{frame,shaft}).setupKey);
  const other=tunedProfile('g7',null,{...p.setup,rotor:'g350'});
  assert.equal(other.kit.field.count,20);
  assert.notEqual(other.kit.inertiaRatio,p.kit.inertiaRatio);
  assert.notEqual(other.kit.noLoad,p.kit.noLoad);
  assert.notEqual(other.braking,p.braking);
  assert.notEqual(other.kit.field.loss,field.loss);
  const bl=tunedProfile('g7',null,{...p.setup,drive:'bldc'});
  assert.equal(bl.kit.field,null);assert.equal(bl.kit.axial,null);
 }
 assert.equal(tunedProfile('g7',null,{rotor:'g485',shaft:1.25}).setup.shaft,1.5);
 assert.equal(tunedProfile('g7',null,{segments:28}).setup.segments,20);
});

test('SC54 G-7 packets from 0.73 keep both M283 codes, bearing indices, records and performance',()=>{
 const opts={model:'g7',limit:'any',format:'club'};
 const packets=[
  [['sky',...Array(31).fill(0)],'',105,7.8],
  [['sky',0,0,2,0,1,0,0,0,1,0,0,0,0,0,1,2,...Array(15).fill(0)],
   '-t1-frame-m531r-rotor-g330-segments-24-coverSeat-m763-driveSeat-m764',104.84570310486278,7.722560564119225],
  [['sky',0,0,1,0,0,0,2,0,1,6,0,0,0,0,1,2,...Array(15).fill(0)],
   '-t1-frame-narrow-shaft-2-segments-24-timing-42-coverSeat-zz-driveSeat-d605',101.60129366554175,7.0969261843990346],
  [['sky',0,1,0,1,...Array(17).fill(0)],'-t1-drive-bldc',104.4618578785157,5.41065874621093]
 ];
 for(const [packet,key,power,braking] of packets){
  const {profile:p}=readCar(opts,packet);
  assert.equal(p.setupKey,key);
  assert.deepEqual(packCar(p,'sky'),packet);
  assert.ok(Math.abs(p.power-power)<1e-9&&Math.abs(p.braking-braking)<1e-9);
 }
 const p=tunedProfile('g7',null,{rotor:'g485'});
 const packet=packCar(p,'sky');
 assert.equal(packet[5],2);
 for(const index of [5,9,15,16]){
  const bad=packet.slice();bad[index]=99;
  assert.throws(()=>readCar(opts,bad));
 }
});

test('Assembled open motors retain both races, the brushes, collector and pinion without the chassis saddle',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['g7','es24','es32','f132'])for(const rotor of catalogue(id).rotor[1]){
   const p=tunedProfile(id,null,{rotor});
   const car=buildModel(id,'mint',false,null,false,p.setup);
   car.scale.multiplyScalar(1000);
   const main=car.getObjectByName('motor-assembly'),arm=main.getObjectByName('armature');
   const original=arm.getObjectByName('winding').geometry;
   const d=motorDisplay(car,p,false,'rotorHousing');
   for(const name of ['drive-plate','brush-plate','cover-bearing','drive-bearing','drive-pinion','brush-carbon','armature','motor-spindle','field-strap','field-segments']){
    const part=d.group.getObjectByName(name);
    assert.ok(part,id+' '+name);
    assert.notEqual(part,main.getObjectByName(name));
    assert.deepEqual(part.position,main.getObjectByName(name).position);
   }
   assert.equal(!!d.group.getObjectByName('cover-tower'),rotor==='g485');
   assert.ok(d.group.children.every(o=>o.userData.motorIndices!==0));
   assert.ok(d.group.children.some(o=>o.userData.motorIndices>0));
   assert.equal(d.group.getObjectByName('winding').userData.turns,p.kit.coil.turns);
   assert.ok(Number.isFinite(d.floor)&&d.floor<0);
   d.dispose();
   assert.equal(arm.getObjectByName('winding').geometry,original);
  }
 }finally{delete globalThis.document}
});

test('The same winding heats equally at equal current across all 55 ES, G-7 and Formula configurations',()=>{
 let measured=0;
 for(const id of ['es24','es32','g7','f132']){
  for(const rotor of catalogue(id).rotor[1]){
   let reference;
   for(const segments of catalogue(id,{rotor}).segments?.[1]??[2]){
    const p=tunedProfile(id,null,{rotor,segments});
    const s=new Session(0,p);
    function rate(rpm,current,split=true,temp=22){
     s.motorTemp=temp;s.splitHeat=split;
     s.wheelSpeed=s.v=rpm*p.rollout/60000;
     s.thermal(current);
     return (s.motorTemp-temp)/dt;
    }
    const half=rate(0,.5),free=rate(60000,0);
    reference??=half;
    assert.equal(half,reference);
    assert.ok(half>0&&free>0);
    assert.ok(Math.abs(rate(0,1)-half*4)<1e-10);
    for(const temp of [22,62])for(const current of [-.5,.5]){
     const copper=rate(60000,current,true,temp)-rate(60000,0,true,temp);
     assert.ok(Math.abs(copper-half*(1+.0039*(temp-22)))<1e-10);
    }
    assert.ok(Math.abs(rate(0,.5,false)-half*(p.kit.field?.loss??1))<1e-10);
    if(id==='f132')assert.equal(rate(60000,.5,false),rate(60000,.5));
    measured++;
   }
  }
 }
 assert.equal(measured,55);
});

import {hallWindows,wallPlane} from './hall-plan.js';
import {setHallLight,roomUniforms} from './light.js';
test('All 40 courtyard panes are inside real openings and reflections follow the active hall',()=>{
 const shader={uniforms:{}};
 roomUniforms(shader);
 const {banks,panes}=shader.uniforms;
 let total=0;
 for(const id of ['orsk','ufa','anaconda','kuznetsk','umelets']){
  const course=circuit(id),{sx,sz}=hallScale(course),root=new Group();
  hall(root,()=>{},course);root.updateMatrixWorld(true);
  setHallLight(course,sx,sz);
  const club=root.getObjectByName('club-interior');
  const batch=root.getObjectByName('trestle-shade');
  assert.ok(batch&&batch.geometry.attributes.position.count>100);
  assert.equal(batch.material.depthWrite,false);
  const windows=hallWindows(id);
  assert.equal(banks.value.filter(v=>v.w>0).length,new Set(windows.map(w=>w.wall)).size);
  for(const {wall,at,low,high,width,pitch} of windows){
   const lateral=wall==='left'||wall==='right',plane=wallPlane[wall];
   const i=banks.value.findIndex(v=>v.x===plane&&v.w>0);
   assert.ok(i>=0);
   assert.equal(banks.value[i].y,Number(lateral));
   assert.equal(panes.value[i].z,pitch);
   assert.equal(panes.value[i].x,(low+high)*.5);
   const v=Math.sign(plane),h=(low+high)*.5;
   for(const a of [-.21,.21]){
    const p=lateral?new Vector3(plane*sx-v*.018,h,(at+a*width)*sz):
     new Vector3((at+a*width)*sx,h,plane*sz-v*.018);
    const dir=lateral?new Vector3(v,0,0):new Vector3(0,0,v);
    const ray=new Raycaster(club.localToWorld(p),dir.transformDirection(club.matrixWorld),0,.22);
    if(wall==='front')ray.layers.enable(3);
    const hit=ray.intersectObject(club,true)[0];
    assert.equal(hit?.object.material.name,'courtyard',[id,wall,at,a]);
    assert.ok(Math.abs(hit.distance-.175)<.00001);
   }
   total++;
  }
 }
 assert.equal(total,40);
 setHallLight({id:'custom'},1,1);
 assert.ok(banks.value.every(v=>v.w===0));
});

import {ShaderLib,WebGLCoordinateSystem} from 'three';
import {metal,lacquer} from './model-finish.js';
import {clubImage,clubReady,makeProbe,makeReflection,reflection} from './reflection.js';
import {focusDistance} from './light.js';

test('Room, mirror and lens remain independent throughout inspection and release',()=>{
 const scene=new Group(),car=new Group(),camera=new PerspectiveCamera();
 scene.add(car);camera.position.set(.13,.04,.05);camera.lookAt(car.position);
 let faces=0,images=0,alpha=1;
 const renderer={
  coordinateSystem:WebGLCoordinateSystem,xr:{enabled:false},shadowMap:{enabled:true},
  getClearAlpha:()=>alpha,getClearColor:c=>c.setHex(0x567890),
  setClearColor(c,a){assert.equal(a===0?c:c.getHex(),a===0?0:0x567890);alpha=a},
  getDrawingBufferSize:s=>s.set(800,600),getRenderTarget:()=>null,setRenderTarget(){},
  getActiveMipmapLevel:()=>0,getActiveCubeFace:()=>0,
  render(s,c){
   if(c.layers.isEnabled(2)){
    assert.equal(car.visible,true);
    assert.equal(c.layers.mask,4);
    assert.equal(alpha,0);
    images++;
   }else{
    assert.equal(car.visible,false);
    assert.equal(clubReady.value,false);
    assert.equal(reflection.mirrorReady.value,false);
    for(const i of [0,1,3])assert.ok(c.layers.isEnabled(i));
    faces++;
   }
  }
 };
 const probe=makeProbe(renderer),mirror=makeReflection(renderer);
 try{
  assert.equal(focusDistance.value,0);
  probe.draw(scene,car,3);mirror.draw(scene,camera,car,3);
  assert.ok(clubReady.value&&reflection.mirrorReady.value);
  assert.ok(clubImage.value.isCubeTexture&&reflection.modelImage.value.isTexture);
  mirror.release();
  assert.ok(clubReady.value&&!reflection.mirrorReady.value);
  focusDistance.value=.18;
  probe.draw(scene,car,3);mirror.draw(scene,camera,car,3);
  assert.equal(faces,6);
  assert.equal(images,2);
  car.position.x=.4;
  probe.draw(scene,car,3);
  assert.equal(faces,12);
  assert.equal(car.visible,true);
  probe.draw(scene,car,2);mirror.draw(scene,camera,car,2);
  assert.ok(!clubReady.value&&reflection.mirrorReady.value);
  mirror.draw(scene,camera,car,1);
  assert.ok(!clubReady.value&&!reflection.mirrorReady.value);
  assert.ok(renderer.shadowMap.enabled);
  assert.equal(alpha,1);
 }finally{probe.release();mirror.release();focusDistance.value=0}
});

test('Paint and hardware share the live reflection but keep their own surface response',()=>{
 for(const m of [lacquer({},true),lacquer({}),metal(0xe0b126,.62,.31),metal(0x28272a,.12,.43)]){
  const shader={...ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.clubReady,clubReady);
  assert.equal(shader.uniforms.clubImage,clubImage);
  assert.match(shader.fragmentShader,/if\(clubReady\)/);
  assert.match(shader.fragmentShader,/localShadow\(P\)/);
  assert.doesNotMatch(shader.fragmentShader,/if\([^)]*focusDistance/);
  assert.match(shader.fragmentShader,/isOrthographic/);
  assert.equal(shader.uniforms.sheetVertices.value,0);
  m.dispose();
 }
});

test('The brushed stock range ends before the spindle and the motor even in one indexed batch',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of ['es24','es32','prod24','prod32','f132','g7']){
   const p=tunedProfile(id),car=buildModel(id,'mint',false,p.tyres,false,p.setup);
   car.showChassis(true);
   const frame=car.getObjectByName('chassis');
   let blanks=0;
   frame.traverse(mesh=>{
    if(!mesh.isMesh||mesh.material.customProgramCacheKey()!=='hardware')return;
    const shader={...ShaderLib.standard,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    const limit=shader.uniforms.sheetVertices.value;
    if(!limit)return;
    assert.equal(mesh.parent,frame);
    assert.equal(mesh.name,'hardware');
    assert.ok(mesh.userData.frameCount>0);
    const index=mesh.geometry.index.array;
    for(let i=mesh.userData.frameCount;i<index.length;i++)assert.ok(index[i]>=limit,id);
    blanks+=limit;
   });
   assert.ok(blanks>0,id);
  }
 }finally{delete globalThis.document}
});

test('Rolled cheeks have open ends, continuous steel skins and clearance to pole cards on both sides',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,config] of [
   ['prod24',{can:'o'}],['prod24',{can:'u'}],['prod24',{can:'ul'}],
   ['es32',{rotor:'h240',segments:2}],['es24',{rotor:'h300',segments:6}],['g7',{}]
  ]){
   const profile=tunedProfile(id,null,config),car=buildModel(id,'mint',false,null,false,profile.setup);
   const assembly=car.getObjectByName('motor-assembly'),mm=assembly.userData.mm;
   const sheets=assembly.children.filter(m=>m.name===(config.can?'can-cheek':'field-strap'));
   assert.equal(sheets.length,2);
   const half=car.getObjectByName('chassis').userData.outline.half;
   const poles=profile.kit.can?.magnet.length??profile.kit.field.length;
   for(const {geometry:g,position} of sheets){
    const sheet=new Mesh(g);
    sheet.position.copy(position);sheet.updateMatrixWorld();
    const {position:p,normal,uv}=g.attributes,side=Math.sign(p.getX(0));
    const at=(y,z)=>new Raycaster(new Vector3(22*side,y,z),new Vector3(-side,0,0))
     .intersectObject(sheet).length>0;
    const label=id+' '+(config.can??profile.kit.field.can)+' '+side;
    assert.ok(at(0,0),label+' centre');
    // X-12 joins its window plate at the top and bottom corners.
    // The open Euro motor has narrow pads at y = ±3.65.
    for(const sign of [-1,1])assert.ok(at(sign*(config.can?6.6:3.65),-half+.25),label+' tab');
    assert.equal(at(0,-half+.35),config.can==='o',label+' relief');
    if(config.can)assert.ok(!at(0,half-.55)&&at(0,half-1.8));
    if(side>0&&id!=='g7'){
     const joints=assembly.userData.seams;
     assert.equal(joints.length,2);
     for(const {root:[x,y,z]} of joints){
      const ray=new Raycaster(new Vector3(x+1,y,z),new Vector3(-1,0,0));
      const hit=ray.intersectObject(sheet)[0];
      assert.ok(hit&&hit.distance>.8&&hit.distance<1,label+' solder root');
     }
    }
    // Weld equal positions only for the topology check. A sharp cut
    // must keep its own normal without leaving a hole in the sheet.
    const keys=[],edges=new Map();
    for(let i=0;i<p.count;i++){
     keys.push([p.getX(i),p.getY(i),p.getZ(i)].join(','));
     assert.equal(uv.getX(i),caseTag);
     assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
     assert.ok(Math.abs(p.getZ(i)+position.z)*mm>poles/2);
    }
    for(let i=0;i<g.index.count;i+=3){
     const ids=[0,1,2].map(j=>keys[g.index.getX(i+j)]);
     for(let j=0;j<3;j++){
      const pair=[ids[j],ids[(j+1)%3]].sort().join('/');
      edges.set(pair,(edges.get(pair)??0)+1);
     }
    }
    assert.ok([...edges.values()].every(n=>n===2));
   }
  }
 }finally{delete globalThis.document}
});

test('Steel finish follows both shafts on every class and leaves printed outrunner lettering intact',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes)for(const mode of [{},{drive:'bldc',unit:bldc[id][0][0]},
   ...(id==='es24'?[{drive:'bldc',unit:'zh6'}]:[])]){
   const p=tunedProfile(id,null,mode),car=buildModel(id,'mint',false,null,false,p.setup);
   const motor=car.getObjectByName('motor-spindle'),bell=car.getObjectByName('rotor-bell');
   const marked=(g,tag)=>g.attributes.uv.array.some((v,i)=>i%2===0&&v===tag);
   assert.ok(marked(motor.geometry,shaftTag));
   const frame=car.getObjectByName('chassis');
   assert.ok(frame.children.some(o=>o.isMesh&&o.geometry.attributes.uv&&marked(o.geometry,shaftTag)));
   if(mode.drive==='bldc'){
    const bare=p.kit.bell.spec.custom;
    assert.equal(marked(bell.geometry,caseTag),bare);
    assert.equal(!!bell.material.map,!bare);
    if(!bare)assert.ok(bell.geometry.attributes.uv.array.every(v=>v>=0&&v<=1));
   }
  }
 }finally{delete globalThis.document}
});

test('The stationary races clear the BLDC windings, rotating cap and shaft steps on all eight classes',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,list] of Object.entries(bldc))for(const [unit] of list)for(const wire9 of unit==='ru9'?[28,29,31]:[29]){
   const p=tunedProfile(id,null,{drive:'bldc',unit,wire9});
   const car=buildModel(id,'mint',false,null,false,p.setup);
   const get=k=>car.getObjectByName(k),shaft=get('motor-assembly'),spec=p.kit.bell.spec;
   const mm=car.scale.y*1000;
   const range=o=>{
    o.geometry.computeBoundingBox();
    const box=o.geometry.boundingBox;
    return [(box.min.z+o.position.z)*mm,(box.max.z+o.position.z)*mm];
   };
   const races=shaft.children.filter(m=>m.name==='motor-bearing').map(range);
   const [start,tip]=range(get('motor-spindle'));
   const wind=range(get('stator-windings')),trim=range(get('bell-trim')),hub=range(get('stator-hub'));
   const label=id+' '+unit+' '+wire9;
   assert.equal(races.length,2);
   assert.ok(start<trim[0]&&trim[1]<races[0][0],label);
   assert.ok(wind[1]<races[0][0]&&races[0][1]<races[1][0],label);
   assert.ok(Math.abs(hub[1]-races[1][1])<.001&&hub[1]<tip,label);
   assert.ok(get('lead-boot').parent===shaft&&range(get('lead-boot'))[0]>trim[1],label);
   if(spec.doslot){
    assert.ok(Math.abs(hub[1]-trim[0]-spec.length)<.002,label);
    const spacer=range(get('shaft-spacer'));
    assert.ok(spacer[0]>hub[1]-.001&&spacer[1]<get('motor-spindle').userData.shoulder*mm,label);
    if(id==='f132'){
     const screws=shaft.children.filter(m=>m.name==='stator-screw');
     assert.equal(screws.length,2);
     for(const m of screws){
      m.geometry.computeBoundingBox();
      assert.ok(Math.abs(Math.abs(m.geometry.boundingBox.getCenter(new Vector3()).x)*mm-4.05)<.001,label);
     }
    }
   }
   car.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  }
 }finally{delete globalThis.document}
});

import {practiceJournal,sprintJournal,tourJournal,savedCupJournal,journalRows,journalCSV,lapStats,journalDuration} from './lap-journal.js';
import {practiceTick,afterService} from './practice.js';

test('Practice log follows physical lane numbers, revisits, deslots and mixed laps without exporting partial time',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id),bank=freshLanes(),car=tunedProfile('es24');
  let s=new Session(laneIndex(1,c),car,c,bank[laneIndex(1,c)]);
  assert.deepEqual(lapStats(journalRows(practiceJournal(s,'Гость'),0)),{count:0,best:null,total:0,average:null});
  const cross=(time,mixed=false)=>{
   s.started=true;s.clock=30;s.s=s.track.length-.0001;s.v=2;s.lapStart=s.clock-time;
   s.lapOffs=2;
   practiceTick(s,.2,.55,0,mixed);
   const lap=s.laps.at(-1);
   assert.equal(lap.temperature,s.motorTemp);
   assert.equal(lap.clearance,s.tyres.clearance);
   assert.equal(lap.offs,2);
  };
  cross(6.404);
  const first=s.laps[0],temp=first.temperature;
  for(let n=c.lanes;n>=2;n--){
   s=changePracticeLane(s,laneIndex(n,c),bank);cross(6+n/100);
  }
  s=changePracticeLane(s,laneIndex(1,c),bank);cross(7.5,true);
  s.clock+=3;s.motorTemp=56;
  const book=practiceJournal(s,'=Пилот;"1"');
  assert.equal(book.selected,0);assert.equal(book.entries.length,c.lanes);
  assert.deepEqual(book.entries.map(e=>e.lane),Array.from({length:c.lanes},(_,i)=>i+1));
  assert.deepEqual(journalRows(book,0).map(l=>l.time),[7500,6404]);
  assert.equal(journalRows(book,0,true)[0].temperature,temp);
  assert.equal(s.laps[0],first);assert.equal(s.laps[1].mixed,true);
  const lines=journalCSV(book).split('\r\n');
  assert.equal(lines.length,c.lanes+2);
  assert.ok(lines[1].includes("'=Пилот;"+'""1""')&&lines[1].includes('"6,404"'));
  assert.ok(lines[2].endsWith('"Да"')&&lines[2].includes('"1,096"'));
  assert.ok(!lines.join('').includes('Сход'));
  assert.equal(lines.at(-1).split('";"')[5],String(c.lanes));
 }
});

test('Sprint timing includes every completed lap and ties at the displayed millisecond',()=>{
 const s=new Session(0,tunedProfile('prod24'),circuit('orsk'));
 s.laps=[{time:5.9973,offs:2},{time:5.9971},{time:7.222}];
 const b=sprintJournal(s,'Вираж');
 assert.equal(b.entries[0].lane,laneNumber(0,s.course));
 assert.deepEqual(journalRows(b,0,true).map(l=>l.index),[1,2,3]);
 assert.deepEqual(journalRows(b,0).map(l=>l.index),[3,2,1]);
 assert.deepEqual(lapStats(b.entries[0].rows),{count:3,best:5997,total:19216,average:6405});
 assert.equal(s.laps[0].time,5.9973);
 assert.equal(journalDuration(60001),'1:00,001');
 assert.equal(journalDuration(3600000),'60:00,000');
});

test('Saved cup journal reopens two G-7 attempts and keeps stint distances separate from crossings',()=>{
 const course=circuit('orsk'),model=tunedProfile('g7');
 let cup=createSeries({model:'g7',course:'orsk',lane:2,count:8,russian:true,level:2,duration:60},cleanRun);
 const storage={setItem(k,v){this.value=v},getItem(){return this.value}};
 const roundTrip=()=>{
  assert.equal(saveCup(cup,[freshLanes()],storage),true);
  cup=loadCup(storage).series;
 };
 const next=()=>new TimedHeat(cup,course,model,[freshLanes()],cleanRun);
 assert.equal(savedCupJournal(cup),null);
 for(const times of [[4.13,4.76],[4.02,4.26]]){
  const heat=next();
  heat.player.laps=times.map(time=>({time}));
  heat.complete();roundTrip();
 }
 assert.equal(cup.phase,'final');
 const q=savedCupJournal(cup);
 assert.equal(q.saved.phase,'qual');
 assert.equal(q.course.city,course.city);
 assert.equal(q.model,model.name);
 assert.deepEqual(q.entries.map(e=>e.lane),[2,2]);
 assert.deepEqual(journalRows(q,-1,true).map(l=>l.time),[4020,4130,4260,4760]);
 const a=next();
 a.player.laps=[{time:5.72}];
 a.player.s=.75*a.player.track.length;
 a.player.clock=60;a.player.started=true;a.player.lapStart=55;
 a.complete();roundTrip();
 const b=next();
 assert.equal(b.player.lapTime,5);
 assert.equal(b.player.carried.laps,1);
 assert.ok(Math.abs(countedPart(b.player)-.75)<1e-8);
 b.player.laps=[{time:6.25}];b.player.s=.25*b.player.track.length;
 b.complete();roundTrip();
 const snapshot=JSON.stringify(cup),book=savedCupJournal(cup);
 assert.deepEqual(book.saved.choices.map(o=>o.value),['qual','final']);
 assert.notEqual(book.entries[0].lane,book.entries[1].lane);
 assert.equal(book.saved.score.laps,2);
 assert.ok(Math.abs(book.saved.score.part-.25)<1e-8);
 assert.ok(Math.abs(book.saved.distance[0]-1.75)<1e-8);
 assert.ok(Math.abs(book.saved.distance[1]-.5)<1e-8);
 assert.equal(lapStats(journalRows(book,-1)).count,2);
 assert.equal(journalCSV(book).split('\r\n').length,3);
 assert.equal(journalCSV(savedCupJournal(cup,0,'qual')),journalCSV(q));
 assert.equal(JSON.stringify(cup),snapshot);
});
test('Saved stages follow each pilot through eliminations and compressed final results without mixing groups',()=>{
 const {series,next}=ruFixture();
 for(let i=0;i<16;i++){
  const heat=next();
  for(let id=8;id<16;id++)heat.sessions[id].laps=[{time:4.75+id*.001}];
  heat.complete();
 }
 assert.ok(series.done);
 const storage={setItem(k,v){this.value=v},getItem(){return this.value}};
 // Exercise the same compression path used by long events.
 for(const p of series.pilots)for(const h of p.history)h.times=Array(220).fill(4.56789);
 assert.ok(saveCup(series,[],storage));
 assert.ok(JSON.parse(storage.value).series.pilots.data);
 const {series:cup}=loadCup(storage);
 const out=savedCupJournal(cup,0,'final'),winner=savedCupJournal(cup,8,'final');
 assert.equal(out.saved.phase,'semi');assert.equal(winner.saved.phase,'final');
 assert.equal(out.entries.length,8);
 assert.equal(journalRows(winner,-1).length,8*220);
 assert.notEqual(out.mode,savedCupJournal(cup,8,'semi').mode);
 assert.equal(new Set(out.entries.map(e=>e.lane)).size,8);
 assert.equal(savedCupJournal(cup,99),null);
});

test('G-7 journals show both qualifying attempts once and start a clean final after classification',()=>{
 const c=circuit('orsk'),profile=tunedProfile('g7');
 const series=createSeries({model:'g7',course:'orsk',lane:2,count:8,russian:true,level:2,duration:60},cleanRun);
 const next=()=>new TimedHeat(series,c,profile,[freshLanes()],cleanRun);
 const a=next();
 for(const [i,s] of a.sessions.entries())s.laps=[{time:4.0002},{time:5+i/10}];
 a.complete();assert.equal(series.round,1);
 assert.equal(tourJournal(a,0).entries.length,1);
 const b=next();
 for(const [i,s] of b.sessions.entries())s.laps=[{time:i===1?4.401:4.9}];
 for(const done of [false,true]){
  if(done)b.complete();
  const book=tourJournal(b,1);
  assert.ok(book.qual);assert.equal(book.selected,-1);
  assert.deepEqual(book.entries.map(e=>[e.round,e.lane]),[[1,2],[2,2]]);
  assert.deepEqual(journalRows(book,-1,true).map(e=>e.time),[4000,4401,5100]);
  assert.equal(b.rows()[0].id,1);
  const csv=journalCSV(book).split('\r\n');
  assert.equal(csv.length,4);
  assert.ok(csv[3].endsWith('"0,000";"0,401"'));
 }
 assert.equal(series.phase,'final');
 const f=next();
 f.player.laps=[{time:5}];f.complete();
 const g=next();
 g.player.laps=[{time:6}];
 const show=()=>journalRows(tourJournal(g,0),-1).map(l=>[l.round,l.time]);
 assert.deepEqual(show(),[[2,6000],[1,5000]]);
 g.complete();assert.deepEqual(show(),[[2,6000],[1,5000]]);
});

test('Trial, eliminated and cut-off drivers have only their own timed runs in the selected stage',()=>{
 const {series}=ruFixture('es24'),car=tunedProfile('es24');
 const trial=new TimedHeat(series,circuit(),car,[freshLanes(),freshLanes()],cleanRun,true);
 trial.player.laps=[{time:8.75}];trial.complete();
 assert.deepEqual(journalRows(tourJournal(trial,0),0).map(x=>x.time),[8750]);
 const before=series.pilots[0].history.length;
 const round=new TimedHeat(series,circuit(),car,[freshLanes(),freshLanes()],cleanRun);
 assert.equal(journalRows(tourJournal(round,0),0).length,0);
 assert.equal(series.pilots[0].history.length,before);
 const out=series.pilots[1],saved=out.history.at(-1);
 round.sessions[1]=null;
 assert.equal(tourJournal(round,1).mode,'Квалификация');
 assert.equal(journalRows(tourJournal(round,1),0).length,saved.times.length);
});

import {motorTrial,motorTrials} from './motor-trials.js';

test('Motor comparison changes the selected assembly and retains frame, shell, gears, wheels and controller',()=>{
 let total=0;
 for(const {id} of classes)for(const [frame] of frameList(id))for(const drive of ['dc','bldc']){
  const player=tunedProfile(id,'colour',{frame,drive,ballast:3,position:'rear',compound:'soft',escBrake:60},1);
  if(player.setup.frame!==frame)continue;
  const before=JSON.stringify(player);
  const variants=motorTrials(player),legal=motorTrials(player,true);
  assert.equal(new Set(variants.map(v=>v.code)).size,variants.length);
  assert.equal(new Set(variants.map(v=>v.car.setupKey)).size,variants.length);
  for(const [i,t] of variants.entries()){
   const {car}=t;total++;
   assert.equal(car.tyres,player.tyres);assert.equal(car.shell,player.shell);
   for(const k of ['frame','drive','pinion','spur','module','rim','wing','clearance','compound','treatment','board','esc','escAuto','escBrake','program','flex','position','ballast']){
    assert.equal(car.setup[k],player.setup[k],id+' '+t.code+' '+k);
   }
   assert.notEqual(car.setup[t.field],player.setup[t.field]);
   assert.deepEqual(tunedProfile(id,car.tyres,car.setup,car.shell).setup,car.setup);
   assert.equal(legal.some(o=>o.code===t.code),!car.kit.issues.length);
   assert.equal(motorTrial(player,0,false,t.code),t);
   assert.equal(opponent(player,i,'trials'),car);
  }
  assert.equal(JSON.stringify(player),before);
 }
 assert.ok(total>175);
});

test('Motor comparisons respect Hawk markings, the sealed ZHB, 9T wires, pole counts and measured Kv',()=>{
 const hawk=tunedProfile('prod32'),closed=tunedProfile('f132',null,{frame:'mack'});
 assert.equal(opponent(closed,2,'trials'),closed);
 assert.equal(motorTrials(closed).length,0);
 const markings=motorTrials(hawk,true).filter(t=>t.field==='arm');
 assert.deepEqual(markings.map(t=>t.name),['PS-4016 RUS','PS-4016 НК']);
 assert.equal(markings[0].car.power,markings[1].car.power);
 const prod=tunedProfile('prod24',null,{drive:'bldc',measuredKv:9750});
 const legal=motorTrials(prod,true);
 assert.equal(legal.length,2);
 for(const t of legal){
  assert.equal(t.field,'wire9');assert.equal(t.car.setup.measuredKv,9750);
  assert.equal(t.car.setup.unit,'ru9');assert.equal(t.car.kit.poles,12);
 }
 const club=motorTrials(prod).filter(t=>t.field==='unit');
 assert.ok(club.length&&club.every(t=>t.car.kit.kv!==9750&&t.car.kit.issues.length));
 const zh=tunedProfile('es32',null,{drive:'bldc',unit:'zh6',measuredKv:12500});
 const zh12=motorTrials(zh,true).find(t=>t.code==='unit=zh12');
 assert.equal(zh12.car.kit.kv,16000);
 assert.equal(zh12.car.kit.poles,12);
 assert.match(zh12.name,/≈/);
});

import {rivalParts,partsRival} from './rival-parts.js';

test('Custom parts keep the module, chassis, car and rubber when only one gear is unlocked',()=>{
 for(const {id} of classes){
  const p=tunedProfile(id,'colour',{ballast:2,position:'front'}),backup=structuredClone(p.setup);
  assert.equal(partsRival(p,0,[]).profile,p);
  for(const key of ['pinion','spur']){
   const groups=rivalParts(p,true);
   const count=groups.find(g=>g.code===key).variants.length;
   for(let i=0;i<7;i++){
    const {profile:q,changes}=partsRival(p,i,[key],true);
    assert.deepEqual(q.setup,{...p.setup,[key]:q.setup[key]});
    assert.equal(q.tyres,p.tyres);assert.equal(q.shell,p.shell);
    assert.equal(changes.length,count?1:0);
    if(count)assert.notEqual(q.setup[key],p.setup[key]);
    assert.deepEqual(q.kit.issues,[]);
    if(id==='prod32')assert.ok(q.setup.pinion>=8);
   }
  }
  assert.deepEqual(p.setup,backup);
 }
 const p=tunedProfile('prod32');
 assert.ok(rivalParts(p).find(g=>g.code==='pinion').variants.some(v=>v.patch.pinion===7));
 assert.equal(partsRival(p,0,['rubber'],true).profile.tyres,'colour');
 const grid=new Set(Array.from({length:7},(_,i)=>partsRival(tunedProfile('prod24'),i,['pinion','spur']).profile.setupKey));
 assert.equal(grid.size,7);
});

test('Custom parts respect motor, controller and chassis compatibility and never discard a preceding change',()=>{
 const p=tunedProfile('es24',null,{frame:'dubick'});
 const paired=partsRival(p,0,['motor','esc']);
 assert.equal(paired.profile.setup.unit,'d12');
 assert.equal(paired.changes.length,2);
 assert.equal(paired.profile.setup.frame,p.setup.frame);
 assert.equal(paired.profile.setup.drive,p.setup.drive);
 const sealed=tunedProfile('f132',null,{frame:'mack'});
 for(const key of ['frame','motor','contacts'])assert.equal(partsRival(sealed,1,[key]).profile,sealed);
 const car=tunedProfile('prod24',null,{frame:'c26',drive:'bldc',measuredKv:9750,wire9:31});
 for(let i=0;i<7;i++){
  const q=partsRival(car,i,['frame'],true).profile;
  assert.ok(['c95','c26t'].includes(q.setup.frame));
  assert.deepEqual(q.kit.bell,car.kit.bell);
  assert.deepEqual(q.kit.issues,[]);
 }
});

test('Custom parts in a Russian cup survive saving, qualification and eight lane changes',()=>{
 const car=tunedProfile('es24'),n=8;
 const mode={mode:'parts',parts:['motor','frame','lead','spur','rubber']};
 const opponents=fieldEntries(car,n,1,mode,true);
 for(let i=1;i<n;i++){
  const q=partsRival(car,i-1,mode.parts,true).profile;
  assert.deepEqual(q.setup,opponents[i].setup);assert.equal(q.setup.pinion,car.setup.pinion);
 }
 let series=createSeries({russian:true,course:'orsk',count:n,qual:60,duration:60,model:car.id,lane:1,
  level:1,setup:car.setup,opponents},cleanRun);
 const bank=[freshLanes()],storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 const moves=new Set();
 for(let i=0;i<9;i++){
  const h=new TimedHeat(series,circuit('orsk'),car,bank,cleanRun);
  if(!h.qual)moves.add(h.sessions[1].index);
  for(const [j,s] of h.sessions.entries()){
   assert.deepEqual(s.car.setup,j?opponents[j].setup:car.setup);
   s.laps=[{time:5+j/10}];
  }
  h.complete();assert.ok(saveCup(series,bank,storage));series=loadCup(storage).series;
 }
 assert.equal(moves.size,n);
});

test('Motor comparison keeps the chosen angles, air gaps and segmentation from qualifying to lane rotation and CSV',()=>{
 const car=tunedProfile('es24'),n=8;
 const opponents=fieldEntries(car,n,1,'trials',true);
 let series=createSeries({russian:true,course:'orsk',count:n,qual:60,duration:60,model:car.id,lane:1,
  level:1,setup:car.setup,opponents},cleanRun);
 const bank=[freshLanes()],storage={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 const moves=new Set();
 for(let i=0;i<9;i++){
  const h=new TimedHeat(series,circuit('orsk'),car,bank,cleanRun);
  if(!h.qual)moves.add(h.sessions[1].index);
  for(const [j,s] of h.sessions.entries()){
   assert.deepEqual(s.car.setup,j?opponents[j].setup:car.setup);
   s.laps=[{time:5+j/10}];
  }
  h.complete();assert.ok(saveCup(series,bank,storage));series=loadCup(storage).series;
 }
 assert.equal(moves.size,n);
 const csv=protocol(series);
 for(const text of ['4 сегм.','20°','зазор 0,10 мм','18 вит. AWG 24'])assert.ok(csv.includes(text),text);
});

test('Motor reference laps on the same slot are repeatable and independent of the actual driver level',()=>{
 const player=tunedProfile('es24'),course=circuit('orsk'),slot=laneIndex(2,course);
 const own=trialLap(player,course,slot,2);
 const fast=motorTrial(player,0,false,'timing=26').car;
 const other=trialLap(fast,course,slot,2);
 assert.ok(Number.isFinite(other)&&Number.isFinite(own)&&other!==own);
 const slower=opponent(player,1,'trials',false,course,slot,0);
 assert.equal(own,trialLap(player,course,slot,2));
 assert.equal(motorTrial(player,0,false,'unavailable').car,opponent(player,0,'trials'));
 assert.equal(other,trialLap(fast,course,slot,2));
 assert.equal(slower,opponent(player,1,'trials',false,course,slot,2));
});

import {GroupPractice,lapsDriven,practiceTime} from './group-practice.js';
import {groupPracticeCSV} from './lap-journal.js';

function practiceGroup(course=circuit('orsk'),seconds=0,count=course.lanes){
 const lanes=freshLanes(),car=tunedProfile('es24');
 const cars=Array.from({length:count},(_,i)=>{
  const slot=laneIndex(i+1,course);
  return new Session(slot,car,course,lanes[slot]);
 });
 return new GroupPractice(cars[0],cars.slice(1),seconds,cars.slice(1).map((_,i)=>i%3),lanes,cleanRun);
}

test('Shared practice rotates the actual numbered slots, including reversed custom plans and short grids',()=>{
 for(const n of [4,5,6,7,8])for(const reverse of [true,false]){
  const c=buildCircuit(design({...template(0,n),reverse}));
  for(const count of [2,n]){
   const h=practiceGroup(c,0,count);
   const sets=h.cars.map(s=>s.tyres),levels=h.cars.map(s=>s.level);
   const route=sequence(n);
   assert.ok(!h.rotate(-1)&&!h.rotate(h.player.index));
   for(const [j,lane] of route.entries()){
    assert.equal(h.player,h.cars[0]);assert.equal(laneNumber(h.player.index,c),lane);
    for(const [i,s] of h.cars.entries()){
     assert.equal(laneNumber(s.index,c),route[(route.indexOf(i+1)+j)%n]);
     assert.equal(s.contact.lane,h.surfaces[s.index]);
     assert.equal(s.tyres,sets[i]);assert.equal(s.level,levels[i]);
     assert.equal(s.v,0);assert.equal(s.started,false);
    }
    assert.ok(h.rotate(h.next));
   }
   assert.equal(h.visited.size,n);assert.equal(laneNumber(h.player.index,c),1);
  }
 }
});

test('Shared practice counts only timed driving, freezes at the break and finishes after every slot',()=>{
 const h=practiceGroup(circuit('umelets'),1,3);
 assert.equal(practiceTime(60),'1:00');assert.equal(practiceTime(605),'10:05');
 for(let i=0;i<8;i++){
  assert.equal(h.seconds,1);assert.equal(h.countdown,3);
  for(let n=0;n<3/dt;n++)h.step(1,.55,0);
  assert.ok(h.cars.every(s=>Math.abs(s.clock-i)<1e-8&&s.finish==null));
  assert.equal(h.tick,0);
  for(let n=0;n<1/dt;n++)h.step(.2,.55,0);
  assert.equal(h.seconds,0);assert.equal(h.ended,i===7);
  for(const s of h.cars)assert.ok(Math.abs(s.finish-(i+1))<1e-8);
  const old=h.cars.map(s=>[s.clock,s.motorTemp,s.tyres.seconds,s.s]);
  h.step(1,.55,0);assert.deepEqual(h.cars.map(s=>[s.clock,s.motorTemp,s.tyres.seconds,s.s]),old);
  if(i<7)assert.ok(h.rotate(h.next));
 }
 assert.equal(h.next,null);assert.ok(!h.rotate(0));
});

test('Shared practice preserves service, labels, damage and personal timing through an occupied lane change',()=>{
 const h=practiceGroup(circuit('orsk'),0,4);h.tick=0;
 const [s,r]=h.cars;
 r.testMotor='Опережение · 26°';r.partSummary='Шестерня 37';
 for(const [i,car] of h.cars.entries()){
  car.started=true;car.s=car.track.length-.0001;car.v=2;car.clock=6;car.lapStart=1-i/10;
 }
 h.step(.3,.55,0);
 assert.ok(h.cars.every(car=>car.laps.length===1&&car.laps[0].temperature===car.motorTemp&&car.laps[0].clearance>0));
 const control=s.laps[0];
 s.damage.axle=.2;s.motorTemp=64;
 assert.ok(requestPit(h,s));
 for(let n=0;n<1/dt;n++)h.step(0,.55,0);
 const temp=s.motorTemp,due=s.pitTime-s.clock;
 assert.ok(h.rotate(r.index));
 assert.equal(h.player.index,r.index);assert.equal(h.player.servicing,'repair');assert.equal(h.player.damage.axle,.2);
 assert.equal(h.player.motorTemp,temp);assert.equal(h.cars[1].testMotor,r.testMotor);assert.equal(h.cars[1].partSummary,r.partSummary);
 assert.equal(lapsDriven(h.player),1);assert.equal(h.player.laps.length,0);
 assert.equal(h.player.pitTime-h.player.clock,due);
 for(let n=0;n<5/dt;n++)h.step(0,.55,0);
 assert.equal(h.player.servicing,false);assert.equal(h.player.damage.axle,0);assert.equal(h.player.serviced,3);
 assert.ok(h.rotate(s.index));
 assert.equal(h.player.laps[0],control);assert.equal(h.player.lapTime,0);
 const rows=timingRows({own:h.player,course:h.player.course,name:()=> 'Имя',group:h});
 assert.deepEqual(rows.rows.map(x=>x.lane),[1,2,3,4]);
 assert.ok(rows.rows.find(x=>x.focus).first===1);
 const csv=groupPracticeCSV(h,()=> '=Пилот').split('\r\n');
 assert.equal(csv.length,5);assert.ok(csv[1].includes("'=Пилот")&&csv[1].includes('"5,000"'));
 h.stop();assert.ok(h.ended&&h.cars.every(s=>s.finish!=null));
});

test('Shared practice keeps unlimited laps and fresh contacts, without changing ordinary bot finishes',()=>{
 const h=practiceGroup(circuit('ufa'),0,2);
 h.tick=0;
 const drive=autoDriver(h.player,1,cleanRun);
 for(let i=0;i<40/dt;i++)h.step(drive(i),.55,0);
 assert.equal(h.seconds,40);assert.ok(!h.timed&&!h.ended);
 assert.ok(h.cars.every(s=>s.finish==null&&s.laps.length>=5));
 h.contacts.touching.add(1);
 const rubber=h.cars[1].contact.lane;
 assert.ok(h.rotate(h.cars[1].index));assert.equal(h.contacts.touching.size,0);
 assert.equal(h.player.contact.lane,rubber);
 const standard=new BotHeat(h.player,[h.cars[1]],1,1,cleanRun);
 const go=autoDriver(h.player,1,cleanRun);
 for(let i=0;i<25/dt&&h.player.finish==null;i++)standard.step(go(i),.55,0);
 assert.ok(h.player.finish>0);
 assert.equal(h.player.laps.length,1);
});

import {pilotStats,statReport,statsKey,statCSV} from './pilot-stats.js';
function statsStorage(){
 return {setItem(k,v){this[k]=v},getItem(k){return this[k]}};
}
test('Pilot books keep the measured motor and count every lap once after repeated visits, reloads and a setup change',()=>{
 const storage=statsStorage(),tracker=pilotStats(storage,()=>1000);
 const c=circuit('orsk'),bank=freshLanes(),car=tunedProfile('es24','black',{segments:4,timing:20});
 const first=laneIndex(1,c);
 let s=new Session(first,car,c,bank[first]);
 s.laps.push({time:4.9996},{time:8.03,offs:2},{time:3.1,mixed:true});
 tracker.drive(s,'solo');tracker.drive(s,'solo');
 s=changePracticeLane(s,laneIndex(6,c),bank);
 s.laps.push({time:5.4});tracker.drive(s,'solo');
 s=changePracticeLane(s,first,bank);
 s.car=tunedProfile('es24');s.laps.push({time:6});tracker.drive(s,'solo');
 const group=new Session(first,s.car,c);
 group.laps.push({time:4.8});tracker.drive(group,'group');
 const loaded=pilotStats(storage),book=loaded.book('orsk','es24');
 const report=statReport(book,8,'solo'),red=report.rows[0];
 assert.equal(report.laps,5);assert.equal(report.timed,4);
 assert.equal(red.laps,4);assert.equal(red.best.ms,5000);assert.equal(red.avg,6343);
 assert.equal(red.best.spec,equipmentLine(car));assert.equal(red.best.date,1000);
 assert.equal(report.rows[5].best.ms,5400);assert.equal(statReport(book,8).fastest.best.mode,'group');
 assert.equal(statReport(loaded.book('orsk','es32'),8).laps,0);
 assert.equal(statReport(loaded.book('ufa','es24'),8).laps,0);
 const csv=statCSV(report,'=track','ES-24','solo',false);
 assert.equal(csv.split('\r\n').length,9);assert.ok(csv.includes('"5,000"')&&csv.includes("'=track"));
});
test('Stock network laps and places survive burst delivery, pending opponents and repeated finish callbacks',()=>{
 const stats=pilotStats(statsStorage()),c=circuit('umelets');
 const s=new Session(3,raceProfile('prod32','colour'),c),other=new Session(4,s.car,c);
 const book=stats.book(c.id,s.car.id),heat=[s,other];
 s.laps.push({time:6.25},{time:6.058});s.finish=12.4;
 stats.sprint(s,heat,true);
 assert.equal(statReport(book,8).races,0);
 other.finish=12.3;
 stats.sprint(s,heat,true);stats.sprint(s,heat,true);
 const report=statReport(book,8,'online');
 assert.equal(report.laps,2);assert.equal(report.wins,0);assert.equal(report.podiums,1);
 assert.equal(report.log.length,1);assert.equal(report.log[0].place,2);
 assert.match(report.fastest.best.spec,/Цветная резина/);
 assert.equal(statReport(book,8,'sprint').races,0);
 assert.equal(statReport(book,8,'practice').laps,0);
 assert.ok(statCSV(report,'Уфа','Production-32','online',true).includes('"2";"2";"2"'));
});
test('A complete cup stores only the local driver, no duplicate stints, carried first lap or qualification podium',()=>{
 const storage=statsStorage(),stats=pilotStats(storage),c=circuit(),car=tunedProfile('es24');
 const series=createSeries({count:8,course:c.id,model:car.id,lane:1,qual:60,duration:60,level:1});
 const bank=[freshLanes()],book=stats.book(c.id,car.id);
 for(let round=0;round<=8;round++){
  const h=new TimedHeat(series,c,car,bank,cleanRun);
  for(const [i,s] of h.sessions.entries()){
   s.started=true;s.s=(.8-i*.05)*s.track.length;s.clock=12;s.lapStart=10;
   s.laps.push({time:round>1?2:4+i*.1,offs:0},{time:5+i*.1,offs:0});
  }
  stats.checkpoint(h);assert.equal(statReport(book,8).laps,round*2);
  h.complete();stats.checkpoint(h);stats.checkpoint(h);
  assert.equal(statReport(book,8).races,round===8?1:0);
 }
 const qual=statReport(book,8,'qual'),race=statReport(book,8,'cup');
 assert.equal(qual.laps,2);assert.equal(qual.races,0);assert.equal(qual.fastest.best.ms,4000);
 assert.equal(race.laps,16);assert.equal(race.timed,9);assert.equal(race.fastest.best.ms,4000);
 assert.equal(race.wins,1);assert.equal(race.log[0].laps,16);
 const careerBook=pilotStats(storage);
 const spectator=structuredClone(series);spectator.config.career={};
 spectator.groups[0].shift();spectator.eliminated=[0];
 careerBook.checkpoint({series:spectator,results:[],spectator:true,sessions:[{laps:[{time:1}]}]});
 careerBook.conclude(spectator);careerBook.conclude(spectator);
 const final=statReport(careerBook.book(c.id,car.id),8,'career');
 assert.equal(final.laps,0);assert.equal(final.races,1);assert.equal(final.log[0].place,8);
});
test('Pilot totals outlive the bounded finish list and a storage quota failure cannot interrupt driving',()=>{
 const storage=statsStorage(),c=circuit('anaconda'),car=tunedProfile('f132');
 const key=statsKey(c.id,car.id);storage[key]='invalid';
 const stats=pilotStats(storage);stats.book(c.id,car.id);assert.ok(stats.unsaved);
 for(let i=0;i<34;i++){
  const s=new Session(0,car,c);s.laps.push({time:6.5});s.finish=6.6;
  stats.sprint(s,[s,{finish:null}]);
 }
 assert.ok(!stats.unsaved);
 const r=statReport(pilotStats(storage).book(c.id,car.id),8);
 assert.equal(r.races,34);assert.equal(r.wins,34);assert.equal(r.log.length,30);
 storage.setItem=()=>{throw Error('quota')};
 const s=new Session(0,car,c);s.laps.push({time:6});
 stats.drive(s,'solo');assert.ok(stats.unsaved);assert.equal(statReport(stats.book(c.id,car.id),8).laps,35);
});

test('Four-lane drafts use public lane numbers in both directions and export earlier setup records separately',()=>{
 for(const reverse of [true,false]){
  const storage=layoutStorage(),v=saveTrack({...template(1,4,112),reverse},storage);
  try{
   const c=circuit(v.id),car=tunedProfile('junior32'),s=new Session(laneIndex(1,c),car,c);
   const stats=pilotStats(storage);s.laps.push({time:4.7});stats.drive(s,'solo');
   const r=statReport(pilotStats(storage).book(v.id,car.id),4);
   assert.equal(r.laps,1);assert.equal(r.fastest.number,1);
   const plain=statCSV(r,v.name,car.name,'solo',false),csv=statCSV(r,v.name,car.name,'solo',false,[4654,5100]);
   assert.equal(csv.split('\r\n').length,5);
   assert.ok(csv.includes('стапеля')&&!plain.includes('стапеля'));
   assert.ok(csv.split('\r\n')[1].endsWith('"4,654"'));
   assert.ok(csv.split('\r\n')[2].endsWith('"5,100"'));
   assert.equal(r.rows[1].best,null);
  }finally{removeTrack(v.id,storage)}
 }
});

import {raceDetail} from './race-detail.js';

test('Distant race cars keep their real shells, axle wear and moving wheels on every frame and drive',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const cam=new PerspectiveCamera(35,1,.025,50);
 cam.position.z=6;cam.updateMatrixWorld();
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const fixed=frameDrive(id,frame);
   for(const drive of fixed?[fixed]:['dc','bldc']){
    const p=tunedProfile(id,'colour',{frame,drive});
    const car=buildModel(id,undefined,false,p.tyres,true,p.setup,{number:1,color:'#ee2311'});
    const item=k=>car.getObjectByName(k);
    const visible=()=>{
     const nodes=[];car.traverseVisible(o=>{if(o.isMesh)nodes.push(o)});return nodes;
    };
    const full=visible(),state=raceDetail(car,cam,800,2),far=visible();
    assert.ok(state&&far.length<full.length*.55,id+' '+frame);
    assert.ok(far.includes(item('number-plate'))&&far.includes(item('shadow')));
    for(const node of full)if(node.name.endsWith('lexan'))assert.ok(far.includes(node));
    const wheel=item('race-wheels'),axle=item('rear-wheels');
    assert.equal(wheel.parent,axle);
    car.setWheelTravel(.023);
    assert.notEqual(wheel.parent.rotation.z,0);
    car.updateMatrixWorld(true);
    for(const part of [wheel,item('race-drive')]){
     assert.ok(far.includes(part));
     const box=new Box3().setFromObject(part,true);
     assert.ok([...box.min,...box.max].every(a=>Number.isFinite(a)&&Math.abs(a)<.09),id+' '+frame);
    }
    // A black moulded lip must not flash silver on the first far frame.
    // Sample the front face just inside the foam, on both sides.
    const {kit}=axle.userData,lip=axle.getObjectByName('hubs').material.color;
    const r=(kit.rim.diameter/2-.23)/(car.scale.y*1000);
    wheel.updateWorldMatrix(true,false);
    for(const sign of [-1,1]){
     const from=wheel.localToWorld(new Vector3(0,r,sign*kit.edge/(car.scale.z*1000)));
     const ray=new Raycaster(from,new Vector3(0,0,-sign));
     const hit=ray.intersectObject(wheel)[0];
     assert.ok(hit&&hit.distance<.0002,id+' '+frame);
     const colour=wheel.geometry.attributes.color;
     for(const i of [hit.face.a,hit.face.b,hit.face.c]){
      assert.ok(Math.abs(colour.getX(i)-lip.r)<1e-6,id);
     }
    }
    assert.ok(wheel.geometry.index.count/3<=824);
    const pos=wheel.geometry.attributes.position,fresh=pos.array.slice();
    state.restore();assert.deepEqual(visible(),full);
    car.setWear({leftLoss:.24,rightLoss:0});
    assert.equal(raceDetail(car,cam,800,2),state);
    let change=0;
    for(let i=0;i<pos.count;i++){
     const delta=Math.hypot(fresh[i*3],fresh[i*3+1])-Math.hypot(pos.getX(i),pos.getY(i));
     if(pos.getZ(i)>0)assert.equal(delta,0);
     else change=Math.max(change,delta);
    }
    assert.ok(Math.abs(change*car.scale.y*1000-.24)<.001);
    state.restore();car.setWear(0);
    raceDetail(car,cam,800,2).restore();
    assert.deepEqual(pos.array,fresh);assert.deepEqual(visible(),full);
   }
  }
 }finally{delete globalThis.document}
});

test('Race camera detail tracks zoom and resolution with hysteresis and restores the original inspection state',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const car=buildModel('es24'),cam=new PerspectiveCamera(40,1,.025,50);
  const aim=px=>{
   cam.position.z=170*car.scale.x*cam.projectionMatrix.elements[5]*360/px;
   cam.updateMatrixWorld();
  };
  const pins=car.getObjectByName('sill-pins');pins.visible=false;
  function check(level,h=720,q=2){
   const state=raceDetail(car,cam,h,q);
   assert.equal(state?.level??0,level);
   assert.equal(car.getObjectByName('chassis').visible,level!==2);
   if(level<2)assert.equal(car.getObjectByName('winding').visible,level===0);
   state?.restore();
   assert.equal(car.getObjectByName('winding').visible,true);
  }
  aim(110);check(1);
  aim(92);check(2);
  aim(110);check(2);check(1,1440);check(1);
  check(2,720,0);check(1,720,3);
  aim(249);check(1);aim(270);check(0);aim(249);check(0);
  aim(170);check(1,720,3);
  cam.zoom=2;cam.updateProjectionMatrix();check(0,720,3);
  assert.equal(pins.visible,false);
  assert.equal(car.getObjectByName('chassis').visible,true);
  car.visible=false;aim(30);assert.equal(raceDetail(car,cam,720,2),undefined);
 }finally{delete globalThis.document}
});

test('The compact deck matches every original groove and its distance UV, including bridges and the timing seam',()=>{
 for(const {id} of venues){
  const c=circuit(id),steps=deckStations(c.road),n=steps.length;
  assert.equal(c.road.length,count);assert.equal(steps[0],0);assert.equal(steps.at(-1),count);
  assert.ok(n<count*.72,id);
  const deck=groovedDeck(c.road,new MeshBasicMaterial(),c);
  const [top,inside]=deck.children.map(o=>o.geometry);
  assert.equal(top.index.count,6*(n-1)*(c.lanes+1));
  assert.equal(inside.index.count,18*(n-1)*c.lanes);
  assert.ok(inside.index.array instanceof Uint16Array);
  const {position,uv}=top.attributes,{position:wall}=inside.attributes;
  for(let j=0;j<c.lanes;j++){
   const center=(j-c.mid)*c.pitch;
   for(let s=0;s<n;s++){
    const base=4*(n*j+s);
    for(let side=0;side<2;side++){
     const lip=base+3*side,at=2*(n*(j+side)+s)+1-side;
     const foot=base+1+side;
     assert.equal(position.getX(at),wall.getX(lip));
     assert.equal(position.getY(at),wall.getY(lip));
     assert.equal(position.getZ(at),wall.getZ(lip));
     assert.equal(wall.getX(foot),wall.getX(lip));
     assert.equal(wall.getZ(foot),wall.getZ(lip));
     assert.ok(Math.abs(wall.getY(lip)-wall.getY(foot)-slotDepth)<4e-8);
     assert.equal(uv.getY(at),Math.fround(steps[s]/count*72));
     const off=center+(side-.5)*slotWidth;
     assert.equal(uv.getX(at),Math.fround(.5+off/(2*c.halfDeck)));
     if(s===n-1)continue;
     const span=steps[s+1]-steps[s];
     assert.ok(span>0&&span<=32);
     for(let i=0;i<span;i++){
      const expected=edge(steps[s]+i,off,0,c.road);
      for(let k=0;k<3;k++){
       const a=wall.array[lip*3+k],b=wall.array[(lip+4)*3+k];
       assert.ok(Math.abs(a+(b-a)*i/span-expected[k])<1e-6,id);
      }
     }
    }
   }
  }
 }
});

test('Mid-range cars retain actual wheels, axle, guide, gears and motor case for every frame and drivetrain',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const cam=new PerspectiveCamera(29,16/9,.025,50);
 try{
  for(const {id} of classes)for(const [frame] of frameList(id)){
   const fixed=frameDrive(id,frame);
   for(const drive of fixed?[fixed]:['dc','bldc']){
    const p=tunedProfile(id,'black',{frame,drive});
    const car=buildModel(id,undefined,false,p.tyres,true,p.setup);
    const visible=()=>{
     const nodes=[];car.traverseVisible(o=>{if(o.isMesh)nodes.push(o)});return nodes;
    };
    const full=visible();
    cam.position.z=170*car.scale.x*cam.projectionMatrix.elements[5]*675/165;
    cam.updateMatrixWorld();
    const state=raceDetail(car,cam,1350,3),mid=visible();
    assert.equal(state.level,1);
    assert.ok(mid.length<full.length,id+' '+frame);
    for(const part of ['teeth','pinion','tyres','rims','hardware','guide-blade','motor-spindle',drive==='bldc'?'rotor-bell':'poles']){
     assert.ok(mid.some(o=>o.name===part),id+' '+frame+' '+part);
    }
    assert.ok(!mid.some(o=>['winding','stator-windings'].includes(o.name)));
    state.restore();assert.deepEqual(visible(),full);
   }
  }
 }finally{delete globalThis.document}
});

import {benchPass,benchPixels,coversView} from './bench-view.js';
import {benchDetail} from './race-detail.js';
import {restFrame,setupBlock} from './setup-block.js';
test('Opaque tabletop culling requires all four rays inside a single top on every circuit',()=>{
 for(const v of venues){
  const c=circuit(v.id),row=new Group();
  row.position.copy(rowPosition(c,8));row.rotation.y=roomYaw(c);
  row.scale.setScalar(.001);row.updateMatrixWorld(true);
  for(const x of [-3430,3430]){
   const point=(dx,y,z)=>new Vector3(x+dx,y,z).applyMatrix4(row.matrixWorld);
   for(const lens of [new PerspectiveCamera(36,16/9,.002,60),new OrthographicCamera(-.04,.04,.025,-.025,.002,.25)]){
    lens.position.copy(point(0,100,121));lens.lookAt(point(0,15,125));lens.updateMatrixWorld();
    assert.ok(coversView(lens,row,x),v.id);
    assert.ok(!coversView(lens,row,-x),'opposite desk');
    lens.position.copy(point(0,100,325));lens.lookAt(point(0,15,330));lens.updateMatrixWorld();
    assert.ok(!coversView(lens,row,x),'looking over the edge');
    lens.position.copy(point(0,50,194));lens.lookAt(point(0,60,106));lens.updateMatrixWorld();
    assert.ok(!coversView(lens,row,x),'across the room');
   }
  }
 }
});

test('Setup block has a through slot and a reversible solder face, including clearance for every frame and drivetrain',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const kind of [0,1,2]){
   const plate=setupBlock(kind,()=>null);
   const top=(x,z)=>new Raycaster(new Vector3(x,27,121+z),new Vector3(0,-1,0)).intersectObject(plate)[0]?.point.y;
   for(const flip of [false,true]){
    plate.rotation.x=flip?Math.PI:0;plate.updateMatrixWorld(true);
    for(const x of [40,50,65,75,95])assert.equal(top(x,0),undefined);
    assert.ok(Math.abs(top(0,0)-18)<1e-5);
    for(const s of [-1,1]){
     assert.ok(Math.abs(top(-51,32*s)-(flip?14:18))<1e-5);
     assert.ok(Math.abs(top(57,6*s)-(flip?14:18))<1e-5);
    }
   }
  }
  const plate=setupBlock(0,()=>null);plate.updateMatrixWorld(true);
  for(const id of slots)for(const [frame] of frameList(id)){
   const fixed=frameDrive(id,frame);
   for(const drive of fixed?[fixed]:['dc','bldc']){
    const p=tunedProfile(id,'black',{frame,drive});
    const model=buildModel(id,undefined,false,p.tyres,true,p.setup);
    model.scale.multiplyScalar(1000);model.position.set(0,18.1,121);
    model.showChassis(true);model.updateMatrixWorld(true);
    const blade=new Box3().setFromObject(model.getObjectByName('guide-blade'),true);
    assert.ok(blade.min.y<18&&blade.min.y>4);
    for(const x of [blade.min.x,blade.max.x])for(const z of [blade.min.z,blade.max.z]){
     const ray=new Raycaster(new Vector3(x,30,z),new Vector3(0,-1,0));
     assert.equal(ray.intersectObject(plate).length,0,id+' '+p.setup.frame);
    }
    const stamp=restFrame(model);
    assert.ok(Math.abs(stamp.userData.floor)<4,id+' '+p.setup.frame);
    withBareFrame(model,()=>{
     assert.ok(!model.getObjectByName('guide-pickup').visible);
     assert.ok(model.getObjectByName('hardware').visible);
    },'solder');
    assert.ok(model.getObjectByName('guide-pickup').visible);
   }
  }
 }finally{delete globalThis.document}
});

test('Bench detail restores drawer mechanisms, preserves exposed windings and correctly scales parked tyres',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const c=new PerspectiveCamera(36,16/9,.002,60);c.position.z=3;c.updateMatrixWorld();
  const tray=new Group();
  for(const id of slots){
   const model=buildModel(id,undefined,false,null,true,tunedProfile(id).setup);
   model.scale.multiplyScalar(1000);model.updateMatrixWorld(true);
   const actual=new Box3().setFromObject(model.getObjectByName('tyres'),true);
   const state=benchDetail(model,2);
   model.updateMatrixWorld(true);
   const pair=new Box3().setFromObject(model.getObjectByName('race-wheels'),true);
   assert.ok(pair.min.distanceTo(actual.min)<.12&&pair.max.distanceTo(actual.max)<.12,id);
   state.restore();
   model.showChassis(true);model.userData.well=id;tray.add(model);
   assert.ok(benchPixels(model,c,810)<110);
  }
  const focus={main:buildModel('es24'),spare:new Group()};
  focus.main.scale.multiplyScalar(1000);
  const seats=new Map([[0,focus]]),visible=()=>{
   const ids=[];tray.traverseVisible(o=>{if(o.isMesh)ids.push(o.id)});return ids;
  };
  const full=visible();
  assert.throws(()=>benchPass(seats,tray,c,810,focus,()=>{
   for(const model of tray.children){
    assert.ok(model.getObjectByName('chassis').visible);
    assert.ok(!model.getObjectByName('race-wheels').visible);
    const winding=model.getObjectByName('winding')??model.getObjectByName('stator-windings');
    if(winding)assert.ok(winding.visible);
   }
   assert.ok(visible().length<full.length);
   throw Error('reset');
  }),/reset/);
  assert.deepEqual(visible(),full);
  benchPass(seats,null,c,810,focus,()=>{
   assert.ok(focus.main.getObjectByName('chassis').visible);
   assert.ok(focus.main.getObjectByName('winding').visible);
  });
 }finally{delete globalThis.document}
});

import {refitPlan,refitPractice,changePair,spareFit} from './refit.js';

function usedCar(id='es24',setup={}){
 const s=new Session(3,tunedProfile(id,'black',setup),circuit('orsk'));
 s.offs=s.lapOffs=1;s.lapStart=74;s.clock=78;s.started=true;s.s=8.2;
 s.laps.push({time:7.13,offs:0});
 s.otherLanes=new Map([[4,[{time:8.24,offs:1}]]]);s.otherLaps=1;
 Object.assign(s.mechanics,{support:.16,dry:.52,gear:.44,bearing:.36,carbon:.24,collector:.21,axleTurns:1222,motorTurns:6110});
 s.damage={axle:.19,brush:.06,body:.41,shift:-.3,foldL:.45};
 s.tyres.advance(420,420,.47);s.motorTemp=56;
 s.v=s.wheelSpeed=2;s.drift=.06;s.command=.42;
 return s;
}
function proposed(s,patch){
 return tunedProfile(s.car.id,s.car.tyres,{...s.car.setup,...patch},s.car.shell);
}
test('A solo bench change keeps position, timing, damage, service and both lane logs across all classes',()=>{
 for(const entry of classes){
  const s=usedCar(entry.id),spec=proposed(s,{ballast:3,position:'front'}),r=refitPractice(s,spec);
  assert.notEqual(s.guideShare,r.guideShare);
  assert.equal(r.guideShare,spec.guideShare);
  assert.equal(r.contact.car,spec);assert.equal(r.contact.lane,s.contact.lane);
  assert.equal(r.contact.halfGauge,spec.wheels.offset/1000);
  assert.equal(r.laps,s.laps);assert.equal(r.otherLanes,s.otherLanes);
  assert.equal(r.otherLaps,1);
  assert.equal(r.v,0);assert.equal(r.wheelSpeed,0);assert.equal(r.drift,0);assert.equal(r.command,0);
  for(const key of ['index','damage','motorTemp','mechanics','tyres','clock','lapTime','lapOffs','s'])assert.deepEqual(r[key],s[key],entry.id+' / '+key);
  r.s=r.track.length-.0001;r.v=2;
  practiceTick(r,.12,.55,0,true);
  assert.equal(r.laps[1].mixed,true);
  assert.equal(r.laps[1].offs,1);assert.ok(r.laps[1].time>4);
  assert.ok(refitPractice(s,frameOptions(s.car)[1])===null);
 }
 assert.ok(refitPractice(usedCar(),tunedProfile('prod24'))===null);
});

test('A pair swap on worn wheels can foul the track without straightening the axle or cooling the motor',()=>{
 const s=usedCar('prod32');
 s.tyres.advance(2820,2820,.15);
 const pair=proposed(s,{spur:36});
 const t=refitPlan(s,pair).tyres;
 assert.ok(t.gearGap<0&&s.tyres.gearGap>0);
 const r=refitPractice(s,pair);
 assert.equal(t.gearGap,r.tyres.gearGap);
 assert.ok(r.tyres.rub>0);
 for(const key of ['seconds','leftLoss','rightLoss','clearance'])assert.equal(r.tyres[key],s.tyres[key]);
 assert.deepEqual(r.mechanics,{...s.mechanics,gear:0});
 assert.deepEqual(r.damage,s.damage);
 assert.equal(r.motorTemp,56);
 assert.equal(s.mechanics.gear,.44);
});

test('Retreating and truing sponges preserve mileage and never add rubber to the current pair',()=>{
 const s=usedCar('es24',{treatment:'sticky'});
 const cut=refitPractice(s,proposed(s,{clearance:.55}));
 assert.equal(cut.tyres.clearance,.55);assert.equal(cut.tyres.seconds,420);
 assert.equal(cut.tyres.surfaceAge,420);
 assert.equal(cut.tyres.split,0);assert.equal(cut.tyres.leftLoss,0);
 assert.ok(cut.tyres.diameter<s.tyres.diameter);
 const dry=refitPractice(s,proposed(s,{treatment:'dry'}));
 assert.equal(dry.tyres.diameter,s.tyres.diameter);
 assert.equal(dry.tyres.surfaceAge,0);assert.equal(dry.tyres.split,s.tyres.split);
 assert.ok(dry.tyres.grip<s.tyres.grip);
 const again=refitPractice(dry,proposed(dry,{pinion:8}));
 assert.deepEqual(again.tyres,dry.tyres);
 for(const patch of [{clearance:.75},{clearance:1},{compound:'soft'},{rim:'b52'}]){
  const spec=proposed(s,patch);
  assert.ok(refitPlan(s,spec).replace);
  const r=refitPractice(s,spec);
  assert.equal(r.tyres.seconds,0);assert.equal(r.tyres.loss,0);
  assert.deepEqual(r.mechanics,s.mechanics);
 }
});

test('Adjustments do not replace motor parts. A different motor leaves the transmission and pickup untouched',()=>{
 const s=usedCar();
 for(const patch of [{timing:26},{segments:8},{coverShim:50},{preload:90}]){
  const t=refitPractice(s,proposed(s,patch));
  assert.deepEqual(t.mechanics,s.mechanics);assert.equal(t.motorTemp,56);
 }
 const brushes=refitPractice(s,proposed(s,{carbon:'slot'}));
 assert.deepEqual(brushes.mechanics,{...s.mechanics,carbon:0});
 assert.equal(brushes.damage.brush,.06);
 const rotor=refitPractice(s,proposed(s,{rotor:'s300'}));
 assert.deepEqual(rotor.mechanics,{...s.mechanics,collector:0,motorTurns:0});
 const bearings=refitPractice(s,proposed(s,{driveSeat:'m763'}));
 assert.deepEqual(bearings.mechanics,{...s.mechanics,bearing:0});
 const wing=usedCar('g7');
 const swap=refitPractice(wing,proposed(wing,{drive:'bldc'}));
 assert.equal(swap.motorTemp,22);
 assert.deepEqual(swap.mechanics,{...wing.mechanics,bearing:0,collector:0,carbon:0,motorTurns:0});
 assert.equal(swap.damage.brush,.06);
 assert.equal(swap.tyres.seconds,420);
});


test('The high-speed brush tone follows shaft RPM, stays quiet at low speed and does not change BLDC',()=>{
 const pose={p:[0,0,0],yaw:0};
 for(const {id} of classes)for(const drive of ['dc','bldc']){
  const p=tunedProfile(id,null,{drive});
  const sample=(v,gas=1)=>soundState(id,v,gas,0,pose,3,2,0,v,p.setup);
  const a=sample(11),low=sample(2);
  assert.deepEqual(spectrum(low,48000,0),spectrum(low,48000,100));
  const before=spectrum(a,48000,0),after=spectrum(a,48000,100);
  if(p.kit.brushless){assert.deepEqual(before,after);continue}
  assert.equal(a.events,3);assert.ok(a.shaftHz>700);
  assert.equal(after.mesh,before.mesh);assert.equal(after.ring,before.ring);
  assert.ok(after.harmonic>before.harmonic&&after.pulse>before.pulse);
  assert.ok(spectrum(a).harmonic>before.harmonic&&spectrum(a).harmonic<after.harmonic);
  assert.ok(spectrum(sample(11,0)).harmonic<.15*after.harmonic);
  for(const rate of [22050,44100,48000]){
   const high=spectrum({...a,base:4100},rate);
   assert.equal(high.harmonic+high.pulse,0);
  }
  const worn=soundState(id,11,1,0,pose,3,2,0,11*1.07,p.setup);
  assert.ok(Math.abs(worn.shaftHz-1.07*a.shaftHz)<1e-8);
 }
});

import {startSignals} from './motor.js';

function signalProbe(){
 const notes=[],master={};
 const c={
  createGain(){
   return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}},
    connect(node){assert.equal(node,master)}};
  },
  createOscillator(){
   return {frequency:{},connect:amp=>amp,start(t){this.begin=t},stop(t){
    notes.push([this.begin,this.frequency.value,Math.round((t-this.begin)*1000)]);
   }};
  }
 };
 return {notes,play:startSignals(c,master)};
}

test('Start signals follow local heat ticks once per second through pauses, practice rotation and qualifying',()=>{
 const course=circuit('orsk'),group=practiceGroup(course,10,2);
 const series=createSeries({count:8,lane:1,qual:15,duration:8,level:1});
 const qual=new TimedHeat(series,course,classes[0],[freshLanes()],cleanRun);
 const bots=new BotHeat(new Session(),[],5,1);
 const {notes,play}=signalProbe();
 for(const heat of [bots,qual,group,group]){
  if(heat===group&&heat.countdown===0)assert.ok(group.rotate(group.next));
  const begin=notes.length;
  for(let i=0;i<800;i++){
   play(heat,true,.8,i*dt);
   if(i===264){
    play(heat,false,.8,i*dt);
    play(heat,true,.8,i*dt);
   }
   heat.step(0,.55,0);
  }
  assert.deepEqual(notes.slice(begin),[[0,660,120],[1,660,120],[2,660,120],[3,1320,360]]);
 }
});

test('Start signals wait for network green, skip missed or muted ticks and never play in solo practice',()=>{
 const {notes,play}=signalProbe();
 const line=new RaceStart(true,1,[1,2]);
 let now=500;
 const heat={get countdown(){return line.secondsLeft(now)}};
 play(null,true,1,0);
 play(heat,true,1,0);
 line.loaded(now);
 assert.equal(heat.countdown,null);
 line.receive(2,{t:'ready'},now);
 assert.equal(heat.countdown,3);
 play(heat,true,1,0);
 now+=1100;play(heat,true,0,1.1);play(heat,true,1,1.1);
 now+=900;play(heat,true,1,2);
 now+=1000;play(heat,true,1,3);play(heat,true,1,3.01);
 play(null,true,1,4);play(heat,true,1,4.1);
 const skipped={countdown:3};play(skipped,true,1,5);
 skipped.countdown=0;play(skipped,true,1,8);
 play({countdown:2},false,1,9);
 assert.deepEqual(notes,[[0,660,120],[2,660,120],[3,1320,360],[5,660,120],[8,1320,360]]);
});

test('ZHB 12M keeps the ES-32 kit paired with its actual wind, fixed shaft and catalogue timing',()=>{
 const keys=new Set(),base=tunedProfile('es32');
 assert.deepEqual(catalogue('es32').rotor[1],['h240','h300','z25','z19','z26']);
 for(const [rotor,turns,gauge,angle] of [['z25',25,25,25],['z19',19,24,28],['z26',26,26,25]]){
  const options=catalogue('es32',{rotor});
  const p=tunedProfile('es32',null,{rotor,shaft:2,segments:24,motor:'rpm'});
  const {armature,field,brushes,coil}=p.kit;
  assert.equal(armature.diameter,.485*25.4);
  assert.equal(field.length,.300*25.4);
  assert.equal(field.height,.450*25.4);
  assert.equal(field.code,'ZHB 12M');
  assert.equal(field.shares.length,6);
  assert.equal(p.setup.segments,12);
  assert.equal(p.setup.shaft,1.5);
  assert.equal(p.setup.timing,angle);
  assert.equal(p.setup.motor,'stock');
  assert.equal(coil.turns,turns);
  assert.equal(coil.gauge,gauge);
  assert.equal(!!coil.estimatedGauge,rotor!=='z26');
  assert.equal(coil.turnRatio,turns/22);
  assert.equal(brushes.grade,'Big Foot (+) / ProSlot (−)');
  assert.ok(brushes.wire&&brushes.groove);
  assert.deepEqual(p.kit.issues,[]);
  assert.equal(p.grip,base.grip);
  assert.equal(options.timing[1].length,rotor==='z26'?1:14);
  for(const timing of options.timing[1])for(const airGap of options.airGap[1]){
   const car=tunedProfile('es32',null,{rotor,timing,airGap});
   const packet=packCar(car,'mint');
   const opts={model:'es32',format:'ru',limit:'dc'};
   assert.deepEqual(readCar(opts,packet).profile,car);
   assert.ok(!keys.has(car.setupKey));keys.add(car.setupKey);
   assert.ok(roomDetails(car).includes(armature.name));
   const fieldIndex=Object.keys(catalogue('es32',car.setup)).indexOf('segments');
   packet[3+fieldIndex]=1;
   assert.throws(()=>readCar(opts,packet));
  }
  assert.equal(tunedProfile('es32',null,{rotor,drive:'bldc'}).kit.field,null);
 }
 assert.equal(keys.size,145);
});

test('ZHB winding changes speed, braking and heating while the base ES-32 motor stays separate',()=>{
 const course=circuit('orsk');
 const result=['z19','z25','z26'].map(rotor=>{
  const p=tunedProfile('es32',null,{rotor});
  const cold=bench(p,course),hot=bench(p,course,true);
  assert.ok(hot.temperature>cold.temperature&&hot.sprint>cold.sprint);
  return cold;
 });
 assert.ok(result[0].peak>result[1].peak&&result[1].peak>result[2].peak);
 assert.ok(result[0].braking>result[1].braking);
 const a=tunedProfile('es32',null,{rotor:'z25',timing:15});
 const b=tunedProfile('es32',null,{rotor:'z25',timing:28});
 assert.ok(a.power>b.power&&a.kit.noLoad<b.kit.noLoad);
});

test('ZHB side inspection splits the VALIKO pole shoes only, with six field pieces and two brush grades',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const rotor of ['z25','z19','z26']){
   const p=tunedProfile('es32',null,{rotor});
   const car=buildModel('es32','mint',false,'black',false,p.setup);
   car.scale.multiplyScalar(1000);
   const main=car.getObjectByName('motor-assembly'),mm=car.scale.y;
   const brushes=main.children.filter(m=>m.name==='brush-carbon');
   assert.deepEqual(brushes.map(m=>m.userData.grade).sort(),['Big Foot (+)','ProSlot (−)']);
   const straps=main.children.filter(m=>m.name==='field-strap');
   assert.ok(straps.length===2&&straps.every(m=>Math.abs(2*m.userData.inside-.577*25.4)<1e-8));
   const v=main.getObjectByName('poles').geometry.attributes.position;
   let end=Infinity;
   for(let i=0;i<v.count;i++)if(Math.hypot(v.getX(i),v.getY(i))*mm>6)
    end=Math.min(end,Math.abs(v.getZ(i))*mm);
   assert.ok(Math.abs(end-(rotor==='z26'?3.81:.36))<.04);
   for(const view of ['rotorSide','rotorField','rotorSplit']){
    const d=motorDisplay(car,p,false,view);
    assert.equal(d.group.getObjectByName('winding').userData.turns,p.kit.coil.turns);
    const stacks=d.group.children.filter(m=>m.name==='field-segments');
    assert.equal(stacks.length,view==='rotorSide'?0:2);
    for(const piece of stacks){
     assert.equal(piece.userData.count,6);
     assert.equal(piece.userData.seams.length,5);
     assert.equal(!!piece.getObjectByName('pole-seams'),view==='rotorSplit');
    }
    d.dispose();
   }
   assert.equal(main.getObjectByName('pole-seams'),undefined);
  }
 }finally{delete globalThis.document}
});

test('ZHB motor fitting preserves the axle and lap, then an armature swap keeps the housing and brushes',()=>{
 const car=rotor=>tunedProfile('es32',null,{rotor});
 const s=new Session(3,car('h240'),circuit('orsk'));
 s.motorTemp=64;s.damage.axle=.2;s.mechanics.gear=.41;s.mechanics.bearing=.32;
 s.s=7;s.started=true;s.clock=2;
 const fitted=refitPractice(s,car('z25'));
 assert.equal(fitted.mechanics.bearing,0);
 assert.equal(fitted.mechanics.gear,.41);
 assert.equal(fitted.damage.axle,.2);
 assert.equal(fitted.s,7);assert.equal(fitted.clock,2);
 fitted.mechanics.carbon=.21;fitted.mechanics.collector=.33;fitted.mechanics.bearing=.25;
 const swap=refitPractice(fitted,car('z19'));
 assert.equal(swap.mechanics.carbon,.21);
 assert.equal(swap.mechanics.collector,0);
 assert.equal(swap.mechanics.bearing,.25);
});

import {Color as LightColor} from 'three';
import {bindLaneLight,laneLighting,castSun} from './car-light.js';
import {displayCar,releaseDisplay} from './pit-scene.js';
import {sunDirection} from './hall-plan.js';

test('Light maps cover the apron, all 40 lanes and the actual windows of each hall',async()=>{
 for(const id of ['orsk','ufa','anaconda','umelets','kuznetsk']){
  const prefix=id==='ufa'?'':id+'-';
  for(const [name,w,h] of [['road',96,1200],['floor',720,704],['back',576,136],['left',584,142],['right',584,142]]){
   const data=await readFile(new URL('./maps/'+prefix+name+'.png',import.meta.url));
   assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20),data[25]],[w,h,name==='road'?6:2]);
  }
  assert.equal(!!sunDirection(id),hallWindows(id).length>0);
  const c=circuit(id),pixels=new Uint8Array(96*9*4);
  for(let i=0;i<8;i++){
   const x=Math.floor(96*(.5+(i-c.mid)*c.pitch/(2*c.halfDeck)));
   for(let j=0;j<9;j++)for(let dx=-2;dx<=2;dx++)pixels.set([20+10*i,60,55,128],4*(j*96+x+dx));
  }
  const sample=laneLighting(c,96,9,pixels);
  for(let i=0;i<8;i++){
   const color=new LightColor();
   const amount=sample(i,lane(i,c).roadUV(0),color);
   assert.ok(Math.abs(color.r-(.21+.0118*(20+10*i)))<1e-5);
   assert.equal(amount,id==='umelets'?0:1);
  }
 }
});

test('Spare and display cars keep the same contact shadow as the working car, even with simplified paint',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const inspect=car=>{
  try{
   const mesh=car.getObjectByName('shadow'),m=mesh.material;
   const shader={uniforms:{},fragmentShader:'#include <map_fragment>'};
   m.onBeforeCompile(shader);
   assert.equal(shader.uniforms.castOffset,m.castOffset);
   assert.deepEqual(m.castOffset.value.toArray(),[0,0,0]);
   assert.equal(mesh.castShadow,false);
   assert.equal(m.depthWrite,false);
   const {width,height}=mesh.geometry.parameters;
   return [shader.fragmentShader,width*mesh.scale.x*car.scale.x,height*mesh.scale.y*car.scale.z];
  }finally{releaseDisplay(car)}
 };
 try{
  for(const id of slots){
   const profile=tunedProfile(id);
   const main=inspect(displayCar(profile,'pearl',false,undefined,true));
   assert.deepEqual(inspect(displayCar({id},'pearl',true)),main,id+' spare');
   assert.deepEqual(inspect(displayCar(profile,'pearl')),main,id+' display');
  }
 }finally{delete globalThis.document}
});

test('Each car carries its own light over the lap seam and its shadow turns in world space',()=>{
 const course=circuit('orsk'),height=26,width=96;
 const pixels=new Uint8Array(width*height*4);
 for(let row=0;row<height;row++)for(let x=0;x<width;x++)
  pixels.set(row>=13?[30,31,34,255]:[105,100,92,128],4*(row*width+x));
 const sample=laneLighting(course,width,height,pixels);
 function body(){
  const car=new Group(),coat=lacquer({color:0xffffff}),axle=metal(0x444444);
  const shadow=new Mesh(new BoxGeometry(),new MeshBasicMaterial());
  shadow.name='shadow';castSun(shadow.material);
  car.add(new Mesh(new BoxGeometry(),coat),new Mesh(new BoxGeometry(),axle),shadow);
  bindLaneLight(car);
  assert.equal(coat.laneLight,axle.laneLight);
  return {car,light:coat.laneLight.value,cast:shadow.material.castOffset.value};
 }
 const a=body(),b=body();
 a.car.setLaneLight(sample,3,.25);b.car.setLaneLight(sample,3,.75);
 assert.ok(a.light.r>1&&a.light.b<a.light.r&&b.light.r<.6&&b.light.b>b.light.r);
 assert.ok(a.cast.z>.95&&b.cast.length()===0);
 const old=a.cast.clone(),base=a.light.clone();
 a.car.rotateY(Math.PI);a.car.setLaneLight(sample,3,.25);
 assert.ok(Math.abs(a.cast.x+old.x)<1e-6&&Math.abs(a.cast.y+old.y)<1e-6);
 a.car.setLaneLight(sample,3,.25,true);
 assert.equal(a.cast.length(),0);
 assert.ok(a.light.equals(base));
 b.car.setLaneLight(sample,3,1-1e-9);const last=b.light.clone();
 b.car.setLaneLight(sample,3,1e-9);
 assert.ok(Math.abs(b.light.g-last.g)<1e-6);
 b.car.setLaneLight(null);
 assert.ok(b.light.equals(new LightColor(1,1,1))&&a.light.equals(base));
});

test('Only Ultra with HDR uses a current-frame diffusion pyramid and releases it on preset change',()=>{
 let hdr=true,target,released=0;
 const renderer={capabilities:{maxSamples:4},extensions:{has:()=>hdr},getDrawingBufferSize:s=>s.set(1920,1080),
  setRenderTarget:t=>{if(t)target=t},render:()=>{}};
 const optics=makeOptics(renderer),draw=q=>optics.draw({},{near:.02,far:50},q,0);
 draw(3);assert.ok(target.texture.generateMipmaps);
 const first=target;first.addEventListener('dispose',()=>released++);
 draw(3);assert.equal(target,first);
 draw(2);assert.equal(released,1);assert.equal(target.texture.generateMipmaps,false);
 hdr=false;draw(3);assert.equal(target.texture.generateMipmaps,false);
 optics.dispose();
});

test('Salon-12 accepts only C-can X-12 assemblies, including in the drawer, same-motor grid and SC54',()=>{
 const id='es32',frame='salon',opts={model:id,limit:'dc',format:'ru'};
 const base=tunedProfile(id,null,{frame,rotor:'z25',airGap:.15,segments:12,shaft:1.5,can:'ps16',timing:24});
 assert.equal(base.setup.can,'o');
 assert.equal(base.setup.timing,42);
 assert.equal(base.kit.axial.bore,2);
 assert.equal(base.kit.brushes.spring,'c254');
 for(const key of ['rotor','shaft','airGap','segments','motor','unit'])assert.ok(!(key in base.setup),key);
 assert.equal(base.kit.armature,null);
 assert.equal(base.kit.field,null);
 assert.deepEqual(catalogue(id,base.setup).can[1],['o','u','ul']);
 assert.equal(frameDrive(id,frame),'dc');
 assert.notEqual(tunedProfile(id,null,{frame,drive:'bldc'}).setup.frame,frame);
 const entries=frameOptions(tunedProfile(id,null,{rotor:'z19',shunts:'braid'}));
 assert.equal(entries.at(-1).setup.frame,frame);
 assert.equal(entries.at(-1).setup.arm12,'box');
 const keys=new Set();
 for(const can of ['o','u','ul'])for(const arm12 of ['box','hand','ps']){
  const ref=catalogue('prod24',{can,arm12}).timing[1];
  assert.deepEqual(catalogue(id,{frame,can,arm12}).timing[1],ref);
  for(const timing of ref){
   const profile=tunedProfile(id,null,{frame,can,arm12,timing});
   const other=tunedProfile('prod24',null,{can,arm12,timing});
   assert.deepEqual(inspection(opts,profile),[]);
   assert.equal(profile.kit.can.timing,timing);
   assert.ok(Math.abs(profile.kit.noLoad-other.kit.noLoad)<1e-8);
   assert.ok(Math.abs(driveMoments(profile).rotor-driveMoments(other).rotor)<1e-8);
   const packet=packCar(profile,'mint');
   keys.add(profile.setupKey);
   assert.deepEqual(readCar(opts,packet).profile,profile);
   assert.throws(()=>readCar(opts,[...packet.slice(0,3),0,...packet.slice(4)]));
  }
 }
 assert.equal(keys.size,33);
 for(let i=0;i<8;i++){
  const p=opponent(base,i,'motor',true);
  assert.deepEqual(p.kit.can,base.kit.can);
  assert.equal(p.setup.frame,frame);
  assert.equal(opponent(tunedProfile(id),i,'motor',true).setup.frame,'horky');
 }
 const advanced=tunedProfile(id,null,{frame,timing:48});
 assert.ok(advanced.kit.noLoad>base.kit.noLoad&&advanced.power<base.power);
 assert.ok(base.weight>tunedProfile(id).weight&&base.guideShare<tunedProfile(id).guideShare);
});

test('Salon-12 keeps the C-can at physical scale with two ferrites and a clear 2 mm spindle on each gear series',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [module,pinion,spur,can,arm12] of [[.35,7,34,'o','box'],[.3,8,45,'u','hand'],[.4,9,37,'ul','ps']]){
   const p=tunedProfile('es32',null,{frame:'salon',module,pinion,spur,can,arm12,coverShim:300});
   const car=buildModel(p.id,'mint',true,null,false,p.setup);
   const get=k=>car.getObjectByName(k);
   car.showChassis(true);car.updateMatrixWorld(true);
   const shaft=get('motor-assembly'),size=shaft.getWorldScale(new Vector3());
   for(const axis of size.toArray())assert.ok(Math.abs(Math.abs(axis)-.001)<1e-10);
   assert.equal(get('motor-spindle').geometry.parameters.radiusTop,1);
   for(const name of ['ferrite','can-window','can-cheek'])assert.equal(shaft.children.filter(m=>m.name===name).length,2);
   assert.equal(get('armature').userData.rotor,p.kit.can.label);
   assert.equal(get('field-segments'),undefined);
   const lower=get('motor-assembly').children.filter(m=>m.name==='can-window')
    .map(m=>new Box3().setFromObject(m,true).min.y);
   assert.ok(Math.min(...lower)*1000>=p.setup.clearance);
   const tyre=p.wheels.edge-p.wheels.rim.width;
   for(let j=0;j<24;j++){
    car.setWheelTravel(j*.00043);car.updateMatrixWorld(true);
    const edge=new Box3().setFromObject(get('drive-pinion'),true).min.z;
    assert.ok(tyre+edge*1000>.1);
   }
   for(const view of ['rotorSide','rotorEnd']){
    const stand=motorDisplay(car,p,false,view);
    assert.ok(Math.abs(stand.group.scale.x-.001)<1e-10);
    assert.equal(stand.group.getObjectByName('winding').userData.turns,50);
    stand.dispose();
   }
  }
 }finally{delete globalThis.document}
});

test('Far race meshes share the painted and damaged vertices, keep the roof facing out and release the alternate indices',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const cam=new PerspectiveCamera(35,1,.025,50);
 cam.position.z=6;cam.updateMatrixWorld();
 try{
  for(const {id} of classes){
   const car=buildModel(id,undefined,false,'black',false,undefined,{number:1,color:'#ee2311'});
   const skin=car.getObjectByName(id+'-lexan'),map=skin.material.map;
   const originals=new Map();
   car.traverse(o=>{if(o.isMesh)originals.set(o,o.geometry)});
   const state=raceDetail(car,cam,800,2);
   let count=0,saved=0,disposals=0;
   for(const [mesh,g] of originals){
    const small=mesh.geometry;
    if(g===small)continue;
    count++;small.addEventListener('dispose',()=>disposals++);
    saved+=(g.index.count-small.index.count)/3;
    for(const key of ['position','normal','uv'])assert.equal(small.attributes[key],g.attributes[key]);
    assert.ok(small.index.array.every(k=>k>=0&&k<g.attributes.position.count));
    if(mesh!==skin&&!mesh.name.endsWith('-glass'))continue;
    const pos=small.attributes.position,index=small.index.array;
    let roof=0;
    for(let i=0;i<index.length;i+=3){
     const [a,b,c]=index.subarray(i,i+3);
     if(Math.abs(pos.getZ(a))>20||Math.abs(pos.getX(a))>25)continue;
     const area=(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a))-
      (pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));
     assert.ok(area>0,id+' roof winding');
     roof++;
    }
    assert.ok(roof>50);
   }
   assert.equal(skin.material.map,map);
   assert.ok(saved>20000,id+' saved '+saved);
   state.restore();
   for(const [mesh,g] of originals)assert.equal(mesh.geometry,g);
   const more=raceDetail(car,cam,800,2);
   more.restore();
   releaseContext(car);
   assert.equal(disposals,count);
  }
 }finally{delete globalThis.document}
});

test('Bench batches preserve metal and rubber finishes, keep label UVs inside the shared sheet and bound draw calls',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const data of presets)for(const live of [true,false]){
   const b=workbench(checkDesk(data),'Пилот',4,'red',live);
   const finishes=new Set(),labels=new Set();
   let meshes=0,printed=0,metal=false,rubber=false;
   b.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,{position,uv,color}=o.geometry.attributes;
    meshes++;
    if(m.name==='bench-fittings'){
     finishes.add(m);
     assert.equal(position.count,color.count);
     assert.ok(color.normalized);
     for(let i=0;i<uv.count;i++){
      const r=uv.getX(i),v=uv.getY(i);
      if(v>.65)metal=true;
      if(r>.85&&v===0)rubber=true;
     }
    }
    if(!m.isMeshBasicMaterial||!m.map||m.transparent)return;
    labels.add(m.map);printed+=position.count/6;
    assert.ok(uv.array.every(v=>v>0&&v<1));
   });
   assert.equal(finishes.size,1);
   assert.ok(metal&&rubber);
   assert.equal(printed,[15,8,9,21][data[0]]);assert.equal(labels.size,1);
   assert.ok(meshes<=(live?95:14),'draws '+meshes);
  }
 }finally{delete globalThis.document}
});

import {scrubWork,scrubResistance} from './wear.js';
import {gearWarning,matchCut,forecastNote,wheelTime,gripEffect,forecastPair} from './wheel-ui.js';
import {inkAction,pigments} from './bench-supplies.js';
import {nextPigment,pigmentName,adjacentPot} from './pigments.js';

test('Workbench and paint studio cycle the same ten colours in both directions',()=>{
 const values=pigments.map((_,i)=>'#'+inkAction(i).slice(4));
 assert.equal(new Set(values).size,10);
 for(const [i,value] of values.entries()){
  assert.equal(pigmentName(value),pigments[i][1]);
  assert.equal(nextPigment(value,1).value,values[(i+1)%values.length]);
  assert.equal(nextPigment(value,-1).value,values.at(i-1));
 }
 assert.equal(nextPigment('#efe4c8',1).value,values[0]);
 assert.equal(nextPigment('#efe4c8',-1).value,values.at(-1));
 const rack={querySelector:q=>bottles.find(b=>q==='[data-ink="'+b.dataset.ink+'"]')};
 const bottles=values.map(ink=>({dataset:{ink},parentElement:rack,hidden:true}));
 bottles[0].hidden=false;
 assert.equal(adjacentPot(bottles[0],1),bottles[0]);
 bottles[7].hidden=false;
 assert.equal(adjacentPot(bottles[0],1),bottles[7]);
 assert.equal(adjacentPot(bottles[0],-1),bottles[7]);
});

test('Solid axle scrub follows the two paths, vanishes with one unloaded wheel and respects handedness',()=>{
 for(const {id} of classes){
  const t=new TyreSet(id),h=t.wheels.offset/1000;
  assert.equal(scrubWork(0,h,0,t),0);
  assert.ok(scrubWork(3,h,0,t)>scrubWork(1,h,0,t));
  t.advance(1340,1340,-.8);
  const a=(t.rightLoss-t.leftLoss)/t.diameter;
  assert.ok(a>0&&scrubWork(a/h,h,0,t)<1e-20);
  assert.ok(scrubWork(1,h,0,t)<scrubWork(-1,h,0,t));
  for(const skew of [-1,-.4,0,.4,1]){
   const w=scrubWork(2.5,h,skew,t);
   assert.equal(w,scrubWork(-2.5,h,-skew,{...t,leftLoss:t.rightLoss,rightLoss:t.leftLoss}));
   if(Math.abs(skew)===1)assert.equal(w,0);
   const v=(1+skew*(a+2.5*h)+a*2.5*h)/(1+2*skew*a+a*a);
   const expected=((1+skew)*(v*(1+a)-1-2.5*h)**2+(1-skew)*(v*(1-a)-1+2.5*h)**2)/2;
   assert.ok(Math.abs(w-expected)<1e-12);
   assert.equal(scrubResistance(w,0),0);
   assert.ok(scrubResistance(w,20)<.8);
  }
  t.replace();t.advance(3600);
  assert.equal(t.clearance,0);
 }
});

test('Solid axle resistance costs speed and rubber on a bend but leaves matched straight running unchanged',()=>{
 for(const {id} of classes){
  function coast(k,enabled){
   const s=new Session(3,tunedProfile(id));
   s.axleScrub=enabled;
   s.track={...s.track,pose:()=>({k,slope:0})};
   s.v=s.wheelSpeed=2.8;
   for(let j=0;j<20;j++)s.tick(0,0);
   assert.equal(s.offs,0);
   return s;
  }
  const straight=coast(0,true),legacy=coast(0,false);
  assert.equal(straight.v,legacy.v);assert.equal(straight.tyres.loss,legacy.tyres.loss);
  for(const k of [-2.5,2.5]){
   const fresh=coast(k,true),old=coast(k,false);
   assert.ok(fresh.v<old.v&&fresh.v>old.v-.015,id);
   assert.ok(fresh.tyres.exposure>old.tyres.exposure);
   const before=fresh.tyres.exposure;
   fresh.deslot(fresh.track.pose(0));fresh.tick(0);
   assert.equal(fresh.tyres.exposure,before);
  }
 }
});

test('SC54 negotiates guide lift, bedding, pile-ups, gate timing and axle scrub independently before green',()=>{
 for(const oldBed of [false,true])for(const legacy of [false,true])for(const oldGate of [false,true])for(const oldHits of [false,true])for(const oldLift of [false,true]){
  const slots=[1,4,6],host=new RaceStart(true,1,slots);
  const guests=slots.slice(1).map(i=>new RaceStart(false,i,slots));
  host.loaded(0);
  let jobs=[];
  for(const g of guests){
   const ready=g.loaded(0)[0][1];
   if(oldBed&&g.local===4)delete ready.bed;
   if(legacy&&g.local===6)delete ready.scrub;
   if(oldGate&&g.local===4)delete ready.gate;
   if(oldHits&&g.local===6)delete ready.hits;
   if(oldLift&&g.local===4)delete ready.lift;
   jobs.push(...host.receive(g.local,ready,10));
  }
  let now=20;
  while(jobs.length){
   const [lane,p]=jobs.shift(),g=guests.find(x=>x.local===lane);
   for(const [,echo] of g.receive(1,p,now+=5))jobs.push(...host.receive(lane,echo,now+=5));
  }
  for(const peer of [host,...guests]){
   assert.ok(peer.green&&peer.archDrag&&peer.splitHeat);
   assert.equal(peer.splitBed,!oldBed);assert.equal(peer.dynamicLift,!oldLift);
   assert.equal(peer.axleScrub,!legacy);assert.equal(peer.preciseGate,!oldGate);assert.equal(peer.orderedHits,!oldHits);
  }
  const s=new Session(0,tunedProfile('es32'));s.axleScrub=host.axleScrub;
  s.preciseGate=host.preciseGate;
  s.splitBed=host.splitBed;s.dynamicLift=host.dynamicLift;
  assert.equal(refitPractice(s,tunedProfile('es32')).dynamicLift,!oldLift);
  const next=changePracticeLane(s,1,[null,new RubberLane()]);
  assert.equal(next.splitBed,!oldBed);assert.equal(next.dynamicLift,!oldLift);
  assert.equal(next.axleScrub,!legacy);assert.equal(next.preciseGate,!oldGate);
 }
 const g=new RaceStart(false,1,[0,1]);g.loaded(0);g.receive(0,{t:'start'},5);
 assert.equal(g.splitBed,false);assert.equal(g.axleScrub,false);assert.equal(g.preciseGate,false);assert.equal(g.orderedHits,false);assert.equal(g.dynamicLift,false);
});

test('Pair truing selects the least cut available on both sides and bench pickup follows the selected set',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const s=new Session(3,tunedProfile(id)),t=s.tyres;
   assert.equal(matchCut(t),null);
   t.advance(730,730,.6);
   const cut=matchCut(t);
   assert.ok(cut>=.4&&cut<=t.clearance&&cut+.05>t.clearance);
   const profile=tunedProfile(id,s.car.tyres,{...s.car.setup,clearance:cut});
   const plan=refitPlan(s,profile);
   assert.ok(plan.cut&&!plan.replace);
   const r=refitPractice(s,profile);
   assert.equal(r.tyres.seconds,t.seconds);
   assert.equal(r.tyres.leftLoss,r.tyres.rightLoss);
   assert.ok(r.tyres.diameter<=2*(t.freshRadius-Math.max(t.leftLoss,t.rightLoss))+1e-9);
   const model=buildModel(id);
   model.setWear(t);
   assert.ok(model.tyreUse.value>.9);
   model.setWear(r.tyres);assert.equal(model.tyreUse.value,0);
   t.advance(2500,2500,.6);assert.equal(matchCut(t),null);
  }
 }finally{delete globalThis.document}
});

test('Paint bottles on both doors and the wooden shelf match their printed colours and keep independent picks',()=>{
 const words=new Set();
 const ctx=new Proxy({fillText:x=>words.add(x)},{get:(target,k)=>target[k]??(()=>ctx)});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const data of presets){
   const o=checkDesk(data),bench=workbench(o,'Пилот',2,'blue',true);
   const actions=benchTargets({bench,main:new Group(),spare:new Group()},null,o);
   const paints=actions.items.filter(a=>a.action.startsWith('ink-'));
   for(const door of actions.items.filter(a=>a.hinge)){
    actions.step(door,180);
    const mounted=actions.items.filter(a=>a.door===door);
    assert.equal(mounted.length,10);
    for(const a of mounted){
     assert.equal(a.mesh.rotation.y,door.mesh.rotation.y);
     assert.equal(a.mesh.position.x,door.mesh.position.x);
    }
    actions.reset();
   }
   assert.equal(paints.length,[10,19,0,10][o.box]);
   for(const a of paints){
    const i=pigments.findIndex((_,j)=>inkAction(j)===a.action);
    assert.ok(i>=0&&words.has(pigments[i][1].toUpperCase()));
    assert.equal(a.mesh.userData.tool.label,pigments[i][1]);
    assert.equal(a.mesh.children.length,1);
    const mat=a.mesh.children[0].material;
    assert.equal(mat.name,'bench-fittings');
    assert.ok(mat.map);
    for(const x of [-.26,0,.26])for(const tilt of [-.18,-.60]){
     const dir=new Vector3(x,tilt,-1);
     const ray=new Ray(a.pos.clone().addScaledVector(dir,-500),dir.normalize());
     assert.equal(actions.pick(ray)===a,true,o.box+' '+a.action+' '+x);
     actions.step(a,155);assert.equal(actions.pick(ray)===a,true);
     actions.reset();
    }
   }
  }
 }finally{delete globalThis.document}
});

test('The gate remains in its physics tick even on the last micron of braking or at rest',()=>{
 for(const precise of [true,false])for(const start of [true,false]){
  for(const speed of [0,.001,.003,.02,3]){
   const s=new Session(3,tunedProfile('es24'),circuit('orsk'));
   s.preciseGate=precise;s.started=!start;
   s.v=speed;s.clock=10;s.s=(start?0:s.track.length)-(speed?1e-6:0);
   s.tick(0,1,0);
   assert.ok(s.started&&s.lapStart>=10-1e-12&&s.lapStart<=s.clock);
   assert.equal(s.laps.length,Number(!start));
   if(!start)assert.equal(s.laps[0].time,s.lapStart);
   if(!speed)assert.equal(s.lapStart,s.clock);
   if(speed===.001){
    assert.equal(s.v,0);
    const expected=10+dt*(1-Math.sqrt(1-2e-6/(speed*dt)));
    assert.ok(Math.abs(s.lapStart-expected)<1e-9);
   }
   for(let i=0;i<30;i++)s.tick(.1);
   assert.ok(Number.isFinite(s.lapTime)&&s.lapTime>0);
  }
 }
});

test('The gate integrates the same linear change in velocity as distance, including launch from zero',()=>{
 for(const speed of [0,2,11])for(const throttle of [0,.25,1]){
  if(!speed&&!throttle)continue;
  const s=new Session(3,tunedProfile('es24'),circuit('orsk'));
  s.started=true;s.clock=7;s.v=speed;
  const distance=1e-5;
  s.s=s.track.length-distance;s.tick(throttle);
  const t=s.lapStart-7;
  assert.ok(t>0&&t<dt);
  assert.ok(Math.abs(speed*t+(s.v-speed)*t*t/(2*dt)-distance)<1e-11);
 }
});

import {intervals,traceFor,referenceLap,traceCSV,traceTick,releaseCSV} from './practice-trace.js';
function traceDrive(s,count=1,mixed=false){
 const target=s.laps.length+count,gas=autoDriver(s,1.5,()=>.5);
 for(let i=0;i<240*50*count&&s.laps.length<target;i++)practiceTick(s,gas(i),.55,0,mixed);
 assert.equal(s.laps.length,target);
 return traceFor(s.laps.at(-1));
}
test('Practice samples follow the actual gate, including both sides of a crossing tick on all five tracks',()=>{
 for(const venue of venues.filter(v=>!v.plan)){
  const s=new Session(3,tunedProfile('es32'),circuit(venue.id));
  const a=traceDrive(s),b=traceDrive(s);
  for(const [i,t] of [a,b].entries()){
   assert.equal(t.length,s.track.length);assert.equal(t.time[0],0);
   assert.equal(t.time[intervals],s.laps[i].time);
   for(let j=1;j<=intervals;j++){
    assert.ok(t.time[j]>t.time[j-1]&&t.speed[j]>=0);
    assert.ok(t.gas[j]>=0&&t.gas[j]<=100);
   }
  }
  assert.equal(a.speed[intervals],b.speed[0]);
  assert.equal(a.gas[intervals],b.gas[0]);
  assert.ok(!JSON.stringify(s.laps).includes('speed'));
 }
});
test('Practice analysis charges a marshal delay to the right part of the lap and ignores partial and mixed runs',()=>{
 const bank=freshLanes(),car=tunedProfile('prod24'),course=circuit('orsk');
 let s=new Session(0,car,course,bank[0]);
 traceDrive(s);const ready=s.laps[0];
 while(s.s<1)practiceTick(s,.13,.55,0,false);
 const at=Math.ceil(s.s/s.track.length*intervals);
 s.deslot();finishPracticeDeslot(s);
 const t=traceDrive(s);
 assert.ok(t.time[at]-t.time[at-1]>=1.5);
 assert.equal(traceDrive(s,1,true),undefined);
 s=changePracticeLane(s,1,bank);traceDrive(s);
 s=changePracticeLane(s,0,bank);
 const book=practiceJournal(s,'Гость'),rows=journalRows(book,book.selected);
 assert.equal(rows.length,3);assert.equal(rows[2].trace,traceFor(ready));
 assert.equal(rows[0].trace,undefined);
 const ref=referenceLap(book.entries.flatMap(e=>e.rows),rows[1]);
 assert.equal(ref.index,1);assert.equal(ref.lane,rows[1].lane);
 const lines=traceCSV(rows[1],ref).split('\r\n');
 assert.equal(lines.length,intervals+2);
 assert.ok(lines.at(-1).includes('"'+(rows[1].time/1000).toFixed(3).replace('.',',')+'"'));
 const changed=tunedProfile('prod24',null,{pinion:10});
 assert.notEqual(changed.setupKey,car.setupKey);
 s=refitPractice(s,changed);assert.ok(s);traceDrive(s,1,true);
 traceDrive(s);
 const after=journalRows(practiceJournal(s,'Гость'),book.selected);
 assert.equal(referenceLap(after,after[0]),undefined);
 assert.ok(!after[1].trace);
});
test('Practice traces stay bounded, retaining the best alongside recent laps without losing any times',()=>{
 const s=new Session(0,tunedProfile('prod32'),circuit('orsk'));
 traceDrive(s,28);
 const b=practiceJournal(s,'Пилот'),rows=b.entries[0].rows;
 assert.equal(rows.length,28);
 const quickest=rows.reduce((best,row)=>row.time<best.time?row:best);
 assert.ok(quickest.trace||rows.some(l=>l.time===quickest.time&&l.trace));
 assert.ok(rows.slice(-24).every(r=>r.trace));
 assert.ok(rows.filter(r=>r.trace).length<=25);
 assert.equal(journalCSV(b).split('\r\n').length,29);
});

test('The spare rear pair keeps its left and right wear, conditioning and cut in all classes',()=>{
 for(const {id} of classes){
  const s=usedCar(id);
  assert.equal(spareFit(s),null);
  assert.equal(changePair(s,true),null);
  const a=refitPractice(s,proposed(s,{clearance:.55,treatment:'sticky'}));
  a.tyres.advance(138.05,192.067,-.4);a.wheelTravel=1371.56;
  const b=changePair(a);
  assert.equal(b.tyres.seconds,0);
  assert.equal(b.motorTemp,a.motorTemp);
  assert.equal(b.wheelTravel,0);
  b.tyres.advance(33,50,.6);b.wheelTravel=248;
  const preview=spareFit(b);
  assert.deepEqual(preview.tyres,a.tyres,id);
  preview.tyres.advance(240);
  assert.equal(b.tyres.seconds,33);
  const restored=changePair(b,true);
  assert.deepEqual(restored.tyres,a.tyres,id);
  assert.equal(restored.wheelTravel,1371.56);
  assert.deepEqual(restored.car.setup,a.car.setup);
  assert.equal(restored.laps,s.laps);
  assert.deepEqual(restored.mechanics,s.mechanics);
  assert.deepEqual(restored.damage,s.damage);
  const again=changePair(restored,true);
  assert.deepEqual(again.tyres,b.tyres,id);
  assert.equal(again.wheelTravel,248);
  const fresh=changePair(again);
  assert.deepEqual(spareFit(fresh).tyres,b.tyres);
  assert.equal(spareFit(new Session(3,a.car,s.course)),null);
  fresh.out=1;
  assert.equal(changePair(fresh,true),null);
  assert.equal(changePair(fresh),null);
 }
});

test('Trial fit of the spare rear pair follows lane changes and current gear, without altering the installed kit',()=>{
 const s=usedCar('prod32');
 s.tyres.advance(2820,2820,.15);
 const b=refitPractice(s,tunedProfile('prod32','colour',{...s.car.setup,compound:'hard',treatment:'dry'}));
 const c=changePracticeLane(b,5,Array(8).fill(s.contact.lane));
 const d=refitPractice(c,proposed(c,{spur:36}));
 d.mechanics.gear=.141;
 const preview=spareFit(d);
 assert.ok(s.tyres.gearGap>0&&preview.tyres.gearGap<0&&preview.tyres.rub>0);
 assert.equal(preview.tyres.reserve,0);
 assert.equal(d.tyres.seconds,0);
 assert.equal(d.car.tyres,'colour');
 const e=changePair(d,true);
 assert.equal(e.car.tyres,'black');assert.equal(e.car.setup.spur,36);
 assert.deepEqual(e.tyres,preview.tyres);assert.equal(e.index,5);
 assert.equal(e.mechanics.gear,.141);assert.equal(e.motorTemp,56);
 const f=changePair(e,true);
 assert.deepEqual(f.tyres,d.tyres);
 assert.equal(f.car.tyres,'colour');
 assert.equal(f.car.setup.compound,'hard');
 assert.equal(f.car.setup.treatment,'dry');
});

test('A completed solo service places the car at rest on its mark without resetting history or temperature',()=>{
 for(const {id} of classes){
  const s=usedCar(id);
  const fields=['v','wheelSpeed','turn','drift','slide','rollDelta','pitchDelta','spin','overload','guideVelocity','guideRise','volts','throttle','command','settledDrive'];
  for(const key of fields)s[key]=.42;
  s.previous.s=0;s.previous.v=5;
  afterService(s);
  for(const key of fields)assert.equal(s[key],0,key);
  assert.equal(s.guideLoad,s.guideShare);assert.equal(s.previous.v,0);assert.equal(s.previous.s,8.2);
  assert.equal(s.s,8.2);assert.equal(s.clock,78);assert.equal(s.lapStart,74);assert.equal(s.lapOffs,1);
  assert.equal(s.laps.length,1);assert.equal(s.tyres.seconds,420);assert.equal(s.motorTemp,56);
  practiceTick(s,0,.55,0,true);
  assert.equal(s.s,8.2);assert.equal(s.v,0);assert.equal(s.tyres.seconds,420);
 }
});

import {pairTray} from './bench-pair.js';

test('Removed rear wheels sit on the mat with measured left/right diameters and independent picks',()=>{
 for(const {id} of classes){
  const s=usedCar(id);
  const fit=spareFit(changePair(s));
  const removed=pairTray(fit);
  assert.equal(removed.children.length,1);
  const mesh=removed.children[0],{position,uv}=mesh.geometry.attributes;
  const radii=[0,0],height=8.45+s.tyres.wheels.rim.width;
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   assert.ok(Number.isFinite(x+y+z)&&y>=3.7&&y<=height+.11);
   if(uv.getX(i)>=0)continue;
   const side=x<-61?0:1;
   radii[side]=Math.max(radii[side],Math.hypot(x+(side?47:75),z-221));
  }
  for(const [side,loss] of [s.tyres.leftLoss,s.tyres.rightLoss].entries()){
   assert.ok(Math.abs(radii[side]-(s.tyres.freshRadius-loss))<1e-5,id);
  }
  const tools=benchTargets({bench:new Group(),main:new Group(),spare:new Group(),removed},null,checkDesk(presets[0]));
  const ray=new Ray(new Vector3(-75,80,221),new Vector3(0,-1,0));
  const item=tools.pick(ray);
  assert.equal(item.action,'removed');
  tools.step(item,180);assert.equal(removed.position.y,9);
  tools.reset();assert.equal(removed.position.y,0);
  mesh.geometry.dispose();mesh.material.dispose();
 }
});

test('The first contact follows the shrinking radii even when the smaller current gap belongs to the spur',()=>{
 const t=new TyreSet('prod32',tunedProfile('prod32','black',{spur:36}).setup);
 t.advance(1800,1800,-.65);
 assert.ok(t.gearGap<t.clearance&&t.gearGap>0);
 const {seconds,gear}=t.firstContact;
 assert.equal(gear,false);
 assert.ok(Math.abs(seconds-1390.5)<1e-6);
 t.advance(seconds);
 assert.equal(t.clearance,0);
 assert.ok(t.gearGap>.001);
 assert.equal(t.reserve,0);
});

test('Forecast contact matches a direct wear run with different gear sizes, exposure, and both signs of split',()=>{
 let runs=0,spurs=0;
 for(const {id} of classes){
  const tested=new Set();
  for(let spur=21;spur<=49;spur++){
   const settings=tunedProfile(id,'black',{spur}).setup;
   if(tested.has(settings.spur))continue;
   tested.add(settings.spur);
   for(const skew of [-.65,-.4,-.14,.14,.4,.65])for(const age of [900,1800,2450,3000,3350]){
    const t=new TyreSet(id,settings);
    t.advance(age,age,skew);
    const {seconds,gear}=t.firstContact;
    assert.equal(t.seconds,age);
    if(t.clearance<=0||t.gearGap!==null&&t.gearGap<=0){
     assert.equal(seconds,0);continue;
    }
    assert.ok(seconds>.001&&seconds<7200,id);
    t.advance(seconds-.001);
    assert.ok(t.clearance>0&&(t.gearGap===null||t.gearGap>0));
    t.advance(.002);
    assert.ok(gear?t.gearGap!==null&&t.gearGap<=0:t.clearance===0);
    assert.equal(t.reserve,0);
    if(gear)spurs++;
    runs++;
   }
  }
 }
 assert.ok(runs>=1200&&spurs>0);
});

test('The wheel forecast counts down from the selected minute and keeps the first contact after passing it',()=>{
 const t=new TyreSet('prod32',tunedProfile('prod32','black',{spur:36}).setup);
 t.advance(1800,1800,-.65);
 const limit=t.firstContact;
 assert.match(forecastNote(limit,0).text,/23 мин 11 с/);
 const at23=forecastNote(limit,23);
 assert.equal(at23.critical,false);
 assert.match(at23.text,/шасси останется 11 с/);
 for(const minute of [24,90]){
  const note=forecastNote(limit,minute);
  assert.ok(note.critical);
  assert.match(note.text,/Шасси коснётся полотна через 23 мин 11 с/);
 }
 assert.equal(t.seconds,1800);
 assert.equal(wheelTime(59.99),'1 мин');
 assert.equal(wheelTime(60.2),'1 мин');
 assert.equal(wheelTime(.12),'< 1 с');
 assert.equal(wheelTime(0),'0 с');
 assert.match(forecastNote({seconds:0,gear:true},0).text,/Шестерня уже/);
 assert.equal(forecastNote({seconds:3600.000000000001,gear:false},60).critical,true);
});

test('The timing board and journal count serviced laps without promoting one to fastest, even when tied',()=>{
 for(const {id} of venues.filter(v=>!v.plan)){
  const s=new Session(3,tunedProfile('prod32'),circuit(id));
  const board=()=>boardRows(id,s,[],[],false).find(r=>r.local);
  const book=()=>practiceJournal(s,'Гость');
  s.laps.push({time:4,mixed:true});
  assert.equal(board().last,'4,000');
  assert.equal(board().best,'—');
  assert.deepEqual(lapStats(book().entries[0].rows),{best:null,average:4000,count:1,total:4000});
  assert.equal(journalCSV(book()).split('\r\n')[1].split('";"')[8],'');
  s.laps.push({time:5,offs:1},{time:5,mixed:true});
  assert.equal(board().best,'5,000');
  assert.equal(board().last,'5,000');assert.equal(board().lap,'4');
  const log=book();
  assert.deepEqual(lapStats(log.entries[0].rows),{best:5000,average:4667,count:3,total:14000});
  assert.deepEqual(journalRows(log,0,true).map(l=>l.index),[2,1,3]);
  assert.equal(journalCSV(log).split('\r\n')[1].split('";"')[8],'-1,000');
  s.laps.push({time:3.98,offs:2});
  assert.equal(board().best,'3,980');
 }
});

test('A fast car strikes the first obstruction, which hits the second, regardless of grid order',()=>{
 for(const id of ['es24','prod32','g7'])for(const lane of [2,3]){
  const course=circuit('orsk'),speed={es24:24,prod32:18,g7:31}[id];
  let reference;
  for(const order of ['012','021','102','120','201','210']){
   const cars=doubleObstacle(course,lane,tunedProfile(id),speed);
   const clear=new Session(0,cars[0].car,course);
   const grid=[clear,...Array.from(order,k=>cars[k])];
   const contacts=new Contacts();
   for(const s of cars)s.tick(1);
   contacts.resolve(grid);
   assert.deepEqual(cars.map(s=>s.impacts),[1,2,1],id+' '+order);
   assert.equal(clear.impacts,0);
   const result=cars.map(s=>[s.loose.x,s.loose.z,s.loose.vx,s.loose.vz,s.loose.omega,s.damage]);
   reference??=result;
   assert.deepEqual(result,reference);
   assert.ok(penetration(cars[0],cars[1])<.00025&&penetration(cars[1],cars[2])<.00025);
   const heat={grids:[grid],contacts:[contacts],stops:[[]],active:0,tick:30};
   for(const s of cars)s.out=1.37;
   checkMarshal(heat);
   assert.equal(heat.stoppage.reason,'Завал');
   assert.deepEqual(heat.stoppage.involved,new Set(cars));
  }
 }
});

test('SC54 pile-ups are independent of input batch sizes and preserve the previous model for mixed rooms',()=>{
 function run(batch,ordered){
  const cars=doubleObstacle(circuit('ufa'),3,classes[0],24);
  const grid=[cars[2],cars[0],cars[1]],q=new HeatQueue(grid,0);
  q.contacts.orderedHits=ordered;
  for(let i=0;i<60;i+=batch)for(const s of grid){
   assert.ok(q.enqueue(s.index,[batch,1,.55,0],i*dt));q.drain();
  }
  assert.equal(q.tick,60);
  assert.deepEqual(cars.map(s=>s.impacts),ordered?[1,2,1]:[2,1,1]);
  return cars.map(s=>[s.loose.x,s.loose.z,s.loose.vx,s.loose.vz,s.loose.omega,s.out,s.offs]);
 }
 for(const ordered of [true,false])assert.deepEqual(run(1,ordered),run(60,ordered));
});

function crashBeforeTransfer(s){
 for(let i=0;i<5/dt&&!s.out;i++)s.tick(1);
 assert.ok(s.loose&&s.out&&s.started);
}

test('A solo lane change in mid-slide matches a normal recovery and never repeats a rail strike',()=>{
 const course=circuit('anaconda'),profile=tunedProfile('es24');
 const control=new Session(0,profile,course);
 crashBeforeTransfer(control);finishPracticeDeslot(control);
 assert.ok(control.damage.body>.2&&control.damage.axle>0&&control.damage.foldL>0);
 for(const delay of [0,5,45,343]){
  const bank=freshLanes(),s=new Session(0,profile,course,bank[0]);
  crashBeforeTransfer(s);
  for(let n=0;n<delay;n++)s.tick(0);
  const left=s.out,clock=s.clock;
  assert.equal(changePracticeLane(s,0,bank),s);
  assert.throws(()=>changePracticeLane(s,9,bank));
  assert.equal(s.out,left);assert.equal(s.clock,clock);
  const next=changePracticeLane(s,1,bank);
  for(const key of ['clock','mechanics','damage','driveTravel','wheelTravel','rollTravel','tyres','motorTemp','offs']){
   assert.deepEqual(next[key],control[key],key+' after '+delay);
  }
  assert.equal(next.contact.lane,bank[1]);
  assert.ok(!next.out&&!next.loose&&!next.started&&!next.v);
  const back=changePracticeLane(next,0,bank);
  assert.equal(back.clock,control.clock);assert.equal(back.laps.length,0);
  assert.deepEqual(back.damage,control.damage);
 }
});

test('Rotating shared practice settles the rail impact without adding race time or completing another pilot’s service',()=>{
 const course=circuit('anaconda'),profile=tunedProfile('es24');
 const normal=new Session(0,profile,course);
 crashBeforeTransfer(normal);finishPracticeDeslot(normal);
 for(const slot of [0,1])for(const finish of [false,true]){
  const bank=freshLanes(),a=new Session(0,profile,course,bank[0]),b=new Session(1,profile,course,bank[1]);
  const cars=slot?[b,a]:[a,b];
  const h=new GroupPractice(cars[0],[cars[1]],finish?60:0,1,bank,cleanRun);
  h.tick=0;
  b.damage.body=.12;assert.ok(requestPit(h,b));
  crashBeforeTransfer(a);
  for(let i=0;i<Math.round(a.clock/dt);i++)servicing(h,b,true);
  const clock=a.clock,due=b.pitTime-b.clock;
  assert.ok(due>0);
  if(finish){
   h.stop(false);
   const report=practiceJournal(a,'Пилот',true).visits[0];
   assert.ok(!report.live);
   assert.equal(report.condition.end.body,measurements(normal).body);
   assert.equal(report.condition.end.axle,measurements(normal).axle);
   assert.equal(a.clock,clock);assert.equal(b.pitTime-b.clock,due);
  }
  assert.ok(h.rotate(h.next));
  const history=practiceJournal(h.cars[slot],'Пилот',true).visits;
  assert.deepEqual(history[0].condition.end,history[1].condition.start);
  assert.deepEqual(h.cars[slot].damage,normal.damage);
  assert.ok(h.cars.every(s=>s.clock===clock&&!s.out&&!s.loose&&!s.started));
  const other=h.cars[1-slot];
  assert.equal(other.pitTime-other.clock,due);
  assert.equal(other.servicing,'repair');assert.equal(other.damage.body,.12);
 }
});

test('Timed heats preserve damage from a last-tick slide without extending the recorded stint',()=>{
 const course=circuit('anaconda'),profile=tunedProfile('es24');
 for(const [russian,trial] of [[false,false],[true,false],[true,'practice'],[true,true]]){
  const series=createSeries({model:'es24',course:course.id,lane:laneNumber(0,course),count:8,level:1,
   setup:profile.setup,russian,duration:60,qual:60},cleanRun);
  if(trial){
   const q=new TimedHeat(series,course,profile,[freshLanes()],cleanRun);
   for(const [i,s] of q.sessions.entries())s.laps=[{time:5+i/10}];
   q.complete();assert.ok(pickLane(series,laneNumber(0,course)));
  }
  const h=new TimedHeat(series,course,profile,[freshLanes()],cleanRun,trial);
  const s=h.player,p=series.pilots[0],normal=new Session(s.index,profile,course);
  crashBeforeTransfer(s);crashBeforeTransfer(normal);finishPracticeDeslot(normal);
  assert.ok(normal.damage.body>0);
  const seconds=s.lapTime,part=countedPart(s);
  s.clock=h.limit*dt;s.lapStart=s.clock-seconds;h.tick=h.limit;
  h.complete();h.complete();
  assert.equal(s.finish,h.limit*dt);assert.equal(s.laps.length,0);
  assert.deepEqual(p.damage,normal.damage);
  assert.equal(p.history.length,1);
  if(!trial){
   const row=p.history[0];
   assert.deepEqual(row.damage,normal.damage);assert.equal(row.score.part,part);
   assert.ok(Math.abs(row.score.seconds-seconds)<1e-8);
   assert.equal(row.score.offs,1);
  }
 }
});

test('The repair preview keeps the current coast as a reference and isolates the selected work',()=>{
 for(const {id} of classes){
  const s=new Session(3,tunedProfile(id));
  s.damage.axle=.17;
  s.damage.brush=.08;
  s.damage.body=.12;
  s.tyres.advance(108,.27);s.mechanics.dry=.12;s.motorTemp=41;
  const before=structuredClone(s.damage),axle={...s.damage,axle:0};
  const normal=shellCoast(s.car,s,s.damage,s.tyres);
  const preview=shellCoast(s.car,s,s.damage,s.tyres,axle);
  assert.equal(preview.before,normal.before);
  assert.equal(preview.after,shellCoast(s.car,s,axle,s.tyres).before);
  assert.ok(preview.after>preview.before,id);
  assert.deepEqual(s.damage,before);assert.equal(s.motorTemp,41);
 }
});

test('Desk rack anchors and real rubber behind open gear pins stay selectable through hover',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const data of presets){
   const o={...checkDesk(data),rack:2};
   const bench=workbench(o,'Пилот',2,'blue',true);
   bench.updateMatrixWorld(true);
   const actions=benchTargets({bench,main:new Group(),spare:new Group()},null,o);
   const racks=actions.items.filter(a=>a.mesh.userData.tool?.anchor);
   assert.deepEqual(racks.map(a=>a.action),['tyres','gear']);
   const tall=o.box===3;
   for(const [yaw,elevation] of [[-.22,.35],[.22,.35],[0,.54],[-.44,.2],[.44,.2]]){
    const from=new Vector3().setFromSphericalCoords(Math.max(tall?1090:1000,300+1070/1.5)*.91,
     Math.PI/2-elevation,yaw).add(new Vector3(0,tall?251:203,0));
    const aim=p=>new Raycaster(from,p.clone().sub(from).normalize());
    for(const a of racks){
     const pointer=aim(a.pos);
     assert.equal(pointer.intersectObject(bench,true)[0].object.parent===a.mesh,true,o.box+' '+a.action);
     assert.equal(actions.pick(pointer.ray)===a,true);
     actions.step(a,160);
     assert.equal(actions.pick(pointer.ray)===a,true);
     actions.reset();
    }
    if(yaw===-.22){
     // The power unit and light strip must clear bottles and drawer pulls.
     for(const a of actions.items.filter(a=>a.mesh.userData.tool?.label||a.lift<0)){
      assert.equal(aim(a.pos).intersectObject(bench,true)[0].object.parent===a.mesh,true,o.box+' '+a.action);
     }
     const pointer=aim(new Vector3(-250,30,-47));
     assert.equal(pointer.ray.intersectsBox(racks[1].bounds),true);
     assert.equal(pointer.intersectObject(bench,true)[0].object.parent===racks[0].mesh,true);
     actions.step(racks[1],160);
     assert.equal(actions.pick(pointer.ray)===racks[0],true);
    }
   }
  }
 }finally{delete globalThis.document}
});

test('Freshening sticky tyres preserves both radii, service history, mileage and the spare across lane changes',()=>{
 for(const {id} of classes){
  const first=usedCar(id,{treatment:'sticky'});
  first.wheelTravel=2137.5;
  const s=changePair(first);
  s.tyres.advance(640,640,.4);s.wheelTravel=5120;
  const t=s.tyres,age=t.surfaceAge;
  const dry=new TyreSet(id,{...s.car.setup,treatment:'normal'});
  dry.advance(640,640,.4);
  assert.equal(gripEffect(t),'+1,29 %');
  assert.ok(Math.abs(t.grip/dry.grip-1-.035/Math.E)<1e-12);
  assert.ok(Math.abs(t.drag-dry.drag-.36/Math.E)<1e-12);
  const plan=refitPlan(s,s.car,true);
  assert.ok(plan.renew&&!plan.replace&&!plan.treat&&!plan.cut);
  assert.equal(t.surfaceAge,age);
  assert.equal(plan.tyres.surfaceAge,0);
  assert.equal(gripEffect(plan.tyres),'+3,50 %');
  const r=refitPractice(s,s.car,{renew:true});
  assert.deepEqual(r.tyres,plan.tyres);
  assert.ok(r.tyres.grip>t.grip&&r.tyres.drag>t.drag);
  for(const key of ['seconds','exposure','leftLoss','rightLoss','split','diameter','clearance','ratio','gearGap','rub']){
   assert.equal(r.tyres[key],t[key],id+' '+key);
  }
  for(const key of ['clock','s','laps','damage','mechanics','motorTemp','wheelTravel','sparePair']){
   assert.deepEqual(r[key],s[key],id+' '+key);
  }
  assert.equal(refitPlan(r,r.car,true).renew,false);
  const moved=changePracticeLane(r,6,Array(8).fill(s.contact.lane));
  assert.equal(moved.tyres.surfaceAge,0);
  const restored=changePair(moved,true);
  assert.deepEqual(restored.tyres,first.tyres);
  assert.equal(restored.wheelTravel,first.wheelTravel);
  assert.deepEqual(spareFit(restored).tyres,r.tyres);
  assert.deepEqual(changePair(restored,true).tyres,r.tyres);
  assert.equal(t.surfaceAge,640);
 }
});

test('Treatment preview and truing leave the live pair alone until committed',()=>{
 const s=usedCar('prod32',{treatment:'sticky'}),before={...s.tyres};
 const trimmed=proposed(s,{clearance:.55}),p=refitPlan(s,trimmed,true);
 assert.ok(p.renew&&p.cut);
 assert.equal(p.tyres.surfaceAge,0);
 assert.equal(p.tyres.seconds,s.tyres.seconds);
 assert.ok(p.tyres.diameter<s.tyres.diameter);
 const coat=refitPractice(s,trimmed,{renew:true});
 assert.deepEqual(coat.tyres,p.tyres);
 assert.equal(!!refitPlan(s,proposed(s,{compound:'soft'}),true).renew,false);
 assert.equal(!!refitPlan(s,frameOptions(s.car).find(f=>f.setup.frame!==s.car.setup.frame),true).renew,false);
 for(const treatment of ['normal','dry']){
  const t=usedCar('prod32',{treatment});
  assert.equal(refitPlan(t,t.car,true).renew,false);
  assert.deepEqual(refitPractice(t,t.car,{renew:true}).tyres,t.tyres);
  const change=refitPlan(s,proposed(s,{treatment}),true);
  assert.ok(change.treat&&!change.renew);
  assert.equal(gripEffect(change.tyres),treatment==='dry'?'−3,50 %':'0,00 %');
 }
 assert.deepEqual({...s.tyres},before);
});

test('Bots learn tyre contact only after a pass and only on the visited part of this lane',()=>{
 // Constant radius separates the memory of contact from the track survey.
 const s=new Session(0),{car}=s;
 s.track={...s.track,length:60,pose:()=>({k:2,slope:0})};
 s.clock=2;s.started=true;s.s=8.5;
 const drive=autoDriver(s,2,cleanRun);
 const v=Math.sqrt(car.grip/(2/.894**2-car.aero));
 s.v=v;
 const base=drive(240);
 assert.ok(base>0&&base<1);
 s.contact.lane.film.fill(1);
 assert.equal(drive(244),base);
 s.contact.sample(8.5+s.contact.setback,0,0,2);
 assert.ok(s.contact.lastGrip>1);
 assert.equal(drive(248),base);
 s.laps.push({time:5});
 const learnt=drive(252);
 assert.ok(learnt>base);
 s.s=28.5;
 assert.equal(drive(256),base);
 // A new pilot cannot inherit private observations by sharing a lane.
 s.s=8.5;
 assert.equal(autoDriver(s,2,cleanRun)(260),base);
});

test('A bot updates its braking plan after a new pair is fitted in the middle of a lap',()=>{
 const s=new Session(0);
 s.track={...s.track,length:60,pose:()=>({k:2,slope:0})};
 s.clock=2;s.started=true;s.s=6;s.v=6.3;
 s.tyres.advance(3300);
 const drive=autoDriver(s,2,cleanRun);
 const worn=drive(240);
 s.replaceTyres();
 const fresh=drive(244);
 assert.equal(fresh,autoDriver(s,2,cleanRun)(244));
 assert.ok(fresh>worn);
 assert.equal(s.laps.length,0);
});

test('ES-24 can open smoothly at the SYuT hairpin on small tyres with the guide still loaded',()=>{
 const c=circuit('ufa'),car=tunedProfile('es24'),index=laneIndex(8,c);
 const bot=new Session(index,car,c),replay=new Session(index,car,c);
 for(const s of [bot,replay])s.tyres.advance(3600);
 assert.equal(bot.tyres.clearance,0);
 const drive=autoDriver(bot,2,cleanRun);
 let peak=0;
 for(let tick=0;tick<15/dt&&bot.laps.length<2;tick++){
  const gas=drive(tick);
  peak=Math.max(peak,gas);
  bot.tick(gas,.55);
  replay.tick(gas,.55);
 }
 assert.equal(peak,1);assert.equal(bot.offs,0);assert.equal(bot.laps.length,2);
 assert.deepEqual(bot.laps,replay.laps);assert.deepEqual(bot.tyres,replay.tyres);
 assert.equal(bot.motorTemp,replay.motorTemp);
});

test('A spur that cannot clear even a new pair does not trap the bot in continuous service',()=>{
 for(const id of ['prod32','junior32'])for(const clearance of [.4,.55]){
  const car=tunedProfile(id,'black',{module:.35,cut:15,spur:44,clearance});
  const rival=new Session(3,car),me=new Session(1,car);
  const race=new BotHeat(me,[rival],5,2,cleanRun);
  assert.equal(rival.tyres.clearsGearWhenNew,false);
  assert.match(gearWarning(rival.tyres),/даже на новой паре.*больше 16,00 мм/);
  race.tick=0;
  for(let i=0;i<8/dt;i++)race.step(0,.55,0);
  assert.deepEqual(rival.jobs,[]);
  assert.ok(rival.rollTravel>20&&rival.tyres.rub>0&&rival.tyres.drag>0);
  // Real repairs and deliberate tyre changes are still allowed.
  rival.damage.axle=.5;
  assert.ok(requestPit(race,me));
  for(let i=0;i<4/dt;i++)race.step(0,.55,0);
  assert.deepEqual(rival.jobs,['repair']);assert.equal(rival.damage.axle,0);
  assert.deepEqual(me.jobs,['repair']);assert.equal(rival.servicing,false);
  assert.ok(rival.tyres.rub>0);
 }
 assert.equal(gearWarning(new Session(1,tunedProfile('f132')).tyres),'');
});
test('Bot changes worn wheels if the fresh tread restores gear clearance, including during a timed heat',()=>{
 for(const russian of [false,true])for(const clearance of [.4,.55,.6]){
  const car=tunedProfile('prod32','black',{module:.35,cut:15,spur:44,clearance});
  const rival=new Session(3,car),me=new Session(1,car);
  const heat=new BotHeat(me,[rival],5,2,cleanRun);
  heat.tick=0;
  if(russian){heat.series={config:{russian}};heat.lapRace=false;heat.limit=60/dt}
  rival.tyres.advance(300);
  assert.ok(rival.tyres.clearance>.2&&rival.tyres.rub>0);
  const replace=clearance===.6;
  if(replace)assert.match(gearWarning(rival.tyres),/зазор 0,05 мм/);
  for(;heat.tick<4/dt;heat.tick++)servicing(heat,rival,true);
  assert.deepEqual(rival.jobs,replace?[russian?'tyres':'repair']:[]);
  assert.equal(rival.tyres.seconds,replace?0:300);
  assert.equal(rival.tyres.rub===0,replace);
  if(replace)assert.equal(gearWarning(rival.tyres),'');
 }
});

test('Pit strategy weighs power loss against the distance to the sprint finish, without locking manual service',()=>{
 for(const [remaining,job,expected] of [[1,'tyres',false],[1,'hits',false],[3,'hits','repair'],[3,'tyres',false],[4,'tyres','repair']]){
  const course=circuit('ufa'),profile=tunedProfile('junior24');
  const bot=new Session(0,profile,course),me=new Session(1,profile,course);
  const h=new BotHeat(me,[bot],5,2,cleanRun);
  h.tick=0;
  bot.started=true;bot.s=bot.track.length*.27;bot.v=bot.wheelSpeed=8.75;
  bot.laps=Array.from({length:5-remaining},()=>({time:5}));
  if(job==='tyres')bot.tyres.advance(2800);
  else for(const end of [-1,-1,1,1])impact(bot,8,end,0);
  servicing(h,bot,true);
  assert.equal(bot.servicing,expected,remaining+' '+job);
  me.started=true;me.laps=[...bot.laps];me.s=.8*me.track.length;
  assert.ok(requestPit(h,me,'repair'));
 }
});

test('Pit strategy banks a nearly completed lap before bench work, but not at the expense of an on-site fix',()=>{
 for(const job of ['repair','adjust']){
  const {h}=serviceFixture(25),bot=h.sessions[1];
  bot.clock=h.tick*dt;bot.lapStart=bot.clock-5;
  bot.started=true;bot.s=bot.track.length-.05;bot.v=bot.wheelSpeed=4;
  bot.damage[job==='repair'?'axle':'brush']=.49;
  h.step(0,.55,0);
  if(job==='adjust'){
   assert.equal(bot.servicing,'adjust');
   assert.ok(bot.pitLog[0].part>.99);
   continue;
  }
  assert.ok(!bot.servicing);
  for(let i=0;i<24;i++)h.step(0,.55,0);
  assert.equal(bot.laps.length,1);
  assert.equal(bot.servicing,'repair');
  assert.ok(bot.pitLog[0].part<.04);
  while(bot.servicing&&h.tick<h.limit)h.step(0,.55,0);
  assert.equal(bot.laps.length,1);
  assert.equal(bot.s,afterGate);
  assert.equal(countedPart(bot),0);
 }
});

test('Pit strategy keeps the last seconds for scoring and reserves a flying lap after a qualifying time',()=>{
 const {h}=serviceFixture(3),rival=h.sessions[1];
 rival.mechanics.dry=.9;
 assert.equal(servicing(h,rival,true),false);
 assert.ok(requestPit(h,h.player,'oil'));
 for(const [seconds,scored,expected] of [[5,true,false],[5,false,true],[9,true,true]]){
  const q=issueFixture('prod32',2).next(),s=q.sessions[1];
  assert.ok(q.qual);
  q.tick=q.limit-Math.round(seconds/dt);
  s.clock=q.tick*dt;s.started=true;s.s=s.track.length*.8;
  s.damage.brush=.46;
  if(scored)s.laps=[{time:5}];
  assert.equal(servicing(q,s,true),expected);
  assert.equal(s.servicing||false,expected?'adjust':false);
 }
});

test('Damaged opponents adapt braking before another pass without changing tyre forces or healing the car',()=>{
 for(const [id,venue,number,front] of [['g7','umelets',7,true],['g7','orsk',5,true],['prod24','umelets',7,false]]){
  const s=new Session(laneIndex(number,venue),tunedProfile(id),circuit(venue));
  const go=autoDriver(s,2,cleanRun);
  let damage;
  for(let tick=0;tick<30/dt&&s.laps.length<4;tick++){
   if(!damage&&s.laps.length===1&&s.s>=.25*s.track.length&&tick%24===0){
    for(const end of front?[-1,-1,1,1]:[-1,-1])impact(s,8,end);
    damage={...s.damage};
   }
   s.tick(go(tick),.55);
  }
  assert.ok(damage.axle>.9);
  assert.deepEqual(s.damage,damage);
  assert.equal(s.laps.length,4);
  assert.equal(s.offs,0,venue+' '+id);
 }
});

test('Paint bottles clear both shelf lips on lift, carry a wrap and keep the shadow on the support',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const data of presets){
   const o=checkDesk(data),bench=workbench(o,'Пилот',2,'blue',true);
   const actions=benchTargets({bench,main:new Group(),spare:new Group()},null,o);
   for(const a of actions.items.filter(a=>a.action.startsWith('ink-'))){
    const support=a.door?.mesh??bench;
    const mesh=a.mesh.children[0],bounds=new Box3().setFromObject(a.mesh);
    const size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
    assert.ok(size.y/size.x>2.65&&size.y/size.x<3);
    const {uv,position:p}=mesh.geometry.attributes;
    let front=false,back=false;
    for(let i=0;i<uv.count;i++){
     if(uv.getX(i)<2)continue;
     front||=p.getZ(i)>center.z+9;back||=p.getZ(i)<center.z-9;
    }
    assert.ok(front&&back);
    let pad=0;
    for(const shadow of support.children.filter(m=>m.material?.transparent)){
     const plane=shadow.geometry.attributes.position;
     for(let i=0;i<plane.count;i++){
      if(Math.abs(plane.getY(i)-bounds.min.y)<.2&&Math.abs(plane.getX(i)-center.x)<21&&
       Math.abs(plane.getZ(i)-center.z)<21)pad++;
     }
    }
    assert.ok(pad>=6);
    actions.step(a,180);
    const raised=new Box3().setFromObject(a.mesh);
    assert.ok(Math.abs(raised.min.y-bounds.min.y-a.lift)<1e-4);
    if(!a.door)assert.ok(raised.max.y<18+2*(335-36)/4-2.5);
    assert.equal(support.position.y,0);
    actions.reset();
   }
  }
 }finally{delete globalThis.document}
});

test('The solo drawer stores eight separate chassis with tyres, service, damage and an individual cooling clock',()=>{
 const box=new PracticeCase(),surfaces=freshLanes(),sessions=new Map();
 let active;
 for(const {id} of classes){
  const before=usedCar(id,{treatment:'sticky'});
  before.wheelTravel=3200+sessions.size;
  const s=changePair(before);
  s.tyres.advance(71,73,.21);
  s.wheelTravel=611+sessions.size;
  s.motorTemp=60+sessions.size;
  sessions.set(id,{s,temp:s.motorTemp});
  if(active)box.exchange(active,s);
  active=s;
 }
 const onTrack=active;
 box.advance(70);
 for(const {id} of classes){
  const {s,temp}=sessions.get(id);
  const old=box.preview(active,s.car,surfaces);
  assert.equal(old,s);
  assert.equal(old.motorTemp,temp);
  assert.equal(box.stored(active.car.id),undefined);
  assert.equal(box.stored(id),s);
  const restored=refitPractice(box.exchange(active,old),old.car);
  const expected=s===onTrack?temp:22+(temp-22)/Math.E;
  assert.ok(Math.abs(restored.motorTemp-expected)<1e-10,id);
  assert.equal(box.stored(id),undefined);
  for(const key of ['tyres','damage','mechanics','wheelTravel','s','started','clock','lapStart','lapOffs','offs','impacts','sparePair'])
   assert.deepEqual(restored[key],s[key],id+' '+key);
  assert.equal(restored.laps,s.laps);assert.equal(restored.otherLanes,s.otherLanes);
  assert.equal(restored.v,0);assert.equal(restored.wheelSpeed,0);
  assert.equal(spareFit(restored).wheelTravel,s.sparePair.wheelTravel);
  assert.notEqual(active.tyres,restored.tyres);
  active=restored;
 }
 box.clear();
 for(const {id} of classes)assert.equal(box.stored(id),undefined);
 const fresh=box.preview(active,tunedProfile('es24'),surfaces);
 assert.equal(fresh.clock,0);assert.equal(fresh.tyres.seconds,0);
 assert.equal(fresh.contact.lane,surfaces[active.index]);
});

test('Drawer previews do not consume a stored run or advance its journal when the pilot moves to another lane',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const box=new PracticeCase(),surfaces=freshLanes(),course=circuit(v.id);
  const a=new Session(0,tunedProfile('es32'),course,surfaces[0]);
  const trace=traceDrive(a);
  const b=box.preview(a,tunedProfile('prod24'),surfaces);
  box.exchange(a,b);
  const moved=changePracticeLane(b,7,surfaces);
  const preview=box.preview(moved,a.car,surfaces);
  assert.equal(preview.index,7);
  assert.equal(preview.started,false);
  assert.equal(preview.laps.length,0);assert.equal(preview.otherLaps,1);
  assert.equal(preview.contact.lane,surfaces[7]);
  assert.equal(box.stored('es32'),a);
  assert.ok(a.started);assert.equal(a.index,0);assert.equal(a.otherLanes,undefined);
  assert.equal(box.preview(b,a.car,surfaces),a);
  const restored=refitPractice(box.exchange(moved,preview),a.car);
  assert.equal(restored.otherLanes.get(0),a.laps);
  traceDrive(restored);
  const back=changePracticeLane(restored,0,surfaces);
  assert.equal(back.laps,a.laps);assert.equal(back.otherLaps,1);
  assert.equal(traceFor(back.laps[0]),trace);
  assert.equal(back.contact.lane,surfaces[0]);
 }
});

test('A parked car finishes its slide before the exchange, preserving repairs and the original gear set',()=>{
 const box=new PracticeCase(),surfaces=freshLanes();
 const a=usedCar('prod32'),b=box.preview(a,tunedProfile('es24'),surfaces);
 a.deslot();
 box.exchange(a,b);
 assert.ok(!a.loose&&!a.out&&!a.v&&!a.throttle);
 const old=box.preview(b,a.car,surfaces);
 const damage={...old.damage};
 // A new gear pair is fitted only on the restored Production chassis.
 const next=refitPractice(box.exchange(b,old),proposed(old,{spur:36}));
 assert.equal(next.mechanics.gear,0);
 assert.deepEqual(next.damage,damage);
 assert.equal(next.tyres.seconds,a.tyres.seconds);
 assert.equal(box.stored('es24'),b);
 assert.equal(b.tyres.seconds,0);assert.equal(b.clock,0);
});

test('Trying another frame and coming back restores the exact motor and settings for each chassis',()=>{
 for(const id of slots){
  const first=tunedProfile(id,'colour',{rotor:'z25',drive:'dc',carbon:'slot',shunts:'braid',clearance:.65});
  const drafts=new Map(),initial=JSON.stringify(first.setup);
  if(id==='es32')assert.equal(first.setup.rotor,'z25');
  for(const other of frameOptions(first,drafts)){
   if(other===first)continue;
   const adjusted=tunedProfile(id,other.tyres,{...other.setup,clearance:.95},other.shell);
   const back=frameOptions(adjusted,drafts).find(p=>p.setup.frame===first.setup.frame);
   assert.equal(back,first);
   assert.equal(JSON.stringify(back.setup),initial);
   const again=frameOptions(back,drafts).find(p=>p.setup.frame===other.setup.frame);
   assert.equal(again,adjusted);
   assert.equal(again.setup.clearance,.95);
  }
  assert.equal(drafts.size,frameList(id).length);
  assert.notEqual(frameOptions(first,new Map()).find(p=>p!==first)?.setup.clearance,.95);
 }
});

test('Practice panels follow the mounted setup on every lane without losing a serviced lap or an incident',()=>{
 for(const {id} of venues.filter(v=>!v.plan)){
  const course=circuit(id),bank=freshLanes(),stats=pilotStats(statsStorage());
  const first=laneIndex(course.lanes,course),second=laneIndex(1,course);
  const car=()=>tunedProfile('prod32','black');
  let s=new Session(first,car(),course,bank[first]);
  const cross=(time,mixed=false)=>{
   s.started=true;s.clock+=time;s.lapStart=s.clock-time;s.lapOffs=1;
   s.s=s.track.length-.0001;s.v=s.wheelSpeed=3;
   practiceTick(s,.2,.55,0,mixed);stats.drive(s,'solo');
  };
  const rows=()=>timingRows({own:s,course}).rows;
  const wall=()=>boardRows(id,s,[],[],false);
  cross(4,true);
  assert.equal(rows()[0].second,'Сервис');assert.equal(rows()[0].best,false);
  assert.equal(wall().at(-1).best,'—');
  cross(5);cross(5.0001);
  assert.ok(rows()[0].best&&rows()[1].best&&!rows()[2].best);
  assert.equal(wall().at(-1).best,'5,000');
  s=refitPractice(s,tunedProfile('prod32','colour'));
  assert.equal(rows()[0].second,'Другая сборка');assert.equal(wall().at(-1).best,'—');
  assert.equal(wall().at(-1).last,'5,000');
  const log=()=>practiceJournal(s,'Гость');
  assert.equal(log().current,2);assert.equal(journalRows(log(),0,false,2).length,0);
  cross(3,true);cross(6.125);
  assert.equal(rows()[0].best,true);assert.equal(wall().at(-1).best,'6,125');
  s=changePracticeLane(s,second,bank);cross(6);
  assert.equal(wall().at(-1).best,'6,125');
  s=refitPractice(s,car());
  assert.equal(wall().at(-1).best,'5,000');
  assert.equal(wall()[0].best,'—');cross(6.5);
  s=changePracticeLane(s,first,bank);cross(5.7);
  const book=log();
  assert.equal(book.current,1);assert.equal(book.builds.length,2);
  assert.match(book.builds[0].label,/Чёрная/);assert.match(book.builds[1].label,/Цветная/);
  assert.deepEqual(journalRows(book,book.selected,true,1).map(l=>l.index),[2,3,6,1]);
  assert.deepEqual(journalRows(book,book.selected,false,2).map(l=>l.index),[5,4]);
  assert.equal(rows()[0].second,'+0,700');
  const csv=journalCSV(book).split('\r\n');
  assert.equal(csv.length,9);assert.ok(csv[0].includes('Сборка на финише'));
  assert.ok(csv[1].includes('Цветная')&&csv[1].endsWith('"0,000"'));
  assert.ok(csv.at(-1).includes('Чёрная')&&csv.at(-1).endsWith('"0,700"'));
  assert.ok(csv.at(-3).endsWith('""'));
  const r=statReport(stats.book(id,s.car.id),course.lanes,'solo');
  assert.equal(r.laps,8);assert.equal(r.timed,6);
  assert.equal(r.rows.at(-1).best.ms,5000);
  assert.equal(journalCSV(practiceJournal(s,'Гость',true)).split('\r\n')[0].includes('Сборка'),false);
 }
});

test('Practice build identity survives telemetry eviction, drawer storage and identical refits',()=>{
 const box=new PracticeCase(),surfaces=freshLanes(),course=circuit('orsk');
 const original=tunedProfile('es32');
 let s=new Session(3,original,course,surfaces[3]);
 traceDrive(s,26);
 const edit=tunedProfile('es32',undefined,{...original.setup,ballast:2});
 s=refitPractice(s,edit);
 traceDrive(s,1,true);traceDrive(s);
 const b=box.exchange(s,new Session(4,tunedProfile('g7'),course,surfaces[4]));
 s=refitPractice(box.exchange(b,s),tunedProfile('es32'));
 traceDrive(s);
 const book=practiceJournal(s,'Гость');
 assert.equal(book.current,1);assert.equal(book.builds.length,2);
 assert.match(book.builds[1].label,/Балласт.*2/);
 const stock=journalRows(book,0,true,1);
 assert.equal(stock.length,27);assert.ok(stock.some(l=>!l.trace));
 assert.equal(journalRows(book,0,false,2).length,2);
 assert.equal(lapStats(journalRows(book,0)).count,29);
});

import {lapSetup,recordSetup} from './lap-setup.js';

test('Even long practices with every individual setup adjustment keep concise choices and a full CSV',()=>{
 for(const {id} of classes){
  const car=tunedProfile(id),session=new Session(3,car),seen=new Set();
  function add(profile){
   const key=lapSetup(profile).key;
   if(seen.has(key))return;
   seen.add(key);
   const lap={time:4+seen.size/100};
   recordSetup(lap,profile);session.laps.push(lap);
  }
  add(car);
  for(const [key,[,options]] of Object.entries(catalogue(id,car.setup))){
   for(const candidate of options.slice(1))add(tunedProfile(id,car.tyres,{...car.setup,[key]:candidate}));
  }
  if(id==='prod32')add(tunedProfile(id,'colour'));
  for(const shell of [1,2])add(tunedProfile(id,car.tyres,car.setup,shell));
  const book=practiceJournal(session,'Пилот'),csv=journalCSV(book);
  assert.equal(book.builds.length,seen.size);
  assert.equal(csv.split('\r\n').length,1+seen.size);
  assert.doesNotMatch(csv,/undefined|NaN|\[object/);
  const labels=book.builds.map(b=>b.label);
  assert.ok(labels.every(v=>v.length>0&&v.length<=72));
  assert.equal(new Set(labels).size,labels.length,id);
 }
});

// Treat display refresh as a way to group fixed ticks, not as the input clock.
test('Digital throttle preserves short taps, overlap and partial travel at seven frame rates for every class',()=>{
 const events=[
  [7,'KeyZ',true],[39,'Space',true],[66,'Pointer',true],[85,'Space',false],
  [102,'Pointer',false],[113,'KeyX',true],[126,'KeyZ',false],[151,'KeyX',false],
  [251,'Space',true],[264,'Space',false],[518,'KeyV',true],[630,'KeyV',false],
  [812.5,'KeyZ',true],[827,'KeyZ',false]
 ];
 function replay(id,rise,hz){
  const k=new StagedThrottle({}),s=new Session(3,tunedProfile(id),circuit('orsk'));
  k.select('orsk',4);k.setRise(rise);
  const demands=[],samples=[];
  let index=0,previous=0,credit=0;
  for(let f=1;f<=hz;f++){
   const now=f*1000/hz;
   while(index<events.length&&events[index][0]<=now){
    const [when,code,down]=events[index++];
    if(down)k.press(code,when);else k.release(code,when);
   }
   credit+=(now-previous)/1000;previous=now;
   while(credit+1e-12>=dt){
    const target=k.at(now-(credit-dt/2)*1000);
    demands.push(target);samples.push(k.sample(target,dt));
    s.tick(k.level,.55,0);
    credit=Math.max(0,credit-dt);
   }
  }
  assert.equal(samples.length,240);
  assert.equal(demands[0],0);assert.equal(demands[21],1);
  assert.equal(demands[25],.3);assert.equal(demands[32],.55);
  assert.equal(demands[59],0);assert.equal(demands[60],1);assert.equal(demands[64],0);
  assert.equal(k.gas,0);assert.equal(k.level,0);
  return {samples,v:s.v,s:s.s,clock:s.clock,offs:s.offs,motor:s.motorTemp,wear:s.tyres.loss};
 }
 for(const {id} of classes)for(const rise of [0,400]){
  const expected=replay(id,rise,240);
  for(const hz of [5,30,60,75,120,144])assert.deepEqual(replay(id,rise,hz),expected,id+' '+hz+' Hz');
 }
});

test('Digital throttle cancels pending edges and ramp travel at pause, lane switch or focus loss',()=>{
 const k=new StagedThrottle({});k.select('orsk',4);k.setRise(300);
 k.press('Space',10);k.release('Space',44);
 k.press('Pointer',49);k.press('KeyX',51);k.release('Pointer',55);
 assert.equal(k.at(9.999),0);
 assert.equal(k.at(10),1);assert.equal(k.sample(1,.15),.5);
 assert.equal(k.at(44),0);assert.equal(k.at(50),1);assert.equal(k.at(55),.55);
 k.press('KeyZ',60);k.release('KeyX',130);k.release('KeyZ',200);
 k.clear();
 assert.equal(k.level,0);assert.equal(k.at(160),0);assert.equal(k.gas,0);
 k.press('KeyV',253);k.select('orsk',3);assert.equal(k.at(254),0);
 // At an exact midpoint the new event applies on both peers.
 k.press('Space',300);
 assert.equal(k.at(300-1e-10),1);
});

test('SC54 gas edges split a packet at the tick of each tap, including after a slow frame',()=>{
 const create=()=>new HeatQueue([new Session(3),new Session(4)],0);
 const a=create(),b=create(),k=new StagedThrottle({});
 k.select('ufa',4);
 const local=[],sent=[];
 function drive(t){
  const packet=(limit,age)=>k.packet((t-age)*1000,limit,dt,0);
  a.submit(3,t,packet,.55,0,data=>{
   assert.ok(b.enqueue(3,data,t));sent.push(data);
   for(let j=0;j<data[0];j++)local.push(data[1]);
  });
  b.submit(4,t,0,.55,0,data=>assert.ok(a.enqueue(4,data,t)));
  a.drain();b.drain();
 }
 k.press('Space',10);k.release('Space',130);
 drive(.16);
 assert.equal(a.tick,38);
 for(let i=0;i<38;i++){
  const t=(i+.5)*dt;
  assert.equal(local[i],t>=.01&&t<.13?1:0);
 }
 // The next frame is 270 ms late. Its old edge must be neutral and
 // the new 50 ms press must survive the 250 ms catch-up boundary.
 k.press('Pointer',162);k.release('Pointer',178);
 k.press('KeyX',200);k.release('KeyX',250);
 drive(.43);drive(.45);
 assert.equal(a.tick,108);assert.equal(b.tick,108);
 assert.deepEqual(local.slice(38,48),Array(10).fill(0));
 assert.deepEqual(local.slice(48,60),Array(12).fill(.55));
 assert.ok(local.slice(60).every(v=>v===0));
 assert.ok(sent.every(data=>data.length===4&&data[0]>=1&&data[0]<=60));
 for(const field of ['s','v','clock','driveTravel','offs','motorTemp','laps'])
  assert.deepEqual(a.cars.map(s=>s[field]),b.cars.map(s=>s[field]));
});

test('Lap race journals account for the start approach and every crossing on every class and track',()=>{
 const ms=t=>Math.round(t*1000),fmt=t=>(t/1000).toFixed(3).replace('.',',');
 for(const {id} of venues.filter(v=>!v.plan)){
  const course=circuit(id);
  for(const [index,entry] of classes.entries()){
   const s=new Session(index,tunedProfile(entry.id),course);
   const heat=new BotHeat(s,[],3,1),gas=autoDriver(s,1.35,()=>.5);
   while(heat.countdown)heat.step(1,.55,0);
   assert.equal(s.clock,0);assert.equal(s.firstGas,undefined);assert.equal(s.firstLine,undefined);
   const delay=index%2?0:120;
   for(let i=0;i<delay;i++)heat.step(0,.55,0);
   heat.step(.3,.55,0);
   assert.equal(ms(s.firstGas),ms(delay*dt));assert.equal(s.firstLine,undefined);
   while(!s.started&&s.clock<10)heat.step(.3,.55,0);
   const first=s.lapStart,stamps=[];
   assert.equal(s.firstLine,first);assert.ok(first>s.firstGas);
   while(s.finish==null&&s.clock<120){
    heat.step(gas(heat.tick),.55,0);
    if(s.laps.length>stamps.length)stamps.push(ms(s.lapStart));
   }
   assert.equal(stamps.length,3);assert.ok(s.finish>0);
   const b=sprintJournal(s,'Гость'),split=b.split;
   assert.equal(split.elapsed,ms(s.finish));assert.equal(split.line,ms(first));
   assert.equal(split.line+split.full,split.elapsed);assert.ok(split.finished);
   assert.deepEqual(b.entries[0].rows.map(r=>r.elapsed),stamps);
   assert.equal(journalRows(b,0)[0].elapsed,split.elapsed);
   const csv=journalCSV(b).split('\r\n'),finish=sprintProtocol(heat,'Гость').split('\r\n').at(-1);
   assert.equal(csv.length,4);assert.ok(finish.includes('"Финиш";"'+fmt(split.elapsed)+'";"3"'));
   const last=csv.at(-1).split('";"');
   assert.deepEqual(last.slice(-5,-2),[split.gas,split.line,split.elapsed].map(fmt));
   assert.equal(last.at(-2),s.motorTemp.toFixed(1).replace('.',','));
   assert.equal(last.at(-1),s.tyres.clearance.toFixed(3).replace('.',',')+'"');
  }
 }
});

test('A paused sprint separates zero throttle, the first gas, the line and an incomplete lap',()=>{
 const s=new Session(3,tunedProfile('prod24')),heat=new BotHeat(s,[],5,1);
 const read=()=>sprintJournal(s,'Пилот').split;
 while(heat.countdown)heat.step(1,.55,0);
 assert.deepEqual(read(),{elapsed:0,gas:null,line:null,full:null,finished:false});
 heat.step(1,.55,0);assert.equal(read().gas,0);assert.equal(read().line,null);
 for(let i=0;i<48;i++)heat.step(.6,.55,0);
 const start=read();
 assert.ok(start.line>0&&start.line<start.elapsed);assert.equal(start.full,0);
 while(!s.laps.length&&s.clock<30)heat.step(.22,.55,0);
 assert.equal(s.laps.length,1);
 const elapsed=read().elapsed;
 for(let i=0;i<60;i++)heat.step(.22,.55,0);
 assert.equal(read().line,start.line);assert.equal(read().elapsed,elapsed+250);
 assert.ok(read().full>0&&read().full+read().line<read().elapsed);
 assert.equal(sprintJournal(s,'Пилот').entries[0].rows.length,1);
});

test('Race packets preserve a delayed first gas and every gate on both pilot journals',()=>{
 const make=()=>new HeatQueue([new Session(3),new Session(4)],2);
 const a=make(),b=make();
 for(let i=1;i<=360;i++){
  const t=i*.125;
  a.submit(3,t,.25,.55,0,p=>assert.ok(b.enqueue(3,p,t)));
  b.submit(4,t,i>4?.24:0,.55,0,p=>assert.ok(a.enqueue(4,p,t)));
  a.drain();b.drain();
  if(a.cars.every(s=>s.finish!=null))break;
 }
 for(const i of [0,1]){
  const own=sprintJournal(a.cars[i],'Гость',true),guest=sprintJournal(b.cars[i],'Гость',true);
  assert.ok(own.split.finished);assert.equal(own.split.gas,i?500:0);
  assert.equal(own.mode,'Гонка с друзьями');
  assert.deepEqual(own.split,guest.split);assert.equal(journalCSV(own),journalCSV(guest));
  assert.deepEqual(own.entries[0].condition.end,measurements(a.cars[i]));
  assert.equal(conditionCSV(own),conditionCSV(guest));
 }
});

test('Club finals put A ahead of B in the protocol, while Russian Production ranks all finalists together',()=>{
 for(const [russian,count] of [[false,8],[false,16],[true,16]]){
  const series=createSeries({course:'orsk',model:'prod24',russian,count,level:2,lane:2,qual:30,duration:60},cleanRun);
  const c=circuit('orsk'),car=tunedProfile('prod24');
  const records=()=>protocol(series).slice(1).split('\r\n').slice(1).map(s=>s.slice(1,-1).split('";"'));
  let expected;
  while(!series.done){
   const heat=new TimedHeat(series,c,car,series.groups.map(freshLanes),cleanRun);
   if(heat.phase==='final'&&!heat.round){
    assert.ok(records().every(row=>row.at(-1)===''));
    expected=series.groups[russian?1:0][0];
   }
   for(const [i,grid] of heat.grids.entries())for(const [k,s] of grid.entries()){
    s.started=true;s.s=(.25+.5*i-.01*k)*s.track.length;
    s.laps=[{time:5+s.pilotId*.01}];
   }
   heat.complete();
  }
  const order=finalRows(series);
  assert.equal(order[0].id,expected);
  const places=records().filter(row=>row.at(-1));
  assert.equal(places.length,count);
  for(const [i,r] of order.entries()){
   const row=places.find(row=>row[3]===r.name);
   assert.equal(row.at(-1),String(i+1));
   assert.equal(row[1],'8');
   assert.equal(row[2],String(i%8+1));
  }
 }
});

test('Cup distances account for carried fractions and the pit offset in live, completed and saved journals',()=>{
 const {series,next}=ruFixture('prod24'),storage={setItem(k,data){this.value=data},getItem(){return this.value}};
 const a=next();
 a.player.started=true;a.player.s=.75*a.player.track.length;
 a.player.clock=60;a.player.lapStart=55;
 a.complete();
 const b=next(),s=b.player;
 assert.equal(s.lapTime,5);
 s.laps=[{time:6.25},{time:5.25}];s.gateOffset=.11;s.s=.25*s.track.length+s.gateOffset;
 const live=tourJournal(b,0),csv=journalCSV(live);
 assert.equal(live.mode,'Финал А');
 assert.equal(tourJournal(b,8).mode,'Финал Б');
 assert.ok(Math.abs(live.entries[1].distance.gained-1.5)<1e-10);
 const [header,first,second,third]=csv.slice(1).split('\r\n').map(s=>s.slice(1,-1).split('";"'));
 assert.ok([first,second,third].every(row=>row.length===header.length));
 assert.deepEqual(first.slice(6,10),['','','','']);
 assert.deepEqual(first.slice(-4),['0,750','0,000','0,750','0,750']);
 assert.deepEqual(second.slice(-4),['1,500','0,750','0,250','2,250']);
 assert.deepEqual(third.slice(-4),['','','','']);
 b.complete();
 assert.ok(saveCup(series,series.groups.map(freshLanes),storage));
 const copy=loadCup(storage).series;
 for(const id of [0,8]){
  const saved=savedCupJournal(copy,id),end=tourJournal(b,id);
  assert.equal(end.mode,saved.mode);assert.equal(journalCSV(end),journalCSV(saved));
 }
 assert.equal(csv,journalCSV(savedCupJournal(copy)));
 assert.equal(journalRows(savedCupJournal(copy),-1).length,2);
 assert.ok(!journalCSV(savedCupJournal(copy,0,'qual')).includes('Неполный круг'));
});

test('Cup distance and group labels follow an eliminated pilot after the next stage begins',()=>{
 const {series,next}=ruFixture();
 for(let i=0;i<8;i++){
  const h=next();
  for(const s of h.sessions)if(s.pilotId>=8)s.laps=[{time:5}];
  h.complete();
 }
 assert.equal(series.phase,'final');
 const h=next();assert.ok(h.spectator);
 const a=tourJournal(h,0),b=tourJournal(h,8);
 assert.equal(a.mode,'Полуфинал А');assert.equal(b.mode,'Финал');
 assert.equal(a.entries.length,8);assert.equal(b.entries.length,1);
 assert.equal(journalCSV(a),journalCSV(savedCupJournal(series,0)));
 assert.equal(b.entries[0].distance.from,0);
 assert.equal(b.entries[0].distance.total,0);
});

import {careerJournal} from './lap-journal.js';

test('Career calendar separates qualifying from racing and retains the carried lap after a reload',()=>{
 const state=career.newCareer(),storage=layoutStorage();
 state.name='Искра';
 const {series,banks}=career.startCareer(state,'prod24',undefined,cleanRun);
 const course=circuit('ufa'),profile=career.careerCar(state,'prod32');
 const q=new TimedHeat(series,course,profile,banks,cleanRun);
 q.player.laps=[{time:4.0006},{time:4.6}];q.complete();
 const roads=series.groups.map(freshLanes);
 for(let i=0;i<8;i++){
  const h=new TimedHeat(series,course,profile,roads,cleanRun);
  h.player.laps=[{time:5.25+i/100}];h.player.started=true;
  h.player.s=(i===0?.75:.25)*h.player.track.length;
  h.complete();
  const result=career.checkpointCareer(state,series,roads);
  if(i<7)assert.equal(result,undefined);
  career.saveCareer(state,storage);
  const loaded=career.loadCareer(storage);
  const book=careerJournal(loaded,0,'final');
  assert.equal(book.saved.phase,'final');
  assert.equal(book.entries.length,i+1);
  assert.deepEqual(book.entries.map(e=>e.distance),tourJournal(h,0).entries.map(e=>e.distance));
  assert.equal(journalRows(book,-1).length,i+1);
  if(i===1)assert.equal(book.entries[1].distance.gained,.5);
  assert.equal(careerJournal(loaded,0,'qual').entries[0].rows[0].time,4001);
 }
 const result=state.results[0];
 assert.deepEqual(career.eventTimes(result.runs),{qualifying:4.001,racing:5.25,laps:8});
 assert.equal(result.laps,8);assert.equal(result.best,4.0006);
 assert.equal(careerJournal(state,1),null);
 assert.equal(careerJournal(state,55),null);
 const csv=career.careerProtocol(state).split('\r\n'),row=csv.find(s=>s.includes('"Искра"'));
 assert.ok(row.endsWith('"4,001";"5,250";"8";"4,001";"125";"395"'));
 assert.ok(csv.filter(s=>s.endsWith('"";"";"";"";"";""')).length===15);
 delete result.runs;
 assert.equal(careerJournal(state,0),null);
 assert.ok(career.careerProtocol(state).includes('"";"";"8";"4,001"'));
});

test('Eliminated career drivers keep just their own groups even when auto-completing the final',async()=>{
 const state=career.newCareer(),store=layoutStorage();
 state.results=[0,1,2].map(index=>({index,order:[],laps:4,best:5}));
 state.entries.april='es32';state.name='Пилот';
 const {series,banks}=career.startCareer(state,'es32',undefined,cleanRun);
 const course=circuit('anaconda'),car=career.careerCar(state,'es32');
 const q=new TimedHeat(series,course,car,banks,cleanRun);
 for(const [i,s] of q.sessions.entries())s.laps=[{time:!i?6:5}];
 q.complete();
 for(let i=0;i<8;i++){
  const semi=new TimedHeat(series,course,car,series.groups.map(freshLanes),cleanRun);
  for(const [id,s] of semi.sessions.entries())s.laps=id?[{time:5},{time:6}]:[{time:8}];
  semi.complete();
 }
 assert.ok(series.eliminated.includes(0));
 career.checkpointCareer(state,series,[freshLanes()]);
 const before=JSON.stringify(state);
 assert.equal(await career.finishFinal(state,course,()=>false,cleanRun),undefined);
 assert.equal(JSON.stringify(state),before);
 const final=await career.finishFinal(state,course,()=>true,cleanRun);
 const result=career.checkpointCareer(state,final,[]);
 assert.equal(result.place,16);
 assert.equal(career.checkpointCareer(state,final,[]),undefined);
 career.saveCareer(state,store);
 const copy=career.loadCareer(store),b=careerJournal(copy,3,'final');
 assert.equal(copy.balance,485);assert.equal(copy.xp,65);
 assert.deepEqual(b.saved.choices.map(o=>o.title),['Квалификация','Полуфинал Б']);
 assert.equal(b.saved.phase,'semi');assert.equal(b.entries.length,8);
 assert.deepEqual(journalRows(b,-1).map(l=>l.time),Array(8).fill(8000));
 assert.deepEqual(career.eventTimes(result.runs),{qualifying:6,racing:8,laps:8});
});

test('Exactly one previous season retains the original team sheet, journal and driver across each career',()=>{
 for(const category of ['adult','u14','u18']){
  const state=career.newCareer(category),store=layoutStorage();
  const fill=()=>{
   for(const event of career.meetingsFor(state))state.entries[event]='prod24';
   if(category!=='adult')state.omit='f132';
   state.results=career.scheduleFor(state).map(({count},index)=>({
    index,order:Array.from({length:count??16},(_,i)=>i),place:1,short:true,best:5,laps:1,
    xp:125,prize:395,runs:[{phase:'final',group:1,groups:2,round:0,lane:2,times:[5],score:{laps:1,part:.25}}]
   }));
  };
  state.name='Искра';fill();
  const protocol=career.careerProtocol(state),book=journalCSV(careerJournal(state,0));
  const rows=career.meetingsFor(state).map(event=>career.teamTable(state,event));
  assert.ok(career.nextSeason(state));
  state.name='Волна';
  career.saveCareer(state,store);
  const saved=career.loadCareer(store,category),archive=saved.previous;
  assert.equal(archive.name,'Искра');assert.equal(saved.results.length,0);
  assert.equal(career.careerProtocol(archive),protocol);
  assert.equal(journalCSV(careerJournal(archive,0)),book);
  assert.deepEqual(career.meetingsFor(archive).map(event=>career.teamTable(archive,event)),rows);
  assert.equal(careerJournal(saved,0),null);
  fill();assert.ok(career.nextSeason(state));
  assert.equal(state.previous.season,2);
  assert.equal(state.previous.previous,undefined);
  assert.equal(state.archives.length,2);
 }
});

import {raceOverlay} from './race-overlay.js';

test('The home camera label gets its full display time from the first rendered frame',t=>{
 const course=circuit('orsk');
 const pilot=n=>({index:laneIndex(n,course),laps:[],lapTime:0,car:{name:'ES-32'}});
 const own=pilot(8),rival=pilot(1);
 const fields={},el=id=>fields[id]??={hidden:true,style:{}};
 globalThis.document={getElementById:el,body:{classList:{remove(){}}}};
 let clock=30;
 t.mock.method(performance,'now',()=>clock);
 try{
  const overlay=raceOverlay(),draw=p=>overlay.draw(own,p,course,'pilot',false,()=>'',{});
  draw(own);assert.ok(el('viewStrip').hidden);
  overlay.show();draw(rival);clock+=5000;draw(rival);
  assert.ok(!el('viewStrip').hidden);assert.equal(el('watchLane').textContent,1);
  overlay.show();clock+=3500;draw(own);
  assert.ok(!el('viewStrip').hidden);assert.equal(el('watchLane').textContent,8);
  clock+=2799;draw(own);assert.ok(!el('viewStrip').hidden);
  clock+=2;draw(own);assert.ok(el('viewStrip').hidden);
  overlay.show();overlay.close();draw(own);assert.ok(el('viewStrip').hidden);
 }finally{delete globalThis.document}
});

import {conditionCSV,measurements,serviceText,stintCondition} from './stint-condition.js';

test('Stint readings keep both worn diameters and the hot finish before the free interval work',()=>{
 const {series,next}=ruFixture('prod24'),h=next(),s=h.player;
 s.tyres.advance(420,425,.32);s.motorTemp=60;
 Object.assign(s.damage,{brush:.38,body:.49,axle:.15});
 const before=measurements(s);
 assert.ok(before.left<before.right&&before.clearance<800);
 const live=tourJournal(h,0).entries.at(-1);
 assert.ok(live.live);assert.deepEqual(live.condition.end,before);
 h.complete();
 const entry=tourJournal(h,0).entries.at(-1);
 assert.deepEqual(entry.condition.end,before);
 assert.equal(entry.condition.start.temp,220);
 assert.match(serviceText(entry.condition),/правка щёток/);
 const n=next(),after=n.player.startReadings;
 assert.equal(after.left,before.left);assert.equal(after.right,before.right);
 assert.equal(after.gear,before.gear);assert.equal(after.axle,150);
 assert.equal(after.temp,381);assert.equal(after.body,0);assert.equal(after.brush,0);
 n.player.replaceTyres();n.complete();
 assert.deepEqual(entry.condition.end,before);
 const b=savedCupJournal(JSON.parse(JSON.stringify(series)));
 assert.deepEqual(b.entries[0].condition,entry.condition);
 assert.equal(conditionCSV(b),conditionCSV(tourJournal(n,0)));
 const csv=conditionCSV(b).split('\r\n');
 assert.equal(csv.length,3);assert.ok(csv.every(row=>row.split(';').length===csv[0].split(';').length));
 assert.ok(!/NaN|undefined/.test(conditionCSV(b)));
});

test('Tyre work bills only elapsed time, carries to the new lane and records replacement on the final tick',()=>{
 const {series,next}=ruFixture(),h=next(),s=h.player;
 s.tyres.advance(1560);s.damage.axle=.2;
 h.tick=h.limit-270;assert.ok(requestPit(h,s,'tyres',true));
 for(let i=0;i<120;i++)h.step(0,.55,0);
 const live=stintCondition(h,s);
 assert.equal(live.paid,500);assert.equal(live.left,2500);
 while(!h.results)h.step(0,.55,0);
 const a=series.pilots[0].history.at(-1).condition;
 assert.equal(a.paid,1125);assert.equal(a.left,1875);
 assert.equal(a.pending,'tyres');assert.deepEqual(a.end,live.end);
 const store=layoutStorage();
 assert.ok(saveCup(series,series.groups.map(freshLanes),store));
 const saved=loadCup(store);
 const second=new TimedHeat(saved.series,circuit(),s.car,saved.banks,cleanRun);
 const b=second.player;
 assert.equal(stintCondition(second,b).paid,0);
 second.tick=0;
 for(let i=0;i<449;i++)second.step(0,.55,0);
 assert.equal(measurements(b).clearance,a.end.clearance);
 second.step(0,.55,0);
 const paid=stintCondition(second,b);
 assert.equal(a.paid+paid.paid,3000);assert.equal(paid.left,undefined);
 assert.equal(paid.end.axle,200);assert.equal(paid.end.clearance,800);
 assert.equal(paid.continued,'tyres');
 assert.match(serviceText(paid),/Замена задних шин \(продолжение\)/);
 second.complete();
 assert.deepEqual(savedCupJournal(saved.series).entries.at(-1).condition,paid);
 const charges=protocol(saved.series).split('\r\n').map(s=>s.slice(1,-1).split('";"'))
  .filter(row=>row[3]===saved.series.pilots[0].name).map(row=>row[8]);
 assert.deepEqual(charges.slice(-2),['1,125','1,875']);
});

test('A club grid stop is not billed in advance and missing old readings are not filled from another run',()=>{
 const series=createSeries({course:'orsk',model:'f132',lane:2,count:8,level:1,qual:20,duration:20});
 const next=()=>new TimedHeat(series,circuit('orsk'),tunedProfile('f132'),[freshLanes()],cleanRun);
 next().complete();next().complete();
 const p=series.pilots[0];
 delete p.history.at(-1).condition;
 service(p);
 const h=next(),s=h.player;
 assert.equal(stintCondition(h,s).paid,0);assert.equal(stintCondition(h,s).left,3000);
 h.tick=0;
 for(let i=0;i<360;i++)h.step(0,.55,0);
 assert.equal(stintCondition(h,s).paid,1500);
 for(let i=0;i<360;i++)h.step(0,.55,0);
 h.complete();
 const b=savedCupJournal(series),rows=conditionCSV(b).split('\r\n');
 assert.equal(b.entries[0].condition,undefined);assert.equal(b.entries[1].condition.paid,3000);
 assert.match(rows[1],/Нет замеров/);assert.match(rows[2],/перед стартом/);
 assert.equal(rows[1].split(';').length,rows[2].split(';').length);
 assert.ok(!/NaN|undefined/.test(rows.join('')));
});

test('Every tyre-change split reconciles to 3000 ms, including half-millisecond boundaries',()=>{
 const {next}=ruFixture('prod24'),h=next(),s=h.player;
 s.tyres.advance(60);
 h.tick=0;
 const completed={...s,pitLog:[{job:'tyres',continued:true}],jobs:['tyres']};
 for(let ticks=1;ticks<3/dt;ticks++){
  const left=ticks*dt,charged=3-left;
  Object.assign(s,{clock:60,pitTime:60+left,servicing:'tyres',serviced:0,
   pitLog:[{job:'tyres',at:60-charged}]});
  const pause=stintCondition(h,s);
  s.serviced=charged;
  s.pitLog[0].billed=charged;
  const first=stintCondition(h,s);
  completed.serviced=left;
  const second=stintCondition(h,completed);
  assert.equal(first.paid,pause.paid);
  assert.equal(first.left,second.paid);
  assert.equal(first.paid+second.paid,3000);
 }
});

import {fieldService} from './run-readings.js';
test('The sprint clock, pit report and CSV count an unfinished job at the player finish',()=>{
 const c=circuit('orsk'),p=tunedProfile('prod24');
 const me=new Session(3,p,c),bot=new Session(6,p,c);
 bot.damage.axle=.2;bot.motorTemp=55;bot.tyres.advance(420);
 const start=measurements(bot),h=new BotHeat(me,[bot],5,1,cleanRun);
 h.tick=Math.round(25.325/dt);me.clock=bot.clock=25.325;
 assert.ok(requestPit(h,bot));
 for(let i=0;i<270;i++)h.step(0,.55,0);
 const paused=sprintJournal(bot,'Бот'),reading=paused.entries[0].condition;
 assert.equal(reading.paid,1125);assert.equal(reading.left,1875);
 assert.equal(reading.pending,'repair');
 assert.deepEqual(reading.start,start);
 assert.equal(reading.end.axle,200);assert.ok(reading.end.temp<start.temp);
 assert.match(conditionCSV(paused),/"Пауза"/);
 me.laps=Array.from({length:5},()=>({time:5.25}));me.finish=me.clock;
 const snap=sprintJournal(bot,'Бот',false,true);
 assert.match(conditionCSV(snap),/"На финише игрока"/);
 assert.ok(sprintProtocol(h,'Я').split('\r\n').some(r=>r.endsWith('"Сервис";"26,450";"0";"1,125"')));
 const held=conditionCSV(snap);
 for(let i=0;i<480;i++)h.step(0,.55,0);
 assert.equal(conditionCSV(sprintJournal(bot,'Бот',false,true)),held);
 assert.equal(bot.damage.axle,.2);assert.equal(bot.serviced,0);
});

test('Shared practice logs chronological visits separately from lap totals on a revisited lane',()=>{
 const h=practiceGroup(circuit('umelets'),0,2);
 const initial=h.player.index;
 const play=n=>{
  while(h.countdown)h.step(1,.55,0);
  for(let i=0;i<n;i++)h.step(0,.55,0);
 };
 const lap=time=>h.player.laps.push({time,offs:0});
 play(0);lap(5.5);
 h.player.damage.axle=.4;h.player.tyres.advance(400);h.player.motorTemp=65;
 assert.ok(requestPit(h,h.player));
 play(270);
 const first=practiceJournal(h.player,'Клуб',true),old=conditionCSV(first);
 assert.ok(h.rotate(h.next));
 const second=h.player.index;
 assert.equal(fieldService(h.player).paid,1125);
 play(3);
 assert.ok(h.rotate(initial));play(446);
 assert.equal(h.player.damage.axle,.4);
 const book=()=>practiceJournal(h.player,'Клуб',true);
 const visits=book().visits;
 assert.deepEqual(visits.map(v=>v.lane),[1,3,1]);
 assert.equal(visits[1].condition.left,1863);
 assert.equal(visits[2].condition.left,4);
 assert.equal(visits[2].condition.continued,'repair');
 assert.match(serviceText(visits[1].condition),/продолжение/);
 play(1);lap(4.5);
 assert.equal(h.player.damage.axle,0);assert.equal(h.player.tyres.seconds,0);
 assert.equal(visits[2].condition.end.axle,400);
 assert.ok(h.rotate(second));play(1);h.stop();
 const last=book();
 assert.deepEqual(last.entries.map(e=>e.rows.length),[2,0]);
 assert.deepEqual(last.visits.map(v=>v.rows.map(r=>r.time)),[[5500],[],[4500],[]]);
 assert.equal(last.visits[2].rows[0].index,2);
 const records=last.visits.map(v=>v.condition);
 assert.equal(records.reduce((n,c)=>n+c.paid,0),3000);
 assert.deepEqual(records.map(c=>c.jobs),[[],[],['repair'],[]]);
 for(const [i,c] of records.entries())if(i)assert.deepEqual(c.start,records[i-1].end);
 assert.equal(conditionCSV(first),old);
 assert.equal(conditionCSV(last).split('\r\n').length,5);
 assert.equal(journalCSV(last).split('\r\n').length,3);
 assert.ok(!conditionCSV(last).includes('Пауза'));
 assert.equal(book().visits.length,4);
});

test('Repeated lane changes never convert a pending repair into free work or extra milliseconds',()=>{
 const h=practiceGroup(circuit('ufa'),0,1);
 h.tick=0;h.player.damage.body=.12;
 assert.ok(requestPit(h,h.player));
 let cumulative=0;
 for(let i=1;i<=720;i++){
  h.step(0,.55,0);
  const c=fieldService(h.player);
  assert.equal(c.paid+c.left,3000);
  assert.equal(c.left,Math.round((720-i)*1000/240));
  if(i<720){
   assert.equal(h.player.damage.body,.12);
   assert.ok(h.rotate(h.next));h.tick=0;
   cumulative+=h.player.visits.at(-1).condition.paid;
   assert.equal(cumulative,c.paid);
  }
 }
 assert.equal(h.player.damage.body,0);
 const b=practiceJournal(h.player,'Тест',true);
 assert.equal(b.visits.length,720);
 assert.equal(b.visits.reduce((n,v)=>n+v.condition.paid,0),3000);
 assert.match(serviceText(b.visits.at(-1).condition),/продолжение/);
 assert.doesNotMatch(conditionCSV(b),/undefined|NaN|Infinity/);
});

test('A group service log names each operation once and stops adding time when driving resumes',()=>{
 const h=practiceGroup(circuit('kuznetsk'),0,1);
 const s=h.player;h.tick=0;
 let total=0;
 for(const [job,op] of Object.entries(operations)){
  if(!applicable(s.car,job))continue;
  s.mechanics[op.keys[0]]=.7;
  assert.ok(requestPit(h,s,job));
  for(let i=0;i<op.seconds*240;i++)h.step(0,.55,0);
  total+=1000*op.seconds;
  const c=practiceJournal(s,'Гость',true).visits[0].condition;
  assert.equal(c.paid,total);assert.ok(!c.pending);assert.equal(c.jobs.at(-1),job);
  assert.equal(c.jobs.filter(j=>j===job).length,1);
 }
 for(let i=0;i<120;i++)h.step(.3,.55,0);
 assert.deepEqual(fieldService(s),{paid:total,left:0});
});

test('Unnegotiated equal cars leave both motor readings blank, individual motors report their actual heat',()=>{
 for(const profile of [raceProfile('es24'),tunedProfile('es24')]){
  const cars=[new Session(3,profile),new Session(4,profile)],q=new HeatQueue(cars,5);
  // Use 8 seconds of steady trigger so the temperature change exceeds
  // the journal's 0.1 °C resolution.
  for(let i=1;i<=64;i++){
   for(const s of cars)assert.ok(q.enqueue(s.index,[30,.24,.55,0],i/8));
   q.drain();
  }
  const b=sprintJournal(cars[0],'Пилот',true);
  const c=b.entries[0].condition;
  const [header,row]=conditionCSV(b).split('\r\n').map(l=>l.split(';'));
  const n=header.findIndex(k=>k.includes('Температура мотора'));
  assert.ok(n>0);
  if(profile.kit){
   assert.equal(c.end.temp,Math.round(cars[0].motorTemp*10));
   assert.ok(c.end.temp>c.start.temp);
   assert.equal(row[n],'"22,0"');
   assert.notEqual(row[n+1],row[n]);
  }else{
   assert.equal(c.start.temp,null);assert.equal(c.end.temp,null);
   assert.deepEqual(row.slice(n,n+2),['""','""']);
  }
 }
});

function stockRoom(seats,older=-1,missing='stockHeat'){
 const all=seats.map((id,i)=>new RaceStart(i===0,id,seats));
 const [leader,...guests]=all;
 const messages=[];
 let now=0;
 leader.loaded(0);
 for(const peer of guests){
  const packet=peer.loaded(now)[0][1];
  if(peer.local===older)delete packet[missing];
  messages.push(...leader.receive(peer.local,packet,now+=3));
 }
 while(messages.length){
  const [id,packet]=messages.shift(),guest=all[seats.indexOf(id)];
  for(const [,echo] of guest.receive(leader.local,packet,now+=5))
   messages.push(...leader.receive(id,echo,now+=5));
 }
 return all;
}

test('Equal cars require unanimous support for heat even if the last seat is the only older client',()=>{
 for(let n=2;n<=8;n++){
  const seats=[3,6,0,7,5,4,2,1].slice(0,n);
  for(const old of [-1,...seats.slice(1)]){
   for(const stage of stockRoom(seats,old)){
    assert.equal(stage.stockHeat,old<0);
    assert.ok(stage.green&&stage.preciseGate&&stage.orderedHits&&stage.splitHeat);
    const q=new HeatQueue(seats.map(i=>new Session(i)),0);
    q.configure(stage);
    assert.throws(()=>q.configure(stage));
    for(const s of q.cars){
     assert.equal(!!s.stockMotor,old<0);
     assert.equal(s.runStart.values.temp,old<0?220:null);
     assert.equal(s.car.kit,undefined);
    }
   }
  }
 }
 const older=new RaceStart(false,3,[4,3]);
 const q=new HeatQueue([new Session(3),new Session(4)],0);
 assert.throws(()=>q.configure(older));
 older.loaded(0);older.receive(4,{t:'start'},5);q.configure(older);
 assert.equal(older.stockHeat,false);assert.ok(q.cars.every(s=>!s.stockMotor));
});

test('The class motor in a stock room follows the same heat and motion as the reference setup',()=>{
 const course=circuit('orsk'),[a,b]=stockRoom([1,4]);
 for(const {id} of classes)for(const colour of id==='prod32'?['colour','black']:['black']){
  const stock=raceProfile(id,colour),kit=tunedProfile(id,colour);
  const equal=new Session(1,stock,course),custom=new Session(1,kit,course);
  const queue=new HeatQueue([equal,new Session(4,stock,course)],0);
  queue.configure(a);
  const own=new HeatQueue([custom,new Session(4,kit,course)],0);
  own.configure(b);
  assert.equal(own.cars[0].stockMotor,undefined);
  assert.equal(stock.kit,undefined);
  assert.equal(equal.car,stock);
  assert.equal(equal.stockMotor.name,kit.kit.name);
  const gas=autoDriver(custom,1,()=>.5);
  for(let i=0;i<2400;i++){
   const input=gas(i);
   for(const s of [equal,custom])s.tick(input,.55,0);
   if(i%120===119){
    assert.equal(equal.motorTemp,custom.motorTemp,id+' heat');
    assert.equal(equal.v,custom.v,id+' velocity');
    assert.equal(equal.s,custom.s,id+' position');
   }
  }
  assert.ok(equal.motorTemp>22.1);
  assert.deepEqual(measurements(equal),measurements(custom));
  assert.equal(new Session(1,stock,course).stockMotor,undefined);
 }
});

test('Temperature in a negotiated stock room reduces pull and dynamic braking, then falls during a stop',()=>{
 const [rules]=stockRoom([1,3]);
 for(const car of classes){
  const hot=new Session(1,car),cold=new Session(1,car);
  const q=new HeatQueue([hot,cold],0);q.configure(rules);
  for(let i=0;i<30/dt;i++)hot.thermal(.72);
  const peak=hot.motorTemp;
  assert.ok(peak>32&&peak<100);
  hot.tick(.12,.55,0);cold.tick(.12,.55,0);
  assert.ok(hot.v<cold.v,car.id+' pull');
  for(const s of [hot,cold]){
   s.v=s.wheelSpeed=4;
   s.tick(0,.55,0);
  }
  assert.ok(hot.v>cold.v,car.id+' braking');
  const before=hot.motorTemp;hot.v=hot.wheelSpeed=0;
  for(let i=0;i<15/dt;i++)hot.thermal();
  assert.ok(hot.motorTemp>22&&hot.motorTemp<before);
  assert.equal(conditionData(hot).dims.find(([k])=>k==='Мотор')[1],
   '≈ '+(measurements(hot).temp/10).toFixed(1).replace('.',',')+' °C');
 }
});

test('The negotiated clock samples lap temperatures once and leaves earlier SC54 rooms blank',()=>{
 const course=circuit('ufa');
 for(const older of [-1,4]){
  const stages=stockRoom([3,4],older);
  const copies=stages.map(stage=>{
   const queue=new HeatQueue([3,4].map(i=>new Session(i,raceProfile('es24'),course)),2);
   queue.configure(stage);return queue;
  });
  const first=[];
  for(let n=1;n<280;n++){
   for(const q of copies){
    for(const car of q.cars)assert.ok(q.enqueue(car.index,[30,.24,.55,0],n/8));
    q.drain();
   }
   const s=copies[0].cars[0];
   if(s.laps.length&&!first.length)first.push(s.laps[0].temperature,s.laps[0].clearance);
   if(copies.every(q=>q.cars.every(s=>s.finish!=null)))break;
  }
  for(const i of [0,1]){
   const s=copies[0].cars[i],read=car=>sprintJournal(car,'Тест',true);
   const book=read(s),laps=book.entries[0].rows;
   assert.equal(laps.length,2);
   if(!i)assert.deepEqual([laps[0].temperature,laps[0].clearance],first);
   assert.equal(journalCSV(book),journalCSV(read(copies[1].cars[i])));
   assert.equal(laps.at(-1).clearance,measurements(s).clearance/1000);
   if(older<0){
    assert.ok(laps[0].temperature>=22&&laps[1].temperature>=laps[0].temperature);
    assert.equal(measurements(s).temp/10,laps[1].temperature);
   }else{
    assert.equal(s.motorTemp,22);
    assert.ok(laps.every(r=>r.temperature===null));
    assert.deepEqual(conditionData(s).dims.find(([k])=>k==='Мотор'),['Мотор','—']);
    assert.ok(journalCSV(book).split('\r\n').slice(1).every(row=>row.split(';').at(-2)==='""'));
   }
  }
 }
});

test('The bot revises its braking point for temperature, worn contacts and damaged braids before the next lap',()=>{
 for(const {id} of classes){
  const s=new Session(1,tunedProfile(id));
  s.track={length:60,pose:x=>({slope:0,k:x>=20&&x<22?1/.35:0})};
  s.clock=4;s.v=s.wheelSpeed=10;s.jobs=[];
  const go=autoDriver(s,2,cleanRun);
  let tick=960;
  function where(){
   for(let j=0;j<=180;j++){
    s.s=14+j/30;
    tick+=4;
    if(!go(tick))return 20-s.s;
   }
   assert.fail('No braking point for '+id);
  }
  const fresh=where();
  s.motorTemp=45;
  const warm=where();
  s.damage.brush=.35;
  const pickup=where();
  Object.assign(s.mechanics,{carbon:.74,collector:.67,gear:.7});
  const worn=where();
  assert.ok(worn>pickup&&pickup>warm&&warm>fresh,id);
  s.damage.brush=0;
  for(const job of ['brushes','collector','mesh']){
   assert.ok(overhaul(s.mechanics,s.car,job));s.jobs.push(job);
  }
  assert.equal(where(),warm);
  s.motorTemp=22;assert.equal(where(),fresh);
  assert.equal(s.laps.length,0);
 }
});

test('The release log keeps the first zero edge despite quick trigger corrections and excludes service gaps, marshals and contacts',()=>{
 const s=new Session(1,tunedProfile('es24'));
 let gas=.55;
 s.started=true;s.lapStart=0;s.clock=0;s.v=10;s.s=0;
 function step(next,dv=0,passed=true){
  const {s:from,v}=s;
  s.clock+=dt;s.v+=dv;s.s+=dt*(s.v+v)/2;
  traceTick(s,from,v,passed,0,next,null,.61);
  gas=next;
 }
 step(gas,0,false);
 const start=s.s;
 step(0,-.3);step(.1,-.15);step(0,-.45);step(.1,-.15);step(0,-.7);
 step(.8,.3);step(0,-.1);step(.7,.1);
 s.clock+=3;step(0,-1);
 step(.8,.1);s.out=1;step(0,-1);s.out=0;
 step(.8,.1);s.impacts++;step(0,-1);
 step(.8,.1);
 const second=s.s;
 step(0,-.85);
 while(s.s+.01<s.track.length)step(.5,.001);
 const lap={time:s.clock+dt};
 const from=s.s;s.clock+=dt;s.s=.01;
 traceTick(s,from,s.v,true,0,.4,lap,.61);
 const trace=traceFor(lap);
 assert.deepEqual(trace.lifts.map(p=>p.distance),[start,second]);
 assert.equal(trace.lifts[0].speed,36);
 assert.equal(trace.lifts[0].time,dt);
 assert.ok(trace.lifts.every(p=>p.brake===61));
 const lines=releaseCSV({lane:2,index:7,trace}).split('\r\n');
 assert.equal(lines.length,3);assert.ok(lines[1].endsWith('"36,0";"61"'));
});

test('A sprint replay retains each pilot’s last 24 complete laps plus the fastest, without changing the race',()=>{
 const car=tunedProfile('prod24'),course=circuit('umelets');
 const s=new Session(2,car,course),copy=new Session(2,car,course);
 const h=new BotHeat(s,[],30,2,cleanRun),go=autoDriver(s,1.5,cleanRun);
 h.tick=0;
 while(s.finish==null&&h.tick<80000){
  const gas=go(h.tick);
  copy.tick(gas,.55,0);h.step(gas,.55,0);
 }
 assert.equal(s.laps.length,30);
 assert.equal(copy.lapStart,s.finish);
 assert.equal(s.motorTemp,copy.motorTemp);
 assert.deepEqual(s.tyres,copy.tyres);
 const laps=sprintJournal(s,'Проверка').entries[0].rows;
 const best=s.laps.reduce((b,l)=>l.time<b.time?l:b);
 assert.ok(traceFor(best));
 assert.ok(laps.filter(l=>l.trace).length<=25);
 for(const l of laps.slice(-24)){
  assert.equal(l.trace.time.length,385);
  assert.equal(Math.round(l.trace.time.at(-1)*1000),l.time);
  assert.ok(l.trace.lifts.length>0);
 }
 assert.equal(JSON.stringify(s.laps).includes('lifts'),false);
});

test('Race and practice record identical lift distances, times and speeds on all five courses',()=>{
 for(const venue of venues.filter(v=>!v.plan)){
  const car=tunedProfile('es32'),course=circuit(venue.id);
  const a=new Session(3,car,course),b=new Session(3,car,course);
  const h=new BotHeat(a,[],2,2,cleanRun),go=autoDriver(a,1.5,cleanRun);
  h.tick=0;
  const releases=[];
  let last=0;
  while(h.tick<30000&&!a.finish){
   const gas=go(h.tick);
   if(a.started&&last>0&&!gas)releases.push([a.s,3.6*a.v,a.clock-a.lapStart]);
   practiceTick(b,gas,.55,0,false);h.step(gas,.55,0);
   last=gas;
  }
  assert.equal(a.laps.length,2);
  for(const [i,l] of a.laps.entries()){
   const t=traceFor(l);
   assert.deepEqual(t,traceFor(b.laps[i]));
   assert.ok(t.lifts.length);
   for(const p of t.lifts){
    assert.ok(releases.some(([x,v,time])=>x===p.distance&&v===p.speed&&Math.abs(time-p.time)<1e-10));
    assert.equal(p.brake,55);
   }
  }
 }
});

test('SC54 foreground polling keeps held keys during 300 ms frames without inventing input after focus loss or a freeze',()=>{
 const run=(period,poll,phase=0)=>{
  const a=new HeatQueue([new Session(3)],0),b=new HeatQueue([new Session(3)],0);
  const keys=new StagedThrottle({});
  keys.select('ufa',4);keys.press('KeyZ',0);
  const values=[];
  let now=0;
  function send(data){
   assert.ok(b.enqueue(3,data,now/1000));
   for(let j=0;j<data[0];j++)values.push(data[1]);
  }
  for(;now<=1800;now++){
   if(!(now%period)){
    const command=(limit,age)=>keys.packet(now-age*1000,limit,dt,0);
    assert.ok(a.exchange(3,now/1000,command,.55,0,send));
    b.drain();
    assert.equal(a.tick,b.tick);
   }else if(poll&&now%50===phase){
    const tick=a.tick,last=a.lastFrame;
    a.sampleKeys(3,now/1000,now,keys,.55,0,send);
    assert.equal(a.tick,tick);assert.equal(a.lastFrame,last);
   }
  }
  for(const k of ['s','clock','v','motorTemp','laps'])assert.deepEqual(a.cars[0][k],b.cars[0][k]);
  return values;
 };
 const fast=run(20,false);
 assert.equal(fast.length,432);assert.ok(fast.every(v=>v===.3));
 assert.ok(run(300,false).includes(0));
 for(const phase of [0,1,13,31,49])assert.deepEqual(run(300,true,phase),fast);

 const q=new HeatQueue([new Session(1)],0),k=new StagedThrottle({});
 k.select('orsk',4);k.press('Pointer',0);
 const sent=[],send=data=>{for(let i=0;i<data[0];i++)sent.push(data[1])};
 q.sampleKeys(1,.12,120,k,.55,0,send);
 assert.equal(sent.length,0);
 q.exchange(1,0,0,.55,0,send);
 for(let i=50;i<1000;i+=50)q.sampleKeys(1,i/1000,i,k,.55,0,send);
 assert.equal(q.lastFrame,0);assert.equal(q.tick,0);
 assert.equal(sent.length,60);assert.ok(sent.every(v=>v===1));
 assert.ok(q.exchange(1,1,1,.55,0,send,0,true));
 assert.ok(sent.slice(60).every(v=>v===0));
 k.clear();
 q.exchange(1,1.05,0,.55,0,send);
 q.sampleKeys(1,1.2,1200,k,.55,0,send);
 q.exchange(1,1.35,0,.55,0,send);
 assert.equal(sent.length,324);
 assert.ok(sent.slice(60).every(v=>v===0));
});

test('SC54 foreground samples keep actual edges and never consume a late green or released trigger twice',()=>{
 const q=new HeatQueue([new Session(1)],0),k=new StagedThrottle({});
 const sent=[],send=data=>{for(let i=0;i<data[0];i++)sent.push(data[1])};
 k.select('orsk',1);
 q.exchange(1,0,0,.55,0,send);
 k.press('Space',1010);k.release('Space',1125);
 q.sampleKeys(1,.15,1150,k,.55,0,send,.05);
 k.press('KeyX',1160);k.release('KeyX',1210);
 q.sampleKeys(1,.23,1230,k,.55,0,send,.05);
 q.exchange(1,.30,0,.55,0,send,.05);
 assert.equal(sent.length,72);
 for(const [i,gas] of sent.entries()){
  const t=(i+.5)*dt;
  assert.equal(gas,t>=.05&&t<.125?1:t>=.16&&t<.21?.55:0);
 }
});

import {drawDeck,throughRail} from './deck-view.js';
import {Frustum,Matrix4} from 'three';
test('All omitted deck triangles lie outside the lens including bridges, slot walls, the lap seam and Orsk signs',()=>{
 const camera=new PerspectiveCamera(38,16/9,.013,50);
 const clips=new Frustum(),point=new Vector3();
 const courses=venues.map(v=>circuit(v.id)).concat(buildCircuit(design(template(1,4))));
 for(const course of courses){
  const room=new Group();
  hall(room,null,course,null,true);
  room.rotation.y=.27;room.position.set(.9,-.6,.24);room.updateMatrixWorld(true);
  const surface=room.getObjectByName('running-surface'),lining=room.getObjectByName('slot-lining');
  const originals=groovedDeck(course.road,new MeshBasicMaterial(),course).children;
  for(const [i,m] of [surface,lining].entries()){
   const triples=mesh=>{
    const a=mesh.geometry.index.array,faces=[];
    for(let k=0;k<a.length;k+=3)faces.push((a[k]*65536+a[k+1])*65536+a[k+2]);
    return faces.sort((x,y)=>x-y);
   };
   assert.deepEqual(triples(m),triples(originals[i]));
  }
  let cut=0;
  const path=lane(0,course),station=pilotStation(course,0);
  for(const fraction of [0,.17,.42,.8,.999]){
   const at=fraction*path.length;
   camera.position.copy(room.localToWorld(new Vector3(station.x,.92,station.eyeZ)));
   if(fraction===.42)camera.position.copy(room.localToWorld(new Vector3(...path.at(at-.38)).add(new Vector3(0,.07,0))));
   camera.lookAt(room.localToWorld(new Vector3(...path.at(at))));
   camera.updateMatrixWorld();
   clips.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   drawDeck(room,camera,{enabled:false,needsUpdate:true},()=>{
    let strips=0;
    room.traverse(mesh=>{
     if(!Array.isArray(mesh.material))return;
     strips++;
     const {groups,index,attributes:{position}}=mesh.geometry;
     assert.ok(groups.length>=1&&groups.length<=4);
     // A skipped triangle must have all three vertices beyond a common
     // clipping plane, even if none of its corners is inside the view.
     const mask=new Uint8Array(position.count);
     for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      for(let j=0;j<6;j++)if(clips.planes[j].distanceToPoint(point)<0)mask[i]|=1<<j;
     }
     let k=0;
     const a=index.array;
     for(const g of [...groups,{start:index.count,count:0}]){
      assert.ok(g.start>=k&&g.start%3===0&&g.count%3===0);
      for(;k<g.start;k+=3){
       if(!(mask[a[k]]&mask[a[k+1]]&mask[a[k+2]]))assert.fail(course.id+' visible face '+k);
      }
      k+=g.count;
     }
    });
    if(strips){assert.equal(strips,course.id==='orsk'?9:7);cut++}
   });
  }
  assert.ok(cut>0,course.id);
 }
});
test('Shadow refresh and all-table views retain the complete track and failed draws restore materials and buffers',()=>{
 const room=new Group(),camera=new PerspectiveCamera(25,16/9,.025,50);
 hall(room,null,circuit('orsk'),null,true);
 const originals=[];
 room.traverse(m=>{if(m.isMesh)originals.push([m,m.material,m.geometry.groups,m.geometry.index,m.geometry.index?.version])});
 const full=()=>{
  for(const [mesh,material,groups,index,version] of originals){
   assert.equal(mesh.material,material);assert.equal(mesh.geometry.groups,groups);
   assert.equal(mesh.geometry.index,index);assert.equal(index?.version,version);
  }
  return 42;
 };
 const aim=(x,y,z)=>{camera.position.set(x,y,z);camera.lookAt(0,0,0);camera.updateMatrixWorld()};
 aim(0,23,.001);
 assert.equal(drawDeck(room,camera,{enabled:false},full),42);
 aim(.2,1.3,1.7);
 for(const map of [{enabled:true,autoUpdate:true},{enabled:true,needsUpdate:true}])drawDeck(room,camera,map,full);
 assert.throws(()=>drawDeck(room,camera,{enabled:true,autoUpdate:false},()=>{
  assert.ok(Array.isArray(room.getObjectByName('running-surface').material));
  throw Error('aborted frame');
 }),/aborted frame/);
 full();
});

test('SC54 replays foreground keyboard and pointer edges on both peers through a 750 ms frame gap',()=>{
 const keys=new StagedThrottle({});
 keys.select('ufa',4);
 const left=new HeatQueue([new Session(3)],0),right=new HeatQueue([new Session(3)],0);
 const sent=[];
 let time=0;
 const send=data=>{
  assert.ok(right.enqueue(3,data,time/1000));
  for(let i=0;i<data[0];i++)sent.push(data[1]);
 };
 function frame(ms){
  time=ms;
  const command=keys.changes.length||keys.level!==keys.gas?
   (limit,age)=>keys.packet(ms-age*1000,limit,dt,0):keys.gas;
  assert.ok(left.exchange(3,ms/1000,command,.55,0,send,0,false,keys));
  right.drain();
  assert.equal(left.tick,right.tick);
  assert.equal(left.tick,Math.floor(ms/1000/dt));
 }
 frame(0);
 keys.press('KeyZ',10);
 keys.press('Pointer',70);keys.release('Pointer',105);
 keys.press('KeyX',145);keys.release('KeyX',180);
 frame(400);
 time=500;left.sampleKeys(3,.5,500,keys,.55,0,send);
 keys.press('Space',575);keys.release('Space',630);
 keys.release('KeyZ',920);frame(1150);
 keys.press('KeyV',1230);frame(1660);frame(2260);
 for(const [i,v] of sent.entries()){
  const t=(i+.5)*dt*1000;
  const expected=t<10?0:t<70?.3:t<105?1:t<145?.3:t<180?.55:t<575?.3:
   t<630?1:t<920?.3:t<1230?0:.8;
  assert.equal(v,expected,'tick '+i);
 }
 for(const k of ['s','clock','v','motorTemp','laps','offs','driveTravel'])
  assert.deepEqual(left.cars[0][k],right.cars[0][k]);
});

test('SC54 only extends digital history for two uninterrupted focused frames with unchanged controls',()=>{
 function run(kind){
  const q=new HeatQueue([new Session(3)],0),keys=new StagedThrottle({}),samples=[];
  keys.select('orsk',4);
  const emit=p=>{for(let i=0;i<p[0];i++)samples.push(p[1])};
  q.exchange(3,0,0,.55,0,emit,0,false,kind==='first'?null:keys);
  if(kind==='blur')keys.clear();
  keys.press('Space',0);
  const interval=kind==='freeze'?.8:.5;
  const gas=kind==='menu'?0:kind==='analogue'?.7:(limit,age)=>keys.packet((interval-age)*1000,limit,dt,0);
  q.exchange(3,interval,gas,kind==='brake'?.6:.55,kind==='choke'?1:0,emit,
   kind==='late'?.3:0,false,['analogue','menu'].includes(kind)?null:keys);
  return samples;
 }
 assert.deepEqual(run('held'),Array(120).fill(1));
 assert.deepEqual(run('late'),[...Array(72).fill(0),...Array(48).fill(1)]);
 for(const kind of ['first','blur','menu','analogue','brake','choke','freeze']){
  const values=run(kind);
  assert.equal(values.length,kind==='freeze'?192:120,kind);
  assert.ok(values.slice(0,-60).every(v=>v===0),kind);
  assert.ok(values.slice(-60).every(v=>v===(kind==='menu'?0:kind==='analogue'?.7:1)),kind);
 }
});

test('Long keyboard travel fits a single slow frame and a background exchange cannot extend it',()=>{
 const q=new HeatQueue([new Session(3)],0),keys=new StagedThrottle({}),sent=[];
 keys.select('orsk',4);keys.setRise(1000);
 const emit=p=>sent.push(p);
 q.exchange(3,0,0,.55,0,emit,0,false,keys);
 keys.press('Space',0);
 q.exchange(3,.75,(n,age)=>keys.packet(750-age*1000,n,dt,0),.55,0,emit,0,false,keys);
 assert.equal(q.sent(3),180);assert.equal(sent.length,45);
 for(const [i,p] of sent.entries()){
  assert.equal(p[0],4);assert.ok(Math.abs(p[1]-(i+1)/60)<1e-10);
 }
 sent.length=0;
 q.exchange(3,1.8,1,.55,0,emit,0,true,keys);
 assert.ok(sent.length&&sent.every(p=>p[1]===0));
 assert.equal(q.lastFrame,.75);
});

test('The local room report counts only held digital input and neutral ticks really sent before recovery',()=>{
 const q=new HeatQueue([new Session(3)],0),keys=new StagedThrottle({});
 const sent=[];
 keys.select('ufa',4);keys.press('KeyZ',0);
 function frame(t){
  const read=(n,age)=>keys.packet((t-age)*1000,n,dt,0);
  q.exchange(3,t,read,.55,0,data=>sent.push(data),0,false,keys);
 }
 frame(.05);frame(.2);assert.equal(q.inputDelay,undefined);
 frame(.7);assert.equal(q.inputDelay.neutral,0);
 assert.ok(Math.abs(q.inputDelay.peak-.5)<1e-8);
 frame(1.5);
 assert.equal(q.inputDelay.neutral,132);
 assert.equal(q.inputDelay.neutral,sent.reduce((n,[k,v])=>v?n:n+k,0));
 keys.release('KeyZ',1530);frame(2.4);
 keys.clear();frame(3.35);
 assert.deepEqual(q.inputDelay,{peak:.8,neutral:132});
 assert.equal(new HeatQueue([new Session(3)],0).inputDelay,undefined);
});

test('The input report includes background protection while the same key remains down, without counting focus loss',()=>{
 const keys=new StagedThrottle({}),q=new HeatQueue([new Session(3)],0),out=[];
 keys.select('ufa',4);keys.press('KeyZ',0);
 function drive(t,background=false){
  const read=(n,age)=>keys.packet((t-age)*1000,n,dt,0);
  q.exchange(3,t,read,.55,0,data=>out.push(data),0,background,keys);
 }
 drive(.1);drive(.6);
 assert.equal(q.inputDelay.neutral,0);
 drive(1.7,true);drive(2.1,true);drive(2.45);
 const cut=out.reduce((sum,[n,v])=>sum+(v?0:n),0);
 assert.ok(cut>300);
 assert.equal(q.inputDelay.neutral,cut);
 keys.clear();drive(4,true);drive(4.5);
 assert.equal(q.inputDelay.neutral,cut);
});

import {matchDistance,alignLap,splitGaps,sampleTrace} from './compare-trace.js';
import {withRivals} from './lap-journal.js';

test('Cross-lane matching follows the same deck section through bridges, reversed tracks and custom grids',()=>{
 const tracks=venues.filter(v=>!v.plan).map(v=>circuit(v.id));
 for(const n of [4,6])for(const reverse of [true,false])tracks.push(buildCircuit(design({...template(1,n),reverse})));
 let largest=0;
 for(const course of tracks){
  const paths=Array.from({length:course.lanes},(_,i)=>lane(laneIndex(i+1,course),course));
  for(const [a,source] of paths.entries())for(const [b,target] of paths.entries()){
   const to=matchDistance(course,a+1,b+1),back=matchDistance(course,b+1,a+1);
   assert.equal(to(0),0);assert.equal(to(source.length),target.length);
   let last=-1;
   for(let i=0;i<intervals;i+=4){
    const s=source.length*i/intervals,t=to(s);
    assert.ok(t>last&&Math.abs(back(t)-s)<1e-8);
    const p=source.groove(s),q=target.groove(t);
    const width=Math.hypot(...p.map((x,j)=>x-q[j]));
    assert.ok(Math.abs(width-course.pitch*Math.abs(a-b))<.002);
    largest=Math.max(largest,Math.abs(t-target.length*i/intervals));last=t;
   }
  }
 }
 assert.ok(largest>1);
});

test('Comparison samples keep measured throttle steps and sum to the finish delta without touching either log',()=>{
 const course=circuit('umelets');
 const read=(n,count)=>{
  const s=new Session(laneIndex(n,course),tunedProfile('prod24'),course);
  traceDrive(s,count);
  return practiceJournal(s,'Гость').entries[0].rows;
 };
 const [lap,next]=read(1,2),[other]=read(8,1);
 const originals=structuredClone([lap,next,other]);
 const ref=alignLap(course,lap,{...other,pilot:'=Гость'});
 assert.equal(alignLap(course,lap,next),next);
 assert.equal(ref.trace.metres[0],0);
 assert.equal(ref.trace.metres[intervals],other.trace.length);
 const gaps=splitGaps(lap.trace,ref.trace);
 assert.equal(gaps.length,24);
 assert.equal(gaps.reduce((s,p)=>s+p.gap,0),lap.time-other.time);
 const point=ref.at(71.37);
 const raw=sampleTrace(other.trace,point.distance*intervals/other.trace.length);
 assert.equal(point.time,raw.time);assert.equal(point.speed,raw.speed);
 assert.equal(point.gas,other.trace.gas[Math.round(point.distance*intervals/other.trace.length)]);
 const csv=traceCSV(lap,ref).split('\r\n');
 assert.equal(csv.length,386);
 assert.match(csv[0],/Дорожка сравнения/);
 assert.ok(csv.at(-1).includes('"\'=Гость";"8";"'+other.trace.length.toFixed(3).replace('.',',')+'"'));
 assert.deepEqual([lap,next,other],originals);
});

test('Rival menu includes recorded laps by lane and speed, excluding self, mixed laps and other venues or classes',()=>{
 const course=circuit('orsk');
 const main=new Session(0,tunedProfile('es32'),course),guest=new Session(2,main.car,course);
 const different=new Session(1,tunedProfile('prod32'),course),away=new Session(3,main.car,circuit('umelets'));
 const old=new Session(4,main.car,course);
 for(const s of [main,different,away,old])traceDrive(s);
 traceDrive(guest,3);traceDrive(guest,1,true);
 guest.otherLanes=new Map([[old.index,old.laps]]);
 const field=[main,different,guest,away];
 const find=book=>withRivals(book,main,field,s=>s===guest?'Вираж':'Нет').rivals;
 const match=find(practiceJournal(main,'Пилот',true));
 assert.equal(match.length,2);
 assert.ok(match.every(p=>p.name==='Вираж'));
 assert.deepEqual(match.find(r=>r.lane===laneNumber(4,course)).rows.map(r=>r.index),[1]);
 const [now]=find(sprintJournal(main,'Пилот'));
 assert.equal(now.lane,laneNumber(2,course));
 assert.deepEqual(now.rows.map(r=>r.time),guest.laps.slice(0,3).map(l=>Math.round(l.time*1000)).sort((a,b)=>a-b));
 assert.equal(now.rows[0].trace,traceFor(guest.laps[now.rows[0].index-1]));
});

test('Indexed workbench parts keep materials, normals and both detail levels within the buffer budget',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,p] of presets.entries())for(const active of [true,false]){
   const b=workbench(checkDesk(p),'Пилот',2,'blue',active);
   let bytes=0,triangles=0,grips=0;
   b.traverse(m=>{
    if(!m.isMesh)return;
    const {index,attributes:a}=m.geometry,levels=m.userData.rings;
    for(const attr of Object.values(a))bytes+=attr.array.byteLength;
    bytes+=index?.array.byteLength??0;
    triangles+=(levels?.wide??index?.count??a.position.count)/3;
    if(m.material.name!=='bench-fittings')return;
    assert.ok(a.normal.normalized&&a.normal.array instanceof Int16Array);
    assert.ok(index.array instanceof Uint16Array);
    assert.ok(index.array.every(i=>i<a.position.count));
    if(levels){
     assert.equal(index.count,levels.count+levels.wide);
     assert.equal(levels.wide%3,0);
     assert.ok(levels.count>levels.wide);
     assert.deepEqual(m.geometry.drawRange,{start:0,count:levels.count});
    }
    let grip=false;
    for(let i=0;i<a.normal.count;i++){
     const n=a.normal.getX(i)**2+a.normal.getY(i)**2+a.normal.getZ(i)**2;
     assert.ok(n===0||Math.abs(n-1)<.00006,'Invalid packed direction '+n);
     if(a.uv.getY(i)<-1.5)grip=true;
    }
    if(grip)grips++;
   });
   assert.equal(grips,active&&id!==2?10:0);
   assert.equal(b.fittings.length>0,active);
   // Include the second range of indices in the cap. No textures or cars.
   assert.ok(bytes<=(active?[3500000,3400000,1350000,4200000]:[1000000,920000,460000,1170000])[id]);
   assert.ok(triangles<=(active?[57848,57130,21574,66354]:[21352,19232,8690,24254])[id]);
  }
 }finally{delete globalThis.document}
});

test('Close-ups and gauges retain the full workbench surface after distant views and render errors',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const b=workbench(checkDesk(presets[1]),'Пилот',2,'blue',true);
  b.scale.setScalar(.001);b.updateMatrixWorld(true);
  const seat={bench:b},seats=new Map([[0,seat]]);
  const c=new PerspectiveCamera(55,16/9,.014,60);
  const check=wide=>{
   for(const mesh of b.fittings){
    const g=mesh.geometry,l=mesh.userData.rings;
    assert.equal(g.drawRange.start,wide?l.count:0);
    assert.equal(g.drawRange.count,wide?l.wide:l.count);
   }
  };
  c.position.z=3;c.updateMatrixWorld();
  assert.throws(()=>benchPass(seats,null,c,1080,seat,()=>{check(true);throw Error('interrupted pass')}),/interrupted pass/);
  check(false);
  c.position.z=.2;c.updateMatrixWorld();
  benchPass(seats,null,c,2160,seat,()=>check(false));
  const gauge=new OrthographicCamera(-.04,.04,.025,-.025,.002,.25);
  benchPass(seats,null,gauge,768,seat,()=>check(false));
  c.position.z=3;c.updateMatrixWorld();
  benchPass(seats,null,c,720,seat,()=>check(true));
  check(false);
 }finally{delete globalThis.document}
});

import {BenchZoom} from './bench-zoom.js';
test('Workbench zoom preserves the full cursor ray through every detent and restores the original frustum',()=>{
 const lens=new BenchZoom(),caster=new Raycaster();
 for(const [w,h] of [[810,920],[1260,720],[2160,910]]){
  const c=new PerspectiveCamera(55,w/h,.014,60);
  c.position.set(-.42,.51,1.08);c.lookAt(0,.203,0);c.updateMatrixWorld();
  const original=c.projectionMatrix.clone();
  for(const [u,v] of [[0,0],[1,1],[.051,.91],[.75,.41],[.5,.5]]){
   const pixel={x:2*u-1,y:1-2*v};
   caster.setFromCamera(pixel,c);
   const from=caster.ray.clone();
   for(const ratio of [1.01,1.6,2.1,100,1/1.5,.7,.01]){
    lens.scale(ratio,u,v);lens.apply(c,w,h);
    caster.setFromCamera(pixel,c);
    assert.ok(from.direction.distanceTo(caster.ray.direction)<1e-10);
    assert.ok(from.origin.equals(caster.ray.origin));
    assert.ok(lens.factor>=1&&lens.factor<=8);
   }
   assert.equal(lens.active,false);
   assert.ok(c.projectionMatrix.equals(original));
  }
 }
});

test('Moving an enlarged workbench respects the image boundaries and clears the offset on return',()=>{
 const lens=new BenchZoom(),c=new PerspectiveCamera(55,1,.014,60);
 lens.scale(5,.25,.6,true);
 assert.ok(Math.abs(lens.left-.15)<1e-12&&Math.abs(lens.top-.5)<1e-12);
 lens.pan(-50,30);
 assert.equal(lens.left,0);assert.equal(lens.top,.8);
 lens.scale(.5,1,0);
 assert.equal(lens.left,0);assert.equal(lens.top,.6);
 lens.pan(.5,-.5);
 assert.equal(lens.left,.2);assert.ok(Math.abs(lens.top-.4)<1e-12);
 for(const [w,h] of [[1000,800],[1680,708],[690,802]]){
  c.aspect=w/h;
  lens.apply(c,w,h);
  assert.ok(c.projectionMatrix.elements.every(Number.isFinite));
  assert.equal(c.view.enabled,true);assert.equal(c.view.width,w*lens.span);
 }
 lens.reset();lens.apply(c,690,802);
 assert.equal(c.view.enabled,false);
 assert.equal(lens.left+lens.top,0);
 assert.deepEqual(c.projectionMatrix,new PerspectiveCamera(55,690/802,.014,60).projectionMatrix);
});

test('Focusing a paint, supply or drawer on the desk keeps its exact selectable mesh in the close-up',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const c=new PerspectiveCamera(55,1,14,10000),ray=new Raycaster(),lens=new BenchZoom();
  for(const data of presets){
   const o=checkDesk(data),bench=workbench(o,'Пилот',2,'blue',true);
   bench.updateMatrixWorld(true);
   const group=benchTargets({bench,main:new Group(),spare:new Group()},null,o);
   const tools=group.items.filter(a=>a.lift<0||a.mesh.userData.tool?.label||a.mesh.userData.tool?.anchor);
   assert.equal(tools.length,[28,30,9,34][o.box]);
   const tall=o.box===3,look=new Vector3(0,tall?251:203,0);
   for(const w of [740,1260,1890]){
    const h=740;c.aspect=w/h;
    c.position.setFromSphericalCoords(Math.max(tall?1090:1000,300+1070/c.aspect)*.91,
     Math.PI/2-.35,-.22).add(look);
    c.lookAt(look);c.updateMatrixWorld();
    for(const a of tools){
     lens.reset();lens.apply(c,w,h);
     const original=a.pos.clone().project(c);
     lens.scale(5,(1+original.x)/2,(1-original.y)/2,true);lens.apply(c,w,h);
     const target=a.pos.clone().project(c);
     assert.ok(Math.abs(target.x)<.98&&Math.abs(target.y)<.96,a.action);
     ray.setFromCamera(target,c);
     assert.ok(group.pick(ray.ray)===a,a.action);
    }
   }
  }
 }finally{delete globalThis.document}
});

test('Only a magnified bench uses cursor depth and a failed pass cannot leave a render target bound',()=>{
 const lens=new BenchZoom(),scene={},camera={near:.014,far:60};
 let active,pass,calls=0,broken=false;
 const renderer={
  capabilities:{maxSamples:4},extensions:{has:()=>true},
  getDrawingBufferSize:v=>v.set(1620,915),
  setRenderTarget:rt=>{active=rt},
  render:obj=>{
   calls++;
   if(broken)throw Error('interrupted draw');
   if(obj!==scene){assert.equal(active,null);pass=obj.material.uniforms}
  }
 };
 const optics=makeOptics(renderer);
 lens.scale(6,.25,.8);
 for(const level of [0,1])optics.draw(scene,camera,level,0,lens);
 assert.equal(calls,2);assert.equal(pass,undefined);
 optics.draw(scene,camera,3,0,lens);
 assert.ok(pass.macro.value.distanceTo(new Vector3(.25,.2,1))<1e-10);
 assert.equal(pass.focus.value,0);
 lens.pan(-.3,.1);
 optics.draw(scene,camera,2,0,lens);
 assert.deepEqual(pass.macro.value.toArray(),[.5,.5,1]);
 assert.equal(pass.diffusion.value,false);
 lens.scale(.35,.25,.7);
 optics.draw(scene,camera,2,0,lens);
 assert.ok(pass.macro.value.z>0&&pass.macro.value.z<1);
 broken=true;
 assert.throws(()=>optics.draw(scene,camera,2,0,lens),/interrupted draw/);
 assert.equal(active,null);
 broken=false;
 optics.draw(scene,camera,3,.54);
 assert.equal(pass.macro.value.length(),0);assert.equal(pass.focus.value,.54);
 optics.dispose();
});

import {rollReading,placeRoll,rollCamera,wheelReading,withRunningPair,toothStep} from './bench-roll.js';

test('Bench roll turns the fitted gear pair without tyre wear and keeps every guide in the slot',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const plate=setupBlock(0,()=>null);plate.updateMatrixWorld(true);
  for(const id of slots)for(const [frame] of frameList(id)){
   const fixed=frameDrive(id,frame);
   for(const drive of fixed?[fixed]:['dc','bldc']){
    const p=tunedProfile(id,'black',{frame,drive}),wear=new TyreSet(id,p.setup);
    const model=displayCar(p,undefined,true),get=name=>model.getObjectByName(name);
    model.position.set(0,18.1,121);
    const label=[id,frame,drive].join(' ');
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,label+' '+a+' vs '+b);
    const angle=(a,b)=>{near(Math.sin(a),Math.sin(b));near(Math.cos(a),Math.cos(b))};
    const fresh=rollReading(p,wear,360).mm;
    for(const seconds of [0,1200]){
     wear.advance(seconds,seconds,.35);
     model.setWear(wear);
     const before=JSON.stringify(wear);
     const start=rollReading(p,wear,0);
     if(seconds)assert.ok(start.travel<fresh);
     near(start.travel,p.rollout/wear.ratio);
     placeRoll(model,start);
     const x0=model.position.x;
     for(const degrees of [137,360,0]){
      const r=rollReading(p,wear,degrees);
      placeRoll(model,r);
      near(model.position.x-x0,start.travel*degrees/360);
      const motor=degrees*Math.PI/180,axle=-motor/p.ratio;
      angle(get('rear-wheels').rotation.z,axle);
      angle(get('driven-gear').rotation.z,axle);
      for(const name of ['drive-pinion','armature'])angle(get(name).rotation.z,id==='f132'?-motor:motor);
      if(id==='f132')angle(get('front-wheels').rotation.z,-.001*r.mm/get('front-wheels').userData.radius);
      model.updateMatrixWorld(true);
      const blade=new Box3().setFromObject(get('guide-blade'),true);
      for(const x of [blade.min.x,blade.max.x])for(const z of [blade.min.z,blade.max.z]){
       const ray=new Raycaster(new Vector3(x,30,z),new Vector3(0,-1,0));
       assert.equal(ray.intersectObject(plate).length,0,label+' '+x+' '+z);
      }
     }
     assert.equal(JSON.stringify(wear),before);
    }
    releaseDisplay(model);
   }
  }
  releaseDisplay(plate);
 }finally{delete globalThis.document}
});

test('Running pair clears the bore throughout a turn and preserves the installed pitch and angle in the viewer',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const [id,options] of [
   ['es32',{}],['es32',{frame:'salon',module:.35,pinion:7}],['es24',{module:.3,pinion:6,spur:44}],
   ['prod24',{module:.35,cut:16,pinion:9,spur:42}],['prod24',{module:.4,pinion:9}],
   ['junior24',{module:.35,pinion:7,cut:15}],['prod32',{}],['prod32',{module:.35,pinion:7,cut:15,spur:43}],
   ['junior32',{module:.4,pinion:8,cut:16}],['g7',{module:.35,pinion:8,spur:35}]
  ]){
   const profile=tunedProfile(id,null,options),car=buildModel(id,'mint',false,'black',false,profile.setup);
   const p=gearDimensions(id,profile.setup),view=pairDisplay(car);
   const {shaftR}=car.getObjectByName('chassis').userData.outline;
   const bore=shaftR*car.getObjectByName('motor-assembly').userData.mm;
   for(const scene of [car,view.group]){
    const gear=scene.getObjectByName('teeth'),pin=scene.getObjectByName('drive-pinion');
    const pitch=pin.getWorldPosition(new Vector3()).sub(gear.parent.getWorldPosition(new Vector3())).multiplyScalar(1000);
    const axis=node=>node.localToWorld(new Vector3(0,0,1)).sub(node.getWorldPosition(new Vector3())).normalize();
    const rake=axis(gear).angleTo(axis(pin));
    assert.ok(Math.abs(rake-shaftAngle(id,profile.setup))<1e-6,id);
    const unit=gear.getWorldScale(new Vector3()).multiplyScalar(1000);
    const v=gear.geometry.attributes.position;
    let outer=0,clearance=Infinity,flange=Infinity,plate=Infinity,tyre=Infinity;
    for(let i=0;i<v.count;i++){
     // Sweep every vertex toward the drive shaft, including both
     // ends of the cone. The opposite half of its orbit is further away.
     const r=Math.hypot(v.getX(i),v.getY(i))*unit.y;
     const z=(v.getZ(i)+gear.position.z)*unit.z+Math.abs(pitch.z);
     if(id==='prod32'||id==='junior32'){
      // A rare small pinion can require a dished rim over the bush.
      // Check radial separation there, and full axial separation
      // from both the plate edge and the inner tyre shoulder.
      const station=sideGear.plane*unit.z+z;
      const lip=station-15.505*unit.z-.54;
      const radial=r-profile.wheels.spindle.bush.od/2-.54;
      flange=Math.min(flange,Math.max(lip,radial));
      plate=Math.min(plate,station-15.5*unit.z);
      tyre=Math.min(tyre,profile.wheels.edge-profile.wheels.rim.width-station);
     }
     outer=Math.max(outer,r);
     clearance=Math.min(clearance,(p.center-r)*Math.cos(rake)-z*Math.sin(rake)-bore);
    }
    assert.ok(flange>.07&&plate>.1&&tyre>.05,id+' seating '+[flange,plate,tyre]);
    assert.ok(clearance>.03,id+' bore '+clearance);
    assert.ok(Math.abs(outer-p.radius)<.04,id+' ground clearance');
   }
   view.dispose();
  }
 }finally{delete globalThis.document}
});

test('Tooth steps keep the exact pitch through a complete motor revolution in either direction',()=>{
 for(let n=6;n<=10;n++){
  let angle=0;
  for(let i=1;i<=n;i++){
   angle=toothStep(angle,n,1);
   assert.ok(Math.abs(angle-i*360/n)<1e-8);
  }
  assert.equal(angle,360);assert.equal(toothStep(angle,n,1),360);
  for(let i=0;i<n;i++)angle=toothStep(angle,n,-1);
  assert.equal(angle,0);assert.equal(toothStep(angle,n,-1),0);
  assert.ok(Math.abs(toothStep(toothStep(137,n,1),n,-1)-137)<1e-8);
 }
});

test('Isolated live pair keeps its phase on every bench, including Formula, and restores the car on a failed draw',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const row=new Group();
  row.scale.setScalar(.001);row.rotation.y=-1.87;row.position.set(1,.74,-2);
  const camera=new PerspectiveCamera(32,950/500,.002,60);
  for(const id of slots){
   const profile=tunedProfile(id),model=displayCar(profile,undefined,false,undefined,true);
   const wear=new TyreSet(id,profile.setup);
   row.add(model);model.position.set(0,18.1,121);
   model.showChassis(true);model.setWear(wear);
   placeRoll(model,rollReading(profile,wear,137));
   const phase=model.getObjectByName('drive-pinion').rotation.z;
   const snapshot=()=>{const result=[];model.traverse(o=>result.push(o.visible));return result};
   const before=snapshot();
   assert.throws(()=>withRunningPair(model,()=>{
    rollCamera(camera,model,row,1,id==='f132'?1.09:-1.32,.39,true,0,true);
    camera.updateProjectionMatrix();
    const names=[];
    model.traverseVisible(o=>{if(o.isMesh)names.push(o.name)});
    assert.ok(names.includes('teeth')&&names.includes('pinion')&&names.includes('grub'),id);
    assert.ok(!names.includes('hardware')&&!names.includes('tyres'));
    for(const name of ['drive-pinion','driven-gear']){
     const point=model.getObjectByName(name).getWorldPosition(new Vector3()).project(camera);
     assert.ok(Math.abs(point.x)<.54&&Math.abs(point.y)<.55&&Math.abs(point.z)<1,id+' '+name);
    }
    throw Error('draw interrupted');
   }),/draw interrupted/);
   assert.deepEqual(snapshot(),before);
   assert.equal(model.getObjectByName('drive-pinion').rotation.z,phase);
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});

test('Rear wheel close-ups follow either worn shoulder and keep the motor angle on a rotated bench',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const row=new Group();
  row.scale.setScalar(.001);row.rotation.y=-1.87;row.position.set(1,.74,-2);
  const camera=new PerspectiveCamera(32,950/500,.002,60);
  for(const id of slots){
   const profile=tunedProfile(id),model=displayCar(profile,undefined,false,undefined,true);
   const wear=new TyreSet(id,profile.setup);
   wear.advance(410,410,.86);
   const original=JSON.stringify(wear);
   row.add(model);model.position.set(0,18.1,121);
   model.showChassis(true);model.setWear(wear);
   const wheels=model.getObjectByName('rear-wheels');
   const {rim,edge}=wear.wheels;
   for(const name of ['tyres','rims','hubs']){
    const shader={...ShaderLib.standard,uniforms:{}};
    wheels.getObjectByName(name).material.onBeforeCompile(shader);
    const section=shader.uniforms.wheelSection.value;
    assert.ok(Math.abs(section.x*model.scale.z-edge)<1e-6);
    assert.ok(Math.abs(section.y*model.scale.z-rim.width)<1e-6);
    assert.ok(Math.abs(2*section.z*model.scale.y-rim.diameter)<1e-6);
   }
   for(const deg of [0,137,360]){
    placeRoll(model,rollReading(profile,wear,deg));
    const angle=wheels.rotation.z;
    for(const side of [-1,1]){
     const sample=wheelReading(wear,side);
     assert.equal(sample.diameter,2*(wear.freshRadius-(side<0?wear.leftLoss:wear.rightLoss)));
     assert.equal(sample.bed,side<0?wear.bedLeft:wear.bedRight);
     assert.equal(2*sample.wall+rim.diameter,sample.diameter);
     rollCamera(camera,model,row,1,side*.98,.31,false,side);
     camera.updateProjectionMatrix();
     const p=new Vector3(0,0,side*(edge-.35*rim.width)/model.scale.z);
     wheels.localToWorld(p).project(camera);
     assert.ok(Math.hypot(p.x,p.y)<1e-6&&Math.abs(p.z)<1,id);
     assert.equal(wheels.rotation.z,angle);
    }
   }
   assert.equal(JSON.stringify(wear),original);
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});

test('Bench roll tracks the moving axle and both gear centres on a rotated desk',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const row=new Group();
  row.scale.setScalar(.001);row.rotation.y=1.7;row.position.set(-2,.75,3);
  const camera=new PerspectiveCamera(32,16/9,.002,60);
  for(const id of slots){
   const p=tunedProfile(id),model=displayCar(p,undefined,false,undefined,true);
   const wear=new TyreSet(id,p.setup);
   wear.advance(1400,1400,-.55);model.setWear(wear);
   row.add(model);model.position.set(0,18.1,121);
   for(const degrees of [0,360]){
    placeRoll(model,rollReading(p,wear,degrees));
    for(const mesh of [false,true]){
     model.showChassis(mesh);
     const d=rollCamera(camera,model,row,1,mesh?1.26:.115,mesh?1.13:.072,mesh);
     camera.updateProjectionMatrix();
     const parts=mesh?['driven-gear','drive-pinion']:['rear-axle'];
     for(const name of parts){
      const point=model.getObjectByName(name).getWorldPosition(new Vector3());
      assert.ok(Math.abs(camera.position.distanceTo(point)-d)<.009);
      point.project(camera);
      assert.ok(Math.abs(point.x)<.4&&Math.abs(point.y)<.55&&Math.abs(point.z)<1,id+' '+name);
     }
    }
   }
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});

import {solderTag,tubeTag,shaftTag,caseTag} from './joint-finish.js';
import {rearCut,skirtCut} from './lexan.js';
import {cutLip} from './shell-fit.js';

test('Rear cut leaves the drive visible and wraps a continuous stripe around both radiused corners',()=>{
 for(const rival of [false,true]){
  const paint=new MeshBasicMaterial({side:DoubleSide}),stripe=new MeshBasicMaterial({side:DoubleSide}),edge=new MeshBasicMaterial({side:DoubleSide});
  const all=[];
  rearCut((m,g)=>all.push(new Mesh(g,m)),paint,stripe,edge,rival);
  const hits=(y,z)=>new Raycaster(new Vector3(-90,y,z),new Vector3(1,0,0)).intersectObjects(all);
  assert.equal(hits(8,0).length,0);
  assert.equal(hits(28,0).length,0);
  for(const sign of [-1,1]){
   assert.equal(hits(27.5,sign*34).length,0);
   assert.equal(hits(27.5,sign*38)[0].object.material,stripe);
   assert.equal(hits(12,sign*38.1).length,0);
   assert.equal(hits(12,sign*39.4)[0].object.material,paint);
   assert.equal(hits(12,sign*38.75)[0].object.material,stripe);
   assert.equal(hits(29.24,sign*12)[0].object.material,stripe);
  }
  for(const mesh of all){
   const {position,normal}=mesh.geometry.attributes;
   for(let i=0;i<position.count;i++){
    assert.ok(position.getX(i)>=-85&&Math.abs(position.getZ(i))<41);
    assert.ok(new Vector3().fromBufferAttribute(normal,i).length()>.99);
   }
   mesh.geometry.dispose();
  }
  for(const m of [paint,stripe,edge])m.dispose();
  const g=skirtCut([[-51,20,41],[-50,20,41]],rival);
  g.computeBoundingBox();
  assert.equal(g.boundingBox.min.y,20-cutLip);
  assert.equal(g.boundingBox.min.z,41-cutLip);
  g.dispose();
 }
});

test('Solder masks remain in their metal batches, heated tubes match the joints and clear cuts drop out at distance',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of slots){
   const p=tunedProfile(id),model=displayCar(p,undefined,false,undefined,true);
   const get=k=>model.getObjectByName(k);
   const edge=get('shell-liner'),material=edge.material;
   assert.ok(material.transparent&&!material.depthWrite&&material.forceSinglePass);
   assert.ok(material.opacity>0&&material.opacity<1);
   const state=benchDetail(model,2);
   assert.equal(edge.visible,false);
   state.restore();
   assert.equal(edge.visible,true);
   model.showChassis(true);assert.equal(edge.visible,false);
   const k=euroMounts(id,p.setup.frame);
   let solder=0,hot=0,cold=0;
   get('chassis').traverse(o=>{
    if(!o.isMesh)return;
    const {uv,position}=o.geometry.attributes;
    if(!uv)return;
    for(let i=0;i<uv.count;i++){
     if(uv.getX(i)===solderTag)solder++;
     if(uv.getX(i)!==tubeTag)continue;
     const z=Math.abs(position.getZ(i));
     const mask=uv.getY(i);
     assert.ok(mask>=0&&mask<=1);
     if(mask>.95){
      assert.ok(k.stations.some(p=>p.joints.some(a=>Math.abs(a-z)<.001)));
      hot++;
     }else if(!mask)cold++;
    }
   });
   assert.ok(solder>0,id);
   if(k)assert.ok(hot>0&&cold>0,id);
   else assert.equal(hot+cold,0);
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});

import {collectDust,displayCondition} from './mechanics.js';
test('Rubber deposits follow metres and the measured loss on each side, independent of tick size',()=>{
 const whole=newMechanics(),split=newMechanics();
 collectDust(whole,0,.4,.6);
 assert.deepEqual(whole,newMechanics());
 collectDust(whole,1700,.12,.08);
 for(let i=0;i<5000;i++)collectDust(split,1700/5000,.12/5000,.08/5000);
 assert.ok(whole.dustL>whole.dustR&&whole.dustR>.5&&whole.dustL<1);
 for(const side of ['dustL','dustR'])assert.ok(Math.abs(whole[side]-split[side])<1e-12);
 const old=newMechanics({gear:.6});
 assert.equal(old.dustR,0);assert.equal(old.dustL,0);
 assert.deepEqual(newMechanics({...old,dustL:-.1,dustR:NaN}),old);
 const capped=newMechanics({dustL:99,dustR:1});
 collectDust(capped,1e5,.1,.1);
 assert.equal(capped.dustL,1);assert.equal(capped.dustR,1);
});

test('A lane transfer, free axle, deslot, tyre swap or storage cannot wipe or add chassis dust',()=>{
 const lanes=freshLanes(),box=new PracticeCase();
 for(const {id} of classes){
  const s=new Session(3,tunedProfile(id),circuit(),lanes[3]);
  s.roll(20);s.tyres.advance(14);
  assert.equal(s.mechanics.dustL,0);
  const a=s.tyres.leftLoss,b=s.tyres.rightLoss;
  for(let i=0;i<850;i++)s.tick(.16);
  const expected=newMechanics();
  collectDust(expected,s.rollTravel,s.tyres.leftLoss-a,s.tyres.rightLoss-b);
  assert.ok(expected.dustL>0);
  const check=state=>{
   for(const side of ['dustL','dustR'])assert.ok(Math.abs(state.mechanics[side]-expected[side])<1e-12,id);
  };
  check(s);
  s.deslot();
  while(s.out)s.tick(1);
  check(s);
  const moved=changePracticeLane(s,4,lanes);
  check(moved);
  const swapped=changePair(moved);
  check(swapped);
  assert.equal(swapped.tyres.seconds,0);
  const other=new Session(4,tunedProfile(id==='g7'?'es24':'g7'),s.course,lanes[4]);
  box.exchange(swapped,other);box.advance(15);
  assert.equal(other.mechanics.dustL,0);
  check(box.preview(other,s.car,lanes));
  box.clear();
 }
});

test('Removing dust leaves tyre condition, lane rubber, heat, damage and pace unchanged',()=>{
 for(const course of ['ufa','umelets','orsk','kuznetsk','anaconda']){
  const profile=tunedProfile('es32');
  const a=new Session(2,profile,circuit(course)),b=new Session(2,profile,a.course);
  a.mechanics.dustL=.8;a.mechanics.dustR=.63;
  for(let i=0;i<4800;i++){a.tick(.16);b.tick(.16)}
  assert.ok(a.laps.length,course);
  assert.deepEqual(a.laps,b.laps);
  assert.deepEqual(a.damage,b.damage);
  assert.deepEqual(a.tyres,b.tyres);
  assert.deepEqual(a.contact.lane,b.contact.lane);
  for(const key of ['motorTemp','s','v','wheelTravel','clock'])assert.equal(a[key],b[key]);
  assert.ok(a.mechanics.dustL>b.mechanics.dustL);
 }
});

test('Paint scuffs follow the hit side independently of tyre spray and mirrored frame metal',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const profile=tunedProfile(id),s=new Session(3,profile);
   s.mechanics.dustL=.42;s.mechanics.dustR=.14;
   const car=buildModel(id,'mint',false,profile.tyres,false,profile.setup);
   let metal,paint;
   car.traverse(o=>{
    const m=o.material;
    if(m?.frameHand)metal=m;
    if(m?.customProgramCacheKey?.()==='paintedLexan'||m?.name==='f132-lexan')paint=m;
   });
   assert.ok(paint&&metal,id);
   assert.equal(metal.frameHand.value,id==='f132'?1:-1);
   assert.equal(paint.finishState,metal.finishState);
   const v=paint.finishState.value;
   car.setDamage(s.damage,s.mechanics);
   assert.deepEqual(v.toArray(),[.42,.14,0,0]);
   for(const side of [-1,1]){
    s.damage=intact();
    impact(s,8,-.65,side);
    const preview=displayCondition(s,true);
    car.setDamage(preview);
    assert.deepEqual([v.x,v.y],[0,0]);
    assert.ok(side>0?v.z>0&&v.w===0:v.w>0&&v.z===0);
    straighten(preview);car.setDamage(preview);
    assert.deepEqual(v.toArray(),[0,0,0,0]);
    car.setDamage(displayCondition(s));
    assert.deepEqual([v.x,v.y],[.42,.14]);
    assert.ok(v.z+v.w>0);
   }
   car.setDamage(intact());assert.deepEqual(v.toArray(),[0,0,0,0]);
  }
 }finally{delete globalThis.document}
});

import {panelAt,shellMotion} from './shell-motion.js';
import {factoryRadius} from './wheel-kit.js';

test('Shell motion uses the rear axle, closes at the gate and stays bounded across eight classes',()=>{
 for(const v of venues){
  const course=circuit(v.id);
  for(const entry of classes){
   const s=new Session(3,tunedProfile(entry.id),course);
   const still=shellMotion(s,s);
   assert.equal(still,0);
   s.damage.body=.8;s.damage.axle=1;
   let peak=0;
   for(const speed of [.12,.4,1,6,13,22]){
    s.v=s.wheelSpeed=speed;
    for(let i=0;i<320;i++){
     s.s=i/80;s.driveTravel=s.s;
     const mm=shellMotion(s,s);
     assert.ok(mm>=-.11&&mm<=.16,entry.id+' / '+v.id);
     peak=Math.max(peak,mm);
    }
    s.s=-1e-8;
    const before=shellMotion(s,s);s.s+=s.track.length;
    assert.ok(Math.abs(before-shellMotion(s,s))<1e-8);
   }
   assert.ok(peak>.06,entry.id);
   s.s=s.wheelbase+.08;
   assert.ok(panelAt(s,s.s)<1);
   const shown=shellMotion(s,s);
   s.driveTravel+=.037;
   assert.equal(shellMotion(s,s),shown);
   s.out=1;
   assert.equal(shellMotion(s,s),0);
   s.out=0;s.finish=11;
   assert.equal(shellMotion(s,s),0);
  }
 }
});

test('Slow preview follows actual wheel angle and normal race playback stays deterministic across refresh rates',()=>{
 for(const {id} of classes){
  const s=new Session(2,tunedProfile(id));
  s.damage.axle=1;
  const phase=Math.PI*factoryRadius(id)*.0005;
  assert.ok(shellMotion(s,s,phase)>.065,id);
  assert.ok(shellMotion(s,s,3*phase)<-.06,id);
  const hits=[];
  for(let n=0;n<960;n++){
   s.tick(.14);
   const before=[s.v,s.s,s.driveTravel,s.rollTravel,s.motorTemp,s.tyres.clearance];
   const halfway=shellMotion(s,playback(s,.5));
   if(n%7===0)for(const t of [0,.25,.5,.75,1])shellMotion(s,playback(s,t));
   assert.equal(shellMotion(s,playback(s,.5)),halfway);
   if(n%16===0)hits.push(halfway);
   assert.deepEqual([s.v,s.s,s.driveTravel,s.rollTravel,s.motorTemp,s.tyres.clearance],before);
  }
  assert.ok(hits.some(n=>n>.005));
 }
});

test('Moving the shell leaves the lens target, pickup, fixed pins and running gear untouched',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const profile=tunedProfile(id);
   const car=buildModel(id,'mint',false,profile.tyres,false,profile.setup);
   const get=k=>car.getObjectByName(k);
   const fixed=[car,get('chassis'),get('sill-pins'),get('guide-pickup'),get('rear-axle'),get('shadow')];
   if(get('front-axle'))fixed.push(get('front-axle'));
   let skin;
   car.traverse(o=>{
    if(o.material?.customProgramCacheKey?.()==='paintedLexan'||o.material?.name==='f132-lexan')skin=o;
   });
   assert.ok(skin,id);
   const m=newMechanics(),d=intact();
   const pos=o=>o.getWorldPosition(new Vector3()).toArray();
   car.setDamage(d,m);
   const before=fixed.map(pos),initial=pos(skin)[1];
   for(const height of [.09,-.02,.16,0]){
    car.setDamage(d,m,height);
    assert.ok(Math.abs(pos(skin)[1]-initial-height/1000)<1e-10,id);
    assert.deepEqual(fixed.map(pos),before);
   }
  }
 }finally{delete globalThis.document}
});

test('Gear wear adds a sideband at one axle revolution, independently of commutation and speaker mix',()=>{
 for(const {id} of classes){
  const s=new Session(1,tunedProfile(id));
  s.v=s.wheelSpeed=6;s.throttle=.92;
  const clean=carSound(s,s),a=spectrum(clean);
  assert.ok(a.toothTone>0&&a.mesh>0&&a.sideband===0);
  s.mechanics.gear=.95;
  const worn=carSound(s,s),b=spectrum(worn);
  assert.ok(b.mesh>a.mesh&&b.toothTone>a.toothTone&&b.sideband>0);
  assert.equal(clean.base,worn.base);
  assert.ok(Math.abs(worn.meshHz-b.sideHz-worn.base/s.car.ratio)<1e-8);
  assert.equal(a.harmonic,b.harmonic);
  const straight=spectrum({...clean,cut:0}),angle=spectrum({...clean,cut:16});
  assert.ok(straight.toothTone>angle.toothTone);
  assert.ok(spectrum({...clean,module:.3}).mesh<spectrum({...clean,module:.4}).mesh);
  overhaul(s.mechanics,s.car,'mesh');
  assert.deepEqual(spectrum(carSound(s,s)),a);
  s.damage.axle=.5;
  assert.ok(spectrum(carSound(s,s)).sideband>0);
  s.damage.axle=0;s.mechanics.collector=1;s.mechanics.bearing=.9;
  const wornMotor=spectrum(carSound(s,s));
  assert.ok(wornMotor.casing>a.casing);
  assert.equal(wornMotor.mesh,a.mesh);
  if(!clean.brushless)assert.ok(wornMotor.ring>a.ring);
  for(const rate of [22050,44100,48000,96000]){
   const high=spectrum({...worn,base:4100},rate);
   assert.equal(high.toothTone+high.sideband+high.mesh,0);
  }
 }
});

test('Chassis and spur scraping follow the mounted tyre and stop off slot',()=>{
 const s=new Session(5,tunedProfile('prod24'));
 s.v=s.wheelSpeed=8;
 assert.equal(carSound(s,s).floor,0);
 s.tyres.advance(4200);
 const worn=carSound(s,s);
 assert.equal(worn.floor,1);
 assert.equal(worn.spurRub,s.tyres.rub);
 s.deslot();
 const off=carSound(s,s);
 assert.equal(off.floor+off.spurRub,0);
 s.replaceTyres();s.loose=null;s.out=0;
 assert.equal(carSound(s,s).floor,0);
 const old=usedCar('prod32');
 old.tyres.advance(2820,2820,.15);
 const big=refitPractice(old,proposed(old,{spur:36}));
 big.v=big.wheelSpeed=6;
 assert.ok(big.tyres.rub>0);
 assert.equal(carSound(old,old).spurRub,0);
 assert.equal(carSound(big,big).spurRub,big.tyres.rub);
 big.replaceTyres();
 assert.equal(carSound(big,big).spurRub,0);
});

import {meshFit,meshReading,seatOffset,takeUp} from './mesh-fit.js';
import {meshEfficiency,binding as driveResistance} from './mechanics.js';
test('Axle gauge measures full runout and free travel for the fitted gear, including the inline crown',()=>{
 for(const {id} of classes)for(const module of [.30,.35,.40]){
  const p=tunedProfile(id,'black',{module}),m=newMechanics(),d=intact();
  const fit=meshFit(p,m,d);
  assert.ok(!fit.tight&&!fit.slack&&fit.pinion>0,id);
  const a=meshReading(fit,0),b=meshReading(fit,180);
  assert.equal(a.gap,fit.low);
  assert.equal(b.gap,fit.high);
  assert.equal(meshReading(fit,360).gap,a.gap);
  assert.equal(a.offset-b.offset,fit.runout);
  for(let n=0;n<=360;n++){
   const r=meshReading(fit,n),reverse=meshReading(fit,n,true);
   assert.ok(r.gap>=a.gap&&r.gap<=b.gap);
   assert.ok(Math.abs((r.rock-reverse.rock)*fit.pinion-r.gap)<1e-10);
   assert.ok(Math.abs(Math.hypot(r.offset,r.vertical)-fit.amplitude)<1e-10);
  }
  assert.ok(meshFit(p,m,d,.09).slack);
  assert.ok(meshFit(p,m,d,-.06).tight);
  const bent=meshFit(p,m,{...d,axle:1});
  assert.ok(bent.runout>fit.runout&&bent.low<fit.low&&bent.high>fit.high);
  assert.ok(meshFit(p,{...m,gear:.8},d).high>fit.high);
  assert.equal(meshReading(meshFit(p,m,{...d,axle:1},-.06),0).free,0);
 }
});
test('Axle gauge moves the real motor and rocks only the armature and pinion while the rear wheels are held',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const p=tunedProfile(id),model=displayCar(p,undefined,true),get=name=>model.getObjectByName(name);
   const pos=name=>get(name).getWorldPosition(new Vector3());
   const m=newMechanics(),d=intact(),fit=meshFit(p,m,d,.08);
   const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,id+' '+a+' vs '+b);
   const pin=pos('drive-pinion'),gear=pos('driven-gear'),rear=pos('rear-axle');
   const gauge=meshReading(fit,0);
   placeRoll(model,{gauge});
   near(pos('drive-pinion').x-pin.x,.08);
   near(pos('driven-gear').x-gear.x,gauge.offset);
   near(pos('rear-axle').distanceTo(rear),0);
   const angle=get('drive-pinion').rotation.z;
   placeRoll(model,{gauge:meshReading(fit,0,true)});
   near(angle-get('drive-pinion').rotation.z,(id==='f132'?-1:1)*gauge.free);
   near(get('armature').rotation.z,get('drive-pinion').rotation.z);
   near(get('rear-wheels').rotation.z,0);
   near(get('driven-gear').rotation.z,0);
   placeRoll(model,{gauge:meshReading(fit,180)});
   near(pos('driven-gear').x-gear.x,-gauge.offset);
   model.setDamage(d,m);model.setWheelTravel(0,0);
   near(pos('drive-pinion').distanceTo(pin),0);
   near(pos('driven-gear').distanceTo(gear),0);
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});
test('Motor seat adjustment affects reversal, coast, sound and wear, without repairing worn parts',()=>{
 const p=tunedProfile('es32'),s=new Session(0,p);
 const stock=newMechanics(),tight=newMechanics({motorSeat:-.05}),loose=newMechanics({motorSeat:.1});
 assert.equal(takeUp(s,2,dt),1);
 assert.equal(takeUp(s,-2,dt),1);
 s.mechanics=loose;
 assert.ok(takeUp(s,20,dt)<1);
 assert.equal(takeUp(s,20,dt),1);
 assert.equal(takeUp(s,0,dt),1);
 assert.equal(takeUp(s,20,dt),1);
 assert.ok(takeUp(s,-20,dt)<1);
 assert.equal(takeUp(s,1,dt/10),0);
 assert.ok(takeUp(s,-1,dt)>.89);
 afterService(s);
 assert.equal(s.meshFace,0);assert.equal(s.meshFree,0);
 assert.ok(driveResistance(tight,10)>driveResistance(stock,10));
 assert.equal(driveResistance(loose,10),driveResistance(stock,10));
 const worn=newMechanics({gear:.6});
 assert.equal(driveResistance({...worn,motorSeat:-.03},10),driveResistance(worn,10));
 assert.equal(meshEfficiency({...worn,motorSeat:-.03}),meshEfficiency(worn));
 assert.ok(carSound(s,s).gearWear>0);
 for(const m of [stock,loose,tight])runGear(m,p,s.tyres,50,.8,30,0);
 for(const m of [tight,loose]){
  assert.ok(meshEfficiency(m)<meshEfficiency(stock));
  assert.ok(m.gear>stock.gear);
  assert.equal(m.bearing,stock.bearing);
 }
 s.damage.axle=.24;
 const swap=changePair(s);
 assert.deepEqual(swap.mechanics,s.mechanics);
 const next=refitPractice(s,tunedProfile(p.id,'black',{spur:p.setup.spur+1}));
 assert.equal(next.mechanics.motorSeat,0);
 assert.equal(next.mechanics.gear,0);
 assert.ok(overhaul(loose,p,'oil'));
 assert.equal(loose.motorSeat,.1);
 assert.ok(overhaul(loose,p,'mesh'));
 assert.equal(loose.motorSeat,0);assert.equal(loose.gear,0);
 assert.equal(s.damage.axle,.24);
 assert.equal(seatOffset(NaN),0);
 assert.equal(seatOffset(-.0001),0);
 assert.equal(newMechanics({motorSeat:-.027}).motorSeat,-.03);
 assert.equal(newMechanics({motorSeat:-4}).motorSeat,-.06);
 assert.equal(newMechanics({motorSeat:9}).motorSeat,.11);
});

import {setMotorSeat} from './practice.js';
test('An adjusted motor follows the chassis across practice lanes and leaves with the motor or gear pair',()=>{
 const s=usedCar('g7');
 s.mechanics.gear=0;s.damage.axle=1;
 assert.equal(setMotorSeat(s,-.06),false);
 assert.equal(setMotorSeat(s,NaN),false);
 assert.equal(setMotorSeat(s,.08),true);
 assert.equal(setMotorSeat(s,.08),false);
 const next=changePracticeLane(s,(s.index+1)%8,freshLanes());
 assert.equal(next.mechanics.motorSeat,.08);
 assert.equal(displayCondition(next).motorSeat,.08);
 assert.equal(refitPractice(next,proposed(next,{drive:'bldc'})).mechanics.motorSeat,0);
 assert.equal(refitPractice(next,proposed(next,{spur:36})).mechanics.motorSeat,0);
 assert.equal(refitPractice(next,proposed(next,{clearance:.65})).mechanics.motorSeat,.08);
 next.deslot();
 assert.equal(setMotorSeat(next,.06),false);
 finishPracticeDeslot(next);
 assert.equal(setMotorSeat(next,0),true);
 assert.equal(next.mechanics.motorSeat,0);
});

test('The shell coast trial reflects a tight motor setting and never wears the measured car',()=>{
 const s=new Session(3,tunedProfile('es32'));
 function roll(mm){
  assert.ok(setMotorSeat(s,mm));
  const before=JSON.stringify([s.mechanics,s.damage,s.tyres,s.motorTemp,s.s,s.clock]);
  const result=shellCoast(s.car,s,s.damage,s.tyres);
  assert.equal(result.before,result.after);
  assert.equal(before,JSON.stringify([s.mechanics,s.damage,s.tyres,s.motorTemp,s.s,s.clock]));
  return result.before;
 }
 const tight=roll(-.05),stock=roll(0),loose=roll(.08);
 assert.ok(tight>0&&tight<stock);
 assert.equal(stock,loose);
 assert.equal(stock,roll(0));
});

import {coastTrial} from './bench.js';
import {runningService} from './mechanics.js';
import {bedGain,bedFraction} from './wear.js';

test('Bedding follows each sponge before and after saturation with mirrored axle loads',()=>{
 assert.equal(bedFraction(0),0);assert.equal(bedFraction(.2),1);
 for(const {id} of classes)for(const treatment of ['normal','sticky','dry']){
  const p=tunedProfile(id,'black',{treatment});
  const fresh=new TyreSet(id,p.setup);
  assert.equal(fresh.bedAt(),0);
  for(const time of [30,600,850,1220,2400,3600]){
   const [a,b,level]=[1,-1,0].map(skew=>{
    const t=new TyreSet(id,p.setup);t.advance(time,time,skew);return t;
   });
   assert.equal(a.bedLeft,b.bedRight);
   assert.equal(a.bedRight,b.bedLeft);
   for(const skew of [-1,-.7,0,.7,1]){
    assert.equal(a.contactGrip(skew),b.contactGrip(-skew));
    assert.equal(level.contactGrip(skew),level.grip);
    const expected=(1+bedGain*a.bedAt(skew)-a.groundLoss)*(1+a.treatmentGrip);
    assert.ok(Math.abs(a.contactGrip(skew)-expected)<1e-14);
   }
   if(time===850){
    assert.equal(a.bedLeft,1);
    assert.ok(a.bedRight<1&&a.bedRight>0);
    assert.ok(a.contactGrip(1)>a.contactGrip(-1));
    assert.equal(a.bedAt(-1),a.bedRight);
   }
   if(time===3600){
    assert.equal(level.bedAt(),1);
    assert.equal(level.clearance,0);
   }
  }
 }
});
test('Bedding stays with a used pair through removal, treatment and lane change until truing exposes fresh rubber',()=>{
 for(const {id} of classes){
  const s=usedCar(id,{treatment:'sticky'}),snapshot=t=>[t.bedLeft,t.bedRight,t.leftLoss,t.rightLoss];
  s.splitBed=false;
  const a=snapshot(s.tyres);
  assert.ok(a[0]>a[1]&&a[1]>0);
  const renewed=refitPractice(s,s.car,{renew:true});
  assert.equal(renewed.tyres.surfaceAge,0);
  assert.equal(renewed.splitBed,false);
  assert.deepEqual(snapshot(renewed.tyres),a);
  const spare=changePair(renewed);
  assert.deepEqual(snapshot(spare.tyres),[0,0,0,0]);
  const lane=changePracticeLane(spare,1,freshLanes());
  const back=changePair(lane,true);
  assert.deepEqual(snapshot(back.tyres),a);
  const cut=refitPractice(back,proposed(back,{clearance:matchCut(back.tyres)}));
  assert.equal(cut.tyres.seconds,s.tyres.seconds);
  assert.deepEqual(snapshot(cut.tyres),[0,0,0,0]);
 }
});
test('Bedding shader preserves left and right running bands and clears on a fresh set',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const {id} of classes){
   const model=buildModel(id),s=usedCar(id),shader={...ShaderLib.standard,uniforms:{}};
   model.getObjectByName('rear-wheels').getObjectByName('tyres').material.onBeforeCompile(shader);
   const band=shader.uniforms.tyreBed.value;
   model.setWear(s.tyres);
   assert.equal(band.x,s.tyres.bedLeft);assert.equal(band.y,s.tyres.bedRight);
   model.setWheelTravel(.003);
   assert.equal(band.x,s.tyres.bedLeft);assert.equal(band.y,s.tyres.bedRight);
   model.setWear(0);assert.equal(band.x,0);assert.equal(band.y,0);
   releaseDisplay(model);
  }
 }finally{delete globalThis.document}
});
test('Coast diagnostics reproduce the 5 m/s repair trial and charge only the selected operations',()=>{
 for(const {id} of classes){
  const s=usedCar(id);
  const original=JSON.stringify([s.mechanics,s.damage,s.tyres,s.s,s.clock,s.motorTemp,s.v,s.laps]);
  const current=coastTrial(s);
  assert.equal(current.distance,shellCoast(s.car,s,s.damage,s.tyres).before);
  assert.equal(current.curve[0],5);
  assert.ok(current.curve.at(-1)<.01&&current.time>0);
  const oil=runningService(s,['oil']),supports=runningService(s,['supports']),motor=runningService(s,['bearings']);
  const both=runningService(s,['supports','bearings']);
  assert.deepEqual(oil,{...s.mechanics,dry:0});
  assert.deepEqual(supports,{...oil,support:0});
  assert.deepEqual(motor,{...s.mechanics,bearing:0});
  assert.deepEqual(both,{...supports,bearing:0});
  assert.deepEqual(runningService(s,['oil','supports','bearings']),both);
  const work=coastTrial(s,both),lubed=coastTrial(s,oil);
  assert.ok(current.distance<lubed.distance&&lubed.distance<work.distance);
  assert.ok(current.time<=lubed.time&&lubed.time<=work.time);
  assert.ok(work.curve.every((v,i)=>!i||work.curve[i-1]>=v));
  assert.equal(JSON.stringify([s.mechanics,s.damage,s.tyres,s.s,s.clock,s.motorTemp,s.v,s.laps]),original);
  Object.assign(s.mechanics,both);
  afterService(s);
  assert.deepEqual(coastTrial(s),work);
  assert.equal(runningService(s,['oil']),null);
 }
});
test('Coast diagnostics reject non-running repairs, empty plans and an off-slot car without partial work',()=>{
 const s=usedCar(),state={...s.mechanics};
 for(const jobs of [[],['oil','mesh'],['bearing'],['collector'],['oil','unknown'],undefined]){
  assert.equal(runningService(s,jobs),null);
 }
 s.deslot();
 assert.equal(runningService(s,['oil']),null);
 assert.deepEqual(s.mechanics,state);
});

test('Bedding on the loaded shoulder changes corner grip at the fixed tick while legacy rooms retain the pair mean',()=>{
 const p=tunedProfile('prod24'),result=[];
 for(const k of [-2.5,0,2.5]){
  const trial=split=>{
   const s=new Session(3,p);
   s.tyres.advance(690,690,.78);
   s.track={...s.track,pose:()=>({k,slope:0})};
   s.started=true;s.s=0;s.v=s.wheelSpeed=3;
   s.contact.sample=()=>1;s.contact.deposit=()=>{};
   s.splitBed=split;
   const load=s.updateLoad(k);
   const target=split?s.tyres.contactGrip(s.skew):s.tyres.grip;
   s.tick(.2);
   assert.ok(Math.abs(s.gripFactor-load*target)<1e-12);
   return target;
  };
  result.push([trial(true),trial(false)]);
 }
 assert.ok(result[0][0]<result[1][0]&&result[1][0]<result[2][0]);
 assert.equal(result[0][1],result[2][1]);
 assert.ok(Math.abs(result[0][0]+result[2][0]-2*result[1][0])<1e-12);
});

import {deckMask,panelCount} from './hall-finish.js';
import {light as bakeSurface} from './light.js';

test('Floor reflections follow both deck levels and every span exactly once including the lap seam',()=>{
 const custom=saveTrack(template(1,4,110),layoutStorage());
 try{
  for(const id of ['orsk','ufa','kuznetsk','umelets','anaconda',custom.id]){
   const course=circuit(id),{road,halfDeck,length}=course,{sx,sz}=hallScale(course);
   const sections=panelCount(length);
   assert.ok(Number.isInteger(sections)&&Math.abs(length/sections-1.82)<.15);
   const segments=new Map();
   let last,matrix;
   const ctx={
    fillRect(){},setTransform(...m){matrix=m},
    beginPath(){this.lines=[];last=null},
    moveTo(x,z){last=[x,z]},
    lineTo(x,z){this.lines.push([last,[x,z]]);last=[x,z]},
    stroke(){
     assert.equal(this.globalCompositeOperation,'lighter');
     assert.equal(this.lineWidth,2*halfDeck);
     for(const [a,b] of this.lines)segments.set(a.join(','),[b,this.strokeStyle]);
    }
   };
   globalThis.document={createElement:()=>({getContext:()=>ctx})};
   const map=deckMask(course,sx,sz);
   assert.equal(map.flipY,false);
   assert.ok(map.generateMipmaps);
   const {width:w,height:h}=map.image;
   assert.deepEqual(matrix,[w/(18*sx),0,0,h/(14*sz),w/2,h/2]);
   assert.equal(segments.size,road.length);
   for(let i=0;i<road.length;i++){
    const a=road[i],b=road[(i+1)%road.length];
    const [target,layer]=segments.get([a.x,a.z].join(','));
    assert.deepEqual(target,[b.x,b.z]);
    assert.equal(layer,(a.y+b.y)*.5>.075?'#00ff00':'#ff0000');
    assert.ok(Math.abs(a.x)+halfDeck<9*sx&&Math.abs(a.z)+halfDeck<7*sz);
   }
   map.dispose();
  }
 }finally{delete globalThis.document;forgetLayout(custom.id)}
});

test('Editor floor owns one reflection mask, releases it with the material and keeps paint off the conductors',()=>{
 const custom=saveTrack(template(1,4,110),layoutStorage());
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const c=circuit(custom.id),{sx,sz}=hallScale(c);
  const shader=()=>({uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader});
  const material=bakeSurface(new MeshBasicMaterial(),'floor',()=>{},c,sx,sz);
  const a=shader(),b=shader();
  material.onBeforeCompile(a);material.onBeforeCompile(b);
  assert.equal(a.uniforms.deckMask.value,b.uniforms.deckMask.value);
  assert.equal(a.uniforms.fascia.value.getHex(),c.railColor);
  let disposed=0;
  a.uniforms.deckMask.value.addEventListener('dispose',()=>disposed++);
  material.dispose();assert.equal(disposed,1);
  const paint=bakeSurface(new MeshBasicMaterial(),'road',()=>{},c,sx,sz);
  const s=shader();paint.onBeforeCompile(s);
  assert.ok(!s.uniforms.deckMask);
  assert.ok(s.fragmentShader.includes('panels='+panelCount(c.length)+'.;'));
  assert.ok(s.fragmentShader.includes('paint=smoothstep(11.,13.,offset)'));
  assert.doesNotMatch(s.fragmentShader,/NaN|undefined/);
  paint.dispose();
 }finally{delete globalThis.document;forgetLayout(custom.id)}
});

import {diameters,measureAt,opening,leafStep} from './bench-measure.js';
import {storedMicrometer,instruments,instrumentCamera} from './bench-instruments.js';

test('Bench measurements use the installed pair, stop at contact and separate spur clearance from chassis clearance',()=>{
 let samples=0;
 for(const id of slots){
  for(const clearance of [.4,.8,1.4])for(const load of [-.9,0,.9]){
   const p=tunedProfile(id,null,{clearance});
   const t=new TyreSet(id,p.setup);
   for(const time of [0,640,1490,7200]){
    t.advance(time,time,load);
    const before=JSON.stringify(t),pair=diameters(t);
    const a=measureAt(t,'left',0),b=measureAt(t,'right',0);
    assert.ok(a.contact&&b.contact);
    assert.equal(a.value,Math.round((t.freshRadius-t.leftLoss)*2000));
    assert.equal(b.value,Math.round((t.freshRadius-t.rightLoss)*2000));
    assert.equal(pair.delta,Math.abs(a.value-b.value));
    assert.equal(measureAt(t,'right',30000).value,opening);
    assert.equal(measureAt(t,'left',a.value+1).contact,false);
    for(const station of ['frame','gear']){
     const m=measureAt(t,station,null,true);
     if(!m){assert.equal(station,'gear');assert.equal(id,'f132');continue}
     samples++;
     if(station==='frame'){
      assert.equal(m.gap,t.clearance);
      assert.equal(m.side,t.leftLoss>=t.rightLoss?-1:1);
     }else assert.equal(m.gap,t.gearGap);
     assert.equal(m.pass,m.gap>=.05-1e-9);
     if(m.pass)assert.ok(m.value/1000<=m.gap+1e-9&&m.value===m.best);
     if(m.value<5000)assert.equal(measureAt(t,station,m.value+leafStep,true).pass,false);
    }
    assert.equal(JSON.stringify(t),before);
   }
  }
 }
 assert.equal(samples,540);
 // Rounding to 0.600 mm must not allow passage through a 0.5999 mm gap.
 const t=new TyreSet('prod24');
 t.clearance=.5999;
 assert.equal(measureAt(t,'frame',600,true).pass,false);
 assert.equal(measureAt(t,'frame').best,550);
 t.gearGap=-.08;
 assert.equal(measureAt(t,'gear').best,0);
 assert.equal(measureAt(t,'gear',0,true).pass,false);
});

test('3D micrometer and feelers follow fitted wheels and real axle transforms on both scales without changing the model',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const close=(a,b,tol=.0011)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
 function bounds(mesh){
  mesh.updateWorldMatrix(true,false);
  const box=new Box3(),g=mesh.geometry,v=new Vector3();
  for(const i of g.index.array)box.expandByPoint(v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld));
  return box;
 }
 try{
  for(const id of slots){
   const profile=tunedProfile(id),t=new TyreSet(id,profile.setup);
   t.advance(1300,1300,-.7);
   const main=displayCar(profile,'mint',false,undefined,true),root=new Group(),row=new Group();
   row.add(root);root.add(main);root.main=main;
   main.position.set(0,18.012,121);main.setWear(t);main.showChassis(true);
   const axle=main.getObjectByName('rear-axle').getWorldPosition(new Vector3());
   const vertices=main.getObjectByName('tyres').geometry.attributes.position;
   const before=vertices.array.slice();
   for(const station of ['left','right','frame','gear']){
    const r=measureAt(t,station,null,true);
    if(!r)continue;
    const tool=instruments(main,r);root.add(tool);
    const sample=tool.getObjectByName('measured-wheel'),leaf=tool.getObjectByName('feeler-leaf');
    if(sample){
     const tyre=bounds(sample),screw=tool.getObjectByName('micrometer-spindle');
     close(tyre.min.x,-34);close(tyre.max.x,bounds(screw).min.x);
     close(tyre.max.x-tyre.min.x,r.diameter/1000,.0016);
     tool.move(measureAt(t,station,opening));
     close(bounds(screw).min.x,-34+25);
     close(bounds(sample).max.x,tyre.max.x);
    }else{
     const box=bounds(leaf);
     close(box.min.y,18.012);close(box.max.y-box.min.y,r.value/1000);
     assert.ok(box.max.x>axle.x&&box.min.x<axle.x);
     if(station==='gear')close(tool.position.z,main.getObjectByName('driven-gear').getWorldPosition(new Vector3()).z);
     tool.move(measureAt(t,station,5000,true));
     assert.ok(bounds(leaf).max.x<axle.x);
    }
    row.scale.setScalar(.001);
    for(const a of [0,Math.PI]){
     row.rotation.y=a;
     const c=new PerspectiveCamera(38,1.3,.01,8);
     instrumentCamera(c,tool,row,1,r.diameter?0:.54,r.diameter?1.26:.36);
     const centre=bounds(sample??leaf).getCenter(new Vector3()).project(c);
     assert.ok(Math.max(Math.abs(centre.x),Math.abs(centre.y),Math.abs(centre.z))<1,id+' '+station);
    }
    row.rotation.y=0;row.scale.setScalar(1);
    releaseDisplay(tool);
   }
   assert.deepEqual(vertices.array,before);releaseDisplay(main);
  }
  const resting=storedMicrometer(),o=checkDesk(presets[0]);
  const list=benchTargets({bench:new Group(),micrometer:resting,main:new Group(),spare:new Group()},null,o);
  const hit=list.pick(new Ray(new Vector3(55,180,200),new Vector3(0,-1,0)));
  assert.equal(hit.action,'measure');
  list.step(hit,150);assert.ok(resting.position.y>10);
  list.reset();close(resting.position.y,3.82);releaseDisplay(resting);
 }finally{delete globalThis.document}
});

import {TruingPass,fitTruedPair,stopsFor} from './truing.js';

test('Tyre truer limits every stop to existing rubber and removes material on the larger side first',()=>{
 let attempts=0;
 for(const id of slots){
  for(const clearance of cuts)for(const dose of [0,690,7200])for(const load of [-.78,.78]){
   const t=new TyreSet(id,tunedProfile(id,null,{clearance}).setup);
   t.advance(dose,dose,load);
   const before=JSON.stringify(t),pass=new TruingPass(t);
   for(const c of pass.stops){
    assert.ok(c.clearance<t.initial&&c.clearance<=t.clearance+1e-9);
    assert.ok(c.radius<=Math.min(...pass.original)+1e-9);
    assert.equal(c.safe,c.gap===null||c.gap>1e-9);
   }
   if(!pass.target?.safe){
    pass.motor(true);pass.request(1);pass.advance(2);
    assert.equal(pass.turns,0);
    assert.equal(pass.ready,false);
    assert.deepEqual(pass.radii,pass.original);
    continue;
   }
   attempts++;
   assert.equal(pass.index,pass.stops.length-1);
   if(dose){
    const small=load<0?1:0,large=1-small;
    pass.motor(true);pass.request((pass.park-t.diameter/2)/pass.stroke);
    pass.advance(.3);assert.equal(pass.travel,0);
    pass.advance(3);
    assert.equal(pass.radii[small],pass.original[small]);
    assert.ok(Math.abs(pass.radii[large]-t.diameter/2)<1e-8);
    assert.equal(pass.ready,false);
    assert.equal(pass.touching,1);
    pass.pause();assert.equal(pass.touching,0);
    const cut=pass.radii.slice();
    pass.advance(2);assert.deepEqual(pass.radii,cut);
    pass.select(0);
    assert.equal(pass.index,pass.stops.length-1);
   }
   pass.motor(true);pass.request(1);
   for(let i=0;i<80;i++)pass.advance(.1);
   assert.ok(pass.ready);
   assert.equal(pass.position,pass.park);
   for(const r of pass.radii)assert.ok(Math.abs(r-pass.target.radius)<1e-8);
   pass.reset();assert.deepEqual(pass.radii,pass.original);
   assert.equal(JSON.stringify(t),before);
  }
 }
 assert.ok(attempts>=500);
 const t=new TyreSet('prod32');
 t.gearRadius=t.freshRadius-.05;
 const p=new TruingPass(t);
 assert.ok(stopsFor(t).length>0&&!p.target.safe);
 p.motor(true);p.request(1);p.advance(30);assert.ok(!p.ready&&!p.power&&!p.spin);
});

test('Tyre truer rapid approach and cutting speed agree from 15 to 240 fps, also after a mid-cut pause',()=>{
 for(const id of slots)for(const resume of [false,true]){
  const t=new TyreSet(id,tunedProfile(id,null,{clearance:1.4}).setup);
  t.advance(345,383,-.81);
  const p=new TruingPass(t);
  for(const fps of [15,30,60,75,90,120,144,165,240]){
   p.reset(0);
   assert.ok(p.target.safe);
   if(resume){
    p.motor(true);p.request(.95);p.advance(2.5);
    assert.ok(p.radii[0]<p.original[0]);
    p.pause();
   }
   const first=p.park-Math.max(...p.radii);
   // Spin-up, approach, cutting, then retraction in parallel with braking.
   const seconds=.4+first/4.5+(p.stroke-first)/.16+Math.max(p.stroke/8,1/3);
   p.motor(true);p.request(1);
   let frames=0;
   while(!p.ready&&frames<fps*12){p.advance(1/fps);frames++}
   assert.ok(p.ready);
   assert.ok(Math.abs(frames/fps-seconds)<.022+1/fps,id+' '+fps+' fps');
   for(const r of p.radii)assert.ok(Math.abs(r-p.target.radius)<1e-8);
  }
 }
});

test('Tyre truer commits only a completed pass to this practice pair and preserves mileage, spare, service and laps',()=>{
 for(const id of slots){
  const profile=tunedProfile(id,id==='prod32'?'colour':null,{treatment:'sticky'});
  const s=new Session(2,profile);
  s.tyres.advance(690,690,.78);
  s.sparePair={seconds:318};s.wheelTravel=482;s.clock=590;s.motorTemp=44;
  s.mechanics.gear=.55;s.mechanics.motorSeat=-.03;s.damage.brush=.37;
  const before=JSON.stringify(s.tyres),pass=new TruingPass(s.tyres);
  pass.motor(true);pass.request(1);pass.advance(1.2);
  assert.equal(fitTruedPair(s,pass),null);
  pass.advance(4);
  assert.ok(pass.ready);
  s.out=1;assert.equal(fitTruedPair(s,pass),null);s.out=0;
  assert.equal(fitTruedPair(new Session(2,profile),pass),null);
  const next=fitTruedPair(s,pass);
  assert.ok(next,id);
  assert.equal(next.tyres.clearance,pass.target.clearance);
  assert.equal(next.tyres.leftLoss+next.tyres.rightLoss,0);
  assert.equal(next.tyres.seconds,s.tyres.seconds);
  assert.equal(next.tyres.surfaceAge,s.tyres.surfaceAge);
  assert.equal(next.car.tyres,profile.tyres);
  assert.equal(next.car.setup.rim,profile.setup.rim);
  assert.equal(next.car.setup.treatment,profile.setup.treatment);
  assert.equal(next.car.setup.clearance,.6);
  assert.ok(next.car.rollout<profile.rollout);
  for(const k of ['laps','index','clock','motorTemp','wheelTravel','sparePair'])assert.equal(next[k],s[k]);
  assert.deepEqual(next.mechanics,s.mechanics);
  assert.deepEqual(next.damage,s.damage);
  assert.equal(fitTruedPair(next,pass),null);
  assert.equal(JSON.stringify(s.tyres),before);
 }
});

test('3D tyre truer aligns the abrasive with both treads, keeps the bore and axle untouched and clears the carriage',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const close=(a,b)=>assert.ok(Math.abs(a-b)<.0002,a+' vs '+b);
 try{
  for(const id of slots){
   const profile=tunedProfile(id,id==='prod32'?'colour':null);
   const t=new TyreSet(id,profile.setup);t.advance(690,690,-.78);
   const main=displayCar(profile,'mint',false,undefined,true),root=new Group(),row=new Group();
   row.add(root);root.add(main);root.main=main;
   main.setWear(t);
   const source=main.getObjectByName('tyres').geometry.attributes.position;
   const before=source.array.slice(),pass=new TruingPass(t);
   const tool=instruments(main,pass.snapshot());root.add(tool);
   const spindle=tool.getObjectByName('truer-arbor');
   const drum=tool.getObjectByName('truer-abrasive');
   function dimensions(mesh){
    const g=mesh.geometry,v=new Vector3();
    let min=Infinity,max=0,inner=Infinity,outer=0;
    for(const i of new Set(g.index.array)){
     v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld);
     const r=Math.hypot(v.y-spindle.matrixWorld.elements[13],v.z-spindle.matrixWorld.elements[14]);
     min=Math.min(min,r);max=Math.max(max,r);
     inner=Math.min(inner,Math.abs(v.x-spindle.matrixWorld.elements[12]));
     outer=Math.max(outer,Math.abs(v.x-spindle.matrixWorld.elements[12]));
    }
    return {min,max,width:outer-inner};
   }
   function check(){
    tool.move(pass.snapshot());row.updateMatrixWorld(true);
    const delta=drum.matrixWorld.elements[14]-spindle.matrixWorld.elements[14]-8;
    close(delta,pass.position);
    return ['truer-left','truer-right'].map((name,i)=>{
     const dims=dimensions(tool.getObjectByName(name));
     close(dims.max,pass.radii[i]);
     // The raised paint witness is included in the axial bounds.
     assert.ok(Math.abs(dims.width-profile.wheels.rim.width)<.009);
     assert.ok(delta>=dims.max-.0002);
     return [dims.min,dims.width];
    });
   }
   const bore=check();
   pass.motor(true);pass.request(1);pass.advance(1.39);
   check().forEach(([min,width],i)=>{close(min,bore[i][0]);close(width,bore[i][1])});
   assert.ok(Math.abs(spindle.rotation.x)>1);
   pass.advance(4);assert.ok(pass.ready);
   check().forEach(([min,width],i)=>{close(min,bore[i][0]);close(width,bore[i][1])});
   assert.deepEqual(before,source.array);
   releaseDisplay(tool);releaseDisplay(main);
  }
 }finally{delete globalThis.document}
});

import {storedPairs,sortedPairs,pairNumber,pageSize} from './refit.js';
import {tyreDrawer} from './tyre-drawer.js';

test('Tyre drawer retains numbered pairs across repeated swaps, truing and lane changes in all classes',()=>{
 for(const id of slots){
  let s=usedCar(id,{clearance:1.15});
  const snapshots=new Map();
  for(let i=1;i<=pageSize+2;i++){
   s.wheelTravel=2213*i+.83;s.tyres.advance(i*21,i*30,i%2?-.88:.49);
   assert.equal(pairNumber(s),i);
   snapshots.set(i,[s.tyres,s.wheelTravel]);
   s=changePair(s);
  }
  assert.equal(pairNumber(s),9);
  const recent=storedPairs(s);
  assert.deepEqual(recent.map(p=>p.number),[8,7,6,5,4,3,2,1]);
  const check=state=>{
   const live=pairNumber(state);
   assert.deepEqual([live,...storedPairs(state).map(p=>p.number)].sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9]);
   assert.deepEqual([state.tyres,state.wheelTravel],snapshots.get(live));
   for(const p of storedPairs(state)){
    const fit=spareFit(state,p);
    assert.deepEqual([fit.tyres,fit.wheelTravel],snapshots.get(p.number));
    assert.equal(p.wear,1-fit.tyres.clearance/fit.tyres.initial);
    assert.equal(p.diameter,2*(fit.tyres.freshRadius-Math.max(fit.tyres.leftLoss,fit.tyres.rightLoss)));
   }
  };
  snapshots.set(9,[s.tyres,0]);check(s);
  const lanes=Array(8).fill(s.contact.lane);
  for(const number of [2,5,9,8,3,1,7,2]){
   const p=storedPairs(s).find(t=>t.number===number);
   const preview=spareFit(s,p);
   preview.tyres.advance(1);
   const previous=s;
   const moved=changePracticeLane(s,(s.index+1)%8,lanes);
   s=changePair(moved,p);
   assert.equal(pairNumber(s),number);
   assert.equal(s.sparePair.number,pairNumber(previous));
   assert.equal(changePair(s,p),null);
   assert.equal(s.clock,previous.clock);
   assert.equal(s.motorTemp,previous.motorTemp);
   assert.deepEqual(s.damage,previous.damage);
   assert.deepEqual(s.mechanics,previous.mechanics);
   check(previous);check(s);
  }
  const pass=new TruingPass(s.tyres);
  pass.motor(true);pass.request(1);pass.advance(14);
  const cut=fitTruedPair(s,pass);
  assert.equal(pairNumber(cut),pairNumber(s));
  assert.deepEqual(storedPairs(cut),storedPairs(s));
  snapshots.set(pairNumber(cut),[cut.tyres,cut.wheelTravel]);
  const fresh=changePair(cut);
  assert.equal(pairNumber(fresh),10);
  assert.deepEqual(spareFit(fresh).tyres,cut.tyres);
  assert.equal(spareFit(usedCar(id),s.sparePair),null);
  assert.deepEqual(storedPairs(usedCar(id)),[]);
 }
});

test('Tyre drawer sorting uses the smaller tyre, actual wear and grade, keeping a stable order for ties',()=>{
 let s=usedCar('prod32',{compound:'hard'});
 for(const [compound,treatment] of [['soft','dry'],['stock','sticky'],['hard','normal'],['soft','normal']]){
  s=refitPractice(s,proposed(s,{compound,treatment}));
  s.tyres.advance(100,100,compound==='stock'?.9:.05);
 }
 const original=storedPairs(s);
 assert.deepEqual(sortedPairs(s,'compound').map(p=>p.number),[2,3,4,1]);
 assert.deepEqual(sortedPairs(s,'compound',true).map(p=>p.number),[4,1,3,2]);
 assert.deepEqual(sortedPairs(s,'recent',true),original.slice().reverse());
 for(const key of ['diameter','wear']){
  for(const reverse of [false,true]){
   const result=sortedPairs(s,key,reverse);
   for(let i=1;i<result.length;i++)assert.ok((result[i][key]-result[i-1][key])*(reverse?-1:1)>=0);
  }
 }
 const picked=sortedPairs(s,'diameter')[1];
 assert.deepEqual(storedPairs(s),original);
 const b=changePair(s,picked);
 assert.equal(pairNumber(b),picked.number);
 assert.equal(b.car.setup.compound,picked.wheels.compound);
 assert.equal(b.car.setup.treatment,picked.wheels.treatment);
 assert.equal(b.tyres.surfaceAge,picked.surfaceAge);
 assert.equal(changePair(b,picked),null);
});

test('Tyre drawer uses one liftable cassette per pair with no phantom labels on empty wells',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 const old=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  let s=usedCar('prod32');
  for(let i=0;i<pageSize+1;i++)s=changePair(s);
  const [first,second]=storedPairs(s);
  for(const page of [storedPairs(s).slice(0,pageSize),storedPairs(s).slice(pageSize)]){
   const box=tyreDrawer(page.map(p=>spareFit(s,p)));
   assert.equal(box.children.length,page.length+1);
   for(const [i,pair] of page.entries()){
    const well=box.getObjectByName('pair-'+pair.number);
    const start=well.position.y;
    assert.equal(well.getObjectByName('pair-label').userData.pairNumber,pair.number);
    box.hover(pair.number);
    assert.ok(well.position.y>start);
    assert.equal(box.hover(pair.number),false);
    box.hover();assert.equal(well.position.y,start);
    const bounds=new Box3().setFromObject(well);
    assert.ok(bounds.min.x>=well.position.x-32&&bounds.max.x<=well.position.x+32);
    assert.ok(bounds.min.z>=well.position.z-28&&bounds.max.z<=well.position.z+28);
    assert.ok(bounds.min.y>=8.4);
   }
   if(page.length>1){
    box.select(first.number);box.hover(second.number);
    assert.ok(box.getObjectByName('pair-'+first.number).position.y<box.getObjectByName('pair-'+second.number).position.y);
   }
   releaseDisplay(box);
  }
 }finally{if(old)globalThis.document=old;else delete globalThis.document}
});

import {SolderJob,fitSolder,solid,bonded,solderable,seatBlocked} from './solder-job.js';

function solderTwo(s,seat=.03){
 const job=new SolderJob(s,seat);
 job.advance(3);
 for(const side of [0,1]){
  job.choose(side);job.touch(true);job.advance(2);
  job.feed();job.advance(1.5);
  assert.ok(bonded(job.pad)&&!solid(job.pad));
  assert.equal(fitSolder(s,job),false);
  job.touch(false);assert.ok(!job.ready);
  job.advance(1.5);assert.ok(solid(job.pad));
 }
 assert.ok(job.ready);
 return job;
}
test('Solder bench distinguishes a cold tack, wetted fillet, overheat and a new dose after cleaning',()=>{
 const s=usedCar('prod32'),job=new SolderJob(s);
 job.setHeat(0);assert.equal(job.setting,230);
 job.advance(5);job.feed();assert.equal(job.pad.tin,false);
 job.touch(true);job.feed();job.choose(1);job.shift(.1);
 job.advance(10);job.clean();
 assert.equal(job.side,0);assert.equal(job.fit.seat,0);
 assert.ok(job.pad.tin&&!job.pad.wet&&job.pad.temp<183);
 job.touch(false);job.shift(.04);assert.equal(job.fit.seat,0);
 job.setHeat(330);job.advance(3);job.touch(true);job.advance(3);
 assert.ok(bonded(job.pad));
 job.touch(false);job.advance(3);
 assert.ok(solid(job.pad)&&!job.ready);
 job.choose(1);job.setHeat(990);assert.equal(job.setting,420);
 job.advance(4);job.touch(true);job.advance(2);job.feed();job.advance(4);
 job.touch(false);job.advance(2);
 assert.equal(job.pad.burn,1);assert.ok(!job.ready&&!bonded(job.pad));
 const heat=job.pad.temp;
 job.clean();assert.equal(job.pad.temp,heat);assert.ok(!job.pad.tin&&!job.pad.burn);
 assert.ok(solid(job.pads[0]));
 job.setHeat(330);job.advance(4);job.touch(true);job.feed();job.advance(3);
 job.touch(false);job.advance(3);assert.ok(job.ready);
 assert.equal(s.motorTemp,56);
});
test('Solder heat and wetting converge at different rendering rates and obey interference limits',()=>{
 const s=new Session(0,tunedProfile('es32'));
 s.damage.axle=1;
 const blocked=new SolderJob(s,-.06);
 assert.ok(seatBlocked(blocked.fit));blocked.touch(true);blocked.feed();
 assert.ok(!blocked.down&&!blocked.pad.tin);blocked.shift(0);
 assert.equal(blocked.fit.seat,0);
 const run=hz=>{
  const j=new SolderJob(s);
  function time(t){for(let i=0;i<t*hz;i++)j.advance(1/hz)}
  time(3);j.touch(true);time(1.5);j.feed();time(.5);
  return [j.tip,j.pad.temp,j.pad.wet,j.motor];
 };
 const ref=run(240);
 for(const hz of [2,30,60,74,144]){
  const other=run(hz);
  other.forEach((v,i)=>assert.ok(Math.abs(v-ref[i])<(i<2?.2:.006),[hz,i,v,ref[i]].join()));
 }
});
test('Solder requires the original assembly, both cold ends, and an explicit single commit',()=>{
 for(const id of slots){
  const s=usedCar(id),record=()=>JSON.stringify([s.s,s.clock,s.laps,s.damage,s.tyres,s.mechanics]);
  const before=record(),job=solderTwo(s,-.03);
  assert.equal(record(),before);
  assert.equal(fitSolder(usedCar(id),job),false);
  if(['f132','g7'].includes(id)){assert.ok(!fitSolder(s,job));continue}
  s.out=1;assert.ok(!fitSolder(s,job));s.out=0;
  s.motorTemp++;assert.ok(!fitSolder(s,job));s.motorTemp--;
  s.mechanics.motorSeat=.04;assert.ok(!fitSolder(s,job));s.mechanics.motorSeat=0;
  assert.ok(fitSolder(s,job));
  assert.equal(s.mechanics.motorSeat,-.03);assert.ok(s.motorTemp>56);
  assert.equal(fitSolder(s,job),false);
  afterService(s);
  assert.equal(s.v,0);s.mechanics.motorSeat=0;assert.equal(record(),before);
 }
 const bl=usedCar('prod24',{drive:'bldc'});
 assert.ok(!solderable(bl.car)&&!fitSolder(bl,solderTwo(bl)));
});
test('Solder toes stay on the actual centre stamping through the full mesh adjustment',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const id of slots)for(const [frame] of frameList(id)){
   // Cover both standard gear sets and the far ends of the motor opening.
   const extra=frame==='one'?[{module:.35,cut:16,pinion:10,spur:44}]:
    frame==='c26'?[{module:.3,pinion:8,spur:43}]:[];
   for(const pair of [{},...extra]){
    const profile=tunedProfile(id,null,{frame,...pair});
    if(!solderable(profile))continue;
    const model=displayCar(profile,undefined,false,undefined,true);
    const shaft=model.getObjectByName('motor-assembly'),chassis=model.getObjectByName('chassis');
    const {fillets,seams}=shaft.userData;
    assert.equal(fillets.length,2);
    const meshes=chassis.children.filter(m=>m.isMesh&&m.userData.frameCount);
    for(const m of meshes)m.geometry.setDrawRange(0,m.userData.frameCount);
    for(const offset of [-.06,.11]){
     model.setMotorSeat(offset);model.updateMatrixWorld(true);
     for(const [k,pad] of fillets.entries()){
      const label=[id,frame,k,offset].join(' ');
      assert.ok(seams[k].root[1]>pad[1],label);
      assert.ok(pad[2]*seams[k].root[2]>0,label);
      for(let j=0;j<=8;j++){
       const point=new Vector3(...pad),a=j*Math.PI/4;
       if(j<8){
        const {axis,span}=seams[k],u=.66*Math.cos(a),v=.94*span*Math.sin(a);
        point.x+=u*Math.cos(axis)+v*Math.sin(axis);
        point.z+=v*Math.cos(axis)-u*Math.sin(axis);
       }
       shaft.localToWorld(point);
       const ray=new Raycaster(point.add(new Vector3(0,.15,0)),new Vector3(0,-1,0),0,.3);
       assert.ok(ray.intersectObjects(meshes,false).some(h=>Math.abs(h.distance-.15)<.01),label);
      }
     }
    }
    releaseDisplay(model);
   }
  }
 }finally{delete globalThis.document}
});

test('Solder iron sits on the two real feet, clears the disconnected leads and restores every draw range',()=>{
 const ctx=new Proxy({},{get:()=>()=>ctx});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  for(const p of [...slots.map(id=>tunedProfile(id)),tunedProfile('prod24',null,{drive:'bldc'})]){
   const s=new Session(0,p),main=displayCar(p,'mint',false,undefined,true);
   const root=new Group(),row=new Group();
   row.scale.setScalar(.001);row.rotation.y=1.2;row.position.set(-3,.5,5);
   row.add(root);root.add(main);root.main=main;
   main.setWear(s.tyres);main.showChassis(true);main.position.set(0,18,121);
   const shaft=main.getObjectByName('motor-assembly'),at=shaft.userData.fillets;
   assert.equal(!!at,solderable(p));
   if(!at){releaseDisplay(main);continue}
   const meshes=[],previous=[];
   main.traverseVisible(m=>{if(m.isMesh){meshes.push(m);previous.push({...m.geometry.drawRange})}});
   const job=new SolderJob(s),tool=instruments(main,job.snapshot());
   root.add(tool);
   const tip=tool.getObjectByName('iron-tip');
   const {position:[cold],normal:[normals]}=tool.getObjectByName('iron-solder').geometry.morphAttributes;
   for(const axis of ['getX','getZ']){
    const coords=Array.from({length:cold.count},(_,i)=>cold[axis](i));
    assert.ok(Math.max(...coords)-Math.min(...coords)>1.3);
   }
   assert.ok(normals.array.every(Number.isFinite));
   assert.ok(meshes.some(m=>m.userData.beforeSolder>0&&m.geometry.drawRange.count===m.userData.beforeSolder));
   assert.ok(meshes.some(m=>m.userData.beforeLeads!=null&&m.geometry.drawRange.count===m.userData.beforeLeads));
   assert.equal(at.length,2);
   for(const side of [0,1]){
    job.choose(side);job.shift(side?-.02:.06);job.touch(true);
    tool.move(job.snapshot());row.updateMatrixWorld(true);
    const spot=new Vector3(...at[side]),contact=shaft.localToWorld(spot.clone());
    assert.ok(tip.getWorldPosition(new Vector3()).distanceTo(contact)<.0008);
    const camera=new PerspectiveCamera(35,1.35,.002,20);
    instrumentCamera(camera,tool,row,1,.35,.61);
    const screen=contact.clone().project(camera);
    assert.ok(Math.abs(screen.x)<.8&&Math.abs(screen.y)<.8&&Math.abs(screen.z)<1);
    const exposed=shaft.localToWorld(spot.add(new Vector3(.6,.4,0)));
    const ray=new Raycaster(camera.position,exposed.clone().sub(camera.position).normalize(),
     0,camera.position.distanceTo(exposed)-.0001);
    assert.equal(ray.intersectObjects(meshes,false).length,0,p.id+' '+side);
    job.touch(false);
    // Select the other pad, then click the relocated iron without a
    // renderer frame to refresh the previous selection's transforms.
    job.choose(1-side);tool.move(job.snapshot());
    const centre=new Vector3(0,18,0).applyQuaternion(tip.quaternion).add(tip.position);
    shaft.localToWorld(centre);
    const click=new Raycaster(camera.position,centre.sub(camera.position).normalize());
    assert.equal(tool.pick(click),'accept',p.id+' '+side);
   }
   releaseDisplay(tool);
   assert.deepEqual(meshes.map(m=>m.geometry.drawRange),previous);
   releaseDisplay(main);
  }
 }finally{delete globalThis.document}
});

import {RaceCalls} from './race-calls.js';
import {phrases,takes,clipTime,voiceSequence} from './referee.js';

test('Three local takes per judge call rotate independently, even across a restart and an early decode',()=>{
 const next=voiceSequence();
 assert.equal(Object.keys(takes).length,36);
 assert.equal(voiceSequence()('ready',true),takes.ready[0]);
 assert.equal(next('ready',true),takes.ready[0]);
 assert.equal(next('start'),takes.start[0]);
 assert.equal(next('ready'),takes.ready[1]);
 assert.equal(next('start'),takes.start[1]);
 const all=Object.values(takes).flat().sort(([a],[b])=>a-b);
 assert.equal(new Set(all.map(([at])=>clipTime(at))).size,108);
 let until=0;
 for(const [at,len] of all){
  assert.ok(at>until&&len>.38);
  until=at+len;
 }
 for(const [key,clips] of Object.entries(takes)){
  const read=voiceSequence();
  assert.equal(clips.length,3);
  assert.deepEqual([read(key),read(key),read(key),read(key)],[...clips,clips[0]]);
  for(const [,len] of clips){
   const budget={ready:.78,trial:2,quali:2,practice:2,start:1,stop:.69,pile:1.92,
    over:1.65,under:1.65,sensors:1.65,pilots:1.65,ten:1.4,last:1.4};
   assert.ok(len+.039<(budget[key]??(key.startsWith('marshal')?1:2)),key);
  }
 }
});
test('Late stop reports leave room for a complete ready warning and only one green call',()=>{
 for(const [reason,normal] of [['Завал','pile'],['У пилотов','pilots'],['Датчики','sensors'],['На мосту','over'],['Под мостом','under']]){
  for(let ticks=1;ticks<=720;ticks++){
   const h={countdown:0,stoppage:{reason,left:ticks}},p={laps:[],clock:4};
   const calls=new RaceCalls(),next=()=>calls.next(h,p,true,'race');
   const cue=next(),left=ticks*dt;
   if(cue&&cue!=='ready'){
    assert.ok(cue===normal||cue==='stop');
    for(const [,duration] of takes[cue])assert.ok(duration+.039<=left-1.05);
    if(ticks===720)assert.equal(cue,normal);
   }
   if(left<.78)assert.equal(cue,undefined);
   if(left>=.78&&left<=1.05)assert.equal(cue,'ready');
   assert.equal(next(),undefined);
   if(left>1.05){
    h.stoppage.left=240;assert.equal(next(),'ready');assert.equal(next(),undefined);
   }
   h.stoppage=null;assert.equal(next(),'start');assert.equal(next(),undefined);
  }
 }
});
test('Marshal calls leave space for the final countdown and finish in timed heats only',()=>{
 for(const left of [1,2,3,11,12,13,undefined]){
  const h=practiceGroup();h.cars[1].out=1.2;
  const heat={countdown:0,cars:h.cars,remaining:left};
  const calls=new RaceCalls(),next=()=>calls.next(heat,h.player,true,'marshal');
  assert.equal(next(),[1,2,11,12].includes(left)?undefined:'marshal2');
  if(left===11||left===12){
   heat.remaining=10;assert.equal(next(),'ten');assert.equal(next(),undefined);
  }
 }
});
import {holdGrid} from './marshal.js';

test('Referee has a non-overlapping local speech cue for every lane and colour',()=>{
 // The last possible warning is .78 s before power returns. Allow
 // for the room reflection as well as the dry recording.
 assert.ok(phrases.ready[1]+.039<.78);
 for(const key of ['practice','quali','trial'])assert.ok(phrases[key][1]+.039<2);
 assert.ok(phrases.start[1]+.039<1);
 let until=0;
 for(const [offset,duration,line] of Object.values(phrases)){
  assert.ok(offset>until&&duration>.38&&line.length>2,line);
  until=offset+duration;
 }
 for(let i=1;i<=8;i++){
  assert.match(phrases['lane'+i][2],/дорожка/);
  assert.ok(phrases['marshal'+i]);
 }
});
test('Referee waits for green and never repeats a paused, missed or finished network call',()=>{
 const h={countdown:null,laps:3},p={laps:[],clock:0};
 for(const mode of ['race','basic']){
  const calls=new RaceCalls(),next=(on=true)=>calls.next(h,p,on,mode);
  h.countdown=null;p.laps=[];p.finish=null;
  assert.equal(next(),undefined);
  h.countdown=3;assert.equal(next(),'ready');assert.equal(next(false),undefined);
  assert.equal(next(),undefined);
  h.countdown=0;assert.equal(next(),'start');assert.equal(next(),undefined);
  p.laps.push({},{});assert.equal(next(),mode==='race'?'last':undefined);
  assert.equal(next(),undefined);
  p.finish=24;assert.equal(next(false),'finish');assert.equal(next(false),undefined);
  assert.equal(calls.next(null,p,true,mode),undefined);
  p.finish=null;p.laps=[];assert.equal(next(),undefined);
 }
});
test('Referee reads the next actual assignment after qualifying, every heat and timed practice',()=>{
 const course=circuit('orsk'),calls=new RaceCalls(),banks=[freshLanes()];
 const series=createSeries({count:8,lane:1,qual:15,duration:20,level:1},cleanRun);
 for(let i=0;i<=8;i++){
  const h=new TimedHeat(series,course,classes[0],banks,cleanRun);
  const next=on=>calls.next(h,h.player,on,'race');
  assert.equal(next(true),i?'ready':'quali');
  h.tick=0;assert.equal(next(true),'start');
  h.tick=h.limit-10/dt;assert.equal(next(true),'ten');
  assert.equal(next(true),undefined);
  for(const s of h.sessions){s.started=true;s.clock=14;s.laps.push({time:6,offs:0})}
  h.complete();
  const cue=i===0?'qualEnd':i<8?'lane'+assignedLane(series,0):'finish';
  assert.equal(next(false),cue);
  assert.equal(next(false),undefined);
 }
 const h=practiceGroup(course,15,2);
 for(const lane of [...sequence(8).slice(1),null]){
  const next=on=>calls.next(h,h.player,on,'basic');
  assert.equal(next(true),'practice');h.tick=0;assert.equal(next(true),'start');
  h.tick=h.limit-10/dt;assert.equal(next(true),undefined);
  h.stop(!lane);assert.equal(next(false),lane?'lane'+lane:'practiceEnd');
  if(lane)assert.ok(h.rotate(h.next));
 }
});
test('Referee calls the painted stripe in the visible grid only and leaves a gap for the marshal',()=>{
 const courses=venues.filter(v=>!v.plan).map(v=>circuit(v.id));
 for(let n=4;n<=8;n++)for(const reverse of [true,false])courses.push(buildCircuit(design({...template(0,n),reverse})));
 for(const course of courses){
  const h=practiceGroup(course);h.tick=0;
  for(const s of h.cars){
   const calls=new RaceCalls(),next=(mode='marshal')=>calls.next(h,h.player,true,mode);
   const number=laneNumber(s.index,course),stripe=1+colors.indexOf(laneColor(s.index,course));
   s.out=1.4;assert.equal(next(),undefined);
   s.out=1.2;assert.equal(next('race'),undefined);
   h.qual=true;assert.equal(next(),undefined);h.qual=false;
   assert.equal(next(),'marshal'+stripe,course.id+' '+number);
   assert.equal(next(),undefined);
   h.player.clock+=4.01;s.out=.42;assert.equal(next(),undefined);
   s.out=0;
  }
 }
});
test('Referee and restart tone follow real marshal cuts at the sensors, consoles and both bridge levels in all 40 slots',()=>{
 const places={'Датчики':'sensors','У пилотов':'pilots','На мосту':'over','Под мостом':'under'};
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id);
  for(let i=0;i<c.lanes;i++){
   const s=new Session(i,tunedProfile('prod24'),c);
   const points=new Map();
   for(s.s=0;s.s<s.track.length&&points.size<4;s.s+=.035){
    const reason=stopZone(s);
    if(reason)points.set(reason,s.s);
   }
   assert.equal(points.size,4,v.id+' '+i);
   const h={cars:[s],grids:[[s]],contacts:[{touching:new Set()}],stops:[[]],active:0,tick:600,countdown:0};
   const calls=new RaceCalls(),next=(on=true)=>calls.next(h,s,on,'marshal');
   for(const [reason,pos] of points){
    const {notes,play}=signalProbe();
    play(h,true,.8,0);
    s.s=pos;s.deslot();s.out=1.36;checkMarshal(h);
    assert.equal(h.stoppage.reason,reason);
    assert.equal(next(),places[reason]);assert.equal(next(false),undefined);
    play(h,false,.8,.01);
    const events=[];
    for(let n=0;h.stoppage;n++){
     const cue=next();
     if(cue)events.push(cue);
     holdGrid(h);
    }
    assert.equal(s.out,0);assert.deepEqual(events,['ready']);
    assert.equal(next(),'start');assert.equal(next(),undefined);
    play(h,true,.8,3);play(h,true,.8,3.01);
    assert.deepEqual(notes,[[3,1320,360]]);
   }
  }
 }
});
test('Referee interrupts an ordinary colour call on a pile-up, skipping stale warnings on a late frame',()=>{
 const h=practiceGroup();h.tick=0;h.cars[1].out=1.2;
 const calls=new RaceCalls(),next=()=>calls.next(h,h.player,true,'marshal');
 assert.equal(next(),'marshal2');
 h.stoppage={reason:'Завал',left:720};assert.equal(next(),'pile');
 h.stoppage.left=26;assert.equal(next(),undefined);
 h.stoppage=null;assert.equal(next(),'start');
 assert.equal(next(),undefined);
});

test('During a marshal cut playback interpolates successive pickups and freezes other cars exactly',()=>{
 const course=circuit('orsk'),profile=tunedProfile('prod24');
 const s=new Session(0,profile,course),other=new Session(1,profile,course);
 const h={grids:[[s,other]],contacts:[{touching:new Set()}],stops:[[]],active:0,tick:600};
 other.s=1;other.v=5;other.tick(.5);
 s.s=.01;s.v=5;s.deslot();
 for(let j=0;j<40&&!h.stoppage;j++){s.tick(0);checkMarshal(h)}
 assert.equal(h.stoppage.reason,'Датчики');
 const clock=s.clock,distance=other.s;
 let moved=false;
 while(h.stoppage){
  const before=s.loose&&{...s.loose};
  holdGrid(h);
  for(const f of [0,.2,.4,.6,.8,1]){
   const still=playback(other,f);
   assert.equal(still.s,distance);assert.equal(still.v,0);
   const p=playback(s,f);
   if(!s.loose){assert.equal(p.loose,null);continue}
   for(const k of ['x','y','z','yaw','roll','pitch','lift']){
    const value=before[k]+(s.loose[k]-before[k])*f;
    assert.ok(Math.abs(value-p.loose[k])<1e-10,k);
   }
   if(s.loose.y>before.y)moved=true;
  }
 }
 assert.ok(moved);assert.equal(s.out,0);assert.equal(s.clock,clock);
});

test('Marshal carries tall wings lower under the bridge and keeps full lift on the upper deck',()=>{
 for(const v of venues.filter(v=>!v.plan)){
  const c=circuit(v.id),s=new Session(3,tunedProfile('g7','black',{wing:'high'}),c);
  for(const zone of ['Под мостом','На мосту']){
   for(s.s=0;s.s<s.track.length;s.s+=.035)if(stopZone(s)===zone)break;
   assert.ok(s.s<s.track.length);
   s.deslot();s.tick(0);
   const {height}=s.loose.rest;
   if(zone==='На мосту')assert.equal(height,.082);
   else{
    assert.ok(height>=.008&&height<.05,v.id);
    // The full height of the wing plus the allowance for flag tilt.
    assert.ok(height+wings.g7.max/1000+.005<.207-deckThickness);
   }
   while(s.out)s.tick(0);
   assert.equal(s.loose,null);
  }
 }
});

import {marshalTeam,pilotClear,showOfficials} from './marshal-scene.js';
import {station as marshalStation} from './marshal-pose.js';

test('Track crew defaults spare low graphics and solo practice without changing the rule for cutting power',()=>{
 assert.equal(prefs.marshals,'auto');
 for(const level of [0,1,2,3])for(const heat of [null,{}, {groupPractice:true},{networkPractice:true}]){
  assert.equal(showOfficials('auto',level,heat),!!heat&&level>0);
  assert.equal(showOfficials('all',level,heat),true);
  assert.equal(showOfficials('race',level,heat),!!heat);
  assert.equal(showOfficials('off',level,heat),false);
 }
});
function overheadCamera(){
 const camera=new PerspectiveCamera(78,16/9,.05,75);
 camera.position.set(0,14,.02);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 return camera;
}
function postCar(course,post,slot){
 const {nx,nz}=course.road[post.i];
 const i=(post.nx*nx+post.nz*nz)>0?slot:7-slot;
 const s=new Session(i,tunedProfile('prod24'),course);
 s.s=course.distances[i][post.i];
 if(course.reverse)s.s=s.track.length-s.s;
 s.deslot();s.tick(0);
 return s;
}
test('Track crew protects lines of sight at the pilot consoles and reuses one rig per post across all venues',()=>{
 const team=marshalTeam(new Group()),camera=overheadCamera(),assets=new Set();
 for(const {id} of venues.filter(v=>!v.plan)){
  const course=circuit(id),player=new Session(3,classes[0],course);
  team.draw(course,player,null,player,'all',camera,1);
  assert.equal(team.posts.length,8);
  const rigs=team.group.children.filter(m=>m.isSkinnedMesh);
  assert.equal(rigs.length,8);
  for(const rig of rigs){
   assert.ok(rig.visible);assets.add(rig.skeleton);
   assert.ok(rig.geometry.index.count/3<11000);
  }
  for(let i=0;i<8;i++){
   const origin=pilotStation(course,i);
   const posts=marshalPosts(course).map(marshalStation).filter(p=>pilotClear(course,p,i));
   assert.ok(posts.length>0);
   for(const p of posts){
    const dx=p.x-origin.x,dz=p.z-origin.eyeZ;
    for(let j=0;j<course.road.length;j+=5)for(const side of [-1,1]){
     const [x,,z]=edge(j,side*course.mid*course.pitch,0,course.road);
     const a=x-origin.x,b=z-origin.eyeZ;
     const f=(dx*a+dz*b)/(a*a+b*b);
     if(f<=0||f>=1)continue;
     assert.ok(Math.hypot(dx-a*f,dz-b*f)>.3,[id,p.i,i,j,side].join('/'));
    }
   }
  }
 }
 assert.equal(assets.size,8);
 team.clear();assert.equal(team.group.visible,false);
 team.release();
});
test('Track crew grips the right model, respects pause and leaves physics and contact history untouched',()=>{
 const team=marshalTeam(new Group()),camera=overheadCamera();
 for(const {id} of venues.filter(v=>!v.plan)){
  const course=circuit(id);
  for(const post of marshalPosts(course)){
   const s=postCar(course,post,5),control=postCar(course,post,5);
   const render=()=>team.draw(course,s,null,s,'all',camera,.5);
   render();
   const active=team.posts.filter(p=>p.job);
   assert.equal(active.length,1,id+' '+post.number);
   const [p]=active;
   assert.equal(p.job.s,s);assert.equal(p.post,post);
   while(s.out>.12){s.tick(0);control.tick(0)}
   render();
   const mesh=team.group.children.filter(m=>m.isSkinnedMesh)[p.i];
   const hand=mesh.getObjectByName('hand'+p.job.side);
   const before=hand.position.clone();
   render();assert.deepEqual(hand.position,before);
   assert.ok(hand.position.y>.5);
   assert.equal(team.group.children.filter(m=>m.isMesh&&!m.isSkinnedMesh&&m.visible).length,1);
   assert.deepEqual(s.loose,control.loose);
   for(let n=0;n<1/dt;n++){s.tick(.03);control.tick(.03)}
   render();
   assert.ok(!team.posts.some(q=>q.job));
   for(const key of ['clock','s','v','offs','damage','mechanics','laps','motorTemp'])assert.deepEqual(s[key],control[key]);
  }
 }
 team.release();
});
test('Track crew never reaches through a bridge and signals a cut only until the restart warning',()=>{
 const team=marshalTeam(new Group()),camera=overheadCamera();
 for(const {id} of venues.filter(v=>!v.plan)){
  const course=circuit(id),s=new Session(3,tunedProfile('g7'),course);
  const h={series:{},active:0,cars:[s],grids:[[s]],contacts:[{touching:new Set()}],stops:[[]],tick:240};
  for(s.s=0;s.s<s.track.length;s.s+=.035)if(stopZone(s)==='Под мостом')break;
  s.deslot();s.out=1.36;checkMarshal(h);
  assert.equal(h.stoppage.reason,'Под мостом');
  const render=()=>team.draw(course,s,h,s,'all',camera,1);
  for(let j=0;j<180;j++)holdGrid(h);
  render();
  const raised=team.posts.filter(p=>p.signal);
  assert.equal(raised.length,1);
  assert.equal(raised[0].signal,1);
  assert.ok(!team.posts.some(p=>p.job));
  for(let j=0;j<350;j++)holdGrid(h);
  render();assert.ok(!team.posts.some(p=>p.signal||p.job));
  while(h.stoppage)holdGrid(h);
  render();assert.ok(!team.posts.some(p=>p.signal||p.job));
 }
 team.release();
});
test('Track crew keeps one job per station and releases a model knocked away before pickup',()=>{
 const c=circuit('orsk'),post=marshalPosts(c)[1],s=postCar(c,post,5),r=postCar(c,post,6);
 const team=marshalTeam(new Group()),camera=overheadCamera(),h={cars:[s,r]};
 const render=()=>team.draw(c,s,h,s,'all',camera,1);
 render();
 const active=team.posts.filter(p=>p.job);
 assert.equal(active.length,1);
 const [p]=active;assert.equal(p.job.s,s);
 for(let i=0;i<.8/dt;i++){s.tick(0);r.tick(0)}
 render();
 s.loose.vx=2;delete s.loose.rest;s.out=.85;render();
 assert.ok(p.job.cancelled);
 for(let i=0;i<1/dt;i++){s.tick(0);r.tick(0)}
 render();assert.ok(!team.posts.some(p=>p.job));
 team.release();
});

import {steward,statures,shin as shinLength} from './marshal-model.js';
import {animate as moveMarshal,floor as marshalFloor} from './marshal-pose.js';
test('Track crew plants both shoes on the floor while leaning and signalling at every post',()=>{
 const c=circuit('orsk');
 for(const p of marshalPosts(c).map(marshalStation)){
  const {mesh,joints}=steward(p.i);
  mesh.scale.setScalar(statures[p.i]);mesh.position.y=marshalFloor;
  const vertex=new Vector3(),ankle=new Vector3(),sole={};
  for(const t of [0,.3,.6,1]){
   moveMarshal(joints,p,t,null,null,t);
   mesh.updateMatrixWorld(true);
   for(const side of [-1,1]){
    const foot=joints['shoe'+side],knee=joints['calf'+side];
    sole[side]??=foot.position.clone();
    assert.deepEqual(foot.position,sole[side]);
    ankle.copy(foot.position);ankle.y+=.089;
    assert.ok(Math.abs(ankle.distanceTo(knee.position)-shinLength)<1e-6);
   }
   let bottom=Infinity;
   for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,vertex);vertex.applyMatrix4(mesh.matrixWorld);
    assert.ok(Number.isFinite(vertex.lengthSq()));
    bottom=Math.min(vertex.y,bottom);
   }
   assert.ok(Math.abs(bottom-marshalFloor)<1e-6);
  }
  mesh.skeleton.dispose();
 }
});

import {controlCard,toolReading} from './control-card.js';

test('Control desk matches the entry sheet and distinguishes a free spindle from contact in every class',()=>{
 for(const {id} of classes)for(const clearance of [.65,.8,1.05]){
  const car=tunedProfile(id,'black',{clearance});
  const data=controlCard(car);
  assert.ok(data.entry&&!data.single);
  assert.equal(data.blade.pass,clearance>=.8);
  assert.equal(data.blade.value,800);
  assert.equal(data.pair.clearance,clearance);
  if(clearance<.8)assert.equal(data.ok,false);
  assert.equal(toolReading(data,'deck',true),null);
  for(const closed of [true,false]){
   const blade=toolReading(data,'frame',closed);
   assert.equal(blade.insert,closed);
   assert.equal(blade.pass,clearance>=.8);
   for(const side of ['left','right']){
    const measured=toolReading(data,side,closed);
    assert.equal(measured.contact,closed);
    assert.equal(measured.value,Math.round(car.wheels.radius*2000)+(closed?0:3000));
    assert.equal(measured.side,side==='left'?-1:1);
   }
  }
 }
});

test('Control desk sees the same used pair in the holding tray, heat and archive without changing wear',()=>{
 for(const {id} of classes){
  const car=tunedProfile(id),t=new TyreSet(id,car.setup);
  t.advance(1340,1620,-.7);
  const old=JSON.stringify(t),session={tyres:t};
  const pilot={wear:t.seconds,split:t.split,exposure:t.exposure};
  for(const source of [{session},{pilot},{record:{...t}}]){
   const data=controlCard(car,source);
   assert.ok(data.used&&!data.entry&&data.ok&&!data.single);
   assert.deepEqual(data.sides,diameters(t));
   assert.ok(data.sides.right<data.sides.left);
   assert.equal(data.pair.clearance,t.clearance);
   assert.ok(!data.blade.pass);
   assert.equal(data.blade.side,1);
   assert.ok(toolReading(data,'frame',true).insert);
   assert.ok(!toolReading(data,'frame',false).insert);
   assert.ok(data.blade.insert);
  }
  assert.equal(JSON.stringify(t),old);
  assert.equal(controlCard(car,{pilot:{wear:0,split:t.split,exposure:t.exposure}}).pair.clearance,.8);
 }
});

test('Control desk retains unequal Production-32 tyres after a cup reload and exports only measured sides',()=>{
 const field=issueFixture('prod32',8);
 const heat=finishInspection(field,h=>h.player.tyres.advance(450,815,.9));
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(field.series,[],store));
 const series=loadCup(store).series;
 const record=series.inspection.records.find(r=>!r.id);
 const data=controlCard(heat.player.car,{record});
 assert.equal(data.ok,true);
 assert.ok(data.sides.left<data.sides.right);
 assert.deepEqual(data.sides,diameters(heat.player.tyres));
 const parts=()=>protocol(series).slice(1).split('\r\n').map(s=>s.slice(1,-1).split('";"'));
 const [header,...rows]=parts();
 const row=rows.find(r=>r.at(-2)==='8'&&r.at(-1));
 const cols=['слева','справа'].map(k=>header.indexOf('Ø '+k+' на финише, мм'));
 for(const [i,key] of ['left','right'].entries()){
  const value=(data.sides[key]/1000).toFixed(3).replace('.',',');
  assert.equal(row[cols[i]],value);
 }
 delete record.leftLoss;delete record.rightLoss;
 const old=controlCard(heat.player.car,{record});
 assert.ok(old.single);
 assert.equal(old.pair.clearance,record.clearance);
 assert.equal(toolReading(old,'left',true).value,Math.round(1000*record.diameter));
 assert.equal(toolReading(old,'right',true),null);
 assert.ok(parts().filter(r=>r.at(-2)==='8').every(r=>cols.every(c=>r[c]==='')));
 record.dsq=true;
 assert.equal(controlCard(heat.player.car,{record}).ok,false);
});

import {pilotNames,styleFor} from './pilot-style.js';

test('Pilot style follows one of 39 names through seeding, different youth rosters and a restored cup',()=>{
 assert.equal(pilotNames.length,39);
 const profiles=pilotNames.map((name,i)=>styleFor(i+1));
 assert.equal(new Set(profiles.map(p=>p.reserve)).size,39);
 for(const [i,p] of profiles.entries()){
  assert.equal(p.name,pilotNames[i]);
  assert.equal(styleFor(1,p.name),p);
  assert.ok(p.reserve>=.007&&p.reserve<=.042&&Math.abs(p.approach)<=.011);
  assert.ok(Math.abs(p.lateBias)<1&&Object.isFrozen(p));
 }
 assert.equal(styleFor(0,pilotNames[0]),undefined);
 const model=tunedProfile('es32'),course=circuit('orsk');
 const series=createSeries({model:model.id,count:8,name:pilotNames[0],course:course.id,lane:3,level:2,qual:10,duration:1});
 const banks=[freshLanes()];
 series.pilots[1].name=pilotNames[21];
 const qual=new TimedHeat(series,course,model,banks,cleanRun);
 assert.equal(qual.player.pilotStyle,undefined);
 assert.equal(tourJournal(qual,0).style,undefined);
 assert.equal(tourJournal(qual,1).style,profiles[21]);
 while(!qual.results)qual.step(0,.55,0);
 const first=new TimedHeat(series,course,model,banks,cleanRun);
 while(!first.results)first.step(0,.55,0);
 const store={setItem(k,v){this[k]=v},getItem(k){return this[k]}};
 assert.ok(saveCup(series,banks,store));
 const copy=loadCup(store);
 const second=new TimedHeat(copy.series,course,model,copy.banks,cleanRun);
 for(let i=1;i<8;i++){
  const rival=second.sessions[i];
  assert.notEqual(rival.index,first.sessions[i].index);
  assert.equal(rival.pilotStyle,qual.sessions[i].pilotStyle);
  assert.equal(rival.pilotStyle,first.sessions[i].pilotStyle);
  assert.equal(rival.knowsLane,rival.index===qual.sessions[i].index);
 }
});

test('Pilot style changes only trigger inputs on the same slot and the seven reactions follow every rotation',()=>{
 const course=circuit('ufa'),profile=tunedProfile('es32');
 const reactions=[],times=[];
 for(const lane of [1,3,8]){
  const series=createSeries({model:profile.id,count:8,course:course.id,lane,level:2,qual:15,duration:1});
  const heat=new TimedHeat(series,course,profile,[freshLanes()],cleanRun);
  const starts=[];
  for(const [i,s] of heat.sessions.entries()){
   if(!i)continue;
   const replay=new Session(s.index,profile,course);
   assert.equal(s.car,profile);
   for(let j=0;j<12/dt&&s.laps.length<2;j++){
    const gas=heat.drivers[i](j);
    assert.ok(gas>=0&&gas<=1);
    if(gas&&starts[i-1]==null)starts[i-1]=j;
    s.tick(gas,.55);replay.tick(gas,.55);
   }
   assert.equal(s.offs,0);
   assert.deepEqual(s.laps,replay.laps);
   assert.equal(s.tyres.diameter,replay.tyres.diameter);
   if(lane===3)times.push(s.laps[1].time);
  }
  assert.equal(new Set(starts).size,7);
  reactions.push(starts);
 }
 assert.deepEqual(reactions[0],reactions[1]);
 assert.deepEqual(reactions[0],reactions[2]);
 assert.equal(new Set(times).size,7);
});

test('Pilot style remains visible in live journals and practice revisits but never in network or player rows',()=>{
 const group=practiceGroup(circuit('umelets'),0,3);
 const old=group.cars[1],place=group.player.index,style=old.pilotStyle;
 assert.equal(style,styleFor(1));
 assert.equal(practiceJournal(old,'Илья',true).style,style);
 assert.equal(practiceJournal(group.player,'Илья',true).style,undefined);
 assert.equal(sprintJournal(old,'Илья',true).style,undefined);
 assert.equal(sprintJournal(old,'Илья').style,style);
 for(let i=0;i<18/dt;i++)group.step(0,.55,0);
 assert.ok(old.laps.length);
 assert.ok(group.rotate(group.next));
 assert.equal(group.cars[1].pilotStyle,style);
 assert.equal(group.cars[1].knowsLane,false);
 assert.ok(group.rotate(place));
 assert.equal(group.cars[1].index,old.index);
 assert.equal(group.cars[1].pilotStyle,style);
 assert.equal(group.cars[1].knowsLane,true);
});

test('Pilot style changes lift points, eases into a new lane and recovers over distance after a deslot',()=>{
 // Hold the speed probe at 10 m/s. The straight ends at 20 m.
 // Advancing the clock on its own must not make a new slot familiar.
 const car=tunedProfile('es32');
 function lift({approach=0,lateBias=0,familiar=true,out=false,distance=0,abrupt=false}={}){
  const s=new Session(1,car);
  s.pilotStyle={...styleFor(1),approach,lateBias};
  s.track={length:60,pose:x=>({slope:0,k:x>=20&&x<22?1/.35:0})};
  s.v=s.wheelSpeed=10;
  s.knowsLane=familiar;
  const control=autoDriver(s,1,abrupt?()=>.034:cleanRun);
  if(out){
   s.out=1;
   assert.equal(control(1),0);
   s.out=0;
  }
  s.clock=4;s.rollTravel+=distance;s.driveTravel+=75;
  for(let j=0;j<=180;j++){
   s.s=abrupt&&j?19.9:14+j/30;
   if(!control(960+j*4))return j;
  }
  assert.fail('No lift before bend');
 }
 const normal=lift();
 assert.ok(lift({approach:-.011})<normal&&lift({approach:.011})>normal);
 assert.ok(lift({familiar:false})<normal);
 assert.equal(lift({familiar:false,distance:30}),normal);
 assert.ok(lift({out:true})<normal);
 assert.equal(lift({out:true,distance:5}),normal);
 assert.equal(lift({abrupt:true,lateBias:-.26}),1);
 assert.ok(lift({abrupt:true,lateBias:.26})>1);
});

import {pilotTeam,stationCamera,showDrivers,gaze} from './pilot-scene.js';
import {viewLabel as raceCameraLabel} from './race-view.js';
import {upper as upperArm,lower as forearm} from './marshal-model.js';

test('Driver view is a temporary spectator lens and never adds silhouettes to the pilot camera',()=>{
 assert.equal(prefs.drivers,'auto');
 for(const level of [0,1,2,3])for(const heat of [null,{}, {groupPractice:true},{networkPractice:true}]){
  for(const pref of ['auto','race','all','off']){
   assert.equal(showDrivers(pref,level,heat,'pilot'),false);
   assert.equal(showDrivers(pref,level,heat,'stations'),pref!=='off');
   for(const lens of ['hood','chase','all']){
    assert.equal(showDrivers(pref,level,heat,lens),pref==='all'||!!heat&&(pref==='race'||pref==='auto'&&level>0));
   }
  }
 }
 assert.equal(raceKey({code:'F7'}),'stations');
 assert.equal(raceKey({code:'F7',altKey:true}),undefined);
 const viewer=new RaceView();
 viewer.changeLens();viewer.toggleStations();
 for(const label of ['Зона пилотов','Весь ряд','Пульт крупно','В полный рост','Зона пилотов']){
  assert.equal(raceCameraLabel('stations',viewer.stationLens),label);
  viewer.changeLens();
 }
 viewer.toggleStations();
 assert.equal(viewer.stations,false);assert.equal(viewer.alternate,true);
 viewer.toggleStations();viewer.reset();
 assert.equal(viewer.stations,false);assert.equal(viewer.stationLens,0);
});

function controlPost(session){
 const q=session.track.at(session.s);
 const body=new Group();body.position.set(...q);
 return {body,rival:session};
}
test('Real plugs align to three sockets in every room and stay fixed when the pilot rotates to a new lane',()=>{
 const scene=new Group(),team=pilotTeam(scene),cam=overheadCamera();
 const v=new Vector3(),p=new Vector3(),point=new Vector3();
 for(const venue of venues.filter(v=>!v.plan)){
  const course=circuit(venue.id);
  const field=Array.from({length:course.lanes},(_,i)=>{
   const s=new Session(i,tunedProfile('prod24'),course);
   s.pilotStyle=styleFor(i);return controlPost(s);
  });
  const [own,...others]=field;
  for(let turn=0;turn<2;turn++){
   team.draw(course,own.rival,own.body,others,{},cam);
   scene.updateMatrixWorld(true);
   assert.equal(team.rigs.size,field.length);
   for(const [id,r] of team.rigs){
    const {mesh,joints:j,owner:s}=r;
    assert.ok(mesh.visible&&mesh.isSkinnedMesh);
    assert.equal(s,field[id].rival);
    const {x,z}=pilotStation(course,s.index);
    const a=mesh.geometry.attributes;
    const k=mesh.skeleton.bones.indexOf(j.loom);
    const hits=[0,0,0];
    for(let i=0;i<a.position.count;i++){
     if(a.skinIndex.getX(i)!==k)continue;
     mesh.localToWorld(mesh.getVertexPosition(i,v));
     if(Math.abs(v.y-.0074)<1e-6){
      const offset=Math.round((v.x-x)/.04);
      assert.ok(Math.abs(offset)<=1);
      const radius=Math.hypot(v.x-x-.04*offset,v.z-z-.013);
      assert.ok(radius>.005&&radius<.007);
      hits[offset+1]++;
     }
     if(Math.abs(v.z-z)<.095)assert.ok(v.y>.007);
    }
    assert.deepEqual(hits,[10,10,10]);
    for(const aspect of [4/3,16/9,21/9]){
     const camera=new PerspectiveCamera(35,aspect,.06,50);
     for(const lens of [0,1,2,3]){
      stationCamera(camera,p,course,s,lens,id===0);
      camera.lookAt(p);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      for(const check of lens===1?team.rigs.values():[r]){
       for(const bone of lens===2?[check.joints.lever]:[check.joints.head,check.joints.lever]){
        bone.getWorldPosition(point).project(camera);
        assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1);
       }
      }
     }
    }
   }
   for(const {rival:s} of field)s.index=(s.index+1)%course.lanes;
  }
 }
 team.release();assert.equal(team.group.children.length,0);
});

test('All 39 rivals and the player keep both hands on the controller and fit between the neighbouring posts',()=>{
 const team=pilotTeam(new Group()),cam=overheadCamera(),s=new Session(3);
 const {body}=controlPost(s),p=new Vector3(),v=new Vector3();
 for(let id=0;id<=pilotNames.length;id++){
  s.pilotStyle=styleFor(id);s.clock=1.77*id;
  team.draw(s.course,s,body,[],{},cam);
  const r=team.rigs.get(id),{joints:j,mesh,grip}=r;
  mesh.updateMatrixWorld(true);
  for(const side of [-1,1]){
   const arm=j['arm'+side],fore=j['fore'+side];
   assert.ok(Math.abs(arm.position.distanceTo(fore.position)-upperArm)<1e-6);
   const end=p.set(0,-forearm,0).applyQuaternion(fore.quaternion).add(fore.position);
   const wrist=v.set(side<0?-.043:.065,side<0?-.012:.028,-.043).applyQuaternion(grip.rotation).add(grip.position);
   assert.ok(end.distanceTo(wrist)<1e-6);
  }
  for(let k=0;k<mesh.geometry.attributes.position.count;k++){
   mesh.getVertexPosition(k,p);
   assert.ok(Math.abs(p.x*mesh.scale.x)<.255&&p.y>=-1e-6&&Number.isFinite(p.z),'pilot '+id);
  }
  assert.ok(team.rigs.size<=8);
 }
 team.release();
});

test('The physical lever follows pre-ramp command, holds through pause and releases at a stoppage, deslot, service or finish',()=>{
 const s=new Session(3),other=new Session(4),team=pilotTeam(new Group()),cam=overheadCamera();
 other.pilotStyle=styleFor(7);
 const {body}=controlPost(s),rival=controlPost(other);
 const show=heat=>team.draw(s.course,s,body,[rival],heat,cam);
 show({});
 const rig=team.rigs.get(0),j=rig.joints;
 const atRest=j.lever.quaternion.clone();
 s.tick(.8);other.tick(.22);show({});
 const deflection=()=>j.lever.quaternion.angleTo(atRest);
 assert.ok(Math.abs(deflection()-.36)<1e-6);
 const second=team.rigs.get(7);
 assert.ok(Math.abs(second.joints.lever.quaternion.angleTo(second.grip.rotation)-.099)<1e-6);
 const yaw=j.head.rotation.y;
 body.position.x+=4;show({});assert.equal(j.head.rotation.y,yaw);
 s.tick(.8);show({});assert.ok(j.head.rotation.y<yaw);
 for(const heat of [{stoppage:{}},{countdown:1},{results:[]}]){
  show(heat);assert.ok(deflection()<1e-6);
 }
 for(const change of [{out:1},{finish:6},{servicing:true},{pitTime:8}]){
  Object.assign(s,change);show({});assert.ok(deflection()<1e-6);
  Object.assign(s,{out:0,finish:null,servicing:false,pitTime:0});
 }
 show({});assert.ok(deflection()>.35);
 team.release();
});

test('LT and a face button switch pilot lenses only on a fresh gamepad press, leaving throttle assignments alone',()=>{
 for(const [key,expected] of [[3,'stations'],[2,'lens']]){
  for(const channel of ['b7','b6','b'+key]){
   const pad=mock518(),read=padReader();pad.mapping='standard';
   pad.buttons[6].value=pad.buttons[key].value=1;
   assert.equal(read(pad,channel,0).panel,undefined);
   pad.buttons[key].value=0;read(pad,channel,10);
   pad.buttons[key].value=1;
   assert.equal(read(pad,channel,15).panel,channel==='b7'?expected:undefined);
   assert.equal(read(pad,channel,1015).panel,undefined);
  }
 }
});

test('The row lens follows a custom start and never fills empty driver posts on four to eight lane layouts',()=>{
 const scene=new Group(),team=pilotTeam(scene),cam=overheadCamera(),p=new Vector3(),aim=new Vector3();
 for(let n=4;n<=8;n++)for(const reverse of [true,false]){
  const storage=layoutStorage(),v=saveTrack({...template(1,n,112),reverse},storage);
  try{
   const course=circuit(v.id),positions=[laneIndex(1,course),laneIndex(n,course)];
   const [local,remote]=positions.map(i=>controlPost(new Session(i,tunedProfile('junior32'),course)));
   stationCamera(cam,aim,course,local.rival,1,true);
   cam.lookAt(aim);cam.updateProjectionMatrix();cam.updateMatrixWorld();
   team.draw(course,local.rival,local.body,[remote],{},cam);
   scene.updateMatrixWorld(true);
   const live=[...team.rigs.values()].filter(r=>r.mesh.visible);
   assert.equal(live.length,2);
   for(const r of live){
    const post=pilotStation(course,r.owner.index);
    assert.ok(positions.includes(r.owner.index));
    assert.equal(r.mesh.position.x,post.x);
    r.joints.head.getWorldPosition(p).project(cam);
    assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1);
   }
   team.draw(course,local.rival,local.body,[],null,cam);
   assert.equal([...team.rigs.values()].filter(r=>r.mesh.visible).length,1);
  }finally{removeTrack(v.id,storage)}
 }
 team.release();
});

import {fingerAt,fingerFrame,pivot as leverPin,travel as leverTravel} from './trigger-hand.js';
import {triggerPosition} from './pilot-scene.js';

test('Trigger finger keeps the root fixed and both phalanges at length with the pad tangent to the lever',()=>{
 const frame=fingerFrame(),root=frame.base.clone(),axis=new Vector3(1,0,0),pin=new Vector3(...leverPin);
 const contact=new Vector3(),previous=new Vector3();
 for(let i=0;i<=1000;i++){
  const angle=i*leverTravel/1000;
  fingerAt(frame,angle);
  const {base,knuckle,last,pad}=frame;
  assert.ok(base.distanceTo(root)<1e-10);
  assert.ok(Math.abs(knuckle.distanceTo(base)-.038)<1e-9);
  assert.ok(Math.abs(knuckle.distanceTo(last)-.025)<1e-9);
  assert.ok(Math.abs(last.distanceTo(pad)-.010)<1e-9);
  contact.set(0,-.035,-.002).applyAxisAngle(axis,angle).add(pin);
  assert.ok(Math.abs(pad.distanceTo(contact)-.009)<1e-9);
  if(i)assert.ok(pad.z<previous.z&&pad.distanceTo(previous)<.000017);
  previous.copy(pad);
 }
});

test('Controller rig blends the actual skin over three joints, anchors the wire plugs and lights the selected step',()=>{
 const team=pilotTeam(new Group()),cam=overheadCamera(),s=new Session(3);
 const {body}=controlPost(s);
 const draw=controls=>team.draw(s.course,s,body,[],{},cam,controls);
 draw();const r=team.rigs.get(0),j=r.joints;
 const {mesh}=r,{position,skinWeight,skinIndex,finish}=mesh.geometry.attributes;
 assert.equal(position.count,finish.count);assert.ok(finish.array.every(Number.isFinite));
 const id=key=>mesh.skeleton.bones.indexOf(j[key]),tips=[],pins=[],movable=[];
 for(let i=0;i<position.count;i++){
  const a=skinIndex.getX(i),b=skinIndex.getY(i),w=skinWeight.getX(i);
  assert.ok(w>=0&&w<=1&&Math.abs(w+skinWeight.getY(i)-1)<1e-6);
  assert.ok(a<mesh.skeleton.bones.length&&b<mesh.skeleton.bones.length);
  if(a===id('indexEnd')&&w===1)tips.push(i);
  if(a===id('loom')&&position.getY(i)<.82)pins.push(i);
  if(a===id('loom')&&b===id('strainRelief')&&w===0)movable.push(i);
 }
 assert.ok(tips.length>40&&pins.length>=90&&movable.length>=10);
 const vertex=new Vector3(),expected=new Vector3(),local=new Vector3();
 for(let i=0;i<=12;i++){
  s.clock=1+i*.11;s.triggerInput=i/12;
  const settings={step:i%7,brake:i/12,speed:.7,trim:.3};
  draw(settings);mesh.updateMatrixWorld(true);
  for(const k of pins)assert.ok(mesh.getVertexPosition(k,vertex).distanceTo(expected.fromBufferAttribute(position,k))<1e-6);
  for(const k of movable){
   expected.fromBufferAttribute(position,k).add(j.strainRelief.position);
   assert.ok(mesh.getVertexPosition(k,vertex).distanceTo(expected)<1e-6);
  }
  for(const k of tips){
   // Test the deformed vertices rather than inferring motion from the lever.
   expected.fromBufferAttribute(position,k).sub(local.set(0,.007,.056)).add(r.finger.pad)
    .applyQuaternion(r.grip.rotation).add(r.grip.position);
   assert.ok(mesh.getVertexPosition(k,vertex).distanceTo(expected)<1e-6);
  }
  expected.set(0,.069,(20+9*(settings.step-3))/1000).applyQuaternion(r.grip.rotation).add(r.grip.position);
  assert.ok(j.stepLight.position.distanceTo(expected)<1e-8);
  for(const [knob,v] of [['brakeKnob',settings.brake],['speedKnob',.7],['trimKnob',.3]]){
   const axis=local.set(0,1,0).applyQuaternion(j[knob].quaternion);
   expected.set(0,Math.cos(v*4.5-2.25),Math.sin(v*4.5-2.25)).applyQuaternion(r.grip.rotation);
   assert.ok(expected.distanceTo(axis)<1e-7);
  }
 }
 team.release();
});

test('Local trigger stroke survives a non-linear curve but is never assigned to another pilot or a higher keyboard command',()=>{
 const s=new Session(2),bot=new Session(5),raw=.5;
 const command=triggerGas(raw,'custom',.5,[9,26,63]);
 const settings={stroke:{raw,command,owner:s}};
 s.tick(command,.64,4);bot.tick(command);
 assert.equal(s.pilotBrake,.64);assert.equal(s.pilotStep,4);
 assert.equal(triggerPosition(s,settings),.5);
 assert.equal(triggerPosition(bot,settings),.26);
 s.tick(1);assert.equal(triggerPosition(s,settings),1);
 const pico={speed:.6,trim:.82,brake:.5,step:5,cartridge:100,turbo:false};
 settings.stroke.command=picoGas(raw,pico);
 s.tick(settings.stroke.command,pico.brake,pico.step);
 assert.notEqual(s.triggerInput,raw);
 assert.equal(triggerPosition(s,settings),raw);
 assert.equal(triggerPosition(s),s.triggerInput);
});

import {driverDetail} from './driver-distance.js';

test('Projected controller size responds to zoom, high DPI and depth without toggling near the threshold',()=>{
 const r=steward(0,true),g=r.mesh.geometry,{index}=g,origin=new Vector3(),near=r.nearCount;
 const camera=new PerspectiveCamera(50,16/9,.01,100);
 function position(px,height=1080,zoom=1){
  camera.zoom=zoom;camera.updateProjectionMatrix();
  camera.position.z=.12*1080/(2*Math.tan(25*Math.PI/180)*px);
  camera.updateMatrixWorld();
  driverDetail(r,camera,origin,height);
  assert.equal(g.index,index);
  return g.drawRange.start;
 }
 assert.equal(position(92),0);
 for(let i=0;i<80;i++)assert.equal(position(79+4.9*Math.sin(i)),0);
 assert.equal(position(73),near);
 assert.equal(g.drawRange.count,g.index.count-near);
 for(let i=0;i<80;i++)assert.equal(position(79+4.9*Math.sin(i)),near);
 assert.equal(position(85),0);
 assert.equal(position(60),near);
 assert.equal(position(60,2160),0);
 assert.equal(position(60),near);
 assert.equal(position(60,1080,2),0);
 assert.equal(position(90,540),0);
 const ortho=new OrthographicCamera(-3,3,2,-2,.05,30);
 ortho.position.z=12;ortho.updateMatrixWorld();
 driverDetail(r,ortho,origin,1080);assert.equal(g.drawRange.start,near);
 ortho.zoom=4;ortho.updateProjectionMatrix();
 driverDetail(r,ortho,origin,1080);assert.equal(g.drawRange.start,0);
 assert.equal(g.drawRange.count,near);
 assert.equal(index.version,0);
 g.dispose();r.mesh.material.dispose();r.mesh.skeleton.dispose();
});

test('Distant drivers retain their faces, fingers, lead and live choke lamp without reusing mutable build buffers',()=>{
 const first=steward(0,true),initial=first.mesh.geometry;
 const saved=Object.values(initial.attributes).map(a=>a.array.slice());
 const faces=initial.index.array.slice();
 for(let id=0;id<48;id++){
  const {mesh,nearCount}=id?steward(id,true):first;
  const g=mesh.geometry,idx=g.index.array,far=idx.subarray(nearCount);
  assert.ok(nearCount%3===0&&far.length%3===0&&far.length>0&&far.length<nearCount*.54);
  const a=g.attributes,n=a.position.count;
  const names=mesh.skeleton.bones.map(b=>b.name),active=new Set();
  for(let i=0;i<far.length;i+=3){
   const x=far[i],y=far[i+1],z=far[i+2];
   assert.ok(x<n&&y<n&&z<n&&x!==y&&y!==z&&z!==x);
   active.add(names[a.skinIndex.getX(x)]);
  }
  for(const name of ['head','iris-1','iris1','indexBase','indexMid','indexEnd','lever','stepLight','loom','brakeKnob']){
   assert.ok(active.has(name),name);
  }
  // Both eyeballs turn as rigid units. The lid controller is referenced
  // by a zero-weight attribute on both eyes and the forehead.
  const lid=names.indexOf('eyes');
  assert.ok(lid>=0);
  for(const eye of ['iris-1','iris1']){
   const bone=names.indexOf(eye);
   for(const i of far)if(a.skinIndex.getX(i)===bone){
    assert.equal(a.skinIndex.getY(i),lid);
    assert.equal(a.skinWeight.getY(i),0);
   }
  }
  const portraitBones=new Set(['head','eyes','iris-1','iris1'].map(name=>names.indexOf(name)));
  const facial=vertex=>portraitBones.has(a.skinIndex.getX(vertex));
  assert.deepEqual(far.filter(facial),idx.subarray(0,nearCount).filter(facial));
  if(id){g.dispose();mesh.skeleton.dispose();mesh.material.dispose()}
 }
 const official=steward(0);
 assert.equal(official.nearCount,undefined);
 assert.ok(official.mesh.geometry.index.count>0);
 for(const [i,a] of Object.values(initial.attributes).entries())assert.deepEqual(a.array,saved[i]);
 assert.deepEqual(initial.index.array,faces);
 for(const {mesh} of [official,first]){mesh.geometry.dispose();mesh.material.dispose();mesh.skeleton.dispose()}
});

test('Station detail keeps the watched pilot at full resolution and reduces all eight in the row at 1080p',()=>{
 const team=pilotTeam(new Group()),cam=new PerspectiveCamera(35,16/9,.06,60),aim=new Vector3();
 for(const {id,plan} of venues){
  if(plan)continue;
  const course=circuit(id);
  const [first,...opponents]=Array.from({length:8},(_,i)=>controlPost(new Session(i,tunedProfile('prod24'),course)));
  for(const lens of [1,2,0,1,3,1]){
   const {rival:s,body}=first;
   stationCamera(cam,aim,course,s,lens,true);
   cam.lookAt(aim);cam.updateProjectionMatrix();cam.updateMatrixWorld();
   team.draw(course,s,body,opponents,{},cam,undefined,1080,lens===3?s:null);
   const live=[...team.rigs.values()].filter(r=>r.mesh.visible);
   if(lens===1){
    assert.equal(live.length,8);
    for(const r of live)assert.equal(r.mesh.geometry.drawRange.start,r.nearCount);
   }else{
    const r=live.find(q=>q.owner===s);
    assert.equal(r.mesh.geometry.drawRange.start,0);
    assert.equal(r.mesh.geometry.drawRange.count,r.nearCount);
   }
  }
 }
 team.release();
});

import {driverStyle} from './driver-style.js';
import {eyeLine,eyeCentre,eyeDepth,eyeRadius} from './driver-eyes.js';

test('Portrait and race jersey follow the roster name across heat numbers and lane changes',()=>{
 const team=pilotTeam(new Group()),cam=overheadCamera(),s=new Session(3);
 const {body}=controlPost(s),outfits=new Set(),palette=new Set(),designs=new Set(),hair=new Set();
 const view=new PerspectiveCamera(35,16/9,.06,60),aim=new Vector3(),point=new Vector3();
 const count=pilotNames.length;
 for(let id=0;id<=count;id++){
  const profile=driverStyle(id);
  assert.ok(Object.isFrozen(profile));
  outfits.add(JSON.stringify(profile));
  palette.add(profile.jersey);designs.add(profile.design);hair.add(profile.cut);
  s.pilotStyle=id?styleFor(1,pilotNames[id-1]):null;
  team.draw(s.course,s,body,[],{},cam);
  const old=team.rigs.get(id);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  old.mesh.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.teamDesign.value,profile.design);
  assert.equal(shader.uniforms.teamTrim.value.getHex(),profile.detail);
  assert.equal(shader.uniforms.teamAccent.value.getHex(),profile.accent);
  const {finish,color}=old.mesh.geometry.attributes;
  const {mesh}=old;
  const {skinIndex}=mesh.geometry.attributes;
  const head=mesh.skeleton.bones.indexOf(old.joints.head),handle=mesh.skeleton.bones.indexOf(old.joints.handle);
  mesh.updateMatrixWorld(true);
  stationCamera(view,aim,s.course,s,0,true);
  view.lookAt(aim);view.updateProjectionMatrix();view.updateMatrixWorld();
  const toward=Math.sign(view.position.x-aim.x)*.51;
  let ink=false;
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)===-1)ink ||= color.getX(i)>0;
   const joint=skinIndex.getX(i);
   if(joint!==head&&joint!==handle)continue;
   mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
   if(joint===head){
    const neighbour=point.clone();neighbour.x+=toward;
    assert.ok(neighbour.project(view).y<.98,'cropped neighbour '+id);
   }
   point.project(view);
   assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<1,'cropped pilot '+id);
  }
  assert.ok(ink);
  s.index=(s.index+1)%s.course.lanes;
  team.draw(s.course,s,body,[],{},cam);
  assert.equal(team.rigs.get(id),old);
  assert.equal(driverStyle(id),profile);
 }
 assert.equal(outfits.size,count+1);
 assert.deepEqual([palette.size,designs.size,hair.size],[12,6,6]);
 team.release();
});

test('Gaze rotates the eyes in their sockets and blinking never compresses the pupils',()=>{
 const {joints:j,mesh}=steward(0,true);
 j.head.position.set(1,2,-3);
 for(const yaw of [-1.09,0,1.09]){
  j.head.rotation.set(.53,yaw,.02,'YXZ');
  const q=j.head.quaternion.clone().invert();
  for(const blink of [1,.41,.085])for(const x of [-.0026,0,.0026]){
   gaze(j,blink,x);
   const p=j.eyes.position.clone().sub(j.head.position).applyQuaternion(q);
   assert.ok(p.distanceTo(new Vector3(0,eyeLine,0))<1e-10);
   assert.equal(j.eyes.scale.y,blink);
   for(const side of [-1,1]){
    const iris=j['iris'+side];
    const d=iris.position.clone().sub(j.eyes.position).applyQuaternion(q);
    assert.ok(d.distanceTo(new Vector3(side*eyeCentre,0,eyeDepth))<1e-10);
    assert.deepEqual(iris.scale.toArray(),[1,1,1]);
    const axis=new Vector3(0,0,eyeRadius).applyQuaternion(iris.quaternion).applyQuaternion(q);
    assert.ok(Math.abs(axis.x-x)<1e-10&&Math.abs(axis.y)<1e-10);
    assert.ok(Math.abs(axis.length()-eyeRadius)<1e-10&&axis.z>0);
   }
  }
 }
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
});

test('Gaze stays still at the same clock tick and returns to centre when time resets',()=>{
 const team=pilotTeam(new Group()),cam=overheadCamera(),s=new Session(3),{body}=controlPost(s);
 const draw=()=>team.draw(s.course,s,body,[],{},cam);
 s.clock=4;draw();
 const rig=team.rigs.get(0);
 body.position.x+=20;s.clock+=1/60;draw();
 assert.ok(rig.glance<0);
 const frozen=rig.joints.iris1.quaternion.toArray();
 body.position.x-=40;draw();
 assert.deepEqual(rig.joints.iris1.quaternion.toArray(),frozen);
 s.clock+=1/60;draw();assert.ok(rig.glance>0);
 s.clock=0;draw();
 assert.ok(Math.abs(rig.glance)<1e-10);
 team.release();
});

import {driverId,podiumFace} from './driver-style.js';
import {prizeWinner} from './marshal-model.js';

test('Winners follow the finish order even when the network guest, host and a bot use the same nickname',()=>{
 const course=circuit('orsk');
 const cars=[1,5,3].map(index=>new Session(index,tunedProfile('prod24'),course));
 const [host,guest,third]=cars;
 const name=()=>pilotNames[0];
 const paint=s=>'paint-'+s.index;
 host.finish=43;guest.finish=40;
 assert.equal(sprintPodium(cars,name,paint,true,guest),undefined);
 third.finish=42;
 for(const local of cars){
  const photo=sprintPodium(cars,name,paint,true,local);
  assert.deepEqual(photo.drivers.map(podiumFace),[guest,third,host].map(s=>s===local?0:40+s.index));
  assert.deepEqual(photo.drivers.map(d=>d.paint),[guest,third,host].map(paint));
  assert.equal(photo.drivers.filter(d=>d.appearance===0).length,1);
 }
 host.pilotStyle=styleFor(1);
 third.pilotStyle=styleFor(2);
 host.finish=null;
 const snapshot=sprintPodium([guest,host,third],name,paint);
 assert.ok(snapshot.snapshot);
 assert.deepEqual(snapshot.drivers.map(podiumFace),[0,2,1]);
 assert.equal(snapshot.drivers[2].finish,null);
 assert.equal(podiumFace({name:pilotNames[23]}),24);
 assert.equal(podiumFace({appearance:98,name:'Вы'}),0);
});

test('A saved podium keeps a reseeded finalist with their own name, portrait, paint and last lane',()=>{
 const series=createSeries({model:'es24',count:8,course:'ufa',name:pilotNames[6],lane:1,russian:true,
  paint:'azure',shell:1,tyres:'black',setup:{pinion:7,spur:38}});
 series.phase='final';series.round=7;series.done=true;
 series.pilots[1].name=pilotNames[26];
 series.pilots[2].name=pilotNames[30];
 for(const p of series.pilots){
  p.seed=p.id+1;
  p.score.laps=90-p.id;
  p.history=[{lane:8-p.id},{lane:p.id+1}];
 }
 series.pilots[2].dsq=true;
 series.pilots[1].score.laps=92;
 const result=cupPodium(series);
 const snapshot=JSON.parse(JSON.stringify(result));
 assert.deepEqual(snapshot.drivers.map(podiumFace),[27,0,3]);
 for(const [i,id] of [1,0,3].entries()){
  const entry=snapshot.drivers[i];
  assert.equal(entry.name,series.pilots[id].name);
  assert.equal(entry.lane,id+1);
  assert.equal(entry.paint,racePaint(series,id));
  const style=styleFor(id,entry.name);
  assert.equal(podiumFace(entry),driverId({pilotStyle:style},true));
 }
 series.pilots[1].name='Другой';
 series.config.paint='scarlet';
 series.config.setup.pinion=8;
 series.pilots[0].history.at(-1).lane=3;
 assert.deepEqual(snapshot,result);
});

test('Winners retain the correct geometry and eyelids without making unused limbs, controls or leads',()=>{
 for(let id=0;id<48;id++){
  const {mesh,joints:j,nearCount}=prizeWinner(id);
  assert.equal(nearCount,undefined);
  assert.ok(j.head&&j.torso&&j.eyes&&j['iris-1']&&j.iris1&&j['arm-1']&&j.fore1);
  for(const name of ['leg1','shoe1','hand1','lever','loom','brakeKnob','handle'])assert.equal(j[name],undefined);
  const g=mesh.geometry;
  assert.ok(g.index.count>0&&g.index.count<3*12500);
  assert.ok(g.index.array.every(v=>v<g.attributes.position.count));
  assert.ok(g.attributes.position.array.every(Number.isFinite));
  mesh.skeleton.dispose();mesh.material.dispose();g.dispose();
 }
});

import {podiumOrder,podiumPick} from './podium.js';

test('Podium picks the driver directly above a result in both layouts, leaving the heading alone',()=>{
 for(const [count,order] of [[2,[1,0]],[3,[1,0,2]]]){
  assert.deepEqual(podiumOrder(count),order);
  for(const [column,rank] of order.entries()){
   for(const y of [.147,.4,.76,.999]){
    for(const dx of [.01,.5,.99])assert.equal(podiumPick(count,(column+dx)/count,y),rank);
   }
  }
  for(const [x,y] of [[.5,.14],[-.1,.5],[1,.5],[.4,1],[NaN,NaN]])assert.equal(podiumPick(count,x,y),null);
 }
});

test('Two online podiums agree on times, paints and places while each client sees its own pilot',()=>{
 const course=circuit('orsk');
 const lanes=[6,1];
 const hosts=lanes.map(()=>new HeatQueue(lanes.map(index=>new Session(index,tunedProfile('prod24'),course)),5));
 const runs=hosts.map((q,i)=>autoDriver(q.cars[i],i?1.5:1,()=>.5));
 const podium=(q,i)=>sprintPodium(q.cars,()=>pilotNames[0],s=>s.index===6?'azure':'scarlet',true,q.cars[i]);
 let waited=false;
 for(let tick=0;tick<240*100;tick+=4){
  const elapsed=(tick+4)/240;
  for(let i=0;i<2;i++){
   const q=hosts[i];
   q.submit(lanes[i],elapsed,runs[i](tick),.55,0,data=>assert.ok(hosts[1-i].enqueue(lanes[i],data,elapsed)));
  }
  for(const q of hosts)q.drain();
  const finished=hosts[0].cars.filter(s=>s.finish!=null).length;
  if(finished===2)break;
  if(finished===1&&!waited){
   waited=true;
   assert.deepEqual(hosts.map(podium),[undefined,undefined]);
  }
 }
 assert.ok(waited);
 const [a,b]=hosts.map(podium);
 assert.equal(a.drivers.length,2);
 for(const [rank,first] of a.drivers.entries()){
  const second=b.drivers[rank];
  const host=first.paint==='azure';
  assert.equal(first.appearance,host?0:41);
  assert.equal(second.appearance,host?46:0);
  assert.equal(first.laps,5);
  assert.ok(first.finish>0&&first.best>0);
  assert.deepEqual({...first,appearance:second.appearance},second);
 }
});

import {options as outfitOptions,localStyle,originalLook} from './driver-style.js';
import {packOutfit,unpackOutfit,pilotOutfit,gridOutfits,readOutfit,saveOutfit} from './driver-outfit.js';

test('Pilot outfits keep stable catalogue indices and survive persistence without loading foreign values',()=>{
 const size=Object.values(outfitOptions).reduce((n,a)=>n*a.length,1);
 assert.equal(size,138240);
 assert.deepEqual(localStyle(originalLook),driverStyle(0));
 assert.equal(packOutfit(originalLook),3);
 for(let i=1;i<=size;i++)assert.equal(packOutfit(unpackOutfit(i)),i);
 const store=layoutStorage(),broken={getItem(){throw Error()},setItem(){throw Error()}};
 assert.deepEqual(readOutfit(broken),originalLook);
 assert.equal(saveOutfit(originalLook,broken),false);
 for(const code of [1,73419,256,1039,494,size]){
  const data=unpackOutfit(code);
  assert.ok(saveOutfit(data,store));assert.deepEqual(readOutfit(store),data);
 }
 for(const bad of [0,null,NaN,'2',-1,2.4,size+1,true,[],{},Infinity]){
  assert.equal(unpackOutfit(bad),null);
  assert.equal(gridOutfits([7,0,4],[12,bad,4]).get(0),0);
  assert.deepEqual(readOutfit({getItem:()=>JSON.stringify(bad)}),originalLook);
 }
 assert.equal(gridOutfits([6,1],[9,27]).get(1),27);
 assert.equal(gridOutfits([6,1],[9]).size,0);
 assert.equal(gridOutfits([6,1],undefined).size,0);
});

test('Personalised pilots have identical face and kit geometry on the remote podium and at home',()=>{
 for(let cut=0;cut<6;cut++)for(let beard=0;beard<=1;beard++)for(let glasses=0;glasses<=1;glasses++){
  const look=pilotOutfit(packOutfit({cut,beard,glasses,print:cut,kit:cut+beard*6,tone:cut,tint:cut+glasses}));
  const home=prizeWinner(0,look).mesh,guest=prizeWinner(41,look).mesh;
  for(const key of ['color','position']){
   const a=home.geometry.attributes[key].array,b=guest.geometry.attributes[key].array;
   assert.ok(a.every(Number.isFinite));
   assert.ok(a.length===b.length&&a.every((v,i)=>v===b[i]));
  }
  for(const mesh of [home,guest]){
   mesh.material.dispose();mesh.skeleton.dispose();mesh.geometry.dispose();
  }
 }
});

test('Only a pilot with a changed outfit is rebuilt and saved podiums keep the original colours',()=>{
 const team=pilotTeam(new Group()),course=circuit('orsk'),cam=overheadCamera();
 const field=Array.from({length:8},(_,i)=>{
  const s=new Session(i,tunedProfile('prod24'),course);
  s.outfit=1107*(i+1);
  return controlPost(s);
 });
 const [self,...others]=field;
 const draw=()=>team.draw(course,self.rival,self.body,others,{},cam);
 draw();assert.equal(team.rigs.size,8);
 for(let i=0;i<8;i++)assert.equal(team.rigs.get(i?40+i:0).code,field[i].rival.outfit);
 const old=team.rigs.get(0),remote=team.rigs.get(41);
 self.rival.outfit=1456;
 draw();
 assert.notEqual(old,team.rigs.get(0));assert.equal(old.mesh.parent,null);
 assert.equal(remote,team.rigs.get(41));
 for(let i=0;i<8;i++){
  const car=field[i].rival;car.finish=55+i;
  car.laps.push({time:7+i});
 }
 const shots=field.map(user=>sprintPodium(field.map(d=>d.rival),()=>'Вираж',()=>'scarlet',true,user.rival));
 for(const shot of shots)assert.deepEqual(shot.drivers.map(d=>d.outfit),[1456,2214,3321]);
 self.rival.outfit=12001;
 assert.equal(shots[0].drivers[0].outfit,1456);
 team.release();assert.equal(team.group.children.length,0);
});

test('Outfit follows the pilot through every practice lane and is pinned to the event on save',()=>{
 const code=packOutfit({cut:5,kit:11,print:3});
 for(const venue of venues.filter(v=>!v.plan)){
  const heat=practiceGroup(circuit(venue.id));
  heat.player.outfit=code;
  for(let turn=0;turn<8;turn++){
   assert.ok(heat.rotate(heat.next));
   assert.equal(heat.player.outfit,code);
   for(const s of heat.cars.slice(1))assert.equal(s.outfit,undefined);
  }
 }
 const store=layoutStorage(),course=circuit('umelets'),car=tunedProfile('es24');
 const series=createSeries({course:course.id,model:car.id,lane:1,level:2,qual:30,duration:15,count:8,outfit:code});
 assert.ok(saveCup(series,[freshLanes()],store));
 const saved=loadCup(store);
 const run=new TimedHeat(saved.series,course,car,saved.banks,cleanRun);
 assert.equal(run.player.outfit,code);
 assert.ok(run.sessions.slice(1).every(s=>!s?.outfit));
 saved.series.phase='final';saved.series.done=true;
 for(const p of saved.series.pilots)p.score.laps=90-p.id;
 assert.ok(saveCup(saved.series,[],store));
 assert.ok(saveOutfit(originalLook,store));
 const shot=cupPodium(loadCup(store).series);
 assert.deepEqual(shot.drivers.map(d=>d.outfit),[code,0,0]);
 delete saved.series.config.outfit;
 assert.equal(cupPodium(saved.series).drivers[0].outfit,0);
});

test('Pilot finger surfaces keep ten separate nail beds with bounded coordinates on the animated grips',()=>{
 const {mesh,joints:j,nearCount}=steward(0,true);
 const g=mesh.geometry,{finish,skinIndex,normal}=g.attributes;
 assert.equal(g.groups.length,0);
 assert.equal(g.drawRange.count,nearCount);
 const tips=new Map(),digit=k=>Math.abs(finish.getZ(k)+9)<.5;
 const bone=name=>mesh.skeleton.bones.indexOf(j[name]);
 for(let k=0;k<finish.count;k++){
  if(!digit(k))continue;
  const d=finish.getX(k),h=finish.getY(k),side=finish.getZ(k)+9;
  assert.ok(d>=0&&d<=120&&Math.abs(h)<=1&&Math.abs(side)<.351);
  assert.ok(Math.abs((h*h+(side/.35)**2)-1)<1e-5);
  if(d<3||d>12||side<.25)continue;
  const owner=skinIndex.getX(k);
  tips.set(owner,(tips.get(owner)??0)+1);
 }
 for(const [key,n] of [['hand-1',4],['hand1',5],['indexEnd',1]])assert.ok(tips.get(bone(key))>=n*6);
 assert.equal(tips.size,3);
 let digits=0,beds=0;
 for(let k=0;k<finish.count;k++){
  if(!digit(k)||k&&digit(k-1)&&finish.getX(k)<=finish.getX(k-1))continue;
  digits++;
  let nail=false;
  for(let m=k;digit(m)&&(m===k||finish.getX(m)<=finish.getX(m-1));m++){
   if(finish.getX(m)>3&&finish.getX(m)<12&&finish.getZ(m)>-8.75)nail=true;
  }
  if(nail)beds++;
 }
 assert.equal(digits,10);
 assert.equal(beds,10);
 assert.ok(normal.array.every(Number.isFinite));
 mesh.material.dispose();mesh.skeleton.dispose();g.dispose();
});

test('Pilot faces shade brows, beards, eyelids and irises consistently in the editor and on the podium',()=>{
 for(let cut=0;cut<6;cut++)for(let beard=0;beard<=1;beard++){
  const style=pilotOutfit(packOutfit({cut,beard,glasses:1,tint:cut,tone:cut+1}));
  for(const {mesh,nearCount} of [steward(0,true,style),prizeWinner(0,style)]){
   const shader={...ShaderLib.standard,uniforms:{}};
   mesh.material.onBeforeCompile(shader);
   assert.equal(shader.uniforms.hairTint.value.getHex(),style.hair);
   assert.equal(shader.uniforms.hasBeard.value,beard);
   assert.equal(shader.uniforms.hasCap.value,Number(style.cut==='cap'));
   assert.ok(shader.fragmentShader.includes('vec3 facialTone('));
   assert.ok(shader.fragmentShader.includes('eyeColour(diffuseColor.rgb'));
   assert.ok(shader.fragmentShader.includes('reflect(-eyeView,normal)'));
   assert.ok(shader.fragmentShader.includes('vec3 fingerTone('));
   const g=mesh.geometry,{finish,position,skinIndex}=g.attributes;
   const bones=mesh.skeleton.bones,eyes=new Set();
   for(let i=0;i<finish.count;i++){
    const z=finish.getZ(i),name=bones[skinIndex.getX(i)].name;
    if(z===-6)assert.equal(name,'head');
    if(z===-8){
     assert.ok(name==='iris-1'||name==='iris1');
     const p=new Vector3().fromBufferAttribute(position,i);
     assert.ok(Math.abs(p.length()-eyeRadius)<1e-8);
     eyes.add(bones[skinIndex.getY(i)].name);
    }
    if(z>=-8&&z<=-6)eyes.add(name);
   }
   assert.deepEqual([...eyes].sort(),['eyes','head','iris-1','iris1']);
   if(nearCount)assert.ok(g.index.count-nearCount<nearCount*.54);
   else assert.ok(g.index.count<12500*3);
   mesh.material.dispose();mesh.skeleton.dispose();g.dispose();
  }
 }
});

test('Anatomical nail plates have ten connected beds, each with a distal free edge on its own finger',()=>{
 const {mesh,nearCount}=steward(0,true);
 const g=mesh.geometry,{nail,skinIndex,skinWeight,finish}=g.attributes;
 const neighbours=new Map(),plates=[];
 for(let i=0;i<nail.count;i++){
  if(!nail.getX(i))continue;
  assert.ok(Math.abs(finish.getZ(i)+9)<.36);
  assert.equal(skinWeight.getX(i),1);
  neighbours.set(i,new Set());
 }
 for(let i=0;i<nearCount;i+=3){
  const triangle=g.index.array.subarray(i,i+3);
  for(const a of triangle)if(neighbours.has(a)){
   for(const b of triangle)if(neighbours.has(b))neighbours.get(a).add(b);
  }
 }
 while(neighbours.size){
  const plate=new Set([neighbours.keys().next().value]);
  for(const i of plate){
   for(const next of neighbours.get(i))plate.add(next);
   neighbours.delete(i);
  }
  const ids=[...plate],bone=skinIndex.getX(ids[0]);
  assert.ok(ids.every(k=>skinIndex.getX(k)===bone));
  const bed=ids.filter(k=>nail.getX(k)===1),edge=ids.filter(k=>nail.getX(k)===2);
  assert.ok(bed.length>=9&&edge.length>=2);
  const mean=group=>group.reduce((sum,k)=>sum+finish.getX(k),0)/group.length;
  assert.ok(mean(edge)+2<mean(bed));
  plates.push(mesh.skeleton.bones[bone].name);
 }
 assert.deepEqual(plates.sort(),[...Array(4).fill('hand-1'),...Array(5).fill('hand1'),'indexEnd']);
 mesh.material.dispose();mesh.skeleton.dispose();g.dispose();
});

test('Neck twist keeps the collar centred and leaves the jaw, cheeks and eyelids with the skull',()=>{
 for(const id of [0,1,3,5,21,47]){
  const {mesh,joints:j}=steward(id,true);
  const g=mesh.geometry,{finish,position,skinWeight,skinIndex}=g.attributes;
  const bones=mesh.skeleton.bones;
  let attached=0,moving=0;
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)!==-6)continue;
   const y=position.getY(i),z=position.getZ(i),w=skinWeight.getY(i);
   assert.equal(bones[skinIndex.getX(i)],j.head);
   assert.equal(bones[skinIndex.getY(i)],w?j.neck:j.eyes);
   if(y>=.034||z>=.04)assert.equal(w,0);
   if(y<-.025){assert.equal(w,1);attached++}
   if(Math.abs(finish.getX(i))>.001){
    assert.equal(w,0);
    moving++;
   }
  }
  assert.ok(attached>50&&moving>10);
  assert.equal(j.neck.parent,j.torso);
  for(const yaw of [-1.09,0,1.09]){
   j.head.rotation.set(.53,yaw,0,'YXZ');
   gaze(j,.085,0);
   const axis=new Vector3(0,0,-.018).applyQuaternion(j.neck.quaternion).add(j.neck.position);
   assert.ok(axis.distanceTo(new Vector3(0,.57,-.006))<1e-10);
   assert.ok(Math.abs(j.neck.rotation.y-yaw)<.35);
  }
  mesh.material.dispose();mesh.skeleton.dispose();g.dispose();
 }
});

import {hold as controllerGrip,panelDistance} from './pilot-model.js';
import {ankleHeight} from './driver-stance.js';
import {drivePose} from './pilot-scene.js';

test('Jersey panels share their shoulder seams in close, distant and podium views',()=>{
 for(const rig of [steward(0,true),prizeWinner(0)]){
  const {mesh,nearCount}=rig,g=mesh.geometry;
  const {position,finish}=g.attributes,indices=g.index.array;
  const ranges=nearCount?[[0,nearCount],[nearCount,indices.length]]:[[0,indices.length]];
  for(const [start,end] of ranges){
   const edges=new Map(),border=new Set();
   for(let k=start;k<end;k+=3){
    const tri=indices.subarray(k,k+3);
    if(!tri.every(i=>[-1,-2].includes(finish.getZ(i))))continue;
    for(let i=0;i<3;i++){
     const a=tri[i],b=tri[(i+1)%3];
     const key=Math.min(a,b)*position.count+Math.max(a,b);
     if(!edges.has(key))edges.set(key,[a,b]);
     else{
      assert.deepEqual(edges.get(key),[b,a]);
      edges.set(key,null);
     }
    }
   }
   for(const pair of edges.values())if(pair){
    for(const i of pair){
     // Only the collar opening, waist and two turned-in cuffs may be open.
     if(finish.getZ(i)===-2){
      assert.ok(finish.getY(i)>155);
      border.add(Math.sign(position.getX(i)));
     }else{
      const y=position.getY(i);
      assert.ok(y<0||y>.51);
      border.add(y<0?'waist':'neck');
     }
    }
   }
   assert.deepEqual(border,new Set(['neck','waist',-1,1]));
  }
  mesh.skeleton.dispose();mesh.material.dispose();g.dispose();
 }
});

// Check the posed surface itself. Regressions at the inner hem need not
// affect the length of either bone or the wrist/controller alignment.
function assertSleevesClear(mesh,start,end){
 const g=mesh.geometry,idx=g.index.array,{position,finish}=g.attributes;
 const points=[],skin=[],cloth=[],ray=new Ray(),hit=new Vector3();
 for(let i=0;i<position.count;i++){
  const z=finish.getZ(i);
  if(z===-5||z===-2||z===-1)points[i]=mesh.getVertexPosition(i,new Vector3());
 }
 for(let k=start;k<end;k+=3){
  const i=idx[k],j=idx[k+1],l=idx[k+2],a=points[i],b=points[j],c=points[l];
  if(!a||!b||!c)continue;
  if(finish.getZ(i)===-5){
   if(Math.max(position.getY(i),position.getY(j),position.getY(l))<.04)continue;
   if(i<j)skin.push([a,b]);
   if(j<l)skin.push([b,c]);
   if(l<i)skin.push([c,a]);
  }else if(Math.max(position.getY(i),position.getY(j),position.getY(l))>.15&&
   Math.min(position.getY(i),position.getY(j),position.getY(l))<.42){
   cloth.push({a,b,c,lo:a.clone().min(b).min(c),hi:a.clone().max(b).max(c)});
  }
 }
 assert.ok(skin.length&&cloth.length);
 const low=new Vector3(),high=new Vector3();
 for(const [x,y] of skin){
  low.copy(x).min(y);high.copy(x).max(y);
  ray.origin.copy(x);ray.direction.subVectors(y,x).normalize();
  const length=x.distanceToSquared(y);
  for(const {a,b,c,lo,hi} of cloth){
   if(low.x>hi.x||high.x<lo.x||low.y>hi.y||high.y<lo.y||low.z>hi.z||high.z<lo.z)continue;
   if(ray.intersectTriangle(a,b,c,false,hit))assert.ok(hit.distanceToSquared(x)>length);
  }
 }
}

test('Sleeves clear the animated skin and elbows stay outside the torso as the grip tilts',()=>{
 for(const id of [0,1,3,7,10,19,29,36,43,47]){
  const rig={...steward(id,true),id,grip:controllerGrip(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j,nearCount}=rig;
  mesh.scale.setScalar(statures[id%8]);
  for(const clock of [0,id*1.77,29]){
   const s={triggerInput:clock?1:0,pilotBrake:.55,pilotStep:0,clock};
   drivePose(rig,s,new Vector3(1,.33,-2.2),false);
   mesh.updateMatrixWorld(true);
   for(const side of [-1,1]){
    const fore=j['fore'+side],elbow=j['elbow'+side],arm=j['arm'+side];
    assert.equal(j['sleeve'+side].parent,arm);
    assert.ok(side*(fore.position.x-arm.position.x)>.01);
    assert.ok(fore.getWorldPosition(new Vector3()).distanceTo(elbow.getWorldPosition(new Vector3()))<1e-6);
   }
   assertSleevesClear(mesh,0,nearCount);
   assertSleevesClear(mesh,nearCount,mesh.geometry.index.count);
  }
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 }
});

test('Racing kit chronograph follows each pilot clock, freezes with the session and wraps at an hour',()=>{
 const team=pilotTeam(new Group()),cam=overheadCamera(),a=new Session(2),b=new Session(3);
 b.pilotStyle=styleFor(7);
 const {body}=controlPost(a),rival=controlPost(b);
 const draw=()=>team.draw(a.course,a,body,[rival],{},cam);
 draw();
 function dial(id){
  const {mesh}=team.rigs.get(id),shader={...ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('stopwatch(diffuseColor.rgb'));
  return shader.uniforms.driverSeconds;
 }
 const local=dial(0),remote=dial(7);
 assert.notEqual(local,remote);
 a.clock=9.5;b.clock=72.25;draw();
 assert.equal(local.value,9.5);assert.equal(remote.value,72.25);
 body.position.x+=1;draw();assert.equal(local.value,9.5);
 b.clock=3600.25;draw();assert.equal(remote.value,.25);
 a.clock=0;draw();assert.equal(local.value,0);
 team.release();
});

test('Expression follows corner load and the deslot timer, freezes on pause and resets between drivers',()=>{
 const id=3,rig={...steward(id,true),id,grip:controllerGrip(id),finger:fingerFrame(),yaw:0,pitch:0};
 const {mesh}=rig,w=mesh.material.userData.expression.weights.value;
 const s={clock:0,triggerInput:0,pilotBrake:.55,pilotStep:0,v:0,skew:.12};
 const pose=(state=s,cut=false)=>{
  const before={...state};
  drivePose(rig,state,new Vector3(-.25,.4,-3),cut);
  assert.deepEqual(state,before);
  assert.ok(w.toArray().every(x=>x>=0&&x<=1));
  assert.ok(w.x+w.y+w.z<=1);
  return w.clone();
 };
 const rest=new Vector3();
 assert.deepEqual(pose(),rest);
 Object.assign(s,{clock:1,v:9,skew:0});
 const straight=pose();
 assert.ok(straight.x>.22&&straight.x<.4);
 Object.assign(s,{clock:1.41,skew:-.51});
 const turn=pose();
 assert.ok(turn.x>straight.x*2&&turn.y===0&&turn.z===0);
 for(let i=0;i<5;i++)assert.deepEqual(pose(s,true),turn);
 Object.assign(s,{clock:1.54,out:1.4,v:0});
 const shock=pose();
 assert.ok(shock.y>.57&&shock.x>0&&shock.x<.3);
 Object.assign(s,{clock:2.86,out:.08});
 assert.ok(pose().length()<.01);
 s.finish=2.86;
 const smile=pose(s,true);
 assert.ok(smile.z>.56&&smile.x===0&&smile.y===0);
 assert.deepEqual(pose(),smile);
 Object.assign(s,{clock:0,finish:null,out:0});
 assert.deepEqual(pose(),rest);
 assert.ok(pose({...s,clock:1,v:9}).x>.22);
 assert.deepEqual(pose({...s,clock:1}),rest);
 assert.deepEqual(pose({...s,v:9,servicing:true}),rest);
 assert.deepEqual(pose({...s,v:9,pitTime:3}),rest);
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
});

test('Motion atlas maps to the same anatomical vertices on the podium, at home and in a guest slot',()=>{
 const style=pilotOutfit(packOutfit({cut:2,beard:1,glasses:1,tint:1,tone:3}));
 let shared,reference;
 const instances=new Set();
 for(const {mesh} of [prizeWinner(0,style),steward(0,true,style),steward(43,true,style),steward(5,true)]){
  const shader={...ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  const {motionAtlas,expression,firstHeadVertex}=shader.uniforms;
  assert.equal(motionAtlas.value,shared??=motionAtlas.value);
  assert.equal(expression.value,mesh.material.userData.expression.weights.value);
  assert.ok(!instances.has(expression.value));
  instances.add(expression.value);
  const {width,height,data}=shared.image;
  assert.equal(width,256);
  const {finish,position}=mesh.geometry.attributes;
  const start=firstHeadVertex.value;
  assert.ok(start>0&&finish.getZ(start-1)!==-6);
  let count=0,brows=0,lips=0,lids=0;
  for(let k=start;finish.getZ(k)===-6;k++,count++){
   const h=position.getY(k),z=position.getZ(k),offset=count*32;
   const shift=(key,axis)=>Math.abs(data[offset+key*4+axis]-128);
   if(h>.11&&z>.04&&shift(2,1)>10)brows++;
   if(h<.056&&z>.048&&shift(4,1)>7)lips++;
   if(Math.abs(h-.102)<.01&&z>.05&&shift(6,1)>1)lids++;
   if(h<0)for(const key of [0,2,4])assert.equal(shift(key,0)+shift(key,1)+shift(key,2),0);
  }
  assert.equal(count,reference??=count);
  assert.equal(Math.ceil(count/32),height);
  assert.ok(brows>20&&lips>10&&lids>15);
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
 }
});

test('Hair and comb direction stay identical for the same outfit in all slots and at both distances',()=>{
 for(let cut=0;cut<6;cut++){
  const style=pilotOutfit(packOutfit({cut,glasses:1,tint:cut,tone:cut+1}));
  let reference,profile;
  for(const {mesh,nearCount} of [prizeWinner(0,style),steward(0,true,style),steward(47,true,style)]){
   const shader={...ShaderLib.standard,uniforms:{}};
   mesh.material.onBeforeCompile(shader);
   const comb=shader.uniforms.combStyle.value;
   assert.ok(comb.toArray().every(Number.isFinite));
   assert.deepEqual(comb,profile??=comb);
   const g=mesh.geometry,{finish,position,skinIndex}=g.attributes;
   const points=[];
   for(let i=0;i<finish.count;i++)if(finish.getZ(i)===-3){
    const loose=cut===3&&finish.getY(i)===2&&position.getY(i)<.045;
    assert.equal(mesh.skeleton.bones[skinIndex.getX(i)].name,loose?'tail':'head');
    const w=g.attributes.skinWeight.getY(i);
    const joint=w?mesh.skeleton.bones[skinIndex.getY(i)].name:'';
    const bind=['','tail','tailShort','tailCentre','tailLong'].indexOf(joint);
    assert.ok(bind>=0);
    points.push(position.getX(i),position.getY(i),position.getZ(i),finish.getY(i),bind,w);
   }
   assert.ok(points.length>900&&points.every(Number.isFinite));
   assert.deepEqual(points,reference??=points);
   if(nearCount){
    const indices=(start,end)=>g.index.array.slice(start,end).filter(i=>finish.getZ(i)===-3);
    assert.deepEqual(indices(0,nearCount),indices(nearCount,g.index.count));
    assert.ok(g.index.count-nearCount<nearCount*.54);
   }else assert.ok(g.index.count<12500*3);
   mesh.skeleton.dispose();mesh.material.dispose();g.dispose();
  }
 }
});

test('Baseball caps follow the skull, cover the hair and keep the curved peak clear of glasses',()=>{
 const personal=localStyle({cut:5,glasses:1});
 for(let id=0;id<48;id++){
  const style=id?driverStyle(id):personal;
  if(style.cut!=='cap')continue;
  const {mesh,nearCount}=steward(id,true,id?undefined:personal);
  const g=mesh.geometry,{position,finish,skinIndex}=g.attributes;
  const shell=[],peak=[],hair=[],frames=[],triangles=[];
  const point=i=>new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  for(let i=0;i<finish.count;i++){
   if(mesh.skeleton.bones[skinIndex.getX(i)].name!=='head')continue;
   const v=point(i),surface=finish.getZ(i);
   if(surface===-4){
    if(finish.getY(i)===0)shell[i]=v;
    else peak.push(v);
   }else if(surface===-6||surface===-3){
    const phi=Math.atan2(v.x,.77*(v.z+12));
    if(v.y>128+13*Math.cos(phi))hair.push(v);
   }else if(finish.getY(i)===.25)frames.push(v);
  }
  for(let i=0;i<nearCount;i+=3){
   const [a,b,c]=g.index.array.subarray(i,i+3);
   if(shell[a])triangles.push([shell[a],shell[b],shell[c]]);
  }
  const cap=shell.filter(Boolean);
  const high=Math.max(...cap.map(p=>p.y));
  const clearance=high-Math.max(...hair.map(p=>p.y));
  assert.ok(clearance>=5&&clearance<=15);
  const half=Math.max(...cap.map(p=>p.x));
  assert.ok(half>76&&half<84);
  assert.ok(peak.length&&Math.max(...peak.map(p=>p.z))<142);
  assert.ok(Math.max(...peak.map(p=>Math.abs(p.x)))<half-7);
  if(style.glasses){
   assert.ok(frames.length>0);
   assert.ok(Math.min(...peak.map(p=>p.y))>Math.max(...frames.map(p=>p.y))+2);
  }
  // Shoot from just off the symmetry plane to avoid following the
  // shared seam between the rear panels through a row of vertices.
  const origin=new Vector3(.1,141,-15),hit=new Vector3(),ray=new Ray(origin);
  for(const p of hair){
   ray.direction.copy(p).sub(origin).normalize();
   assert.ok(triangles.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)));
   assert.ok(hit.distanceTo(origin)>p.distanceTo(origin)+1);
  }
  mesh.geometry.dispose();mesh.skeleton.dispose();mesh.material.dispose();
 }
});

test('Trousers have just a waist and two hems, with one continuous surface at either distance',()=>{
 const {mesh,nearCount}=steward(0,true);
 const g=mesh.geometry,{position,finish}=g.attributes,indices=g.index.array;
 for(const [start,end] of [[0,nearCount],[nearCount,indices.length]]){
  const edges=new Map(),vertices=new Set(),border=new Map();
  let faces=0;
  for(let k=start;k<end;k+=3){
   if(finish.getZ(indices[k])!==-15)continue;
   faces++;
   for(let j=0;j<3;j++){
    const a=indices[k+j],b=indices[k+(j+1)%3];
    assert.equal(finish.getZ(a),-15);
    assert.notEqual(a,b);
    vertices.add(a);
    const key=Math.min(a,b)*position.count+Math.max(a,b);
    if(edges.has(key)){
     assert.deepEqual(edges.get(key),[b,a]);
     edges.set(key,null);
    }else edges.set(key,[a,b]);
   }
  }
  assert.equal(vertices.size-edges.size+faces,-1);
  for(const pair of edges.values())if(pair){
   const [a,b]=pair;
   assert.ok(!border.has(a));border.set(a,b);
  }
  const openings=[];
  const opening=i=>position.getY(i)>.025?'waist':position.getY(i)<-.79?
   position.getX(i)<0?'left':'right':null;
  while(border.size){
   const first=border.keys().next().value;
   let a=first;
   openings.push(opening(a));
   do{
    assert.ok(border.has(a));
    const b=border.get(a);
    assert.equal(opening(b),opening(a));
    border.delete(a);a=b;
   }while(a!==first);
  }
  assert.deepEqual(openings.sort(),['left','right','waist']);
 }
 g.dispose();mesh.skeleton.dispose();mesh.material.dispose();
});

test('Shoe heels and forefeet stay grounded through the stance and knees bend inside the cloth',()=>{
 for(const id of [0,5,11,26,43,47]){
  const rig={...steward(id,true),id,grip:controllerGrip(id),finger:fingerFrame(),yaw:0,pitch:0};
  const {mesh,joints:j,nearCount}=rig,g=mesh.geometry;
  const {position,skinWeight,skinIndex,finish}=g.attributes;
  const state={pilotStep:0,pilotBrake:.55};
  mesh.scale.setScalar(statures[id%8]);
  for(const clock of [0,1.3,17]){
   Object.assign(state,{triggerInput:clock?1:0,clock});
   drivePose(rig,state,new Vector3(Math.cos(clock),.33,-2.2),false);
   mesh.updateMatrixWorld(true);
   const contacts=new Set(),blends=new Set(),p=new Vector3();
   for(let i=0;i<position.count;i++){
    const layer=finish.getZ(i);
    if(layer> -15)continue;
    mesh.getVertexPosition(i,p);
    assert.ok(Number.isFinite(p.lengthSq())&&p.y>=-1e-6);
    const joint=mesh.skeleton.bones[skinIndex.getX(i)].name;
    if(layer===-17&&p.y<1e-6){
     const z=position.getZ(i);
     if(z<0||z>.09)contacts.add(joint+(z<0?'heel':'ball'));
    }
    if(layer!==-15)continue;
    assert.ok(p.y>.045&&p.y<.97);
    if(skinWeight.getX(i)>.1&&skinWeight.getY(i)>.1)
     blends.add(mesh.skeleton.bones[skinIndex.getY(i)].name);
   }
   assert.deepEqual(contacts,new Set(['shoe-1heel','shoe1heel','shoe-1ball','shoe1ball']));
   assert.deepEqual(blends,new Set(['pelvis','shinCloth1','shinCloth-1']));
   for(const side of [-1,1]){
    const ankle=j['shoe'+side].position.clone();ankle.y=.077;
    const knee=j['calf'+side].position;
    assert.ok(Math.abs(knee.distanceTo(ankle)-shinLength)<1e-6);
    assert.ok(knee.z>(ankle.z+j.pelvis.position.z)/2);
   }
  }
  const laces=(start,end)=>g.index.array.subarray(start,end).some(i=>
   finish.getZ(i)===-18&&position.getZ(i)>.06);
  assert.ok(laces(0,nearCount)&&!laces(nearCount,g.index.count));
  g.dispose();mesh.skeleton.dispose();mesh.material.dispose();
 }
});

test('Hair layers follow each cut and the clothing shader preserves the wristwatch',()=>{
 for(const cut of outfitOptions.cut.keys()){
  const {mesh}=steward(0,true,localStyle({cut}));
  const g=mesh.geometry,{position,finish}=g.attributes;
  const layers=new Set(),ribbons=new Set();
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)!==-3)continue;
   const t=finish.getY(i);
   if(t<=3){layers.add(Math.floor(t));continue}
   assert.ok(finish.getX(i)>.58&&finish.getX(i)<.78);
   assert.ok(Math.abs(position.getX(i))<.106&&position.getY(i)<.244);
   ribbons.add(Math.floor((t-4)/2));
  }
  assert.ok(layers.has(0)&&layers.has(1));
  assert.equal(layers.has(2),outfitOptions.cut[cut]==='tied');
  assert.equal(layers.has(3),outfitOptions.cut[cut]==='bun');
  assert.equal(ribbons.size>24,['short','crop','swept'].includes(outfitOptions.cut[cut]));
  const shader={...ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  for(const fn of ['denim','sneaker','stopwatch','locks'])
   assert.ok(shader.fragmentShader.includes(fn+'(diffuseColor.rgb,'));
  g.dispose();mesh.skeleton.dispose();mesh.material.dispose();
 }
});

import {groomMap} from './driver-beard.js';

test('Strand map keeps coverage away from the mouth, eyes, ears and atlas edges',()=>{
 const map=groomMap(),{data,width,height}=map.image;
 assert.equal(groomMap(),map);
 assert.equal(map.generateMipmaps,true);
 assert.equal(data.length,width*height*2);
 assert.ok(data.subarray(0,width*2).every(v=>!v));
 assert.ok(data.subarray(-width*2).every(v=>!v));
 for(let k=0;k<data.length;k+=2){
  // Premultiplied intensity must disappear with coverage at every LOD.
  assert.ok(data[k+1]<=data[k]);
  const x=(k/2)%width;
  if(x===0||x===width-1)assert.equal(data[k],0);
 }
 function coverage(u,y){
  let sum=0;
  for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
   const k=((y+16)*4+j)*width+(u+128)*4+i;
   sum+=data[2*k];
  }
  return sum/(64*255);
 }
 for(const s of [-1,1]){
  assert.ok(coverage(7*s,8)>.62);    // chin
  assert.ok(coverage(7*s,47)>.38);   // moustache
  assert.ok(coverage(100*s,76)>.53); // sideburn
  assert.ok(coverage(23*s,90)>.24);  // brow, stored above the moustache
  assert.equal(coverage(122*s,73),0);
  assert.equal(coverage(26*s,66),0);
  for(let y=33;y<41;y++)for(let x=0;x<=10;x++)assert.equal(coverage(x*s,y),0);
 }
});

test('Beard strands thin out towards the upper cheek, ear and temple without spilling across the lip',()=>{
 const {data,width}=groomMap().image;
 function field(x,y){
  let sum=0;
  for(let dy=-8;dy<8;dy++)for(let dx=-8;dx<8;dx++){
   const k=((y+16)*4+dy)*width+(x+128)*4+dx;
   sum+=data[2*k];
  }
  return sum/(256*255);
 }
 for(const s of [-1,1]){
  const chin=field(5*s,5),jaw=field(69*s,32),cheek=field(60*s,47);
  assert.ok(chin>.88&&jaw>.64&&cheek>.09&&cheek<jaw*.65);
  const side=field(99*s,86),tip=field(100*s,99),edge=field(114*s,88);
  assert.ok(side>.6&&tip>.22&&tip<side&&edge<tip);
  assert.ok(field(18*s,43)>.61&&field(21*s,40)>.25);
  assert.equal(field(7*s,37),0);
 }
});

test('Beard tips use rigid jaw anchors on both render ranges and stay out of the lip and neck',()=>{
 function inspect(rig,expected){
  const {mesh,nearCount}=rig,g=mesh.geometry;
  const {finish,position,skinWeight,skinIndex}=g.attributes;
  const point=i=>new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  const tips=new Set(),sides=new Set();
  let first;
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)===-6)first??=i;
   if(finish.getZ(i)!==-.25)continue;
   const key=finish.getY(i),anchor=first+key;
   assert.ok(Number.isInteger(key)&&key>=0);
   assert.equal(finish.getZ(anchor),-6);
   assert.equal(skinWeight.getX(anchor),1);
   const v=point(anchor),base=point(i).lerp(point(i+2),.5),end=point(i+1);
   assert.ok(v.y<24&&v.z>36&&base.distanceTo(v)<9);
   assert.ok(end.y<base.y&&end.distanceTo(base)<12&&end.z>30);
   sides.add(Math.sign(v.x));
   for(let j=i;j<=i+2;j++){
    assert.equal(finish.getZ(j),-.25);
    assert.equal(finish.getY(j),key);
    assert.equal(skinIndex.getX(j),skinIndex.getX(anchor));
    assert.equal(skinWeight.getX(j),1);
    tips.add(j);
   }
   i+=2;
  }
  if(expected){
   assert.ok(sides.has(-1)&&sides.has(1)&&sides.has(0));
   assert.ok(tips.size>=300&&tips.size<=240*3);
   const near=g.index.array.subarray(0,nearCount).filter(v=>tips.has(v));
   assert.equal(near.length,tips.size);
   assert.deepEqual(near,g.index.array.subarray(nearCount).filter(v=>tips.has(v)));
  }else assert.equal(tips.size,0);
  releaseStanding(rig);
 }
 for(let id=0;id<48;id++)if(driverStyle(id).beard)inspect(steward(id,true),true);
 const look=localStyle({cut:1,beard:1});
 inspect(steward(0,true,look),true);
 inspect(steward(47,true,look),true);
 inspect(steward(4,true,localStyle({beard:0})),false);
 inspect(prizeWinner(0,look),false);
});

test('Facial groom follows the identity across lanes, editor, animation and podium',()=>{
 function read({mesh}){
  const shader={...ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  const {hasBeard,beardDensity,groom}=shader.uniforms;
  assert.equal(groom.value,groomMap());
  assert.ok(shader.vertexShader.indexOf('transformed+=displacement')>=0);
  assert.ok(shader.vertexShader.indexOf('transformed+=growth')>
   shader.vertexShader.indexOf('transformed+=displacement'));
  assert.ok(shader.fragmentShader.includes('textureLod(groom,uv,lod)'));
  assert.equal(mesh.geometry.groups.length,0);
  mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
  return [hasBeard.value,beardDensity.value];
 }
 const densities=new Set();
 for(const id of [1,4,8,11,15,19]){
  const live=read(steward(id,true));
  assert.deepEqual(read(prizeWinner(id)),live);
  assert.equal(live[0],1);assert.ok(live[1]>.67&&live[1]<=1);
  densities.add(live[1]);
 }
 assert.ok(densities.size>3);
 for(const beard of [0,1]){
  const style=pilotOutfit(packOutfit({cut:2,tint:3,beard}));
  for(const rig of [prizeWinner(0,style),steward(3,true,style),steward(47,true,style)])
   assert.deepEqual(read(rig),[beard,1]);
 }
});

test('Scalp at both temples meets the roots before the locks rise above the ear',()=>{
 for(const id of [0,2,3,4,5,7,13,16,19,23,26,34,41,47]){
  if(driverStyle(id).cut==='cap')continue;
  const {mesh,nearCount}=steward(id,true);
  const g=mesh.geometry,{finish,position}=g.attributes;
  const v=i=>new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  const triangles=[],ray=new Ray(),hit=new Vector3(),sides=new Set();
  for(let i=0;i<nearCount;i+=3){
   const [a,b,c]=g.index.array.subarray(i,i+3);
   if(finish.getZ(a)===-6)triangles.push([v(a),v(b),v(c)]);
  }
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)!==-3||finish.getY(i)>.21)continue;
   const p=v(i);
   if(p.y<89||p.y>166||p.z<4||p.z>35||Math.abs(p.x)<53)continue;
   ray.origin.set(0,p.y,-9);ray.direction.subVectors(p,ray.origin).normalize();
   let skull=0;
   for(const [a,b,c] of triangles){
    if(ray.intersectTriangle(a,b,c,false,hit))skull=Math.max(skull,hit.distanceTo(ray.origin));
   }
   const reach=p.distanceTo(ray.origin)-skull;
   assert.ok(reach> -6&&reach<12);
   if(finish.getY(i)===0){
    assert.ok(reach<0);
    sides.add(Math.sign(p.x));
   }
   if(finish.getY(i)>.16)assert.ok(reach>0);
  }
  assert.equal(sides.size,2);
  g.dispose();mesh.material.dispose();mesh.skeleton.dispose();
 }
});

import {contacts as floorContacts,thigh as thighLength} from './marshal-model.js';

function standingRig(id){
 const rig={...steward(id,true),id,grip:controllerGrip(id),finger:fingerFrame(),yaw:0,pitch:0};
 rig.mesh.scale.setScalar(statures[id%8]);
 return rig;
}
function releaseStanding({mesh}){
 mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();
}

test('Weight transfer lags the head, is stable at 30 to 144 Hz and holds on paused redraws',()=>{
 const rig=standingRig(4),{joints:j}=rig;
 const target=new Vector3(5,.4,-1.2);
 const sample=()=>[rig.turn,rig.load,rig.lean,j.torso.rotation.z,...j.pelvis.position.toArray(),
  ...j.calf1.position.toArray(),...j['calf-1'].position.toArray()];
 function run(rate){
  const s={clock:0,triggerInput:.8,pilotBrake:.55,pilotStep:0,v:8};
  const frame=()=>drivePose(rig,s,target,false);
  target.x=5;frame();
  const original=sample(),log=[];
  target.x=-5;frame();
  assert.deepEqual(sample(),original);
  for(let i=1;i<=rate*2;i++){
   s.clock=i/rate;
   s.out=i>rate?1:0;
   frame();
   if(i===Math.round(rate*.16)){
    assert.ok(j.head.rotation.y>0&&j.pelvis.position.x<0);
   }
   if(i===rate)assert.ok(j.pelvis.position.x>.014&&j.torso.rotation.y>.11);
   if((i*3)%rate===0)log.push(...sample());
  }
  assert.ok(rig.lean<-.5);
  const end=sample();
  target.x=5;s.out=0;frame();
  assert.deepEqual(sample(),end);
  s.clock=0;frame();
  assert.deepEqual(sample(),original);
  return log;
 }
 const baseline=run(30);
 for(const rate of [60,75,120,144]){
  const values=run(rate);
  assert.equal(values.length,baseline.length);
  assert.ok(values.every((v,i)=>Math.abs(v-baseline[i])<1e-10));
 }
 releaseStanding(rig);
});

test('Standing pilots transfer weight between planted feet without extending either leg beyond reach',()=>{
 const widths=new Set(),stances=new Set(),goal=new Vector3(0,.35,-1.2);
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{joints:j}=rig;
  const s={clock:0,triggerInput:.9,pilotBrake:.55,pilotStep:0,v:9};
  const feet=()=>[j.shoe1,j['shoe-1']].flatMap(b=>[...b.position.toArray(),b.rotation.y]);
  drivePose(rig,s,goal.setX(6),false);
  const rest=feet(),base=j.pelvis.position.x;
  widths.add(Math.round(1000*(j.shoe1.position.x-j['shoe-1'].position.x)));
  stances.add(Math.sign(j.shoe1.position.z-j['shoe-1'].position.z));
  const ankle=new Vector3();
  for(let i=1;i<=40;i++){
   s.clock=i/20;
   drivePose(rig,s,goal.setX(-6),false);
   assert.deepEqual(feet(),rest);
   for(const side of [-1,1]){
    const hip=j['leg'+side].position,knee=j['calf'+side].position;
    ankle.copy(j['shoe'+side].position);ankle.y+=.077;
    assert.ok(ankle.distanceTo(hip)<thighLength+shinLength-.001);
    assert.ok(Math.abs(knee.distanceTo(ankle)-shinLength)<1e-7);
    assert.ok(Math.abs(knee.distanceTo(hip)-thighLength)<1e-7);
    assert.ok(knee.z>(ankle.z+hip.z)/2);
   }
  }
  assert.ok(base<-.014&&j.pelvis.position.x>.014);
  releaseStanding(rig);
 }
 assert.equal(stances.size,2);
 assert.ok(widths.size>15);
});

test('Balance at full lean clears both sleeves and fits within the 510 mm station pitch',()=>{
 const p=new Vector3();
 for(const id of [0,6,19,22,28,35,36,44]){
  const rig=standingRig(id),{mesh,nearCount}=rig;
  for(const x of [-6,6]){
   const s={clock:1,v:8,triggerInput:.5,pilotBrake:.55,pilotStep:0};
   drivePose(rig,s,new Vector3(x,.4,-1.2),false);
   mesh.updateMatrixWorld(true);
   assertSleevesClear(mesh,0,nearCount);
   assertSleevesClear(mesh,nearCount,mesh.geometry.index.count);
   for(let k=0;k<mesh.geometry.attributes.position.count;k++){
    mesh.getVertexPosition(k,p);
    assert.ok(Math.abs(p.x*mesh.scale.x)<.255&&p.y>=-1e-6);
   }
  }
  releaseStanding(rig);
 }
});

test('Heel and toe shadows track each shoe and planted cuffs stay outside the padded collar',()=>{
 for(const id of [0,5,10,26,32,44,47]){
  const rig=standingRig(id),{mesh,joints:j}=rig;
  const {base}=floorContacts(id,true);
  const {position,finish}=mesh.geometry.attributes;
  const {position:points,color}=base.geometry.attributes;
  const p=new Vector3(),q=new Vector3(),inverse=new Matrix4();
  for(const x of [-5,0,5]){
   const s={clock:1,v:8,triggerInput:.5,pilotBrake:.55,pilotStep:0};
   drivePose(rig,s,new Vector3(x,.4,-1.2),false);mesh.updateMatrixWorld(true);
   for(const side of [-1,1]){
    const shoe=j['shoe'+side];
    for(const z of [-.026,.119]){
     q.set(0,0,z).applyQuaternion(shoe.quaternion).add(shoe.position);
     let alpha=0;
     for(let k=0;k<points.count;k++){
      if(p.fromBufferAttribute(points,k).distanceTo(q)<.001)alpha=Math.max(alpha,color.getW(k));
     }
     assert.ok(alpha>.7);
    }
    inverse.copy(shoe.matrixWorld).invert().multiply(mesh.matrixWorld);
    let sampled=0;
    for(let i=0;i<position.count;i++){
     if(finish.getZ(i)!==-15||position.getX(i)*side<0||position.getY(i)>-.748)continue;
     mesh.getVertexPosition(i,p).applyMatrix4(inverse);
     if(p.y<.084||p.y>.111)continue;
     assert.ok(Math.hypot(p.x/.046,(p.z+.01)/.060)>1);
     sampled++;
    }
    assert.ok(sampled>12);
   }
  }
  base.material.dispose();base.geometry.dispose();releaseStanding(rig);
 }
});

function wristLoops(mesh,from,to){
 const g=mesh.geometry,{finish}=g.attributes,idx=g.index.array;
 const skin=i=>finish.getZ(i)===-5||Math.abs(finish.getZ(i)+9)<.36;
 const edges=new Set(),points=new Set(),arms=new Set(),palms=new Set();
 let faces=0,joins=0;
 for(let n=from;n<to;n+=3){
  if(!skin(idx[n]))continue;
  const tri=[idx[n],idx[n+1],idx[n+2]];
  assert.ok(tri.every(skin));
  const arm=i=>finish.getZ(i)===-5;
  if(tri.some(arm)&&!tri.every(arm)){
   joins++;
   for(const i of tri)(arm(i)?arms:palms).add(i);
  }
  faces++;
  for(let k=0;k<3;k++){
   const a=tri[k],b=tri[(k+1)%3],edge=a*finish.count+b;
   assert.ok(a!==b&&!edges.has(edge));
   edges.add(edge);points.add(a);
  }
 }
 for(const edge of edges){
  const a=Math.floor(edge/finish.count),b=edge%finish.count;
  assert.ok(edges.has(b*finish.count+a),'each directed edge must have exactly one reverse');
 }
 assert.equal(points.size-edges.size/2+faces,4);
 assert.equal(joins,arms.size+palms.size);
 return {arms,palms};
}

test('Both wrist loops connect the hands and forearms without holes, caps or duplicate triangles at either distance',()=>{
 const rig=standingRig(6),{mesh,nearCount}=rig;
 const near=wristLoops(mesh,0,nearCount),far=wristLoops(mesh,nearCount,mesh.geometry.index.count);
 assert.deepEqual(far.palms,near.palms);
 assert.equal(near.palms.size,44);
 assert.equal(near.arms.size,40);
 assert.equal(far.arms.size,20);
 for(const i of far.arms)assert.ok(near.arms.has(i));
 releaseStanding(rig);
});

test('Wrist joins stay inside both bands through the full trigger travel and lateral weight shift',()=>{
 const hit=new Vector3(),p=new Vector3(),ray=new Ray(new Vector3(),new Vector3(.055,.007,1).normalize());
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{joints:j,mesh,nearCount}=rig,g=mesh.geometry;
  const {finish,position,skinWeight,skinIndex}=g.attributes,idx=g.index.array;
  const bones=mesh.skeleton.bones;
  const loops=[];
  for(const [start,end] of [[0,nearCount],[nearCount,idx.length]]){
   const bands=[[],[]],points=[new Set(),new Set()];
   for(let k=start;k<end;k+=3){
    const i=idx[k],z=finish.getZ(i);
    if(z===-14||z===-12){
     const band=bands[z===-14?1:0];
     band.push([i,idx[k+1],idx[k+2]].map(n=>new Vector3().fromBufferAttribute(position,n)));
    }
    if(Math.abs(z+9)>.36||finish.getZ(idx[k+2])!==-5)continue;
    const side=bones[skinIndex.getX(i)]===j.hand1?1:-1;
    for(const n of [i,idx[k+1],idx[k+2]]){
     if(finish.getZ(n)!==-5){
      assert.equal(bones[skinIndex.getY(n)],j['wrist'+side]);
      assert.equal(skinWeight.getY(n),1);
     }else assert.equal(bones[skinIndex.getX(n)],j['fore'+side]);
     points[side===1?1:0].add(n);
    }
   }
   for(let h=0;h<2;h++){
    assert.equal(points[h].size,start?32:42);
    loops.push({band:bands[h],points:points[h],fore:j[h?'fore1':'fore-1']});
   }
  }
  for(const x of [-6,0,6])for(const amount of [0,.25,.5,.75,1]){
   drivePose(rig,{clock:3,v:8,pilotBrake:.55,pilotStep:0,triggerInput:amount},new Vector3(x,.3,-1),false);
   mesh.updateMatrixWorld(true);
   for(const {band,points,fore} of loops){
    const inv=fore.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    for(const i of points){
     mesh.getVertexPosition(i,p).applyMatrix4(inv);
     if(finish.getZ(i)!==-5){
      assert.ok(Math.abs(p.y+.243)<1e-6);
      assert.ok(Math.abs(Math.hypot(p.x,p.z)-.024)<.000006);
     }
     ray.origin.copy(p);
     let hits=0;
     for(const [a,b,c] of band)if(ray.intersectTriangle(a,b,c,false,hit))hits++;
     assert.equal(hits%2,1,'exposed wrist vertex on pilot '+id);
    }
   }
  }
  releaseStanding(rig);
 }
});

import {strandMap,lockMap,taperMap} from './driver-strands.js';
import {haircut,templeLine} from './driver-hair.js';
import {scalpPoint,steps as scalpSteps,pitch as scalpPitch} from './driver-scalp.js';
import {RepeatWrapping,ClampToEdgeWrapping,LinearMipmapLinearFilter} from 'three';

test('Sideburn follows a low, rounded arc from above the ear to the temple',()=>{
 // Projected heights in mm. Keep a broad patch of short growth in
 // front of the ear instead of ending in a pointed tip.
 const ear=templeLine(0),base=templeLine(.26);
 assert.ok(ear>100&&ear<108);
 assert.ok(ear-base>9&&ear-base<16);
 for(let k=19;k<=34;k++)assert.ok(Math.abs(templeLine(k/100)-base)<2);
 assert.ok(templeLine(.52)>base+32&&templeLine(.75)>base+65);
 let last=templeLine(-1);
 for(let k=-999;k<=1000;k++){
  const y=templeLine(k/1000);
  assert.ok(Math.abs(y-last)<.3);
  last=y;
 }
});

test('Clipper fade extends below both raised temple edges and widens on the shortest cut',()=>{
 const bands=new Map();
 for(const cut of ['swept','short','crop']){
  const style=localStyle({cut:outfitOptions.cut.indexOf(cut)});
  const rig=steward(0,true,style);
  const {finish,position}=rig.mesh.geometry.attributes;
  const {x:width}=haircut(cut,0),p=new Vector3(),edges=[];
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)!==-3||finish.getY(i)!==0)continue;
   p.fromBufferAttribute(position,i).multiplyScalar(1000);
   p.set(p.x/(86*width),(p.y-110)/95,(p.z+9)/114).normalize();
   const c=p.z/Math.hypot(p.x,p.z);
   if(c<.18||c>.37)continue;
   edges.push({side:Math.sign(p.x),height:110+95*p.y-templeLine(c)});
  }
  for(const side of [-1,1]){
   const band=edges.filter(v=>v.side===side).map(v=>v.height);
   assert.ok(band.length>=2&&band.every(height=>height>0&&height<24));
   bands.set(cut+side,band.reduce((a,b)=>a+b)/band.length);
  }
  releaseStanding(rig);
 }
 for(const side of [-1,1]){
  assert.ok(bands.get('crop'+side)>bands.get('short'+side)+7);
  assert.ok(bands.get('short'+side)>bands.get('swept'+side)+1);
 }
});

test('Fringe tips follow the actual forehead and stay above the frame on both sides of the part',()=>{
 const ray=new Ray(new Vector3(0,110,-9)),hit=new Vector3(),directions=new Set();
 function inspect(rig,style,id){
  const {mesh,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
  const {position,finish,skinIndex}=g.attributes,vs=[],skin=[],tips=[];
  const point=i=>vs[i]??=new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  const head=mesh.skeleton.bones.indexOf(rig.joints.head);
  let frame=-Infinity,low=Infinity;
  for(let k=0;k<(nearCount??idx.length);k+=3){
   const a=idx[k],b=idx[k+1],c=idx[k+2];
   if(finish.getZ(a)===-6){
    const tri=[point(a),point(b),point(c)];
    if(tri.some(v=>v.y>119&&v.z>15))skin.push(tri);
   }else if(finish.getY(a)===.25&&skinIndex.getX(a)===head){
    frame=Math.max(frame,point(a).y,point(b).y,point(c).y);
   }
   if(finish.getZ(a)!==-3||finish.getY(a)<4||finish.getY(a)>=78)continue;
   for(const i of [a,b,c]){
    assert.equal(skinIndex.getX(i),head);
    low=Math.min(low,point(i).y);
   }
   if(finish.getX(a)<.591&&finish.getY(a)%2===0){
    // Two triangles span the free end of each lock.
    assert.equal(idx[k+3],c);
    assert.equal(idx[k+4],b);
    tips.push([point(a),point(b),point(c),point(idx[k+5])]);
   }
  }
  assert.equal(tips.length,37);
  if(style.glasses)assert.ok(Number.isFinite(frame)&&low>frame+8);
  // Check the corners and all five edge midpoints against the face
  // triangles independently of the profile used for fitting.
  const mid=(a,b)=>a.clone().lerp(b,.5);
  for(const [a,b,c,d] of tips){
   const tip=mid(a,b);
   for(const p of [a,b,c,d,tip,mid(a,c),mid(b,c),mid(b,d),mid(c,d)]){
    ray.direction.subVectors(p,ray.origin).normalize();
    let outer=0;
    for(const f of skin){
     if(ray.intersectTriangle(...f,false,hit))outer=Math.max(outer,hit.distanceTo(ray.origin));
    }
    const gap=p.distanceTo(ray.origin)-outer;
    assert.ok(outer>0&&gap>.25&&gap<7,'fringe on pilot '+id+' at '+p.toArray());
    if(p===tip)assert.ok(gap>.5&&gap<3,'free end lies close to the skin');
   }
  }
  directions.add(style.cut+Math.sign(haircut(style.cut,id).y));
  releaseStanding(rig);
 }
 for(let id=0;id<48;id++){
  const style=driverStyle(id);
  if(style.cut==='short'||style.cut==='swept')inspect(steward(id,true),style,id);
 }
 assert.equal(directions.size,4);
 for(const cut of [0,1]){
  const style=localStyle({cut,glasses:1});
  inspect(steward(0,true,style),style,0);
  inspect(prizeWinner(0,style),style,0);
 }
});

test('Rounded crown has no folds or gaps and the temple locks tuck into the finished surface',()=>{
 const ray=new Ray(new Vector3(0,110,-9)),hit=new Vector3(),edge=new Vector3();
 function inspect(rig,id){
  const {mesh,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
  const {position,finish}=g.attributes,vs=[],shell=[],ends=new Set(),arches=new Set(),pole=new Set();
  const point=i=>vs[i]??=new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  const borders=new Map();
  for(let k=0;k<(nearCount??idx.length);k+=3){
   const a=idx[k],b=idx[k+1],c=idx[k+2],tag=finish.getY(a);
   if(finish.getZ(a)!==-3)continue;
   const normal=new Vector3().subVectors(point(b),point(a)).cross(edge.subVectors(point(c),point(a))).normalize();
   assert.ok(normal.dot(edge.subVectors(point(a),ray.origin))>0,'fold in hair layer '+tag+' on '+id);
   if(tag>1){
    // 37 forehead locks, then 16 temple and 36 nape locks.
    if(tag>=78&&tag<182)for(const v of [a,b,c]){
     const u=finish.getX(v);
     if(u<.591||u>.761)ends.add(v);
     if(tag>=110&&Math.abs(u-.68)<.001)arches.add(v);
    }
    continue;
   }
   shell.push([point(a),point(b),point(c)]);
   // Every edge above the buried rim must be shared, with opposite
   // winding. Measure sharp turns above the short band at the ears.
   for(let j=0;j<3;j++){
    const u=idx[k+j],v=idx[k+(j+1)%3];
    if(finish.getY(u)===1)pole.add(u);
    if(finish.getY(u)===0&&finish.getY(v)===0)continue;
    const reverse=v+':'+u,other=borders.get(reverse);
    if(other){
     if(Math.min(finish.getY(u),finish.getY(v))>.34){
      assert.ok(normal.angleTo(other)<35*Math.PI/180,'sharp edge on '+id);
     }
     borders.delete(reverse);
    }else borders.set(u+':'+v,normal);
   }
  }
  assert.equal(pole.size,1);
  assert.equal(borders.size,0);
  assert.equal(ends.size,(16+36)*4);
  assert.equal(arches.size,36*2);
  for(const i of [...ends,...arches]){
   ray.direction.subVectors(point(i),ray.origin).normalize();
   let outer=0;
   for(const f of shell){
    if(ray.intersectTriangle(...f,false,hit))outer=Math.max(outer,hit.distanceTo(ray.origin));
   }
   const gap=point(i).distanceTo(ray.origin)-outer;
   if(arches.has(i))assert.ok(gap>.25&&gap<1.4,'lift at nape on '+id);
   else assert.ok(gap<-.2&&gap> -1.6,'temple or nape end on '+id);
  }
  releaseStanding(rig);
 }
 for(let id=0;id<48;id++){
  const {cut}=driverStyle(id);
  if(cut==='short'||cut==='swept')inspect(steward(id,true),id);
 }
 for(const cut of [0,1]){
  const style=localStyle({cut,glasses:1});
  inspect(steward(0,true,style),'player '+cut);
  inspect(prizeWinner(0,style),'podium '+cut);
 }
});

// Reference the direction used for the anisotropic highlight. Work
// on a unit scalp, discarding the radial lift of the fine silhouette.
// The centre of the whorl has no unique tangent.
function lockAngleError(a,b,{x:width,y:sweep}){
 const size=new Vector3(86*width,95,114),base=new Vector3(0,110,-9);
 const q=a.clone().lerp(b,.5).sub(base).divide(size).normalize();
 const v=b.clone().sub(a).divide(size).projectOnPlane(q).normalize();
 const x=q.x+.19*sweep*q.y,z=q.z+.38*q.y,r=Math.hypot(x,z);
 if(r<.13)return;
 const u=Math.max(0,Math.min(1,(q.z+.87)/1.46));
 const k=u*u*(3-2*u);
 let bend=.68*sweep,arc=0;
 if(Math.abs(sweep)>.9){
  const mid=a.clone().lerp(b,.5);
  const part=Math.sign(sweep)*mid.x/width-.31*mid.z+.36*(mid.y-193);
  const m=Math.max(0,Math.min(1,(part+4)/9));
  const heading=-.83+1.55*m*m*(3-2*m);
  const along=q.y-.22*q.z;
  arc=sweep*(heading*(along-.48)-(.68*along-.15))*6*u*(1-u)/1.46;
  bend+=k*(sweep*heading-bend);
 }
 const t=Math.min(1,r/.74);
 const spin=-Math.sign(sweep)*4.5/.74*t*(1-t)*r;
 const dx=z+spin*x,dz=-x+spin*z;
 const grad=new Vector3(dx,.19*sweep*dx+.38*dz+bend*r*r,dz+(arc-.22*bend)*r*r);
 return Math.asin(Math.min(1,Math.abs(grad.projectOnPlane(q).normalize().dot(v))))*180/Math.PI;
}

test('Crown strands arch above the mesh and both ends stay buried on short and swept cuts',()=>{
 const ray=new Ray(new Vector3(0,110,-9)),hit=new Vector3(),normal=new Vector3(),edge=new Vector3();
 const directions=new Set();
 function inspect(rig,style,id){
  const {mesh,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
  const {position,finish,skinIndex}=g.attributes,vs=[],shell=[],locks=[];
  const head=mesh.skeleton.bones.indexOf(rig.joints.head);
  const point=i=>vs[i]??=new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  // 53 front ribbons and 36 around the nape precede the raised layer.
  const first=4+2*(53+36);
  for(let k=0;k<(nearCount??idx.length);k+=3){
   const i=idx[k],tag=finish.getY(i);
   if(finish.getZ(i)!==-3)continue;
   if(tag<=1&&tag>.12)shell.push([point(i),point(idx[k+1]),point(idx[k+2])]);
   if(tag<first)continue;
   assert.equal(skinIndex.getX(i),head);
   const a=point(i),b=point(idx[k+1]),c=point(idx[k+2]);
   normal.subVectors(b,a).cross(edge.subVectors(c,a));
   assert.ok(normal.dot(edge.subVectors(a,ray.origin))>0,'folded tuft on '+id);
   if(finish.getX(i)<.591&&tag%2===0)locks.push(i);
  }
  assert.equal(locks.length,42);
  const comb=haircut(style.cut,id),angles=[];
  // Cast against the actual triangulation, including the wrap at
  // the first column. Check both edges of the root, arch and tip.
  for(const start of locks){
   const centre=k=>point(start+k).clone().lerp(point(start+k+1),.5);
   const angle=lockAngleError(centre(2),centre(6),comb);
   if(angle!==undefined)angles.push(angle);
   let left;
   for(const offset of [0,1,4,5,8,9]){
    const p=point(start+offset);
    ray.direction.subVectors(p,ray.origin).normalize();
    let outer=0;
    for(const f of shell){
     if(ray.intersectTriangle(...f,false,hit))outer=Math.max(outer,hit.distanceTo(ray.origin));
    }
    const gap=p.distanceTo(ray.origin)-outer;
    if(offset===4)left=gap;
    if(offset===5)assert.ok(Math.abs(left-gap)>.15&&Math.abs(left-gap)<.6,'strand tilt on '+id);
    if(offset===4||offset===5)assert.ok(gap>.3&&gap<3,'crown lift '+gap+' on '+id);
    else assert.ok(gap<-.2&&gap> -1.6,'detached tip on '+id);
   }
  }
  assert.ok(angles.length>=40);
  assert.ok(Math.max(...angles)<40,'strand crosses the comb on '+id);
  assert.ok(angles.reduce((sum,n)=>sum+n,0)/angles.length<8,'glints across the locks on '+id);
  directions.add(style.cut+Math.sign(haircut(style.cut,id).y));
  releaseStanding(rig);
 }
 for(let id=0;id<48;id++){
  const style=driverStyle(id);
  if(style.cut==='short'||style.cut==='swept')inspect(steward(id,true),style,id);
 }
 assert.equal(directions.size,4);
 for(const cut of [0,1]){
  const style=localStyle({cut});
  inspect(steward(0,true,style),style,0);
  inspect(prizeWinner(0,style),style,0);
 }
});

test('Layers of overlapping locks taper in the comb direction and wrap without a stripe',()=>{
 const map=lockMap(),{data,width,height}=map.image;
 assert.equal(lockMap(),map);
 assert.equal(map.wrapS,RepeatWrapping);
 assert.equal(map.wrapT,RepeatWrapping);
 assert.equal(map.minFilter,LinearMipmapLinearFilter);
 assert.ok(map.generateMipmaps);
 assert.equal(data.byteLength,2*width*height);
 // Signed brightness and highlight tilt should vary faster across a
 // shaft than along it. A flat mip level must not tint all the hair.
 for(const channel of [0,1]){
  const at=(x,y)=>data[2*((y%height)*width+x%width)+channel];
  let total=0,across=0,along=0,side=0,end=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const here=at(x,y);
   const dx=Math.abs(here-at(x+1,y)),dy=Math.abs(here-at(x,y+1));
   total+=here;across+=dx;along+=dy;
   if(x===width-1)side+=dx;
   if(y===height-1)end+=dy;
  }
  assert.ok(Math.abs(total/(width*height)-128)<3);
  assert.ok(across>3*along&&along>width*height);
  assert.ok(side*width<1.6*across&&end*height<1.6*along);
 }
});

test('Tapered short fibres change density towards skin and wrap around the nape only',()=>{
 const tile=taperMap(),{data,width,height}=tile.image;
 assert.equal(taperMap(),tile);
 assert.equal(tile.wrapS,RepeatWrapping);
 assert.equal(tile.wrapT,ClampToEdgeWrapping);
 assert.equal(tile.minFilter,LinearMipmapLinearFilter);
 assert.ok(tile.generateMipmaps);
 assert.equal(data.byteLength,2*width*height);
 const samples=width*height;
 for(const channel of [0,1]){
  const at=(x,y)=>data[2*(y*width+x%width)+channel];
  let total=0,across=0,along=0,join=0;
  const bands=[0,0,0,0];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const here=at(x,y),dx=Math.abs(here-at(x+1,y));
   if(y===0||y===height-1)assert.equal(here,channel?128:0);
   bands[Math.floor(4*y/height)]+=4*here/samples;
   total+=here;across+=dx;
   if(y>0)along+=Math.abs(here-at(x,y-1));
   if(x===width-1)join+=dx;
  }
  assert.ok(join*width<1.6*across);
  assert.ok(across>3*along&&along>samples);
  if(channel)assert.ok(Math.abs(total/samples-128)<3);
  else{
   assert.ok(bands[0]<65&&bands[3]<65);
   assert.ok(bands[1]>120&&bands[2]>120);
  }
 }
});

test('Scalp profiles meet across the polar seam and the strand tile is shared at every distance',()=>{
 const map=strandMap(),{width,height,data}=map.image;
 assert.equal(map.wrapS,RepeatWrapping);
 assert.equal(map.wrapT,RepeatWrapping);
 assert.equal(map.minFilter,LinearMipmapLinearFilter);
 assert.ok(map.generateMipmaps);
 assert.equal(data.length,width*height*2);
 // The tile wraps in both directions. No row or column of blank
 // texels should form a stripe when crossing from one copy to another.
 for(const channel of [0,1]){
  const offset=(x,y)=>data[2*(y*width+x)+channel];
  const a=Array.from({length:width},(_,x)=>Math.abs(offset(x,0)-offset(x,height-1)));
  const b=Array.from({length:height},(_,y)=>Math.abs(offset(0,y)-offset(width-1,y)));
  assert.ok(a.reduce((sum,n)=>sum+n,0)<width*16);
  assert.ok(b.some(n=>n>20));
  assert.ok([0,height-1].every(y=>Array.from({length:width},(_,x)=>offset(x,y)).some(n=>n>190)));
 }
 const p=new Vector3(),q=new Vector3();
 for(let id=0;id<48;id++){
  const width=haircut(driverStyle(id).cut,id).x;
  for(let k=0;k<scalpSteps;k++){
   const h=(k+.5)*scalpPitch;
   scalpPoint(p,id,Math.PI-1e-8,h,width);
   scalpPoint(q,id,-Math.PI+1e-8,h,width);
   assert.ok(p.distanceTo(q)<1e-5);
   assert.ok(p.length()>78&&p.length()<114);
  }
 }
 for(const cut of outfitOptions.cut.keys()){
  const style=localStyle({cut});
  for(const {mesh} of [prizeWinner(0,style),steward(47,true,style)]){
   const shader={...ShaderLib.standard,uniforms:{}};
   mesh.material.onBeforeCompile(shader);
   assert.equal(shader.uniforms.strandTile.value,map);
   assert.equal(shader.uniforms.taperTile.value,taperMap());
   assert.ok(shader.fragmentShader.includes("textureLod(taperTile"));
   const longer=['short','swept','tied','bun'].includes(style.cut);
   assert.equal(shader.uniforms.lockTile.value,longer?lockMap():map);
   assert.equal(shader.uniforms.combStyle.value.z,haircut(style.cut,0).z);
   assert.ok(shader.vertexShader.includes('mat3(skinMatrix)*fibre'));
   assert.ok(shader.fragmentShader.includes('textureLod(strandTile'));
   releaseStanding({mesh});
  }
 }
});

test('Scalp stays under the hair on the back of all 48 heads including the band below a cap',()=>{
 const ray=new Ray(new Vector3(.003,110,-9)),hit=new Vector3();
 for(let id=0;id<48;id++){
  const rig=steward(id,true),{mesh,nearCount}=rig;
  const {index,attributes:{position,finish}}=mesh.geometry,idx=index.array;
  const cap=driverStyle(id).cut==='cap';
  const point=i=>new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
  const skull=[];
  for(let k=0;k<nearCount;k+=3){
   if(finish.getZ(idx[k])!==-6)continue;
   const tri=Array.from(idx.subarray(k,k+3),point);
   if(tri.some(v=>v.y>59&&v.z<20))skull.push(tri);
  }
  let samples=0;
  for(let k=0;k<nearCount;k+=3){
   const i=idx[k];
   if(finish.getZ(i)!==-3||finish.getY(i)>1||finish.getY(i)<.135)continue;
   const p=point(i).add(point(idx[k+1])).add(point(idx[k+2])).divideScalar(3);
   // Exclude the root fade, the ear and the part hidden beneath the cap.
   if(p.z> -12||p.y<117&&p.z> -58||p.y<82)continue;
   if(cap&&p.y>119+.135*p.z)continue;
   ray.direction.copy(p).sub(ray.origin).normalize();
   let skin=0;
   for(const [a,b,c] of skull){
    if(ray.intersectTriangle(a,b,c,false,hit))skin=Math.max(skin,hit.distanceTo(ray.origin));
   }
   assert.ok(skin>0&&p.distanceTo(ray.origin)>skin+1,'uncovered scalp on pilot '+id);
   samples++;
  }
  assert.ok(samples>(cap?20:300));
  releaseStanding(rig);
 }
});

test('Jeans follow the hips and the shirt clears the arms at full throttle in either camera range',()=>{
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{mesh,nearCount}=rig,g=mesh.geometry;
  const {finish,position}=g.attributes,idx=g.index.array;
  const points=[];
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)===-15&&position.getY(i)>-.3)points[i]=new Vector3();
  }
  for(const sign of [-1,0,1]){
   const state={clock:17+sign*3,triggerInput:1,pilotStep:0,pilotBrake:.55,v:7};
   drivePose(rig,state,new Vector3(sign*4,.33,-2.2),false);
   mesh.updateMatrixWorld(true);
   points.forEach((v,i)=>mesh.getVertexPosition(i,v).multiplyScalar(1000));
   for(const [start,end] of [[0,nearCount],[nearCount,idx.length]]){
    // A wide stance tilts the ribcage against the tucked forearm.
    // Check both meshes at the same throttle and lean as the inseam.
    if(sign)assertSleevesClear(mesh,start,end);
    const edges=new Map();
    let pairs=0;
    for(let k=start;k<end;k+=3){
     const a=points[idx[k]],b=points[idx[k+1]],c=points[idx[k+2]];
     if(!a||!b||!c)continue;
     const n=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a));
     assert.ok(n.length()>.2);
     n.normalize();
     for(let q=0;q<3;q++){
      const i=idx[k+q],j=idx[k+(q+1)%3];
      const other=edges.get(j*position.count+i);
      if(!other)edges.set(i*position.count+j,n);
      else{
       assert.ok(n.dot(other)>0,'sharp trouser fold on pilot '+id+' at '+sign);
       pairs++;
      }
     }
    }
    assert.ok(pairs>350);
   }
  }
  releaseStanding(rig);
 }
});

test('The gaze follows changes in height ahead of the head and freezes on pause',()=>{
 const rig=standingRig(2),s={clock:0,triggerInput:.5,v:5,pilotStep:0,pilotBrake:.55};
 const target=new Vector3(0,.35,-2),j=rig.joints;
 function direction(side){
  return new Vector3(0,0,1).applyQuaternion(j['iris'+side].quaternion)
   .applyQuaternion(j.head.quaternion.clone().invert());
 }
 drivePose(rig,s,target,false);
 const straight=direction(1);
 target.y+=.55;s.clock=1/60;
 drivePose(rig,s,target,false);
 const raised=direction(1);
 assert.ok(raised.y>straight.y+.04);
 assert.ok(raised.distanceTo(direction(-1))<1e-10);
 target.y-=.91;
 drivePose(rig,s,target,false);
 assert.ok(direction(1).distanceTo(raised)<1e-10);
 s.clock+=1/60;
 drivePose(rig,s,target,false);
 assert.ok(direction(1).y<straight.y);
 releaseStanding(rig);
});

import {Quaternion,Euler} from 'three';
test('Closed eyelids cover the eyes of all 48 drivers from the front, below and both sides',()=>{
 // Project the head into a 30 mm square centred on each socket. Compare
 // against a bounding sphere, which also covers every rotated iris.
 const size=60,depth=new Float32Array(size*size),sphere=depth.slice();
 const mm=n=>(n-size/2+.5)/2;
 const low=x=>Math.max(0,Math.ceil(x*2+size/2-.5));
 const high=x=>Math.min(size-1,Math.floor(x*2+size/2-.5));
 for(let k=0;k<sphere.length;k++){
  const z2=(1000*eyeRadius)**2-mm(k%size)**2-mm(Math.floor(k/size))**2;
  sphere[k]=z2>0?Math.sqrt(z2):-Infinity;
 }
 function draw(a,b,c){
  const u=b.x-a.x,v=b.y-a.y,w=c.x-a.x,q=c.y-a.y;
  const det=u*q-v*w;
  if(det<=0)return;
  const x0=low(Math.min(a.x,b.x,c.x)),x1=high(Math.max(a.x,b.x,c.x));
  const y0=low(Math.min(a.y,b.y,c.y)),y1=high(Math.max(a.y,b.y,c.y));
  for(let i=y0;i<=y1;i++)for(let j=x0;j<=x1;j++){
   const m=mm(j)-a.x,n=mm(i)-a.y;
   const p=(m*q-n*w)/det,t=(n*u-m*v)/det,k=i*size+j;
   if(p>=0&&t>=0&&p+t<=1)depth[k]=Math.max(depth[k],a.z+p*(b.z-a.z)+t*(c.z-a.z));
  }
 }
 const views=[];
 for(const yaw of [0,.4,-.4,.8,-.8,1.16,-1.16])for(const pitch of [0,.4,-.4,.79,-.79])
  views.push(new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ')));
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{mesh,nearCount}=rig,g=mesh.geometry;
  const {finish,position}=g.attributes,idx=g.index.array;
  const faces=[],vertices=[],posed=[],projected=[];
  for(let k=0;k<nearCount;k+=3)if(finish.getZ(idx[k])===-6){
   for(let j=k;j<k+3;j++){
    const i=idx[j];
    if(!posed[i]){
     vertices.push(i);
     posed[i]=new Vector3();
     projected[i]=new Vector3();
    }
    faces.push(projected[i]);
   }
  }
  for(const closed of [false,true]){
   for(const i of vertices){
    const p=posed[i].fromBufferAttribute(position,i).multiplyScalar(1000);
    if(closed){p.y+=finish.getX(i);p.z+=finish.getY(i)}
   }
   for(const side of [-1,1]){
    const center=new Vector3(side*eyeCentre,eyeLine,eyeDepth).multiplyScalar(1000);
    for(const rotation of closed?views:[views[0]]){
     depth.fill(-Infinity);
     for(const i of vertices)projected[i].copy(posed[i]).sub(center).applyQuaternion(rotation);
     for(let k=0;k<faces.length;k+=3)draw(faces[k],faces[k+1],faces[k+2]);
     const exposed=sphere.some((z,k)=>z>depth[k]);
     assert.equal(exposed,!closed,'eye coverage on pilot '+id+', side '+side);
    }
   }
  }
  releaseStanding(rig);
 }
});

// Elbow skin is shared by the two draw ranges. At the inside of a deep
// bend the vertices can double back even when the wrist and arm are in
// exactly the right place. Check against the normals used for lighting.
test('Elbow surfaces face outwards under the tilted grip on both arms and both detail levels',()=>{
 const ab=new Vector3(),ac=new Vector3(),area=new Vector3(),light=new Vector3();
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{mesh,nearCount}=rig,g=mesh.geometry;
  const {finish,normal,position,skinWeight,skinIndex}=g.attributes;
  const idx=g.index.array,bones=mesh.skeleton.bones;
  const ids=[],points=[],normals=[],triangles=[];
  for(let i=0;i<position.count;i++){
   if(finish.getZ(i)!==-5||Math.abs(position.getY(i))>.14)continue;
   ids.push(i);
   points[i]=new Vector3();
   normals[i]=new Vector3();
  }
  for(const [a,b] of [[0,nearCount],[nearCount,idx.length]]){
   const sides=new Set();
   for(let k=a;k<b;k+=3){
    const i=idx[k],j=idx[k+1],l=idx[k+2];
    if(!points[i]||!points[j]||!points[l])continue;
    sides.add(finish.getY(i));
    triangles.push([i,j,l]);
   }
   assert.deepEqual(sides,new Set([-1,1]));
  }
  const s={pilotBrake:.55,pilotStep:0,v:9};
  for(const [clock,x] of [[0,-10],[10,0],[20,10],[25,-10]]){
   s.clock=clock;s.triggerInput=x>0?1:0;
   drivePose(rig,s,new Vector3(x,.33,-2.2),false);
   mesh.updateMatrixWorld(true);
   for(const i of ids){
    mesh.getVertexPosition(i,points[i]);
    const n=normals[i].fromBufferAttribute(normal,i);
    light.copy(n).transformDirection(bones[skinIndex.getY(i)].matrixWorld);
    n.transformDirection(bones[skinIndex.getX(i)].matrixWorld).lerp(light,skinWeight.getY(i)).normalize();
   }
   for(const [i,j,k] of triangles){
    ab.subVectors(points[j],points[i]);
    ac.subVectors(points[k],points[i]);
    area.crossVectors(ab,ac);
    light.copy(normals[i]).add(normals[j]).add(normals[k]);
    assert.ok(area.dot(light)>0);
   }
  }
  releaseStanding(rig);
 }
});

import {followTail} from './driver-tail.js';
test('Ponytail stays pinned at the elastic, pauses with the heat and resets on restart',()=>{
 const id=0,rig={...steward(id,true,localStyle({cut:3})),id,grip:controllerGrip(id),finger:fingerFrame(),yaw:0,pitch:0};
 const {mesh,joints:j}=rig,{position,finish,skinWeight,skinIndex}=mesh.geometry.attributes;
 const bones=mesh.skeleton.bones,tips=new Set();
 let fixed=0,blend=0;
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)!==-3||finish.getY(i)!==2)continue;
  const y=position.getY(i),w=skinWeight.getY(i);
  assert.ok(Math.abs(skinWeight.getX(i)+w-1)<1e-6);
  const a=bones[skinIndex.getX(i)],b=bones[skinIndex.getY(i)];
  if(y<.045){
   assert.equal(a,j.tail);
   assert.ok([j.tailCentre,j.tailShort,j.tailLong].includes(b));
   if(y<=-.012)assert.equal(w,1);
   if(y<-.015)tips.add(y);
  }else{
   assert.equal(a,j.head);
   if(w>0)assert.equal(b,j.tail);
   if(y>=.086){assert.equal(w,0);fixed++}
   else if(y<=.054)assert.equal(w,1);
   else if(w>0&&w<1)blend++;
  }
 }
 assert.ok(fixed&&blend&&tips.size>=18);
 const state={clock:0,triggerInput:.5,pilotBrake:.55,pilotStep:0,v:9};
 const target=new Vector3(-6,.4,-1.2);
 drivePose(rig,state,target,false);
 target.x=6;state.clock=.1;
 drivePose(rig,state,target,false);
 const band=bone=>new Vector3(-.003,.095,-.124).applyQuaternion(bone.quaternion).add(bone.position);
 assert.ok(band(j.head).distanceTo(band(j.tail))<1e-8);
 assert.ok(Math.abs(rig.tailMotion.root.yaw-rig.yaw)>.2);
 const sample=()=>[JSON.stringify(rig.tailMotion),...[j.tail,j.tailCentre,j.tailShort,j.tailLong]
  .flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray()])];
 const paused=sample();
 for(let i=0;i<10;i++)drivePose(rig,state,target,false);
 assert.deepEqual(sample(),paused);
 for(const clock of [0,1]){
  target.x*=-1;state.clock=clock;
  drivePose(rig,state,target,false);
  for(const key of ['root','short','long']){
   assert.equal(rig.tailMotion[key].yaw,rig.yaw);
   assert.equal(rig.tailMotion[key].rate,0);
  }
 }
 releaseStanding(rig);
 for(const cut of [0,1,2,4,5]){
  const other=steward(id,true,localStyle({cut}));
  assert.equal(Object.keys(other.joints).some(k=>k.startsWith('tail')),false);
  releaseStanding(other);
 }
});

test('Ponytail motion follows the same turn at 30, 60 and 144 Hz and settles after the turn',()=>{
 function sample(hz){
  const rig={},angles=[];
  for(let n=0;n<=3*hz;n++){
   rig.yaw=Math.min(n/hz,1);
   const {swing,shortBend,longBend}=followTail(rig,1/hz);
   assert.ok(Math.abs(swing)<=.32&&Math.abs(shortBend)<=.19&&Math.abs(longBend)<=.225);
   if(n%(hz/6)===0)angles.push([swing,shortBend,longBend]);
  }
  return angles;
 }
 const slow=sample(30);
 assert.ok(slow[6][0]>.04&&slow[7][0]<0&&Math.abs(slow.at(-1)[0])<1e-5);
 assert.ok(slow.at(-1).every(angle=>Math.abs(angle)<.0001));
 for(const hz of [60,144]){
  const fast=sample(hz);
  slow.forEach((row,k)=>row.forEach((angle,i)=>assert.ok(Math.abs(angle-fast[k][i])<1e-10)));
 }
});

import {MathUtils} from 'three';
test('Shoelaces reach every eyelet on both shoes with two distinct layers at each crossing',()=>{
 const rig=standingRig(0),{mesh,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
 const {position,skinIndex,finish}=g.attributes,points=[];
 const vertex=i=>points[i]??=new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
 const hit=new Vector3(),ray=new Ray(new Vector3(),new Vector3(0,-1,0));
 function heights(tris,x,z){
  const values=[];
  ray.origin.set(x,150,z);
  for(const [a,b,c] of tris)if(ray.intersectTriangle(a,b,c,false,hit))values.push(hit.y);
  return values.sort((a,b)=>a-b);
 }
 for(const s of [-1,1]){
  const laces=[],upper=[];
  for(let k=0;k<nearCount;k+=3){
   const i=idx[k];
   if(mesh.skeleton.bones[skinIndex.getX(i)].name!=='shoe'+s)continue;
   const layer=finish.getZ(i);
   if(layer!==-16&&layer!==-18)continue;
   (layer===-16?upper:laces).push([vertex(i),vertex(idx[k+1]),vertex(idx[k+2])]);
  }
  for(let r=0;r<6;r++){
   const z=62+14*r;
   for(const side of [-1,1]){
    // One millimetre inwards from the centre of the hole, within
    // the metal ring. The braid emerges close to the upper.
    const inset=side===-s?4.2*(1-MathUtils.smoothstep(z,54,107)):0;
    const x=5*s+side*(24+1.4*r-inset-1),y=heights(upper,x,z).at(-1);
    assert.ok(heights(laces,x,z).some(h=>h>y&&h<y+4));
   }
   if(r===5)continue;
   // Offset the vertical ray just enough to avoid the centre vertices.
   const x=5*s+.11,y=heights(upper,x,z+7).at(-1);
   const contacts=heights(laces,x,z+7);
   assert.equal(contacts.length,4);
   assert.ok(contacts[0]>y&&contacts[0]<y+1);
   assert.ok(contacts[2]-contacts[1]>.25&&contacts[3]<y+6);
  }
 }
 releaseStanding(rig);
});

test('Spectacles touch the face at both pads and clear the cheeks and ears at each resolution',()=>{
 const ray=new Ray(),hit=new Vector3(),line=new Box3();
 let pairs=0;
 for(let id=0;id<48;id++){
  if(!driverStyle(id).glasses)continue;
  pairs++;
  for(const rig of [prizeWinner(id),steward(id,true)]){
   const {mesh,nearCount}=rig,g=mesh.geometry,idx=g.index.array;
   const {position,finish,skinIndex}=g.attributes,vs=[];
   const v=i=>vs[i]??=new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
   const frame=i=>finish.getY(i)===.25&&mesh.skeleton.bones[skinIndex.getX(i)]===rig.joints.head;
   for(const faces of nearCount?[idx.subarray(0,nearCount),idx.subarray(nearCount)]:[idx]){
    const skin=[],edges=new Map();
    for(let i=0;i<faces.length;i+=3){
     const a=faces[i],b=faces[i+1],c=faces[i+2];
     if(frame(a)){
      for(const [x,y] of [[a,b],[b,c],[c,a]]){
       edges.set(Math.min(x,y)*position.count+Math.max(x,y),[v(x),v(y)]);
      }
     }else if(finish.getZ(a)===-6){
      const f=[v(a),v(b),v(c)],box=new Box3().setFromPoints(f);
      if(box.max.y>78&&box.min.y<124)skin.push({f,box});
     }
    }
    const pads=new Set();
    for(const [a,b] of edges.values()){
     line.makeEmpty().expandByPoint(a).expandByPoint(b);
     ray.origin.copy(a);ray.direction.subVectors(b,a).normalize();
     for(const {box,f} of skin){
      if(!box.intersectsBox(line)||!ray.intersectTriangle(...f,false,hit))continue;
      if(hit.distanceToSquared(a)>a.distanceToSquared(b))continue;
      assert.ok(Math.abs(hit.x)<14&&hit.z>72&&hit.y<104,'frame intersects head '+id+' at '+hit.toArray());
      pads.add(Math.sign(hit.x));
     }
    }
    assert.deepEqual(pads,new Set([-1,1]));
   }
   releaseStanding(rig);
  }
 }
 assert.ok(pairs>=13);
});

test('Cropped forearms finish below the editor and every podium camera position',()=>{
 const rig=prizeWinner(0,localStyle({cut:0,glasses:1})),{mesh,joints:j}=rig;
 const {finish,position}=mesh.geometry.attributes;
 const ends=[];
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)===-5&&position.getY(i)<-.14)ends.push(i);
 }
 assert.equal(ends.length,24);
 for(const side of [-1,1]){
  const arm=j['arm'+side],fore=j['fore'+side];
  arm.position.set(.173*side,.462,0);
  arm.rotation.z=side*.144;arm.rotation.x=.14;
  fore.position.set(0,-upperArm,0).applyQuaternion(arm.quaternion).add(arm.position);
  fore.rotation.x=-.12;
 }
 const p=new Vector3();
 function check(camera){
  camera.updateMatrixWorld();
  mesh.updateMatrixWorld(true);
  for(const i of ends)assert.ok(mesh.getVertexPosition(i,p).project(camera).y< -1);
 }
 // Place everyone as high as the winner, including the lateral slots.
 const podium=new OrthographicCamera(-1.17,1.17,.39,-.39,.001,6);
 podium.position.set(0,.801,2.65);podium.lookAt(0,.46,0);
 for(const x of [0,.516,-.516,.762,-.762]){
  mesh.position.set(x,0,-.11);
  mesh.rotation.y=-x*.18;
  check(podium);
 }
 mesh.position.set(0,0,0);
 const portrait=new OrthographicCamera(-.326,.326,.362,-.362,.1,10);
 portrait.position.set(0,.604,2.4);portrait.lookAt(0,.533,0);
 for(let i=0;i<16;i++){
  mesh.rotation.y=i*Math.PI/8;
  check(portrait);
 }
 releaseStanding(rig);
});

test('Spectacles keep clear lenses attached to the head, omit them at distance and release them with the rig',()=>{
 const plain=steward(0,true,localStyle({glasses:0}));
 assert.equal(plain.lenses,null);
 releaseStanding(plain);
 const camera=new OrthographicCamera(-1,1,1,-1,.1,10),origin=new Vector3();
 for(const cut of outfitOptions.cut.keys()){
  const look=localStyle({cut,glasses:1});
  for(const rig of [steward(0,true,look),prizeWinner(0,look)]){
   const {mesh,lenses,joints:j,nearCount}=rig;
   assert.equal(lenses.parent,j.head);
   assert.ok(lenses.material.transparent&&!lenses.material.depthWrite&&lenses.material.forceSinglePass);
   for(const attr of Object.values(lenses.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
   const {position,normal}=lenses.geometry.attributes;
   for(let i=0;i<position.count;i++){
    assert.ok(normal.getZ(i)>.9&&position.getZ(i)>.08);
    assert.ok(Math.abs(position.getX(i))>.007&&Math.abs(position.getX(i))<.063);
   }
   if(nearCount){
    for(const zoom of [1,4,1,4]){
     camera.zoom=zoom;camera.updateProjectionMatrix();
     driverDetail(rig,camera,origin,1080);
     assert.equal(lenses.visible,zoom>1);
    }
   }else assert.ok(mesh.geometry.index.count+lenses.geometry.index.count<=12500*3);
   j.head.rotation.set(.16,.61,-.14);gaze(j,1,0);mesh.updateMatrixWorld(true);
   assert.deepEqual(lenses.matrixWorld.elements,j.head.matrixWorld.elements);
   let released=0;
   for(const asset of [lenses.geometry,lenses.material])asset.addEventListener('dispose',()=>released++);
   releaseStanding(rig);
   assert.equal(released,2);
   assert.equal(lenses.parent,null);
  }
 }
});

test('Swept hair follows the part on either side while clearing the skull at both temples',()=>{
 const directions=new Set();
 const p=new Vector3(),skin=new Vector3();
 for(let id=0;id<48;id++){
  if(driverStyle(id).cut!=='swept')continue;
  const {x:width,y:sweep}=haircut('swept',id);
  const rig=steward(id,true),{finish,position}=rig.mesh.geometry.attributes;
  const long=[],short=[];
  directions.add(Math.sign(sweep));
  // Sample matching sectors of the crown above the root fade. Measure
  // radial volume against that pilot's skull rather than world height.
  for(let i=0;i<finish.count;i++){
   const level=finish.getY(i);
   if(finish.getZ(i)!==-3||level<.24||level>.5)continue;
   p.fromBufferAttribute(position,i).multiplyScalar(1000);
   p.y-=110;p.z+=9;
   const u=p.x/(86*width),v=p.y/95,w=p.z/114,a=Math.atan2(u,w);
   if(Math.abs(a)<.485||Math.abs(a)>.89)continue;
   const phi=Math.atan2(Math.hypot(u,w),v);
   const volume=p.length()-scalpPoint(skin,id,a,phi,width).length();
   assert.ok(volume>1&&volume<36);
   (a*sweep<0?long:short).push(volume);
  }
  assert.ok(long.length>=9&&short.length>=9);
  const mean=values=>values.reduce((sum,n)=>sum+n,0)/values.length;
  assert.ok(mean(long)-mean(short)>9,'both sides puffed up on pilot '+id);
  releaseStanding(rig);
 }
 assert.deepEqual(directions,new Set([-1,1]));
});

test('The loaded leg straightens and the shin follows the shoe on either side of all 48 stances',()=>{
 const forward=new Vector3(),ankle=new Vector3(),up=new Vector3(),down=new Vector3();
 for(let id=0;id<48;id++){
  const rig=standingRig(id),{joints:j}=rig;
  for(const load of [-1,1]){
   const s={clock:0,triggerInput:.8,pilotBrake:.55,pilotStep:0,v:8};
   drivePose(rig,s,new Vector3(-6*load,.33,-2),false);
   assert.ok(load*j.pelvis.position.x>.02);
   function bend(side){
    const hip=j['leg'+side].position,calf=j['calf'+side],foot=j['shoe'+side];
    forward.set(0,0,1).applyQuaternion(calf.quaternion);
    assert.ok(Math.abs(Math.atan2(forward.x,forward.z)-foot.rotation.y)<3*Math.PI/180);
    ankle.copy(foot.position);ankle.y+=ankleHeight;
    return up.subVectors(hip,calf.position).angleTo(down.subVectors(calf.position,ankle))*180/Math.PI;
   }
   assert.ok(bend(-load)-bend(load)>6);
  }
  releaseStanding(rig);
 }
});

test('Rear station view frames the entire pilot from cap to soles across the five venues',()=>{
 const p=new Vector3(),aim=new Vector3();
 const tracks=venues.filter(v=>!v.plan).map(v=>circuit(v.id));
 for(const [id,index] of [[0,0],[4,3],[7,7]]){
  const rig=standingRig(id),{mesh}=rig;
  mesh.rotation.y=Math.PI;
  for(const course of tracks){
   const {x,z}=pilotStation(course,index);
   mesh.position.set(x,marshalFloor,z+panelDistance);
   const s={clock:0,triggerInput:.8,pilotBrake:.55,pilotStep:0,v:8,index};
   drivePose(rig,s,new Vector3(x+(index?6:-6),.33,z-2),false);
   mesh.updateMatrixWorld(true);
   const cameras=[4/3,16/9,21/9].map(aspect=>{
    const camera=new PerspectiveCamera(35,aspect,.06,60);
    stationCamera(camera,aim,course,s,3,true);
    camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    return camera;
   });
   const q=new Vector3();
   let extent=0;
   for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.localToWorld(mesh.getVertexPosition(i,p));
    for(const camera of cameras){
     q.copy(p).project(camera);
     extent=Math.max(extent,Math.abs(q.x),Math.abs(q.y),Math.abs(q.z));
    }
   }
   assert.ok(extent<1,course.id+' / '+index+' / '+extent);
   for(const camera of cameras){
    stationCamera(camera,aim,course,s,0,true);
    assert.equal(camera.near,.06);
   }
  }
  releaseStanding(rig);
 }
});

import {skinMap} from './driver-light.js';

test('Skin relief tiles keep periodic height gradients, neutral far normals and independent roughness',()=>{
 const map=skinMap(),{data,width,height}=map.image;
 assert.equal(map.wrapS,RepeatWrapping);
 assert.equal(map.wrapT,RepeatWrapping);
 assert.equal(map.minFilter,LinearMipmapLinearFilter);
 assert.ok(map.generateMipmaps);
 assert.equal(data.length,width*height*4);
 const read=(x,y,k)=>data[4*(((y+height)%height)*width+(x+width)%width)+k]-128;
 let roughness=0;
 for(const k of [0,1]){
  const dx=1-k,dy=k;
  let mean=0,power=0,error=0,edge=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const slope=read(x,y,k);
   // Compare the signed RG slopes to the B height channel, including
   // central differences that cross either edge of the repeating tile.
   const expected=(read(x+dx,y+dy,2)-read(x-dx,y-dy,2))*121/127;
   const delta=Math.abs(slope-expected);
   mean+=slope;power+=slope*slope;error+=delta;
   if(k?y===0||y===height-1:x===0||x===width-1)edge+=delta;
   if(!k)roughness+=Math.abs(read(x,y,3)-read(x,y,2));
  }
  const n=width*height;
  assert.ok(Math.abs(mean/n)<.05&&power/n>80);
  assert.ok(error/n<1&&edge/(2*(k?width:height))<1);
 }
 assert.ok(roughness/(width*height)>6);
});

test('Pilot lighting shares one skin map across face, outfit and podium without extra material groups',()=>{
 const texture=skinMap(),keys=new Set();
 for(const cut of outfitOptions.cut.keys()){
  const style=localStyle({tone:cut,tint:cut,cut,glasses:cut%2,beard:1-cut%2});
  const actors=[steward(0,true,style),steward(45,true,style),prizeWinner(0,style)];
  for(const rig of actors){
   const {mesh}=rig;
   const shader={...ShaderLib.standard,uniforms:{}};
   mesh.material.onBeforeCompile(shader);
   keys.add(mesh.material.customProgramCacheKey());
   assert.equal(shader.uniforms.skinTile.value,texture);
   assert.equal(mesh.geometry.groups.length,0);
   const fs=shader.fragmentShader;
   assert.match(shader.vertexShader,/vFinish\.w=\(finish\.z\+9\.\)\/\.35;\s*vFinish\.z=-9\.;/);
   assert.match(fs,/dorsal=data\.w;/);
   const normal=fs.indexOf('normal=surfaceBump(');
   const brdf=fs.indexOf('#include <lights_physical_fragment>');
   assert.ok(normal>0&&normal<brdf);
   assert.ok(fs.indexOf('#define RE_Direct driverDirect')>0);
   assert.ok(fs.indexOf('eyeRay=reflect(')>normal&&fs.indexOf('eyeRay=reflect(')<brdf);
   assert.ok(fs.indexOf('#include <lights_fragment_begin>')>brdf);
   if(rig.lenses){rig.lenses.geometry.dispose();rig.lenses.material.dispose()}
   releaseStanding(rig);
  }
 }
 assert.equal(keys.size,1);
});

test('The nape bends without pinching or folding on all 48 pilots at both limits of head rotation',()=>{
 const ab=new Vector3(),ac=new Vector3();
 const cross=(a,b,c,n)=>n.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a));
 for(let id=0;id<48;id++){
  const rig=steward(id,true),{mesh,joints:j,nearCount}=rig,g=mesh.geometry;
  const {position,finish}=g.attributes,idx=g.index.array;
  const points=new Map(),edges=new Map(),faces=[],pairs=[];
  // The rear patch runs from just inside the collar to the hair roots.
  // Leave the ears and the hidden inner surface of the mouth out.
  const inside=i=>finish.getZ(i)===-6&&position.getZ(i)<=-.031&&
    position.getY(i)>=-.03&&position.getY(i)<=.09;
  for(let k=0;k<nearCount;k+=3){
   const i=idx[k];
   if(!inside(i)||!inside(idx[k+1])||!inside(idx[k+2]))continue;
   const face=new Vector3();
   for(let q=0;q<3;q++){
    const u=idx[k+q],v=idx[k+(q+1)%3];
    if(!points.has(u))points.set(u,new Vector3().fromBufferAttribute(position,u));
    const other=edges.get(v*position.count+u);
    if(other)pairs.push([face,other]);
    else edges.set(u*position.count+v,face);
   }
   const a=points.get(i),b=points.get(idx[k+1]),c=points.get(idx[k+2]);
   faces.push({a,b,c,face,rest:cross(a,b,c,face).length()});
  }
  assert.ok(faces.length>210&&pairs.length>290);
  j.head.position.set(0,.572,.012);
  for(const pitch of [.05,.4,.79])for(const yaw of [-1.09,0,1.09]){
   j.head.rotation.set(pitch,yaw,0,'YXZ');
   gaze(j,1,0);mesh.updateMatrixWorld(true);
   for(const [i,p] of points)mesh.getVertexPosition(i,p);
   for(const {a,b,c,face,rest} of faces){
    const area=cross(a,b,c,face).length()/rest;
    assert.ok(area>.75&&area<2.15,'stretched neck on pilot '+id+' at '+[pitch,yaw]);
    face.normalize();
   }
   for(const [a,b] of pairs)assert.ok(a.dot(b)>.68,'sharp nape on pilot '+id+' at '+[pitch,yaw]);
  }
  if(rig.lenses){rig.lenses.geometry.dispose();rig.lenses.material.dispose()}
  releaseStanding(rig);
 }
});

test('Both ears join the cheek without seams or reversed folds on all 48 driver heads',()=>{
 const a=new Vector3(),b=new Vector3(),c=new Vector3();
 const inside=p=>Math.abs(p.x)>.062&&p.z>-.039&&p.z<.005&&p.y>.051&&p.y<.116;
 for(let id=0;id<48;id++){
  const rig=steward(id,true),{mesh,nearCount}=rig,g=mesh.geometry;
  const {position,finish,skinWeight}=g.attributes,idx=g.index.array;
  const first=finish.array.findIndex((v,i)=>i%3===2&&v===-6);
  assert.ok(first>0);
  let stop=(first-2)/3;
  while(finish.getZ(stop)===-6)stop++;
  // Only the original vertices have expression keys. The new cartilage
  // is rigid and behind the face animation plane in the vertex shader.
  const sides=[0,0],faces=[0,0],edges=new Map();
  for(let i=stop;i<finish.count;i++){
   if(finish.getZ(i)!==-6)continue;
   assert.equal(skinWeight.getX(i),1);
   assert.ok(position.getZ(i)<.025&&position.getY(i)>.034);
   sides[Number(position.getX(i)>0)]++;
  }
  assert.ok(sides.every(n=>n>250&&n<400));
  for(let i=0;i<nearCount;i+=3){
   if(finish.getZ(idx[i])!==-6)continue;
   const rear=inside(a.fromBufferAttribute(position,idx[i]))&&
    inside(b.fromBufferAttribute(position,idx[i+1]))&&inside(c.fromBufferAttribute(position,idx[i+2]));
   let n=null;
   if(rear){
    n=new Vector3().crossVectors(b.sub(a),c.sub(a));
    assert.ok(n.length()>.2e-6,'collapsed ear triangle on driver '+id);
    n.normalize();faces[Number(a.x>0)]++;
   }
   for(let j=0;j<3;j++){
    const u=idx[i+j],v=idx[i+(j+1)%3];
    assert.equal(finish.getZ(u),-6);
    const key=u*position.count+v;
    assert.ok(!edges.has(key));
    edges.set(key,n);
   }
  }
  assert.ok(faces.every(n=>n>900));
  for(const [key,n] of edges){
   if(!n)continue;
   const opposite=edges.get((key%position.count)*position.count+Math.floor(key/position.count));
   assert.notEqual(opposite,undefined,'open edge on driver '+id);
   if(opposite)assert.ok(n.dot(opposite)>0,'fold in ear on driver '+id);
  }
  if(rig.lenses){rig.lenses.geometry.dispose();rig.lenses.material.dispose()}
  releaseStanding(rig);
 }
});

import {Triangle} from 'three';

// Measure only vertices and faces drawn at each level of detail on the
// handle or lever. The ideal contact in fingerAt cannot see a gap in
// the skin or a thumbnail turned towards the plastic.
function gripFixture(far=false){
 const rig=standingRig(3);
 const {mesh,nearCount}=rig,{position,finish,nail}=mesh.geometry.attributes;
 const idx=mesh.geometry.index.array;
 const point=i=>new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000);
 const owner=new Map(),digits=[],pads=new Map([[-20,[]],[-21,[]],[-22,[]]]);
 const fingers=Array.from({length:10},()=>[]);
 for(let i=0;i<finish.count;i++){
  if(Math.abs(finish.getZ(i)+9)>.5||finish.getX(i)>80)continue;
  if(!owner.has(i-1)||finish.getX(i)>finish.getX(i-1))digits.push([]);
  owner.set(i,digits.length-1);
  digits.at(-1).push(i);
 }
 assert.equal(digits.length,10);
 const draw=far?idx.subarray(nearCount):idx.subarray(0,nearCount);
 const used=new Set(draw);
 for(let k=0;k<draw.length;k+=3){
  const a=draw[k],b=draw[k+1],c=draw[k+2],key=finish.getZ(a);
  const j=owner.get(a);
  const faces=pads.get(key)??(j!==undefined&&owner.get(b)===j&&owner.get(c)===j?fingers[j]:null);
  if(faces)faces.push(new Triangle(point(a),point(b),point(c)));
 }
 const visible=digits.map(rows=>rows.filter(i=>used.has(i)));
 return {rig,point,finish,nail,digits:visible,fingers,pads};
}

function gripClearance(p,faces){
 const q=new Vector3(),normal=new Vector3();
 let dist=Infinity,inside=false;
 for(const face of faces){
  face.closestPointToPoint(p,q);
  const d=q.distanceToSquared(p);
  if(d>=dist)continue;
  dist=d;
  inside=q.sub(p).dot(face.getNormal(normal))>0;
 }
 return Math.sqrt(dist)*(inside?-1:1);
}

for(const far of [false,true]){
 const lens=far?'the whole lineup':'a close-up';
 test('Static grip keeps nine pads against the casing and handle in '+lens,()=>{
  const {rig,point,finish,nail,digits,fingers,pads}=gripFixture(far);
  for(const [j,rows] of digits.entries()){
   if(j===4)continue; // driving index follows the lever
   const surface=pads.get(j<4?-21:-20);
   let nearest=Infinity,hits=0;
   for(const i of rows){
    if(finish.getX(i)>35)continue;
    const gap=gripClearance(point(i),surface);
    if(nail.getX(i))assert.ok(gap>3,'nail facing inwards on digit '+j);
    if(gap<.3)hits++;
    nearest=Math.min(nearest,gap);
   }
   assert.ok(nearest>-.3&&nearest<.12&&hits>=(far?1:2),'pad '+j+' gap '+nearest);
  }
  // Check the facing surfaces of neighbours, stopping before the shared web.
  for(const [a,b] of [[1,2],[2,3],[9,6],[6,7],[7,8]]){
   for(const i of digits[a])if(finish.getX(i)<58){
    const d=gripClearance(point(i),fingers[b]);
    if(Math.abs(d)<6)assert.ok(d>0,'overlap between fingers '+a+' and '+b);
   }
  }
  releaseStanding(rig);
 });

 test('Trigger pad stays on the moving brass face at 65 positions in '+lens,()=>{
  const {rig,finish,nail,digits,pads}=gripFixture(far);
  const {mesh,joints:j}=rig,lever=pads.get(-22);
  const v=new Vector3(),inverse=new Quaternion(),target=new Vector3();
  const s={v:8,pilotBrake:.55,pilotStep:0};
  for(let k=0;k<=64;k++){
   s.clock=2+k/60;s.triggerInput=k/64;
   drivePose(rig,s,target.set(k/8-4,.3,-1.3),false);
   mesh.updateMatrixWorld(true);
   inverse.copy(j.lever.quaternion).invert();
   let closest=Infinity,touched=0;
   for(const i of digits[4]){
    mesh.getVertexPosition(i,v).sub(j.lever.position).applyQuaternion(inverse).multiplyScalar(1000);
    const gap=gripClearance(v,lever);
    if(nail.getX(i))assert.ok(gap>6);
    if(gap<.45&&finish.getX(i)<21)touched++;
    closest=Math.min(closest,gap);
   }
   assert.ok(closest>-.35&&closest<.05&&touched>=2,'trigger step '+k+' gap '+closest);
  }
  releaseStanding(rig);
 });
}

test('All ten nails have their own rounded local contour and the free edge points towards the tip',()=>{
 const {rig,digits,nail}=gripFixture();
 assert.equal(nail.itemSize,4);
 for(const rows of digits){
  const bed=rows.filter(i=>nail.getX(i)===1);
  const free=rows.filter(i=>nail.getX(i)===2);
  assert.ok(bed.some(i=>nail.getY(i)<100)&&bed.some(i=>nail.getY(i)>156));
  assert.ok(bed.some(i=>nail.getZ(i)<93));
  assert.ok(free.length>=2&&free.every(i=>nail.getZ(i)>159));
  for(const i of [...bed,...free])assert.ok(nail.getW(i)>215);
 }
 releaseStanding(rig);
});

test('Starting grid poses follow negative ticks and the synchronised room timer without moving the cars',()=>{
 const session=new Session(3),heat=new BotHeat(session,[],1,1,cleanRun);
 const {body}=controlPost(session),camera=overheadCamera();
 const offline=pilotTeam(new Group()),online=pilotTeam(new Group());
 const distance=session.s;
 let last,travel=0;
 for(let i=0;i<=720;i+=4){
  const offset=(i-720)*dt;
  const room={startOffset:offset,countdown:Math.ceil(-offset)};
  const poses=[offline,online].map(team=>{
   const round=team===online?room:heat;
   team.draw(session.course,session,body,[],round,camera);
   const {joints:j,mesh,grip}=team.rigs.get(0);
   assert.equal(mesh.material.userData.chronograph.value,0);
   assert.ok(j.lever.quaternion.angleTo(grip.rotation)<1e-6);
   const sample=()=>[...j.pelvis.position.toArray(),...j.calf1.position.toArray(),
     ...j.head.quaternion.toArray(),j.eyes.scale.y,...grip.position.toArray()];
   const pose=sample();
   team.draw(session.course,session,body,[],round,camera);
   assert.deepEqual(sample(),pose);
   return pose;
  });
  assert.deepEqual(poses[0],poses[1]);
  const [hip]=poses[0];
  if(last!=null){
   const delta=Math.abs(hip-last);
   assert.ok(delta<.001);
   travel+=delta;
  }
  last=hip;
  assert.equal(session.clock,0);
  assert.equal(session.s,distance);
  if(i<720)for(let k=0;k<4;k++)heat.step(.8,.55,0);
 }
 assert.ok(travel>.01);
 offline.release();online.release();
});

test('Idle drivers ease from one support leg to the other without a shared metronome or moving the feet',()=>{
 const target=new Vector3(0,.35,-2),signatures=new Set();
 for(const id of [0,1,2,3,4,5,6,7]){
  const rig=standingRig(id),j=rig.joints;
  const state={clock:0,triggerInput:0,pilotBrake:.55,pilotStep:0,v:0};
  const feet=()=>[j.shoe1,j['shoe-1']].flatMap(b=>[...b.position.toArray(),b.rotation.y]);
  const path=[];
  let previous,soles;
  for(let i=0;i<=720;i++){
   state.clock=i/60;
   drivePose(rig,state,target,false);
   if(!i)soles=feet();
   assert.deepEqual(feet(),soles);
   const x=j.pelvis.position.x;
   if(i)assert.ok(Math.abs(x-previous)<.001);
   if(i%20===0)path.push(Math.round(1000*x));
   previous=x;
  }
  assert.ok(Math.max(...path)>0&&Math.min(...path)<0);
  signatures.add(path.join(','));
  releaseStanding(rig);
 }
 assert.equal(signatures.size,8);
});

test('Lateral load softens the knees smoothly and the arms follow the shift without changing the trigger',()=>{
 const rig=standingRig(0),j=rig.joints,goal=new Vector3(0,.3,-1.7);
 const s={clock:0,v:8,skew:0,triggerInput:.82,pilotStep:0,pilotBrake:.55};
 const centre=()=>.5*(j.arm1.position.x+j['arm-1'].position.x);
 function frame(t){
  s.clock=t;
  drivePose(rig,s,goal,false);
  assert.ok(Math.abs(j.lever.quaternion.angleTo(rig.grip.rotation)-.82*.45)<1e-6);
  return [j.pelvis.position.y,j.torso.rotation.x,j.calf1.position.z];
 }
 const straight=frame(0);
 s.skew=.54;
 assert.deepEqual(frame(0),straight);
 const first=frame(1/60);
 assert.ok(rig.brace>0&&rig.brace<.02);
 assert.ok(Math.abs(first[0]-straight[0])<.0002);
 const bend=frame(.85);
 assert.ok(rig.brace>.8&&bend[0]<straight[0]-.001&&bend[1]>straight[1]+.01);
 assert.ok(bend[2]>straight[2]+.002);
 s.skew=0;
 goal.x=6;frame(1.85);
 const left=centre();
 goal.x=-6;frame(2.85);
 assert.ok(left<-.006&&centre()>.006&&rig.brace<.001);
 releaseStanding(rig);
});

test('The angled elastic holds a narrow tail at the pivot while the moving ends fan out',()=>{
 const tips=new Set();
 for(let id=0;id<48;id++){
  if(id&&driverStyle(id).cut!=='tied')continue;
  const rig=steward(id,true,id===0?localStyle({cut:3}):undefined);
  const {mesh,joints:j}=rig,{position,finish,skinWeight,skinIndex}=mesh.geometry.attributes;
  const x=[],y=[];
  let fixed=0,rim=0,inner=Infinity,outer=0;
  for(let i=0;i<finish.count;i++){
   const joint=mesh.skeleton.bones[skinIndex.getX(i)];
   if(joint!==j.head&&joint!==j.tail)continue;
   const lateral=position.getX(i)*1000+3;
   const up=position.getY(i)*1000-95,back=position.getZ(i)*1000+124;
   // Local tangent and normal at the tie. Test the actual geometry,
   // including the inside of the elastic, in the same cross section.
   const depth=.739*up+.674*back;
   const radius=Math.hypot(lateral,.739*back-.674*up);
   if(finish.getZ(i)===-3&&finish.getY(i)===2){
    if(Math.abs(depth)<3){
     assert.equal(skinWeight.getY(i),0);
     outer=Math.max(outer,radius);fixed++;
    }
    if(position.getY(i)<-.015){x.push(lateral);y.push(up)}
   }else if(Math.abs(depth)<7&&radius<17&&finish.getZ(i)===-.375){
    assert.equal(skinWeight.getY(i),0);
    inner=Math.min(inner,radius);rim++;
   }
  }
  assert.ok(fixed>=12&&rim>=64);
  assert.ok(outer>10&&outer<inner&&inner-outer<1);
  assert.ok(Math.max(...y)-Math.min(...y)>20);
  assert.ok(Math.max(...x)-Math.min(...x)>13);
  tips.add(y.map(n=>Math.round(n)).join(','));
  releaseStanding(rig);
 }
 assert.equal(tips.size,8);
});

test('Both gathered cuts have swept temple strands and individually wound locks under the portrait budget',()=>{
 const knots=new Set();
 for(let id=0;id<48;id++){
  const style=driverStyle(id),bun=style.cut==='bun';
  if(!bun&&style.cut!=='tied')continue;
  const rig=prizeWinner(id),g=rig.mesh.geometry;
  assert.ok(g.index.count+(rig.lenses?.geometry.index.count??0)+(rig.strands?.geometry.index.count??0)<=3*12500);
  const {finish:f,position:p}=g.attributes;
  const left=new Set(),right=new Set(),shape=[];
  for(let i=0;i<f.count;i++){
   if(f.getZ(i)!==-3)continue;
   if(f.getY(i)>3.5){
    const key=Math.floor((f.getY(i)-4)/2);
    if(p.getX(i)>.036)right.add(key);
    if(p.getX(i)<-.036)left.add(key);
   }
   if(bun&&f.getY(i)===3)shape.push(Math.round(1000*p.getZ(i)));
  }
  assert.ok(left.size>=3&&right.size>=3);
  if(bun){
   assert.ok(shape.length>600);
   knots.add(shape.join(','));
  }
  releaseStanding(rig);
 }
 assert.ok(knots.size>=4);
});

test('Gathered hair carries a continuous winding and the highlight follows the bent strands',()=>{
 function inspect(rig,style){
  const g=rig.mesh.geometry,{position,finish,nail}=g.attributes;
  const bun=style.cut==='bun',layer=bun?3:2,vertices=[];
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)===-3&&finish.getY(i)===layer)vertices.push(i);
  }
  const point=i=>new Vector3().fromBufferAttribute(position,vertices[i]);
  const key=i=>finish.getX(vertices[i]);
  const angle=i=>8*(key(i)-Math.floor(key(i))-.5);
  const wrapped=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function tangent(i){
   const k=vertices[i];
   assert.equal(nail.getX(k),0);
   const v=new Vector3(nail.getY(k)-128,nail.getZ(k)-128,nail.getW(k)-128);
   assert.ok(Math.abs(v.length()-127)<1);
   return v.normalize();
  }
  const sides=bun?26:16,rows=bun?13:12,bands=bun?23:27,levels=11;
  assert.equal(vertices.length,sides*rows+2*bands*levels);
  // Follow a constant azimuth on the tail, or a helix on the bun.
  // Compare the stored tangent to the independently interpolated
  // neighbours, including across the angular seam.
  const delta=bun?.187*sides/(2*Math.PI):0;
  const at=(r,c)=>r*sides+(sides+c)%sides;
  for(let r=0;r<rows;r++)for(let c=0;c<sides;c++){
   const k=at(r,c);
   assert.equal(Math.floor(key(k)),r);
   assert.ok(Math.abs(wrapped(angle(at(r,c+1))-angle(k))-2*Math.PI/sides)<.00002);
   if(r===0||r===rows-1)continue;
   const prev=point(k-sides).lerp(point(at(r-1,c-1)),delta);
   const next=point(k+sides).lerp(point(at(r+1,c+1)),delta);
   assert.ok(tangent(k).angleTo(next.sub(prev))<.025);
  }
  // The secondary locks have different lengths and bends. Check
  // their own centre lines and both edges all the way to the ends.
  const centre=i=>angle(i)+.5*wrapped(angle(i+1)-angle(i));
  for(let b=0;b<bands;b++){
   const base=rows*sides+2*b*levels;
   for(let j=0;j<levels;j++){
    const left=base+2*j;
    const a=wrapped(angle(left+1)-angle(left));
    assert.ok(a>0&&a<.32);
    assert.ok(Math.abs(wrapped(centre(left)-centre(base)))<.00002);
    for(const i of [left,left+1]){
     assert.equal(Math.floor(key(i)),bun?j+1:j);
     const prev=point(j?i-2:i),next=point(j===levels-1?i:i+2);
     assert.ok(tangent(i).angleTo(next.sub(prev))<.009);
    }
   }
  }
  releaseStanding(rig);
 }
 for(let id=0;id<48;id++){
  const style=driverStyle(id);
  if(['bun','tied'].includes(style.cut))inspect(prizeWinner(id),style);
 }
 for(const cut of [3,4]){
  const style=localStyle({cut,glasses:1});
  inspect(prizeWinner(0,style),style);
  inspect(steward(0,true,style),style);
 }
});

test('Ponytail roots share a closed seam with the crown in both pilot topologies',()=>{
 function inspect({mesh,joints,nearCount}){
  const g=mesh.geometry,idx=g.index.array;
  const {finish:f,position,skinWeight,skinIndex,normal}=g.attributes;
  const roots=[],core=[];
  const point=i=>new Vector3().fromBufferAttribute(position,i);
  for(let i=0;i<f.count;i++){
   if(f.getZ(i)!==-3)continue;
   if(f.getY(i)===2)core.push(i);
   if(Math.abs(f.getY(i)-.68)<1e-6)roots.push(i);
  }
  assert.equal(roots.length,80);
  const binding=new Set(roots);
  for(const [k,i] of roots.entries()){
   assert.equal(mesh.skeleton.bones[skinIndex.getX(i)],joints.head);
   assert.equal(skinWeight.getX(i),1);
   assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
   if(k%5===0)assert.ok(point(i).distanceTo(point(core[11*16+k/5]))<1e-7);
  }
  for(const [start,end] of nearCount?[[0,nearCount],[nearCount,idx.length]]:[[0,idx.length]]){
   const seam=[],edges=new Map();
   let faces=0;
   for(let i=start;i<end;i+=3){
    const tri=[idx[i],idx[i+1],idx[i+2]];
    if(!tri.every(k=>f.getZ(k)===-3&&f.getY(k)<=1))continue;
    const joined=tri.some(k=>binding.has(k));
    if(joined){
     const [a,b,c]=tri.map(point);
     assert.ok(b.sub(a).cross(c.sub(a)).length()>1e-8);
     faces++;
    }
    for(let j=0;j<3;j++){
     const x=tri[j],y=tri[(j+1)%3],edge=Math.min(x,y)*position.count+Math.max(x,y);
     if(!edges.has(edge))edges.set(edge,[]);
     edges.get(edge).push(x<y?1:-1);
     if(joined&&!binding.has(x)&&!binding.has(y))seam.push(edge);
    }
   }
   assert.equal(faces,160);
   assert.equal(new Set(seam).size,16);
   for(const edge of seam)assert.deepEqual(edges.get(edge).sort(),[-1,1]);
  }
 }
 for(let id=0;id<48;id++){
  const style=id===0?localStyle({cut:3}):driverStyle(id);
  if(style.cut!=='tied')continue;
  for(const rig of [prizeWinner(id,style),steward(id,true,style)]){
   inspect(rig);
   releaseStanding(rig);
  }
 }
});

test('Fine flyaways track the skinned guides in one soft pass with no opaque duplicate',()=>{
 const camera=new OrthographicCamera(-1,1,1,-1,.1,10),origin=new Vector3();
 for(const cut of outfitOptions.cut.keys()){
  const look=localStyle({cut,glasses:1});
  for(const rig of [steward(0,true,look),prizeWinner(0,look)]){
   const {mesh,lenses,strands,nearCount,joints:j}=rig;
   if(cut!==3){
    assert.equal(strands,null);
    releaseStanding(rig);
    continue;
   }
   assert.equal(strands.parent,mesh);
   assert.equal(strands.skeleton,mesh.skeleton);
   assert.ok(strands.material.transparent&&strands.material.depthTest&&!strands.material.depthWrite);
   assert.ok(strands.material.forceSinglePass);
   const g=strands.geometry,{position,normal,uv}=g.attributes;
   assert.equal(g.index.count,9*17*6);
   assert.equal(position.count,9*18*2);
   if(!nearCount)assert.ok(g.index.count+mesh.geometry.index.count+lenses.geometry.index.count<=12500*3);
   const opaque=new Set(mesh.geometry.index.array);
   const {finish,position:p}=mesh.geometry.attributes;
   const guides=[];
   for(let i=0;i<finish.count;i++){
    if(finish.getZ(i)===-3&&finish.getY(i)===2&&!opaque.has(i))guides.push(i);
   }
   assert.equal(guides.length,9*11*2);
   const a=new Vector3(),b=new Vector3(),c=new Vector3();
   // Seven new half-steps per filament. Compare them to the cubic
   // through the four original control points around each interval.
   const rows=[0,1,3,5,7,9,11,13,15,16,17];
   const guide=i=>rows.indexOf(i%36/2);
   const start=i=>22*Math.floor(i/36);
   function centre(i,k){
    const j=start(i)+k*2;
    return a.fromBufferAttribute(p,guides[j]).lerp(b.fromBufferAttribute(p,guides[j+1]),.5).clone();
   }
   for(let i=0;i<position.count;i+=2){
    assert.ok(uv.getY(i)>0&&uv.getY(i)<.0006);
    assert.deepEqual([uv.getX(i),uv.getX(i+1)],[-1,1]);
    assert.ok(Math.abs(c.fromBufferAttribute(normal,i).length()-1)<1e-6);
    c.fromBufferAttribute(position,i);
    if(guide(i)<0){
     const j=i%36/4;
     const mid=centre(i,j).add(centre(i,j+1)).multiplyScalar(9)
      .sub(centre(i,j-1)).sub(centre(i,j+2)).multiplyScalar(1/16);
     assert.ok(c.distanceTo(mid)<1e-7);
     assert.ok(Math.abs(uv.getY(i)*2-uv.getY(i-2)-uv.getY(i+2))<1e-8);
    }else{
     const j=start(i)+2*guide(i);
     a.fromBufferAttribute(p,guides[j]);b.fromBufferAttribute(p,guides[j+1]);
     assert.ok(Math.abs(uv.getY(i)*2-a.distanceTo(b))<1e-8);
     assert.ok(c.distanceTo(a.lerp(b,.5))<1e-7);
    }
   }
   for(const yaw of [-1,0,1]){
    mesh.rotation.y=-.3;mesh.scale.setScalar(.97);
    j.head.rotation.set(.052,yaw,0,'YXZ');
    gaze(j,1,0);mesh.updateMatrixWorld(true);
    for(let i=0;i<position.count;i+=2){
     strands.getVertexPosition(i,c);
     assert.ok(c.equals(strands.getVertexPosition(i+1,b)));
     if(guide(i)<0){
      strands.getVertexPosition(i-2,a);strands.getVertexPosition(i+2,b);
      assert.ok(c.distanceTo(a.lerp(b,.5))<.0015);
     }else{
      const k=start(i)+2*guide(i);
      mesh.getVertexPosition(guides[k],a);mesh.getVertexPosition(guides[k+1],b);
      assert.ok(c.distanceTo(a.lerp(b,.5))<.0001);
     }
    }
   }
   if(nearCount){
    for(const [zoom,selected,visible] of [[1,false,false],[1,true,true],[1,false,false],[4,false,true]]){
     camera.zoom=zoom;camera.updateProjectionMatrix();
     driverDetail(rig,camera,origin,1080,selected);
     assert.equal(strands.visible,visible);
    }
   }
   let releases=0;
   for(const asset of [g,strands.material])asset.addEventListener('dispose',()=>releases++);
   releaseStanding(rig);
   assert.equal(releases,2);assert.equal(strands.parent,null);
  }
 }
});

test('Loose ponytail locks taper below the core without kinks or a single blunt end',()=>{
 for(let id=0;id<48;id++){
  const outfit=id===0?localStyle({cut:3,glasses:1}):undefined;
  if(id&&driverStyle(id).cut!=='tied')continue;
  const rig=prizeWinner(id,outfit);
  const {finish,position}=rig.mesh.geometry.attributes;
  const points=[];
  for(let i=0;i<finish.count;i++){
   if(finish.getZ(i)===-3&&finish.getY(i)===2)
    points.push(new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000));
  }
  const core=16*12,step=22;
  const bottom=Math.min(...points.slice(0,core).map(v=>v.y));
  let exposed=0,broad=0,totalAngle=0,bends=0;
  for(let start=core;start<points.length;start+=step){
   const centre=k=>points[start+k].clone().lerp(points[start+k+1],.5);
   const width=k=>points[start+k].distanceTo(points[start+k+1]);
   const length=bottom-centre(0).y;
   // Count locks with a visible body below the main volume, as well
   // as fine flyaways. A few nearly invisible wires aren't enough.
   if(length>3)exposed++;
   if(length>5&&width(2)>.55)broad++;
   assert.ok(width(0)<.16&&width(0)<width(2));
   for(let k=2;k<step-2;k+=2){
    const lower=centre(k-2),middle=centre(k),upper=centre(k+2);
    assert.ok(lower.y<middle.y&&middle.y<upper.y);
    const angle=upper.sub(middle).angleTo(middle.sub(lower));
    assert.ok(angle<Math.PI/10);
    totalAngle+=angle;bends++;
   }
  }
  assert.ok(exposed>=16&&broad>=8);
  assert.ok(totalAngle/bends<Math.PI/24);
  releaseStanding(rig);
 }
});

test('Short and long ponytail ends flex independently and stay coupled to the same bundle',()=>{
 const rig=standingRig(2),{mesh,joints:j}=rig;
 const {finish,position,skinIndex}=mesh.geometry.attributes;
 const tips=new Map([[j.tailShort,[]],[j.tailCentre,[]],[j.tailLong,[]]]);
 const bones=mesh.skeleton.bones;
 for(let i=0;i<finish.count;i++){
  if(finish.getZ(i)!==-3||finish.getY(i)!==2||position.getY(i)>-.008)continue;
  const joint=bones[skinIndex.getY(i)];
  tips.get(joint).push(i);
 }
 for(const ids of tips.values())assert.ok(ids.length>=6);
 const anchor=b=>new Vector3(.003,.045,-.146).applyQuaternion(b.quaternion).add(b.position);
 const point=new Vector3(),rest=new Vector3();
 let peakShort=0,peakLong=0,reverse=false;
 for(let frame=0;frame<=120;frame++){
  rig.yaw=MathUtils.smoothstep(frame,1,7)*.96;
  j.head.rotation.set(.08,rig.yaw,0,'YXZ');
  const motion=followTail(rig,1/30);
  gaze(j,1,0,0,motion);
  mesh.updateMatrixWorld(true);
  for(const [joint,ids] of tips){
   assert.ok(anchor(joint).distanceTo(anchor(j.tail))<1e-10);
   let max=0;
   for(const i of ids){
    rest.fromBufferAttribute(position,i).applyQuaternion(j.tail.quaternion).add(j.tail.position);
    mesh.getVertexPosition(i,point);
    max=Math.max(max,point.distanceTo(rest));
   }
   assert.ok(max<.021);
   if(joint===j.tailShort)peakShort=Math.max(max,peakShort);
   if(joint===j.tailLong)peakLong=Math.max(max,peakLong);
   if(frame===120)assert.ok(max<1e-6);
  }
  if(frame>7&&motion.longBend<-.005)reverse=true;
 }
 assert.ok(peakShort>.0008&&peakLong>peakShort+.002&&reverse);
 releaseStanding(rig);
});

test('A quick change of direction keeps the tip response independent of render intervals',()=>{
 function trace(rate){
  const rig={},sequence=[];
  for(const yaw of [0,.83,-.97,.45,-.66,0,0,0]){
   const initial=rig.yaw??0;
   for(let i=1;i<=rate;i++){
    rig.yaw=initial+(yaw-initial)*i/rate;
    const m=followTail(rig,1/(6*rate));
    if(i===rate)sequence.push(m.swing,m.shortBend,m.longBend);
   }
  }
  return sequence;
 }
 const slow=trace(5);
 for(const rate of [10,24]){
  const fast=trace(rate);
  slow.forEach((v,i)=>assert.ok(Math.abs(fast[i]-v)<1e-10));
 }
});

test('Trigger take-up keeps three- and four-value presets, stage stops and immediate release by public lane',()=>{
 const storage={'key-gas-orsk-1':'[18,46,74]','key-gas-orsk-2':'[20,40,60,200]'};
 const k=new StagedThrottle(storage);
 k.select('orsk',1);assert.equal(k.start,0);assert.equal(k.sample(1,0),1);
 k.select('orsk',2);assert.equal(k.start,0);assert.equal(k.sample(1,.05),.25);
 for(const start of [-5,1,100,95,71.5,'55',false,null]){
  storage['key-gas-orsk-3']=JSON.stringify([15,40,80,75,start]);
  k.select('orsk',3);assert.equal(k.start,0);
 }
 k.select('anaconda',3);k.setRise(75,55);
 assert.equal(k.timeTo(55),0);assert.equal(Math.round(k.timeTo(80)),42);
 k.press('KeyZ',0);assert.equal(k.sample(k.gas,0),.3);
 k.press('KeyX',1);assert.equal(k.sample(k.gas,0),.55);
 k.press('Space',2);assert.ok(Math.abs(k.sample(k.gas,.025)-.7)<1e-12);
 k.press('KeyV',3);k.release('Space',4);assert.equal(k.sample(k.gas,.025),.8);
 k.release('KeyV',5);assert.equal(k.sample(k.gas,0),.55);
 k.release('KeyX',6);assert.equal(k.sample(k.gas,0),.3);
 k.clear();k.press('Pointer',0);
 for(let i=0;i<17;i++)assert.ok(k.sample(k.gas,dt)<1);
 assert.equal(k.sample(k.gas,dt),1);
 k.release('Pointer',100);assert.equal(k.sample(k.gas,0),0);
 k.select('orsk',3);assert.equal(k.start,0);assert.equal(k.at(1000),0);
 k.select('anaconda',3);assert.equal(k.start,55);assert.equal(k.rise,75);
 k.setRise(0);assert.equal(k.start,0);assert.equal(k.sample(1,0),1);
});

test('Production-24 clears the second Anaconda bend with a 55% take-up and 75 ms travel',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 function exit(time,start=0,v=7.25){
  const k=new StagedThrottle({}),s=new Session(index,tunedProfile('prod24'),course);
  k.select('anaconda',3);k.setRise(time,start);
  s.s=39.33;s.v=s.wheelSpeed=v;
  s.slide=s.turn=v*v*s.track.pose(s.s).k/s.car.grip;
  for(let i=0;i<60&&!s.offs;i++)s.tick(k.sample(1,dt),.55,0);
  return s;
 }
 const quick=exit(75,55),soft=exit(100);
 assert.equal(exit(0).offs,1);assert.equal(quick.offs,0);assert.equal(soft.offs,0);
 assert.ok(quick.v>soft.v&&quick.s>soft.s);
 assert.equal(exit(75,55,7.5).offs,1);
});

test('SC54 trigger samples require all peers, bound their length and remain immutable while queued',()=>{
 const seats=[3,0,6],p=[4,[.6,.7,.8,.9],.55,0];
 for(const old of [-1,0,6])for(const stage of stockRoom(seats,old,'steps')){
  assert.equal(stage.triggerSteps,old<0);
  const q=new HeatQueue([new Session(3)],0);q.configure(stage);
  for(const gas of [[],[1,2],[0,0,0,1,1],[1,.5,-1,0],[0,,1,1],[1,null,0,0],[1,.5,NaN,0],[1,.5,1.01,0],[1,1,1,[1]]])
   assert.equal(q.enqueue(3,[4,gas,.55,0],.1),false);
  assert.equal(q.enqueue(3,[5,[0,0,0,0,0],.55,0],.1),false);
  assert.equal(q.enqueue(3,[2,[.5,1],NaN,0],.1),false);
  assert.equal(q.sent(3),0);
  const packet=structuredClone(p);
  assert.equal(q.enqueue(3,packet,.1),old<0);
  packet[1].fill(0);
  const seen=[];q.cars[0].tick=gas=>seen.push(gas);
  q.drain();assert.deepEqual(seen,old<0?p[1]:[]);
  assert.ok(q.enqueue(3,[2,.35,.55,0],.1));q.drain();
  assert.deepEqual(seen.slice(-2),[.35,.35]);
 }
});

test('SC54 follows every local trigger step at 30, 75 and 144 Hz without sending extra packets',()=>{
 const [rules]=stockRoom([1,4]);
 function input(rise,first){
  const k=new StagedThrottle({});k.select('ufa',2);k.setRise(rise,first);
  k.press('Space',0);k.press('KeyX',79);k.release('Space',121);
  k.press('Pointer',173);k.release('KeyX',232);k.release('Pointer',270);
  k.press('KeyV',453);k.release('KeyV',738);return k;
 }
 for(const [rise,first] of [[0,0],[25,0],[75,55],[100,0],[1000,90]]){
  const local=input(rise,first);
  const expected=Array.from({length:240},(_,i)=>Math.max(.09,local.sample(local.at((i+.5)*dt*1000),dt)));
  for(const hz of [30,75,144]){
   function run(precise){
    const sender=new HeatQueue([new Session(1)],0),peer=new HeatQueue([new Session(1)],0);
    for(const q of [sender,peer])q.configure({...rules,triggerSteps:precise});
    const k=input(rise,first),seen=[],packets=[];
    peer.cars[0].tick=gas=>seen.push(gas);
    for(let i=1;i<=hz;i++){
     const t=i/hz;
     sender.submit(1,t,(n,age,steps)=>k.packet((t-age)*1000,n,dt,.09,steps),.55,0,p=>{
      packets.push(p);
      assert.ok(peer.enqueue(1,JSON.parse(JSON.stringify(p)),t));
     });
     sender.drain();peer.drain();
    }
    assert.equal(peer.tick,240);
    if(precise)assert.deepEqual(seen,expected);
    else assert.ok(packets.every(p=>Number.isFinite(p[1])));
    return packets.length;
   }
   assert.equal(run(true),run(false));
  }
 }
});

test('SC54 polling and a 750 ms stall keep all 180 steps of a long trigger movement',()=>{
 const q=new HeatQueue([new Session(3)],0),keys=new StagedThrottle({}),sent=[],trace=[];
 q.configure(stockRoom([3,5])[0]);q.cars[0].tick=gas=>trace.push(gas);
 keys.select('orsk',4);keys.setRise(1000,40);
 const emit=p=>sent.push(p);
 q.exchange(3,0,0,.55,0,emit,0,false,keys);
 keys.press('Space',0);
 q.sampleKeys(3,.1,100,keys,.55,0,emit);
 q.exchange(3,.75,(n,age,steps)=>keys.packet(750-age*1000,n,dt,0,steps),.55,0,emit,0,false,keys);
 assert.equal(sent.length,45);assert.equal(trace.length,180);
 for(const [i,gas] of trace.entries())assert.ok(Math.abs(gas-(.4+.6*(i+1)/240))<1e-10);
});

import {lastExit,beforeExit,exitReason,exitCSV,wheelspin,wheelExcess} from './exit-trace.js';

test('Exit recording catches the actual lateral threshold before resetting velocity and preserves the timed lap',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 const s=new Session(index,tunedProfile('prod24'),course);
 const reference=new Session(index,s.car,course);
 const marks=[];
 for(let i=0;i<600&&!s.out;i++){
  const gas=s.s>10.2?1:s.s>8.8?0:i<30?.55:1;
  marks.push([s.s,gas*100]);
  practiceTick(s,gas,.55,0,false);reference.tick(gas,.55,0);
  assert.deepEqual([s.s,s.v,s.guideRise,s.overload,s.out],[reference.s,reference.v,reference.guideRise,reference.overload,reference.out]);
 }
 assert.ok(s.out&&s.started&&!s.laps.length);
 const r=lastExit(s.laps);
 assert.ok(r.lateral&&!r.clear&&r.load.at(-1)>100);
 assert.equal(exitReason(r),'Боковая перегрузка');
 assert.equal(s.v,0);assert.ok(Math.abs(r.speed.at(-1)-Math.hypot(s.loose.vx,s.loose.vz)*3.6)<1e-10);
 assert.equal(r.speed.length,121);assert.equal(beforeExit(r,0),500);
 assert.equal(beforeExit(r,120),0);
 for(const [i,[at,gas]] of marks.slice(-121).entries()){
  assert.equal(r.distance[i],at);assert.equal(r.gas[i],gas);
 }
 assert.equal(r.lap.at(-1),1);
 assert.equal(lastExit(reference.laps),undefined);
 const log=practiceJournal(s,'Вы');
 assert.equal(log.entries[0].exit,r);
 assert.equal(practiceJournal(s,'Вы',true).entries[0].exit,undefined);
 assert.equal(sprintJournal(s,'Вы').entries[0].exit,undefined);
 const csv=exitCSV(r,3).split('\r\n');
 assert.equal(csv.length,122);assert.match(csv[1],/^"3";"1";"500,000";/);
 assert.equal(csv.at(-1).split(';')[11],'"Боковая перегрузка"');
 assert.ok(csv.every(row=>row.split(';').length===16));
 assert.ok(!journalCSV(log).includes('Боковая перегрузка'));
 finishPracticeDeslot(s);
 const trace=traceDrive(s);
 assert.equal(s.laps.length,1);assert.equal(s.laps[0].offs,1);
 assert.equal(trace.time[intervals],s.laps[0].time);
 assert.equal(lastExit(s.laps),r);
});

test('Exit recording identifies the lift threshold on worn G-7 tyres and ignores the marshal delay',()=>{
 const s=new Session(7,tunedProfile('g7'),circuit('ufa'));
 s.s=28.03;s.v=s.wheelSpeed=2.2;s.started=true;s.tyres.advance(1800);
 s.slide=s.turn=s.v*s.v*s.track.pose(s.s).k/s.car.grip;
 const k=new StagedThrottle({});k.select('ufa',1);k.setRise(75,55);
 for(let i=0;i<30&&!s.out;i++)practiceTick(s,k.sample(1,dt),.55,0,false);
 const r=lastExit(s.laps);
 assert.ok(r.clear&&!r.lateral);assert.equal(r.lift.length,15);
 assert.ok(r.lift.at(-2)<r.depth);assert.equal(r.lift.at(-1),1000*bladeTravel(s.car));
 assert.equal(r.gas.at(-1).toFixed(1),'92.5');
 assert.equal(r.load.at(-1),0);
 assert.ok(r.clearance<.5);
 const csv=exitCSV(r,1);
 while(s.out)practiceTick(s,1,.55,0,false);
 assert.equal(exitCSV(lastExit(s.laps),1),csv);
 assert.ok(!JSON.stringify(s.laps).includes('lift'));
});

test('Exit recording survives lane and drawer swaps but not a fresh practice or another class',()=>{
 const course=circuit('orsk'),bank=freshLanes(),cabinet=new PracticeCase();
 const initial=laneIndex(1,course);
 let s=new Session(initial,tunedProfile('prod24'),course,bank[initial]);
 for(let i=0;i<500&&!s.out;i++)practiceTick(s,1,.55,0,false);
 const a=lastExit(s.laps);assert.ok(a);
 s=changePracticeLane(s,laneIndex(4,course),bank);
 const book=practiceJournal(s,'Вы');
 assert.equal(book.entries[book.selected].exit,undefined);
 assert.equal(book.entries.find(e=>e.lane===1).exit,a);
 const next=cabinet.exchange(s,cabinet.preview(s,tunedProfile('es24'),bank));
 assert.equal(lastExit(next.laps),undefined);
 s=cabinet.exchange(next,cabinet.preview(next,tunedProfile('prod24'),bank));
 s=changePracticeLane(s,initial,bank);
 assert.equal(lastExit(s.laps),a);
 s=refitPractice(s,tunedProfile('prod24','black',{spur:36}));
 assert.equal(lastExit(s.laps),a);
 assert.notEqual(a.setup,lapSetup(s.car).key);
 const fresh=new Session(initial,s.car,course);
 assert.equal(lastExit(fresh.laps),undefined);
 for(let i=0;i<500&&!fresh.out;i++)practiceTick(fresh,1,.55,0,false,false);
 assert.ok(fresh.out);assert.equal(lastExit(fresh.laps),undefined);
});

test('Exit recording does not bridge service, a marshal trip or the timing line with invented samples',()=>{
 const s=new Session(7,tunedProfile('es24'),circuit('ufa'));
 for(let i=0;i<140;i++)practiceTick(s,0,.55,0,false);
 assert.equal(lastExit(s.laps),undefined);
 afterService(s);
 function cross(){
  s.s=s.track.length-.001;s.started=true;s.v=s.wheelSpeed=1;
  practiceTick(s,.1,.55,0,false);
  assert.ok(s.s>=0&&s.s<.01);
  s.guideRise=bladeTravel(s.car)*.99;s.guideVelocity=1;
  s.overload=.012;s.slide=1.5;
  practiceTick(s,.8,.55,0,false);
  assert.ok(s.out);
  return lastExit(s.laps);
 }
 const first=cross();
 assert.ok(first.clear&&first.lateral);
 assert.equal(first.speed.length,2);
 assert.deepEqual(Array.from(first.lap),[1,2]);
 assert.ok(first.distance[0]>first.distance[1]);
 finishPracticeDeslot(s);
 const next=cross();
 assert.notEqual(first,next);
 assert.deepEqual(Array.from(next.lap),[2,3]);
 assert.deepEqual(Array.from(first.lap),[1,2]);
});

import {hasPassage,passageAt} from './practice-trace.js';
import {exitReferences,alignExit,lastPress} from './exit-trace.js';

test('Exit comparison finds clean laps from the same lane and build even after a later refit',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 let s=new Session(index,tunedProfile('prod24'),course);
 for(let i=0;i<600&&!s.out;i++){
  const gas=s.s>10.2?1:s.s>8.8?0:i<30?.55:1;
  practiceTick(s,gas,.55,0,false);
 }
 const r=lastExit(s.laps),entry=()=>practiceJournal(s,'Вы').entries[0];
 assert.ok(r.lateral);
 assert.deepEqual(exitReferences(entry()),[]);
 finishPracticeDeslot(s);
 traceDrive(s,3);
 const book=entry(),laps=exitReferences(book);
 assert.ok(!hasPassage(book.rows[0].trace));
 assert.deepEqual(laps.map(a=>a.index).sort(),[2,3]);
 assert.ok(laps[0].time<=laps[1].time);
 assert.deepEqual(book.rows.map(a=>a.index),[1,2,3]);
 const ref=alignExit(r,laps[0]),t=laps[0].trace;
 for(const [i,d] of r.distance.entries()){
  const p=passageAt(t,d);
  assert.equal(ref.speed[i],p.speed);
  assert.equal(ref.gas[i],p.gas);
  assert.equal(ref.wheel[i],p.wheel);
 }
 const csv=exitCSV(r,3,ref).split('\r\n'),alone=exitCSV(r,3).split('\r\n');
 assert.equal(csv.length,alone.length);
 for(const [i,row] of csv.entries()){
  const values=row.split(';');
  assert.equal(values.length,23);
  assert.deepEqual([...values.slice(0,12),...values.slice(17,19),...values.slice(21)],alone[i].split(';'));
 }
 assert.equal(csv.at(-1).split(';')[12],'"'+laps[0].index+'"');
 s=refitPractice(s,tunedProfile('prod24','black',{spur:36}));
 traceDrive(s,1,true);traceDrive(s);
 assert.ok(hasPassage(entry().rows.at(-1).trace));
 assert.deepEqual(exitReferences(entry()).map(a=>a.index),laps.map(a=>a.index));
});

test('Exit comparison follows the groove through the gate and skips the starting grid',()=>{
 const s=new Session(7,tunedProfile('es24'),circuit('ufa'));
 const t=traceDrive(s),L=t.length;
 const row=practiceJournal(s,'Вы').entries[0].rows[0];
 assert.ok(hasPassage(t));
 const r={distance:[-.15,0,L-.01,.01,.01],lap:[0,1,1,2,2]};
 const ref=alignExit(r,row);
 assert.equal(ref.speed[0],null);
 assert.equal(ref.gas[0],null);assert.equal(ref.wheel[0],null);
 assert.equal(ref.wheel[1],passageAt(t,0).wheel);
 assert.equal(ref.wheel[4],ref.wheel[3]);
 assert.equal(ref.speed[1],t.speed[0]);
 assert.equal(ref.gas[2],passageAt(t,L-.01).gas);
 assert.equal(ref.speed[2],passageAt(t,L-.01).speed);
 assert.equal(ref.speed[3],passageAt(t,.01).speed);
 assert.equal(ref.speed[4],ref.speed[3]);
});

test('Exit comparison excludes other lanes, old setups, service or incident laps and breaks ties by number',()=>{
 const course=circuit('orsk'),i=laneIndex(2,course);
 const trace=traceDrive(new Session(i,tunedProfile('prod24'),course));
 const other=traceDrive(new Session(i,tunedProfile('prod24','black',{spur:36}),course));
 assert.ok(hasPassage(trace)&&hasPassage(other));
 assert.ok(!Object.hasOwn(trace,'clean'));
 const base={trace,lane:2,time:5800};
 const entry={lane:2,exit:{setup:trace.setup,lap:[3]},rows:[
  {...base,index:1,mixed:true},{...base,index:2,lane:3},{...base,index:3},
  {...base,index:4,trace:other},{...base,index:5,trace:{...trace}},
  {...base,index:6,trace:null},{...base,index:8},{...base,index:7},{...base,index:9,time:5700}
 ]};
 assert.deepEqual(exitReferences(entry).map(a=>a.index),[9,7,8]);
 assert.deepEqual(exitReferences({...entry,exit:{setup:trace.setup,lap:[0]}}),[]);
 assert.deepEqual(exitReferences({...entry,exit:null}),[]);
});

test('Exit comparison jumps only to a recorded press after zero, including analog input',()=>{
 for(const gas of [[1],[0],[100,100,55,80],[100,0,0]])assert.equal(lastPress({gas:Float64Array.from(gas)}),-1);
 assert.equal(lastPress({gas:Float64Array.from([0,.01,1,2,20,20,20,100])}),1);
 assert.equal(lastPress({gas:Float64Array.from([1,0,100,0,0,0,55,0])}),6);
});

test('Exit comparison preserves a one-step throttle release between journal marks and uses the new command on the edge',()=>{
 const s=new Session(3,tunedProfile('prod24'),circuit('anaconda'));
 const go=autoDriver(s,1.35,()=>.5);
 const spacing=s.track.length/intervals;
 let edge,resume,steps=0;
 while(!s.laps.length&&steps<6000){
  let gas=go(steps++);
  if(!edge&&s.s>1&&s.v>3&&s.s%spacing<spacing*.3){
   edge={d:s.s,v:s.v};gas=0;
  }else if(edge&&!resume){
   resume={d:s.s,v:s.v};gas=.6875;
  }
  practiceTick(s,gas,.55,0,false);
 }
 assert.ok(edge&&resume&&s.offs===0);
 assert.equal(Math.floor(edge.d/spacing),Math.floor(resume.d/spacing));
 const t=traceFor(s.laps[0]);
 assert.ok(hasPassage(t));
 assert.equal(passageAt(t,edge.d).gas,0);
 assert.equal(passageAt(t,resume.d-1e-8).gas,0);
 assert.equal(passageAt(t,resume.d).gas,68.75);
 const mid=passageAt(t,(edge.d+resume.d)/2);
 assert.ok(Math.abs(mid.speed-3.6*Math.hypot(edge.v,resume.v)/Math.SQRT2)<.00001);
 assert.equal(passageAt(t,-.01),null);assert.equal(passageAt(t,t.length+.01),null);
 assert.ok(!JSON.stringify(t).includes('metres'));
});

import {trialOverlay} from './exit-overlay.js';
import {filmFor,releaseFrame,endFrame,filmPose,trialPose} from './exit-film.js';
import {driveAngle,filmAngles,filmLens,pairLens} from './exit-lens.js';
import {driveReadings} from './drive-meter.js';
import {unseated} from './motion.js';

test('Exit film matches the physical slide, wheel travel and every recorded step without advancing the car',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 const s=new Session(index,tunedProfile('prod24'),course);
 for(let i=0;i<600&&!s.out;i++){
  const gas=s.s>10.2?1:s.s>8.8?0:i<30?.55:1;
  practiceTick(s,gas,.55,0,false,true,'mint');
 }
 assert.ok(s.out);
 const r=lastExit(s.laps),release=releaseFrame(r),f=filmFor(r);
 assert.equal(f.index,index);assert.equal(f.paint,'mint');
 assert.equal(release,120);assert.equal(endFrame(r),release);
 let last;
 for(let i=0;i<360&&s.loose&&!s.loose.rest;i++){
  const b=s.loose;
  const frame=filmPose(r,s.track,release+i);
  assert.equal(endFrame(r),release+i);
  assert.ok(frame.loose);
  assert.equal(frame.drive,s.driveTravel);assert.equal(frame.roll,s.rollTravel);
  assert.equal(frame.speed,3.6*Math.hypot(b.vx,b.vz));
  assert.equal(frame.wheel,s.wheelSpeed);
  assert.equal(frame.gas,i?null:100);
  const body=unseated(b,s.car);
  for(const key of ['x','y','z','yaw','roll','pitch'])assert.equal(frame.body[key],body[key]);
  assert.deepEqual(frame.damage,s.damage);
  if(last){
   const mid=filmPose(r,s.track,release+i-.5);
   assert.ok(Math.abs(mid.body.x-.5*(last.body.x+frame.body.x))<1e-10);
  }
  last=frame;
  practiceTick(s,0,.55,0,false);
 }
 assert.ok(last&&last.speed===0);
 const count=endFrame(r);
 finishPracticeDeslot(s);
 assert.equal(endFrame(r),count);
 assert.deepEqual(filmPose(r,s.track,count+300),last);
 const before=[s.clock,s.s,s.driveTravel,JSON.stringify(s.damage),s.tyres.clearance];
 for(let i=count;i>=0;i-=.25){
  const v=filmPose(r,s.track,i);
  assert.ok(Number.isFinite(v.body.x+v.body.y+v.body.z+v.speed+v.drive+v.roll));
 }
 assert.deepEqual([s.clock,s.s,s.driveTravel,JSON.stringify(s.damage),s.tyres.clearance],before);
 assert.notEqual(f.damage,s.damage);
 assert.notEqual(f.mechanics,s.mechanics);
});

test('Exit film follows the groove through the timing line and survives a paused service and lane transfer',()=>{
 const c=circuit('ufa'),bank=freshLanes(),s=new Session(7,tunedProfile('es24'),c,bank[7]);
 s.s=s.track.length-.001;s.started=true;s.v=s.wheelSpeed=1;
 practiceTick(s,.1,.55,0,false);
 s.guideRise=bladeTravel(s.car)*.99;s.guideVelocity=1;
 practiceTick(s,.8,.55,0,false);
 const r=lastExit(s.laps);
 assert.ok(r.clear);
 const mid=filmPose(r,s.track,.5);
 assert.ok(!mid.loose&&Math.abs(mid.distance)<.005);
 assert.equal(mid.gas,10);
 const second=changePracticeLane(s,4,bank);
 assert.ok(endFrame(r)>releaseFrame(r));
 const last=filmPose(r,s.track,endFrame(r));
 assert.equal(last.speed,0);
 const wear={...filmFor(r).wear};
 second.replaceTyres();second.damage.axle=1;
 assert.deepEqual(filmFor(r).wear,wear);
 assert.deepEqual(filmPose(r,s.track,endFrame(r)),last);
 assert.equal(lastExit(second.laps),undefined);
});

test('Exit film centres each angle on the recorded lane at the same instant even after rewind',()=>{
 const camera=new PerspectiveCamera(35,16/9,.01,50);
 for(const id of ['ufa','orsk','kuznetsk','umelets','anaconda']){
  const course=circuit(id),s=new Session(1,tunedProfile('es32'),course);
  for(let i=0;i<1600&&!s.out;i++)practiceTick(s,1,.55,0,false);
  const r=lastExit(s.laps);assert.ok(r);
  finishPracticeDeslot(s);
  for(const frame of [releaseFrame(r),endFrame(r),.5,releaseFrame(r)-.5]){
   const view=filmPose(r,s.track,frame),p=view.body;
   for(const a of [0,2,1,3,0]){
    filmLens(camera,course,s.track,s.index,s.car.scale,view,a);
    const q=new Vector3(p.x,p.y+.012*s.car.scale,p.z).project(camera);
    assert.ok(Math.abs(q.x)<1e-8&&Math.abs(q.y)<1e-8&&Math.abs(q.z)<1);
   }
  }
 }
});

import {filmRPM,filmVoice,railFrames,filmPlayer,filmLead} from './exit-audio.js';

test('Replay audio keeps the actual pickup command and spinning wheel speed on worn tyres',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 for(const id of ['es32','prod24','es24','g7']){
  const profile=id==='es32'?tunedProfile(id,null,{frame:'dubick',drive:'bldc'}):tunedProfile(id);
  const s=new Session(index,profile,course);
  s.tyres.advance(1800);
  s.s=9;s.damage.brush=.05;
  const samples=[];
  for(let j=0;j<800&&!s.out;j++){
   const ratio=s.tyres.ratio;
   practiceTick(s,1,.55,0,false);
   samples.push({throttle:s.throttle,wheel:s.wheelSpeed,ratio});
  }
  assert.ok(s.out);
  finishPracticeDeslot(s);
  const r=lastExit(s.laps),exit=releaseFrame(r);
  const voice=filmVoice(r,course,s.track);
  const frames=samples.slice(-r.distance.length);
  assert.ok(frames[0].throttle<1&&frames[0].throttle>0);
  if(id==='g7'||id==='es24')assert.ok(frames.some((f,i)=>f.wheel-r.speed[i]/3.6>.5));
  s.replaceTyres();s.damage.brush=0;
  let previous;
  for(let i=0;i<=endFrame(r);i++){
   const v=voice(i),a=carSound(v,v);
   if(previous)assert.equal(v,previous);
   previous=v;
   assert.equal(a.brushless,id==='es32');
   assert.equal(a.detached,i>=exit);
   assert.equal(filmRPM(r,i),Math.round(60*a.shaftHz));
   if(i<exit){
    assert.equal(v.throttle,frames[i].throttle);
    assert.equal(v.tyres.ratio,frames[i].ratio);
    assert.equal(v.wheelSpeed,frames[i].wheel);
   }else assert.equal(v.throttle,0);
  }
  assert.equal(filmRPM(r,endFrame(r)),0);
  assert.ok(filmRPM(r,exit)>0);
 }
});

test('Replay audio locates each board strike once and follows an unfinished recording',()=>{
 const c=circuit('anaconda');
 const s=new Session(laneIndex(3,c),tunedProfile('prod24'),c);
 for(let i=0;i<600&&!s.out;i++)practiceTick(s,1,.55,0,false);
 const r=lastExit(s.laps),exit=releaseFrame(r);
 assert.deepEqual(railFrames(r),[]);
 const sample=filmVoice(r,c,s.track);
 assert.equal(sample(exit-1).out,0);
 assert.equal(sample(exit).loose.hits,0);
 let count=0;
 for(let j=0;j<240&&s.out&&!s.loose.rest;j++){
  practiceTick(s,0,.55,0,false);
  const frames=railFrames(r);
  if(s.loose.hits>count){
   count=s.loose.hits;
   assert.equal(frames.at(-1),endFrame(r));
  }
  assert.equal(frames.length,count);
 }
 assert.ok(count>0);
 const marks=railFrames(r);
 for(const k of marks){
  const n=sample(k).loose.hits;
  assert.equal(sample(k-1).loose.hits,n-1);
  assert.equal(sample(k).loose.hits,n);
 }
 finishPracticeDeslot(s);
 assert.deepEqual(railFrames(r),marks);
});

test('Replay audio rate changes, pausing and seeking leave no old source running',()=>{
 const nodes=[];
 const context={state:'running',currentTime:0,destination:{},
  createBufferSource(){
   const source={playbackRate:{},connect(target){return target},disconnect(){},
    start(t,offset){this.offset=offset},stop(){this.stopped=true}};
   nodes.push(source);return source;
  },
  createGain(){return {connect(){},disconnect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelAndHoldAtTime(){}}}}
 };
 const player=filmPlayer(context,{});
 player.sync(.24,.1);
 assert.equal(nodes[0].offset,filmLead+.24);
 context.currentTime=.5;
 player.sync(.29,.1);
 assert.equal(nodes.length,1);
 player.sync(.29,.5);
 assert.equal(nodes[0].stopped,true);
 assert.equal(nodes[1].playbackRate.value,.5);
 nodes[0].onended();
 player.sync(.12,.5);
 assert.equal(nodes[1].stopped,true);
 assert.equal(nodes[2].offset,filmLead+.12);
 player.pause();player.pause();
 assert.equal(nodes[2].stopped,true);
 context.state='suspended';
 player.sync(.4,1);
 assert.equal(nodes.length,3);
});

test('The throttle limit follows the class without rewriting lane presets or carrying a held key',()=>{
 const db={},k=new StagedThrottle(db);
 k.select('ufa',2);k.selectClass('prod24');
 assert.equal(k.maximum,100);
 k.set(2,98);k.setRise(75,55);
 const saved=db['key-gas-ufa-2'];
 k.press('Space',0);k.setMaximum(93);
 assert.equal(k.gas,0);assert.equal(k.at(10),0);
 assert.equal(db['key-gas-ufa-2'],saved);
 assert.equal(Math.round(k.timeTo(100)),63);
 assert.equal(k.timeTo(55),0);
 k.press('KeyV',0);assert.equal(k.at(0),.93);
 k.select('orsk',7);assert.equal(k.maximum,93);
 k.selectClass('es24');assert.equal(k.maximum,100);assert.equal(k.gas,0);
 k.setMaximum(60);k.setRise(100,70);
 assert.equal(k.timeTo(100),0);
 k.press('KeyX',1);k.press('Pointer',2);k.release('Pointer',3);
 assert.deepEqual([1,2,3].map(t=>k.sample(k.at(t),dt)),[.55,.6,.55]);
 const restart=new StagedThrottle(db);
 restart.select('ufa',2);restart.selectClass('prod24');
 assert.equal(restart.maximum,93);assert.equal(restart.values[2],98);
 for(const bad of [49,101,93.2,NaN])restart.setMaximum(bad);
 assert.equal(restart.maximum,93);
 db['control-maximum-prod24']='.7';restart.selectClass('prod24');
 assert.equal(restart.maximum,100);
});
test('Analogue limits trim only the top of each curve and leave Pico bypass and trim alone',()=>{
 const points=[18,61,97];
 for(const mode of ['linear','root','square','custom'])for(const max of [50,93,100]){
  const pico={turbo:true,trim:1,cartridge:25,speed:1};
  for(let n=0;n<=100;n++){
   const x=n/100,args=[x,mode,.8,points];
   assert.equal(triggerGas(...args,null,max),Math.min(max/100,triggerGas(...args)));
   assert.equal(triggerGas(...args,pico,max),picoGas(x,pico));
  }
 }
});
test('Staged and analogue throttle limits reach the network at the same levels as solo control',()=>{
 for(const steps of [true,false]){
  const make=()=>{
   const k=new StagedThrottle({});
   k.select('ufa',1);k.selectClass('prod24');k.setMaximum(93);k.setRise(75,55);
   k.press('Space',0);k.release('Space',88);
   return k;
  };
  const solo=make(),online=make();
  let tick=0;
  while(tick<36){
   const t=(tick+.5)*dt*1000;
   const stick=triggerGas(tick<4?1:.4,'linear',1,[],null,93);
   const [ticks,cmd]=online.packet(t,4,dt,stick,steps);
   for(let j=0;j<ticks;j++){
    const expected=Math.max(stick,solo.sample(solo.at(t+j*dt*1000),dt));
    const actual=Array.isArray(cmd)?cmd[j]:cmd;
    assert.ok(actual<=.93);
    if(steps||j===ticks-1)assert.ok(Math.abs(expected-actual)<1e-10);
   }
   tick+=ticks;
  }
 }
});
test('Five metre throttle trial isolates tyre wear and choke from the real session in every class',()=>{
 const c=circuit('ufa');
 for(const {id} of classes){
  const p=tunedProfile(id),s=new Session(3,p,c);
  s.tyres.advance(1800);
  const state=JSON.stringify([s.tyres,s.mechanics,s.damage,s.clock,s.s]);
  const speeds=[90,93,100].map(level=>throttleTrial(p,c,level));
  assert.ok(speeds[0]>0&&speeds[0]<speeds[1]&&speeds[1]<speeds[2],id);
  const worn=throttleTrial(p,c,93,0,s.tyres);
  assert.ok(worn>0&&throttleTrial(p,c,93,4,s.tyres)<worn,id);
  if(id==='prod24')assert.deepEqual([...speeds,worn].map(v=>v.toFixed(2)),['41.94','43.84','47.29','43.22']);
  assert.equal(JSON.stringify([s.tyres,s.mechanics,s.damage,s.clock,s.s]),state);
 }
});

import {exitTrials} from './exit-trial.js';

function recordedReapplication(){
 const c=circuit('anaconda'),s=new Session(laneIndex(3,c),tunedProfile('prod24'),c);
 for(let i=0;i<600&&!s.out;i++){
  const gas=s.s>10.2?1:s.s>8.8?0:i<30?.55:1;
  practiceTick(s,gas,.55,0,false);
 }
 assert.ok(s.out);
 return {s,r:lastExit(s.laps)};
}
test('Exit trial overlays are time aligned, stop at release and never change the run or its CSV',()=>{
 const {s,r}=recordedReapplication(),csv=exitCSV(r,3);
 const snapshot=()=>JSON.stringify([s.previous,s.v,s.s,s.loose,s.laps,s.mechanics,s.tyres,s.damage,
  s.clock,s.contact.lane,s.contact.weights,s.motorTemp,s.driveTravel,s.offs,s.out]);
 const before=snapshot(),trials=exitTrials(r);
 assert.deepEqual(trials.map(t=>t.ms),[100,200]);
 const [first,second]=trials;
 assert.equal(first.press,lastPress(r));assert.equal(first.off,null);
 assert.equal(first.gap[first.press],0);
 assert.equal(first.speed[first.press-1],null);
 assert.ok(Math.abs(first.gas[first.press]-100/24)<1e-10);
 assert.equal(first.gas[first.press+23],100);
 assert.equal(first.gap.at(-1).toFixed(1),'-22.6');
 assert.equal(first.speed.at(-1).toFixed(1),'34.7');
 assert.equal(second.speed.at(-1).toFixed(1),'28.0');
 const rows=exitCSV(r,3,first).split('\r\n');
 assert.equal(rows.length,r.gas.length+1);
 assert.ok(rows.every(row=>row.split(';').length===27));
 assert.match(rows[0],/Расчёт полного хода/);assert.doesNotMatch(rows[0],/Чистый круг/);
 assert.equal(rows.at(-1).split(';')[18],'"В пазу"');
 assert.ok(rows[first.press].endsWith(';"";""'));
 assert.equal(snapshot(),before);assert.equal(exitCSV(r,3),csv);
 assert.equal(exitTrials(r),trials);
});
test('Exit trial uses the original tyres, motor, surface and heat even after returning to the desk',()=>{
 const {s,r}=recordedReapplication();
 finishPracticeDeslot(s);
 s.contact.lane.film.fill(1);s.contact.lane.warmth.fill(1);
 s.mechanics.gear=.6;s.damage.axle=.17;
 s.motorTemp=74;s.tyres.advance(2800);afterService(s);
 const before=s.tyres.clearance;
 const options=exitTrials(r);
 assert.deepEqual(options,exitTrials(recordedReapplication().r));
 assert.equal(s.tyres.clearance,before);assert.equal(s.motorTemp,74);
 assert.equal(s.mechanics.gear,.6);assert.equal(s.contact.lane.film[0],1);
});
test('Exit trial rejects unrepeatable state, a missing release edge and a press interrupted by service',()=>{
 const {r}=recordedReapplication();
 r.speed[lastPress(r)]+=.5;
 assert.deepEqual(exitTrials(r),[]);
 const c=circuit('anaconda');
 for(const service of [false,true]){
  const s=new Session(laneIndex(3,c),tunedProfile('prod24'),c);
  if(service){practiceTick(s,0,.7,1,false);afterService(s)}
  for(let i=0;i<800&&!s.out;i++)practiceTick(s,1,.55,0,false);
  const event=lastExit(s.laps);assert.ok(event);
  assert.equal(lastPress(event),-1);assert.deepEqual(exitTrials(event),[]);
 }
});
function fastTrialEntry(ms){
 const s=new Session(3,tunedProfile('prod24'),circuit('ufa'));
 s.started=true;s.s=s.track.length*165/200;
 s.v=s.wheelSpeed=14;s.turn=s.slide=1;
 practiceTick(s,0,.55,0,false);
 for(let i=0;i<120&&!s.out;i++)practiceTick(s,ms?Math.min(1,(i+1)*dt*1000/ms):1,.55,0,false);
 return lastExit(s.laps);
}
test('Exit trial skips ramps that would repeat the recorded input and never extrapolates to the next bend',()=>{
 const r=fastTrialEntry(0),smooth=fastTrialEntry(100);
 assert.deepEqual(exitTrials(smooth).map(t=>t.ms),[200]);
 assert.deepEqual(exitTrials(fastTrialEntry(200)),[]);
 assert.deepEqual(exitTrials(fastTrialEntry(300)),[]);
 const trial=exitTrials(r)[0];
 assert.equal(trial.off,null);
 assert.equal(trial.gas.length,r.gas.length);
 assert.ok(smooth.gas.length>trial.gas.length);
 for(let i=trial.press;i<trial.speed.length;i++)assert.ok(Math.abs(trial.speed[i]-smooth.speed[i])<1e-8);
});
test('Exit trial never draws, times or exports an on-slot trace after an earlier calculated deslot',()=>{
 const r=fastTrialEntry(0),trial=exitTrials(r).find(t=>t.ms===200);
 assert.ok(trial.off>0&&trial.off<r.gas.length-1);
 assert.ok(trial.clear||trial.lateral);
 for(const key of ['speed','gas','lift','load','gap','wheel','power','request']){
  assert.ok(Number.isFinite(trial[key][trial.off]));
  assert.ok(trial[key].slice(trial.off+1).every(v=>v===null));
 }
 const rows=exitCSV(r,5,trial).split('\r\n');
 assert.match(rows[trial.off+1],/Вылет · /);
 for(const line of rows.slice(trial.off+2)){
  const cols=line.split(';');
  assert.ok([...cols.slice(12,19),...cols.slice(21,23),...cols.slice(25)].every(v=>v==='""'));
  assert.ok(cols.slice(19,21).every(v=>v!=='""'));
 }
});

import {cornerStarts} from './exit-trial.js';
import {CornerRun,cornerSettings} from './corner-run.js';
function cornerControls(){
 const k=new StagedThrottle({});
 k.select('anaconda',3);k.selectClass('prod24');return k;
}
test('Corner practice restores both the approach and the last press after a change of lane and service',()=>{
 const {s,r}=recordedReapplication();
 finishPracticeDeslot(s);
 const surfaces=Array.from({length:8},()=>new RubberLane());
 const next=changePracticeLane(s,4,surfaces);
 next.replaceTyres();next.motorTemp=70;next.contact.lane.film.fill(1);
 const snapshot=()=>JSON.stringify([s.laps,next.laps,next.clock,next.tyres,next.mechanics,next.damage,next.contact.lane,next.motorTemp]);
 const before=snapshot(),csv=exitCSV(r,3);
 const starts=cornerStarts(r);
 assert.deepEqual(starts.map(s=>s.id),['press','approach']);
 assert.equal(starts[0].at,lastPress(r));assert.ok(starts[1].at<starts[0].at);
 for(const start of starts){
  const run=new CornerRun(start,cornerControls()),spare=new CornerRun(start,cornerControls());
  assert.equal(run.car.index,s.index);
  assert.notEqual(run.car.contact.lane.film,spare.car.contact.lane.film);
  assert.equal(spare.car.s,r.distance[start.at]);
  run.go(0);
  for(let i=start.at;i<r.speed.length;i++){
   assert.ok(run.active);
   run.tick(r.gas[i]/100,r.brake[i]/100,r.choke[i]);
  }
  assert.equal(run.status,'off');assert.ok(run.view().loose);
  assert.ok(Math.abs(run.distance-start.distance)<1e-10);
  assert.equal(spare.seconds,0);assert.equal(spare.car.s,r.distance[start.at]);
  assert.deepEqual(spare.car.tyres,start.create().tyres);
 }
 assert.equal(snapshot(),before);assert.equal(exitCSV(r,3),csv);
});
test('Corner practice works with continuous power and identical timing at slow and real-time rates',()=>{
 const c=circuit('anaconda'),s=new Session(laneIndex(3,c),tunedProfile('prod24'),c);
 for(let i=0;i<600&&!s.out;i++)practiceTick(s,1,.55,0,false);
 const r=lastExit(s.laps),starts=cornerStarts(r);
 assert.equal(lastPress(r),-1);
 assert.deepEqual(starts.map(seed=>seed.id),['approach']);
 const k=cornerControls();
 let best;
 for(const rate of [.25,.5,1])for(const fps of [30,75,144]){
  const run=new CornerRun(starts[0],k,rate);
  run.press('KeyX',112);
  for(let i=1;i<2000&&run.active;i++)run.update(112+1000*i/fps,null,0,0,.55,0);
  assert.equal(run.status,'finished');
  assert.equal(run.seconds.toFixed(3),'0.448');
  assert.ok(Number.isFinite(run.wheel)&&Math.abs(run.wheel-run.car.wheelSpeed)<.5);
  best??=run.seconds;assert.equal(run.seconds,best);
  assert.ok(run.distance>=run.goal&&run.seconds<=run.ticks*dt);
  assert.ok(run.seconds>(run.ticks-1)*dt);assert.equal(run.gas,.55);
  assert.ok(!run.view().loose);assert.equal(k.gas,0);assert.equal(k.level,0);
 }
});
test('Corner practice uses the class stop, overlapping key edges and the lane response on a separate clock',()=>{
 const start=cornerStarts(recordedReapplication().r)[0],k=cornerControls();
 k.setMaximum(65);k.setRise(75,55);
 const run=new CornerRun(start,k,.25);
 run.press('KeyZ',0);run.press('Pointer',50);run.release('Pointer',150);run.release('KeyZ',200);
 run.update(50,null,0,0,.55,2);assert.equal(run.gas,.3);
 run.update(100,null,0,0,.55,2);assert.ok(run.gas>.55&&run.gas<.65);
 run.update(150,null,0,0,.55,2);assert.equal(run.gas,.65);
 run.update(200,null,0,0,.55,2);assert.equal(run.gas,.3);
 run.update(220,null,0,0,.55,2);assert.equal(run.gas,0);
 assert.equal(run.car.pilotStep,2);assert.equal(run.car.pilotBrake,.55);
 assert.equal(run.ticks,13);assert.equal(k.changes.length,0);
});
test('Corner practice waits for a new squeeze and cancels on disconnect, blur or an expired run',()=>{
 const seed=cornerStarts(recordedReapplication().r)[0],k=cornerControls(),source={};
 const run=new CornerRun(seed,k);
 run.update(1000,source,1,1,.55,0);assert.equal(run.status,'ready');
 run.update(1100,source,0,0,.55,0);assert.equal(run.status,'ready');
 run.update(1300,source,.55,.41,.55,0);assert.ok(run.active);
 run.update(1310,source,.55,.41,.55,0);assert.equal(run.gas,.41);
 run.update(1320,null,0,0,.55,0);assert.equal(run.status,'interrupted');
 const blocked=new CornerRun(seed,k);
 blocked.press('Space',0);blocked.interrupt();
 blocked.update(200,source,.8,.8,.55,0);assert.equal(blocked.status,'interrupted');
 assert.equal(blocked.ticks,0);assert.equal(blocked.keys.gas,0);
 const wait=new CornerRun({...seed,distance:1e3},k);
 wait.go(100);wait.update(6100,null,0,0,.8,0);
 assert.equal(wait.status,'timeout');assert.equal(wait.seconds,5);
});

test('Corner practice reads the journal lane controls even when the real driver has moved and keeps Pico braking',()=>{
 const db={'key-gas-orsk-3':'[22,33,66,100,0]','key-gas-orsk-7':'[24,55,80,0,0]',
  'control-maximum-prod24':'90','control-brake':'65','lane-brake-orsk-3':'41',getItem(k){return this[k]}};
 const original=JSON.stringify(db);
 const {keys,brake}=cornerSettings(db,'orsk',3,'prod24');
 assert.equal(keys.maximum,90);assert.equal(keys.rise,100);
 assert.deepEqual(keys.values,[22,33,66]);
 assert.equal(brake.fraction(),.41);assert.equal(brake.fraction({brake:.88}),.88);
 const other=cornerSettings(db,'orsk',7,'prod24');
 assert.equal(other.brake.fraction(),.65);assert.equal(other.keys.rise,0);
 assert.equal(JSON.stringify(db),original);
});

test('Corner practice keeps the approach point independent of the wait before a standing launch',()=>{
 const course=circuit('anaconda'),index=laneIndex(3,course);
 let reference;
 for(const idle of [0,1,3,7,10,31,43,59,61,72,187,492]){
  const s=new Session(index,tunedProfile('prod24'),course);
  for(let i=0;i<idle;i++)practiceTick(s,0,.55,0,false);
  for(let i=0;i<600&&!s.out;i++)practiceTick(s,1,.55,0,false);
  const [start]=cornerStarts(lastExit(s.laps));
  const result=[start.id,start.at,start.distance,start.create().s,start.create().v];
  reference??=result;assert.deepEqual(result,reference);
  assert.equal((start.distance+1).toFixed(2),'4.79');
 }
});

test('Exit film drive camera keeps both rear tyres in view on a slope and during a spin',()=>{
 const camera=new PerspectiveCamera();
 assert.equal(filmAngles[driveAngle],'Привод');
 for(const {id} of classes){
  const car=tunedProfile(id),[,width]=bodyBox(car);
  for(const aspect of [4/3,16/9,21/9]){
   camera.aspect=aspect;
   for(const exercise of [true,false])for(const pitch of [-.21,.17])for(const yaw of [-3,.75,2]){
    const body={x:2,y:.4,z:-1,yaw,pitch};
    filmLens(camera,null,null,0,car.scale,{body,exercise},driveAngle);
    const rotation=new Euler(0,-yaw,pitch,'YXZ');
    const direction=camera.getWorldDirection(new Vector3());
    for(const side of [1,-1]){
     const v=new Vector3(id==='f132'?-.044:-.051*car.scale,.008,width*side);
     v.applyEuler(rotation).add(new Vector3(body.x,body.y,body.z));
     assert.ok(v.clone().sub(camera.position).dot(direction)>camera.userData.railCut);
     v.project(camera);
     assert.ok(Math.abs(v.x)<.83&&Math.abs(v.y)<.31&&Math.abs(v.z)<1,id);
    }
   }
  }
 }
});

test('Exit film drive camera cuts only the barrier and restores the room even on renderer failure',()=>{
 const room=new Group(),camera=new PerspectiveCamera(35,16/9,.005,50),renderer={localClippingEnabled:false};
 const c=circuit('orsk'),t=lane(0,c),body=guided(t.pose(2),.2,tunedProfile('prod24'),0,t,2);
 hall(room,null,c,null,true);
 const original=new Map();
 room.traverse(m=>{if(m.isMesh)original.set(m.material,m.material.clippingPlanes)});
 filmLens(camera,c,t,0,1,{body,distance:2},driveAngle);
 assert.throws(()=>throughRail(room,camera,renderer,()=>{
  assert.equal(renderer.localClippingEnabled,true);
  for(const name of ['running-surface','slot-lining']){
   const m=room.getObjectByName(name).material;
   assert.equal(m.clippingPlanes,original.get(m));
  }
  const clipped=[...original.keys()].filter(m=>m.clippingPlanes!==original.get(m));
  assert.ok(clipped.length>=3);
  const plane=clipped[0].clippingPlanes[0];
  assert.ok(plane.distanceToPoint(camera.position)<-.1);
  assert.ok(plane.distanceToPoint(new Vector3(body.x,body.y,body.z))>.09);
  throw Error('lost frame');
 }),/lost frame/);
 assert.equal(renderer.localClippingEnabled,false);
 for(const [m,before] of original)assert.equal(m.clippingPlanes,before);
 filmLens(camera,c,t,0,1,{body,distance:2},1);
 throughRail(room,camera,renderer,()=>assert.equal(renderer.localClippingEnabled,false));
});

test('Exit film drive readings distinguish wheelspin from an unpowered slide and use worn tread speed',()=>{
 assert.deepEqual(driveReadings(18,6,false),[180,216,36]);
 assert.deepEqual(driveReadings(18,6,true),[180,216,null]);
 assert.deepEqual(driveReadings(0,0,false),[0,0,0]);
 const course=circuit('ufa'),s=new Session(laneIndex(1,course),tunedProfile('g7'),course);
 s.tyres.advance(1800);
 s.s=28.03;s.v=s.wheelSpeed=2.2;
 s.started=true;s.slide=s.turn=s.v*s.v*s.track.pose(s.s).k/s.car.grip;
 for(let j=0;j<800&&!s.out;j++)practiceTick(s,1,.55,0,false);
 const r=lastExit(s.laps),exit=releaseFrame(r);
 assert.ok(exit>0&&r.ratio[0]>1);
 let peak=0;
 for(let j=0;j<exit;j++){
  const v=filmPose(r,s.track,j+.5);
  assert.ok(Math.abs(v.wheel-(r.wheel[j]+r.wheel[j+1])*.5)<1e-8);
  const [a,b,spin]=driveReadings(v.speed,v.wheel,v.loose);
  assert.equal(b,Math.round(v.wheel*36));
  assert.equal(spin,b-a);
  peak=Math.max(peak,spin);
 }
 assert.equal(peak,62);
 const last=filmPose(r,s.track,exit);
 assert.equal(driveReadings(last.speed,last.wheel,last.loose)[2],null);
});

test('Exit wheelspin selects the peak episode without inventing a press or filling missing samples',()=>{
 const sample=(...wheel)=>wheelspin({speed:wheel.map(n=>n==null?null:0),wheel});
 assert.equal(sample(0,.01,0).peak,-1);
 assert.equal(sample(0,0).start,-1);
 assert.equal(sample(.5).start,0);
 assert.equal(sample(.5).peak,0);
 assert.equal(sample(.4,.8,.2,.1).start,0);
 const multiple=sample(.5,.2,0,.4,1,1,.9,.3);
 assert.equal(multiple.start,3);assert.equal(multiple.peak,4);
 const gap=sample(null,.2,null,.4,.8,null);
 assert.equal(gap.start,3);assert.equal(gap.peak,4);
 assert.equal(gap.values[2],null);assert.equal(gap.values[5],null);
 assert.equal(wheelExcess(40,8),0);
});

test('Exit wheelspin at the red SYuT start agrees with the replay and both ramp comparisons',()=>{
 const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('g7'),c);
 for(let i=0;i<5;i++)practiceTick(s,0,.55,0,false);
 for(let i=0;i<500&&!s.out;i++)practiceTick(s,1,.55,0,false);
 const r=lastExit(s.laps),{values,peak,start}=wheelspin(r);
 assert.equal(lastPress(r),start);assert.equal(start,5);
 assert.equal(Math.round(beforeExit(r,start)),204);
 assert.equal(Math.round(beforeExit(r,peak)),142);
 assert.ok(Math.abs(values[peak]-6.455)<.001);
 const view=filmPose(r,s.track,peak);
 assert.equal(view.loose,false);
 assert.deepEqual(driveReadings(view.speed,view.wheel,false),[138,203,65]);
 const [a,b]=exitTrials(r);
 assert.deepEqual(driveReadings(a.speed[peak],a.wheel[peak],false),[82,88,6]);
 assert.equal(wheelspin(b).values[peak],0);
 assert.equal(wheelspin(a).values[start-1],null);
 const row=exitCSV(r,1,a).split('\r\n')[peak+1].split(';');
 assert.deepEqual(row.slice(19,23),['"20,255"','"6,455"','"8,776"','"0,545"']);
 const cell=n=>'"'+(n*100).toFixed(3).replace('.',',')+'"';
 assert.deepEqual(row.slice(-4),[r.power[peak],r.request[peak],a.power[peak],a.request[peak]].map(cell));
});

test('Exit wheelspin interpolates a moving gate crossing by time on both sides of the lap',()=>{
 const c=circuit('orsk'),s=new Session(3,tunedProfile('prod24'),c);
 const go=autoDriver(s,1.35,()=>.5);
 let check;
 for(let i=0;i<12000&&s.laps.length<2;i++){
  const before=s.laps.length;
  if(before===0&&s.track.length-s.s<.15)s.spin=.63;
  const from=s.s,v=s.v,wheel=s.wheelSpeed;
  practiceTick(s,go(i),.55,0,false);
  if(!before&&s.laps.length){
   const f=(s.track.length-from)/(s.s+s.track.length-from);
   check=wheel+(s.wheelSpeed-wheel)*travelTime(v,s.v,f)/dt;
  }
 }
 assert.equal(s.offs,0);assert.equal(s.laps.length,2);
 const a=traceFor(s.laps[0]),b=traceFor(s.laps[1]);
 const end=passageAt(a,a.length),first=passageAt(b,0);
 assert.ok(Math.abs(end.wheel-check)<1e-5);
 assert.equal(end.wheel,first.wheel);
 assert.ok(wheelExcess(first.speed,first.wheel)>1);
 assert.ok(!JSON.stringify(a).includes('wheel'));
});

import {gripTimeline,tractionReadout} from './exit-grip.js';

test('Exit grip retains controller and motor separately, even with pickup wear and an ESC ramp',()=>{
 const c=circuit('ufa');
 function record(setup,choke=0){
  const s=new Session(laneIndex(1,c),tunedProfile('es24',null,setup),c);
  s.damage.brush=.19;
  for(let i=0;i<5;i++)practiceTick(s,0,.55,0,false);
  for(let i=0;i<750&&!s.out;i++)practiceTick(s,i===10?0:1,.55,choke,false);
  return lastExit(s.laps);
 }
 const dc=record({}),esc=record({drive:'bldc',esc:'soft'}),choked=record({},2);
 for(const r of [dc,esc,choked]){
  assert.equal(r.gas[5],100);
  assert.equal(tractionReadout(r,4.99).motor,'0%');
  assert.equal(tractionReadout(r,15).traction,'0%');
  assert.equal(tractionReadout(r,15.3).motor,'0%');
  assert.ok(tractionReadout(r,releaseFrame(r)));
  assert.equal(tractionReadout(r,releaseFrame(r)+.001),null);
 }
 assert.equal(tractionReadout(dc,5).motor,'94%');
 assert.equal(tractionReadout(esc,5).motor,'7%');
 assert.ok(dc.request[5]>1&&esc.request[5]<1);
 assert.equal(dc.power[5],choked.power[5]);
 assert.ok(dc.request[5]>choked.request[5]);
 assert.ok(wheelspin(dc).values[15]>.8);
 assert.equal(tractionReadout(dc,15).over,false);
 const row=exitCSV(esc,1).split('\r\n')[6].split(';');
 assert.equal(row[5],'"100,00"');
 assert.equal(row[14],'"'+(100*esc.power[5]).toFixed(3).replace('.',',')+'"');
});

test('Exit grip distinguishes repeated saturation from wheelspin, including partial and one-tick recordings',()=>{
 const report={request:[1.001,1.3,1,.98,1.6,0,1.2],power:[1,1,1,1,1,0,1]};
 const spin={values:[0,1,1,.5,1.2,.9,1],peak:4};
 const times=gripTimeline(report,spin,12);
 assert.deepEqual(times.starts,[0,4,6]);
 assert.ok(tractionReadout(report,0).over);
 assert.equal(tractionReadout(report,0).traction,'>100%');
 assert.equal(tractionReadout(report,2).over,false);
 assert.equal(tractionReadout(report,2).traction,'100%');
 assert.equal(times.bar.split('M').length,4);
 assert.match(times.bar,/H500$/);
 assert.match(times.line,/L500 /);
 assert.deepEqual(gripTimeline({request:[0]}, {values:[0],peak:-1},0),{line:'',bar:'',fill:'',starts:[]});
 const last=gripTimeline({request:[1.1]}, {values:[2],peak:0},0);
 assert.deepEqual(last.starts,[0]);
 assert.doesNotMatch(last.line+last.fill+last.bar,/NaN|Infinity/);
 assert.ok(last.bar&&last.line&&last.fill);
});

test('Paired replay keeps a continuous gap and an equal scale across the timing line',()=>{
 const c=circuit('ufa'),s=new Session(laneIndex(1,c),tunedProfile('es24'),c);
 s.s=s.track.length-.2;s.started=true;s.v=s.wheelSpeed=1.5;
 for(let i=0;i<5;i++)practiceTick(s,0,.55,0,false);
 for(let i=0;i<500&&!s.out;i++)practiceTick(s,1,.55,0,false);
 const r=lastExit(s.laps),[t]=exitTrials(r),csv=exitCSV(r,1,t);
 const laps=s.laps.length,clock=s.clock,actual=i=>filmPose(r,s.track,i),predicted=i=>trialPose(r,t,s.track,i);
 const i=r.distance.findIndex((d,i)=>d<2&&t.distance[i]>15);
 assert.ok(i>t.press);
 assert.equal(predicted(t.press-.1),null);
 assert.equal(predicted(t.press).gap,0);
 for(const key of ['x','z'])assert.ok(Math.abs(predicted(t.press).body[key]-actual(t.press).body[key])<.001);
 const cam=new OrthographicCamera();
 for(const tick of [i-1,i-.5,i,i+.5,i+1]){
  const a=actual(tick),b=predicted(tick);
  assert.ok(b.gap<0&&b.gap>-15);
  assert.ok(Math.abs((b.distance-a.distance-b.gap/100)/s.track.length-
   Math.round((b.distance-a.distance-b.gap/100)/s.track.length))<1e-8);
  pairLens(cam,s.track,4/3,s.car.scale,a,b);
  const position=({x,y,z})=>new Vector3(x,y,z).project(cam);
  const left=position(b.body),right=position(a.body);
  assert.ok(left.x<right.x&&left.x>-.95&&right.x<.95);
  assert.ok(left.y>0&&right.y>0);
 }
 assert.equal(s.clock,clock);assert.equal(s.laps.length,laps);
 assert.equal(exitCSV(r,1,t),csv);
});
test('Paired replay ends at the earlier calculated release and preserves the original body',()=>{
 const r=fastTrialEntry(0),t=exitTrials(r).find(t=>t.ms===200);
 const track=new Session(3,tunedProfile('prod24'),circuit('ufa')).track;
 const frame=i=>trialPose(r,t,track,i),a=filmPose(r,track,t.off);
 assert.ok(t.off>t.press&&t.off<releaseFrame(r));
 assert.equal(frame(t.off-.01).loose,false);
 assert.equal(frame(t.off).loose,true);
 assert.equal(frame(t.off).body,t.releasedBody);
 assert.equal(frame(t.off+.01),null);
 assert.equal(frame(releaseFrame(r)),null);
 assert.equal(a.loose,false);
 assert.deepEqual(filmPose(r,track,t.off),a);
});
test('Trial overlay restores the car, lens, render target and background after either rendering pass fails',()=>{
 const overlay=trialOverlay(),car=new Group(),parent=new Group(),camera=new OrthographicCamera();
 parent.add(car);
 camera.layers.enable(2);
 const mask=camera.layers.mask,original={},clear=new LightColor(0x56789a);
 for(const fail of [1,2,0]){
  let count=0,target=original,alpha=.3;
  const renderer={
   autoClear:true,getDrawingBufferSize:v=>v.set(1920,1080),
   getRenderTarget:()=>target,setRenderTarget:v=>{target=v},
   getClearColor:v=>v.copy(clear),getClearAlpha:()=>alpha,
   setClearColor:(c,a)=>{clear.set(c);alpha=a},
   render(){
    if(++count===1){
     assert.notEqual(car.parent,parent);assert.equal(camera.layers.mask,4);
     assert.equal(target.width,1600);assert.equal(alpha,0);
    }else{
     assert.equal(car.parent,parent);assert.equal(target,original);
     assert.equal(this.autoClear,false);
    }
    if(fail===count)throw Error('interrupted draw');
   }
  };
  if(fail)assert.throws(()=>overlay.draw(renderer,camera,car),/interrupted draw/);
  else overlay.draw(renderer,camera,car);
  assert.equal(count,fail||2);assert.equal(car.parent,parent);assert.equal(camera.layers.mask,mask);
  assert.equal(renderer.autoClear,true);assert.equal(alpha,.3);assert.equal(target,original);
  assert.equal(clear.getHex(),0x56789a);
 }
 overlay.dispose();
});

import {cornerSurvey} from './corner-survey.js';
test('Corner survey checks the whole sector even when both slower replays are still seated',()=>{
 const {s,r}=recordedReapplication(),[start,approach]=cornerStarts(r);
 const before=JSON.stringify([s.previous,s.laps,s.tyres,s.mechanics,s.contact.lane,r]);
 const keys=cornerControls();
 assert.deepEqual(exitTrials(r).map(t=>t.off),[null,null]);
 const {rows,best}=cornerSurvey(start,keys,.55,0);
 assert.deepEqual(rows.map(row=>row.percent),[30,55,80,100]);
 assert.deepEqual(rows.map(row=>row.names),[['Z'],['X'],['V'],['Пробел']]);
 const [immediate,soft,slower]=rows.at(-1).cells;
 assert.equal(immediate.status,'off');
 assert.ok(Math.abs(immediate.remaining-1)<1e-8);
 assert.equal(soft.status,'off');assert.equal(soft.remaining.toFixed(2),'0.23');
 assert.equal(soft.seconds,undefined);
 assert.equal(slower.status,'finished');assert.equal(slower.seconds.toFixed(3),'0.285');
 assert.equal(slower.speed.toFixed(2),'36.86');assert.equal(slower.remaining,undefined);
 assert.equal(best.percent,80);assert.equal(best.ms,0);assert.equal(best.seconds.toFixed(3),'0.252');
 assert.equal(cornerSurvey(approach,keys,.55,0).best.percent,55);
 assert.equal(JSON.stringify([s.previous,s.laps,s.tyres,s.mechanics,s.contact.lane,r]),before);
});
test('Corner survey groups capped steps, handles timeouts and leaves the saved controller alone',()=>{
 const k=cornerControls(),[start]=cornerStarts(recordedReapplication().r);
 k.setMaximum(65);k.setRise(75,55);k.set(0,55);
 const before=JSON.stringify(k);
 const {rows}=cornerSurvey(start,k,.8,4);
 assert.deepEqual(rows.map(row=>row.names),[['Z','X'],['V','Пробел']]);
 assert.deepEqual(rows.map(row=>row.percent),[55,65]);
 const long=cornerSurvey({...start,distance:999},k,.8,4);
 assert.equal(long.best,null);
 assert.ok(long.rows.every(row=>row.cells.every(c=>c.status!=='finished'&&c.remaining>0&&!c.seconds)));
 assert.ok(long.rows.some(row=>row.cells.some(c=>c.status==='timeout')));
 assert.equal(JSON.stringify(k),before);
 const run=new CornerRun(start,k);
 assert.equal(run.keys.rise,75);assert.equal(run.keys.start,55);assert.equal(run.keys.maximum,65);
});
test('Corner survey at full trigger, pointer and space matches all 12 forecasts at different rates',()=>{
 const [start]=cornerStarts(recordedReapplication().r),k=cornerControls();
 k.setRise(75,55);
 const {rows}=cornerSurvey(start,k,.55,0);
 for(const {cells} of rows)for(const trial of cells)for(const [code,rate,hz] of [
  ['Pointer',.25,30],['Space',.5,75],[null,1,144]
 ]){
  const run=new CornerRun(start,k,rate,trial);
  const binding=code?null:'pad';
  if(code)run.press(code,100);
  else{
   run.update(0,binding,1,1,.55,0);
   assert.equal(run.status,'ready');assert.ok(run.gate.waiting);
   run.update(40,binding,0,0,.55,0);
   run.update(100,binding,1,1,.55,0);
  }
  for(let i=1;i<1000&&run.active;i++)run.update(100+i*1000/hz,binding,+!code,+!code,.55,0);
  assert.equal(run.status,trial.status);
  if(run.status==='finished'){
   assert.equal(run.seconds,trial.seconds);assert.equal(run.speed*3.6,trial.speed);
  }else assert.equal(run.goal-run.distance,trial.remaining);
  assert.ok(run.gas<=trial.percent/100);
 }
});
test('Corner survey keeps partial trigger control and release immediate with a temporary ramp',()=>{
 const [start]=cornerStarts(recordedReapplication().r),k=cornerControls();
 const run=new CornerRun(start,k,1,{percent:55,ms:200});
 run.update(0,'pad',0,0,.55,2);run.update(10,'pad',1,1,.55,2);
 run.update(60,'pad',1,1,.55,2);assert.ok(Math.abs(run.gas-.25)<1e-9);
 run.update(65,'pad',.2,.12,.55,2);assert.equal(run.gas,.12);
 run.update(70,'pad',0,0,.55,2);assert.equal(run.gas,0);
 run.update(75,'pad',1,1,.55,2);assert.ok(run.gas>0&&run.gas<.05);
 run.update(80,null,0,0,.55,2);assert.equal(run.status,'interrupted');
 assert.equal(k.maximum,100);assert.equal(k.rise,0);
});

test('Corner survey notices a moved brake or choke without overwriting live controller input',()=>{
 const [start]=cornerStarts(recordedReapplication().r),k=cornerControls();
 const trial=cornerSurvey(start,k,.33,1).best;
 const run=new CornerRun(start,k,1,trial);
 run.update(10,null,0,0,.4,1);assert.equal(run.changed,true);
 run.update(20,null,0,0,.33,1);assert.equal(run.changed,false);
 run.press('Space',20);
 run.update(35,null,0,0,.33,4);
 assert.equal(run.changed,true);assert.equal(run.car.pilotStep,4);
 run.update(60,null,0,0,.33,1);
 assert.equal(run.car.pilotStep,1);assert.equal(run.changed,true);
 assert.equal(trial.step,1);assert.equal(trial.brake,.33);
});
import {archSection} from './arch-section.js';

test('Rear arch clearance follows actual worn lathe facets at either shoulder, including ES-32 stretch',()=>{
 let measured=0;
 for(const {id} of classes.filter(c=>closedArch(c.id)))for(const rim of rims[id]){
  const car=new Group(),setup={rim:rim.code,clearance:1.4};
  car.scale.setScalar(drives[id].scale);
  if(id==='es32')car.scale.set(.00081,.00089,.00077);
  car.guide=new Group();car.guide.position.x=59;
  fitWheels(car,id,'black',setup);fitWear(car);
  const p=car.getObjectByName('tyres').geometry.attributes.position;
  const tyres=new TyreSet(id,setup),sy=1000*car.scale.y,sz=1000*car.scale.z;
  const d={...intact(),body:1,foldL:.85*sy,foldR:.85*sy};
  for(const worn of [false,true]){
   if(worn)tyres.advance(1700,1700,.7);
   car.setWear(tyres);
   for(const side of [-1,1]){
    const loss=side<0?car.userData.leftLoss:car.userData.rightLoss;
    const r=tyres.freshRadius-loss,points=[];
    // Intersect a meridian of the rendered mesh. Use the actual
    // polygon edges rather than a second copy of the rounding formula.
    for(let i=0;i<p.count;i++){
     if(side*p.getZ(i)<0||Math.abs(p.getX(i))>.00001||p.getY(i)<0)continue;
     const depth=tyres.wheels.edge-side*p.getZ(i)*sz,h=p.getY(i)*sy;
     if(depth<1&&r-h<1)points.push([depth,r-h]);
    }
    const cut=[...new Map(points.map(pt=>[pt[0],pt])).values()].sort((a,b)=>a[0]-b[0]);
    assert.equal(cut.length,6,id+' '+rim.code);
    for(let i=1;i<cut.length;i++){
     const [a,u]=cut[i-1],[b,v]=cut[i];
     const target=(a+b)/2;
     d.shift=0;
     d.shift=side*(archFit(id,d,tyres,side).overlap-target);
     const fit=archFit(id,d,tyres,side);
     assert.ok(Math.abs(fit.overlap-target)<1e-8);
     // The 3D wheel only uploads positions at 1 µm increments.
     assert.ok(Math.abs(fit.relief-(u+v)/2)<.0006,id+' '+rim.code+' facet '+i);
     measured++;
    }
   }
  }
 }
 assert.equal(measured,580);
});

test('Arch example uses the fitted pair, changes both contact and free roll, and cannot wear the real car',()=>{
 const s=new Session(3,tunedProfile('es24'));
 const d=intact();impact({car:s.car,damage:d},8,-.65,1);
 const original=JSON.stringify([s.tyres,s.mechanics,s.damage,s.motorTemp]);
 const fresh=archFit('es24',d,s.tyres,-1);
 assert.ok(fresh.compression>0);
 const future=forecastPair(s.car,s.tyres,20);
 const worn=archFit('es24',d,future,-1);
 assert.equal(worn.compression,0);
 assert.ok(worn.gap>.1);
 const start=archSection('es24',s.tyres,-1,fresh),end=archSection('es24',future,-1,worn);
 assert.ok(start.touch&&!end.touch&&end.diameter<start.diameter);
 assert.equal(start.zoom,4);assert.equal(end.zoom,4);
 assert.equal(archSection('es24',s.tyres,-1,archFit('es24',intact(),s.tyres,-1)).zoom,1);
 assert.equal(start.label,'Сжатие');assert.equal(end.label,'Зазор сверху');
 assert.ok(Math.abs(start.y-58)<1e-8&&end.y<58);
 const now=shellCoast(s.car,s,d,s.tyres);
 assert.ok(now.before<now.after);
 const later=shellCoast(s.car,s,d,future,null,true);
 assert.equal(later.before,later.after);
 assert.equal(JSON.stringify([s.tyres,s.mechanics,s.damage,s.motorTemp]),original);
});

test('SC54 falls back to the original rear arch calculation for every seat with any pre-0.199 peer',()=>{
 const car=tunedProfile('prod24',null,{rim:'bsv105',clearance:1.35});
 const seats=[0,5,3];
 for(const old of [-1,5,3])for(const start of stockRoom(seats,old,'shoulder')){
  assert.equal(start.roundShoulder,old<0);
  assert.ok(start.archDrag&&start.dynamicLift);
  const cars=seats.map(i=>new Session(i,car)),queue=new HeatQueue(cars,0);
  queue.configure(start);
  for(const s of cars){
   impact(s,7,-.65,1);
   const fit=archFit(car.id,s.damage,s.tyres,-1,s.roundShoulder);
   assert.ok(Math.abs(fit.gap-(old<0?.05531875:-.01823412))<1e-7);
   assert.equal(shellDrag(s,5)>0,old>=0);
   assert.equal(conditionData(s).dims.some(r=>r[0]==='Трёт шину'),old>=0);
  }
 }
 const oldHost=new RaceStart(false,5,seats);
 oldHost.loaded(0);oldHost.receive(0,{t:'clock',seq:1},5);
 oldHost.receive(0,{t:'start',seq:1,delay:3010,arch:1},20);
 assert.ok(oldHost.archDrag&&!oldHost.roundShoulder);
});

import {SoundRun} from './sound-audition.js';
import {speechMix} from './referee.js';
test('The green light ducks only under an audible judge. The user can restore the full tone independently',()=>{
 for(const judgeGain of [0,10,36,72,100]){
  const scale=Math.min(1,judgeGain/72);
  for(const softStart of [false,true])for(const judgeDuck of [0,30,60]){
   const mix=speechMix({judgeGain,softStart,judgeDuck});
   assert.equal(mix.soft,softStart?scale:0);
   assert.equal(mix.depth,judgeDuck/100*scale);
  }
 }
});

test('Sound check uses the selected listener and disposable cars on every course including 4 to 8 slot layouts',()=>{
 const courses=venues.filter(v=>!v.plan).map(v=>circuit(v.id));
 for(let n=4;n<=8;n++)courses.push(buildCircuit(design(template(0,n))));
 for(const [j,course] of courses.entries()){
  const source=new Session(j%2?course.lanes-1:0,tunedProfile(j%2?'prod32':'es24'),course);
  source.tyres.advance(810);source.damage.axle=.24;
  for(let n=0;n<40;n++)source.tick(.3,.55);
  const snapshot=()=>JSON.stringify([source.s,source.clock,source.laps,source.damage,source.tyres,source.mechanics,source.car]);
  const before=snapshot();
  const run=new SoundRun(source,'field','finish');
  assert.equal(run.pilot.index,source.index);
  assert.equal(run.field.length,course.lanes-1);
  assert.equal(new Set([run.pilot,...run.field.map(x=>x.rival)].map(s=>s.index)).size,course.lanes);
  for(const s of run.cars){
   assert.equal(s.car,source.car);
   for(const k of ['tyres','mechanics','damage','track','contact'])assert.notEqual(s[k],source[k]);
  }
  const cues=[];
  for(let i=0;i<240&&run.advance(i/60);i++){
   assert.equal(run.heat.countdown,0);
   if(run.cue)cues.push([i,run.cue]);
  }
  assert.deepEqual(cues,[[39,'finish']]);
  assert.ok(run.cars.every(s=>Number.isFinite(s.v)&&s.rollTravel>0));
  assert.equal(snapshot(),before);
 }
});

test('The start audition uses a private three-second signal and bounded steps even after a stalled device',()=>{
 const game=new Session();
 for(const fps of [30,75,144]){
  const run=new SoundRun(game,'start','lane1'),heard=[];
  for(let i=0;i<=6*fps&&run.advance(17+i/fps);i++){
   if(run.cue)heard.push([i/fps,run.cue]);
   if(i%fps===0)assert.equal(run.heat.countdown,Math.max(3-i/fps,0));
   if(i<=fps*3)assert.equal(run.tick,0);
  }
  assert.deepEqual(heard,[[0,'ready'],[3,'start']]);
  assert.ok(run.tick>560&&run.tick<=600);
 }
 const run=new SoundRun(game,'start','lane1');
 run.advance(4);run.advance(80);
 assert.equal(run.elapsed,.25);
 assert.equal(run.heat.countdown,3);
 assert.equal(game.clock,0);
});

import {StartClock,GridFrame,redTicks} from './start-clock.js';
test('The starting grid waits without blocking the CPU. Cancel and context loss cannot start an old grid',()=>{
 let sent=0,done=0,lost=false,freed=[],flushes=0;
 const gl={SYNC_GPU_COMMANDS_COMPLETE:7,TIMEOUT_EXPIRED:9,
  fenceSync(kind,flags){assert.equal(kind,7);assert.equal(flags,0);return ++sent},
  deleteSync(fence){freed.push(fence)},flush(){flushes++},isContextLost(){return lost},
  clientWaitSync(fence,flags,timeout){
   assert.equal(timeout,0);assert.equal(flags,0);return done>=fence?8:9;
  }};
 const frame=new GridFrame(gl);
 frame.poll();assert.ok(!frame.ready);
 frame.submit();
 for(let i=0;i<30;i++)frame.poll();
 assert.equal(sent,1);assert.equal(flushes,1);assert.ok(!frame.ready&&frame.pending);
 frame.submit();done=1;frame.poll();
 assert.ok(!frame.ready);assert.deepEqual(freed,[1]);
 lost=true;done=2;frame.poll();assert.ok(!frame.ready);
 frame.reset();lost=false;frame.poll();
 assert.ok(!frame.ready&&!frame.pending);assert.deepEqual(freed,[1,2]);
 frame.submit();done=3;frame.poll();frame.poll();
 assert.ok(frame.ready&&!frame.pending);assert.deepEqual(freed,[1,2,3]);
 gl.fenceSync=()=>null;frame.submit();frame.poll();assert.ok(frame.ready);
});

test('Slow grid frames still get three seconds in sprint, group practice and qualifying, without one powered tick',()=>{
 const course=circuit('orsk'),group=practiceGroup(course,10,3);
 const series=createSeries({count:8,lane:1,qual:15,duration:8,level:1});
 const qual=new TimedHeat(series,course,classes[0],[freshLanes()],cleanRun);
 const bots=new BotHeat(new Session(),[new Session(4)],5,1,cleanRun);
 const clock=new StartClock();
 for(const h of [bots,qual,group,group]){
  if(h===group&&group.tick===0)assert.ok(h.rotate(h.next));
  const {notes,play}=signalProbe(),calls=new RaceCalls(),spoken=[];
  const keep=()=>h.cars.map(s=>[s.s,s.clock,s.v,s.driveTravel,s.throttle,s.tyres.seconds,s.laps.length]);
  const before=keep();
  function at(ms,expected){
   assert.equal(clock.advance(h,ms),expected===0);
   assert.equal(h.countdown,expected);
   play(h,true,.8,ms/1000);
   const cue=calls.next(h,h.player,true,'race');
   if(cue)spoken.push(cue);
  }
  at(15000,3);at(15000,3);at(15751,3);at(15999.8,3);
  assert.equal(clock.next,16000);
  at(16000,2);at(17000,1);
  assert.equal(redTicks(h),240);
  at(17999.99,1);at(18000,0);
  assert.equal(h.tick,0);assert.equal(clock.next,null);
  assert.equal(clock.advance(h,99999),false);
  assert.deepEqual(keep(),before);
  assert.deepEqual(notes.map(a=>a.slice(0,2)),[[15,660],[16,660],[17,660],[18,1320]]);
  assert.deepEqual(spoken,[h===qual?'quali':h===group?'practice':'ready','start']);
 }
 bots.step(1,.55,0);
 assert.ok(bots.player.v>0);
});

test('Paused, replaced or badly delayed starts preserve the remaining light and discard post-green overshoot',()=>{
 const h=practiceGroup(circuit('umelets'),10,2),clock=new StartClock();
 clock.advance(h,50);clock.advance(h,1063);
 const left=redTicks(h);
 clock.pause();assert.equal(clock.next,null);
 clock.advance(h,80000);assert.equal(redTicks(h),left);
 assert.ok(Math.abs(clock.next-80987)<1e-8);
 clock.advance(h,80986.9);assert.equal(h.countdown,2);
 clock.advance(h,80987);assert.equal(h.countdown,1);
 assert.ok(h.rotate(h.next));
 clock.advance(h,100000);assert.equal(redTicks(h),720);
 assert.equal(clock.advance(h,180000),true);
 assert.equal(clock.fraction,0);assert.equal(h.tick,0);
 for(const s of h.cars)assert.equal(s.clock,0);
});

test('The marshal clock wakes at the ready call and releases all cars at green without using race time',()=>{
 const g=practiceGroup(circuit('ufa'),10,2);
 const s=g.player,h={cars:g.cars,grids:[g.cars],contacts:[{touching:new Set()}],stops:[[]],active:0,
  tick:600,countdown:0,player:s,step(){holdGrid(this)}};
 const clock=new StartClock(),calls=new RaceCalls();
 const next=()=>calls.next(h,s,true,'race');
 for(s.s=0;s.s<s.track.length&&stopZone(s)!=='Датчики';s.s+=.035){}
 s.deslot();s.out=1.36;checkMarshal(h);
 assert.equal(h.stoppage.reason,'Датчики');
 const before=h.cars.map(r=>r.clock);
 clock.advance(h,500);assert.equal(clock.next,2450);assert.equal(next(),'sensors');
 clock.advance(h,2449);assert.equal(next(),undefined);
 clock.advance(h,2450);assert.equal(next(),'ready');assert.equal(clock.next,3500);
 assert.equal(clock.advance(h,3500),true);assert.equal(h.stoppage,null);
 assert.equal(next(),'start');assert.equal(next(),undefined);
 assert.deepEqual(h.cars.map(r=>r.clock),before);
 assert.equal(s.out,0);assert.equal(h.tick,600);
});

test('The pause edge between two light callbacks preserves elapsed time even with no rendered frames',()=>{
 const heat=practiceGroup(),clock=new StartClock();
 clock.advance(heat,20);
 clock.pause(720);clock.pause(2000);
 clock.advance(heat,9120);
 assert.equal(heat.countdown,3);assert.equal(clock.next,9420);
 clock.advance(heat,9420);assert.equal(heat.countdown,2);
 clock.pause(9770);clock.advance(heat,10770);
 assert.equal(clock.next,11420);assert.equal(heat.countdown,2);
 clock.advance(heat,11420);assert.equal(heat.countdown,1);
 assert.equal(clock.advance(heat,12420),true);
 assert.equal(heat.player.clock,0);
});

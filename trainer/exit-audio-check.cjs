// Run electron exit-audio-check.cjs [--out DIR]. Render only the game's
// own effects. No microphone, sound device or live game profile required.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
 const check=`
  import {circuit,laneIndex} from './track.js';
  import {Session,dt} from './simulation.js';
  import {tunedProfile} from './setup.js';
  import {practiceTick,finishPracticeDeslot} from './practice.js';
  import {lastExit} from './exit-trace.js';
  import {endFrame,releaseFrame} from './exit-film.js';
  import {filmBuffer,railFrames,filmLead} from './exit-audio.js';
  window.check=async(id,mix,volume)=>{
   const c=circuit('anaconda'),index=laneIndex(3,c);
   const p=id==='bldc'?tunedProfile('es32',null,{frame:'dubick',drive:id}):tunedProfile(id);
   const s=new Session(index,p,c);
   for(let i=0;i<800&&!s.out;i++)practiceTick(s,1,.55,0,false);
   finishPracticeDeslot(s);
   const r=lastExit(s.laps),buffer=await filmBuffer(r,c,s.track,mix,volume);
   const rate=buffer.sampleRate,duration=endFrame(r)*dt;
   const exit=releaseFrame(r)*dt,hits=railFrames(r).map(i=>i*dt);
   const levels=[];
   for(const speed of [1,.5,.25,.1]){
    const ctx=new OfflineAudioContext(2,Math.ceil(duration*rate/speed),rate);
    const src=ctx.createBufferSource();
    src.buffer=buffer;src.playbackRate.value=speed;
    src.connect(ctx.destination);src.start(0,filmLead);
    const result=await ctx.startRendering(),l=result.getChannelData(0),b=result.getChannelData(1);
    function peak(from,to){
     let max=0;
     for(let i=Math.max(0,Math.ceil(from*rate/speed));i<Math.min(l.length,to*rate/speed);i++)max=Math.max(max,Math.abs(l[i]),Math.abs(b[i]));
     return max;
    }
    const hit=hits[0];
    levels.push({speed,length:l.length,all:peak(0,duration),before:peak(exit-.025,exit-.002),release:peak(exit,exit+.008),
     after:peak(exit+.045,hit-.003),rail:peak(hit,hit+.008)});
    if(id==='prod24'&&volume&&!Object.keys(mix).length){
     const pcm=window['pcm'+speed]=new Int16Array(l.length*2);
     for(let i=0;i<l.length;i++){pcm[2*i]=l[i]*32767;pcm[2*i+1]=b[i]*32767}
    }
   }
   return {id,duration,exit,hits,brushless:p.setup.drive==='bldc',levels};
  };
 `;
 const source=buildSync({stdin:{contents:check,resolveDir:__dirname},bundle:true,write:false}).outputFiles[0].text;
 await win.loadURL('about:blank');
 const js=code=>win.webContents.executeJavaScript(code);
 await js(source+';0');
 const quiet={motorGain:0,gearGain:0,roadGain:0};
 for(const [name,id,mix,volume] of [
  ['standard','prod24',{},.65],['motor','prod24',{...quiet,motorGain:100,impacts:0},1],
  ['hits','prod24',quiet,1],['mute','prod24',{},0],
  ['allOff','prod24',{...quiet,impacts:0},1],['brushless','bldc',{},1]
 ]){
  const row=await js('check('+JSON.stringify(id)+','+JSON.stringify(mix)+','+volume+')');
  console.log(name,JSON.stringify(row));
  assert.equal(row.brushless,id==='bldc');
  for(const a of row.levels){
   assert.ok(Math.abs(a.length*a.speed/48000-row.duration)<.00003);
   if(name==='mute'||name==='allOff'){assert.equal(a.all,0);continue}
   assert.ok(a.all>0&&a.all<1);
   if(name==='hits'){
    assert.equal(row.hits.length,1);
    assert.ok(a.before<.0001&&a.release>.01&&a.rail>.01&&a.after<.005);
   }else assert.ok(a.before>.0001);
  }
  const at=process.argv.indexOf('--out');
  if(name==='standard'&&at>0)for(const {speed,length} of row.levels){
   const chunks=[];
   for(let i=0;i<2*length;i+=48000){
    const block=await js("Array.from(window['pcm"+speed+"'].subarray("+i+","+(i+48000)+"))");
    chunks.push(Buffer.from(Int16Array.from(block).buffer));
   }
   fs.writeFileSync(join(process.argv[at+1],'rate-'+speed+'.pcm'),Buffer.concat(chunks));
  }
 }
 console.log('Replay audio, rate, impact timing and mute OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

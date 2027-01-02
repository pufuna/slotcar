// Run electron grid-stall-check.cjs [--staged] [--pause].
// Stop delivering animation frames after the first real countdown tone.
// No clock mocking. The game must not simulate the race on a timer.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1152,height:720,useContentSize:true,frame:false,
  webPreferences:{partition:'isolated-grid',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+180000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await new Promise(r=>setTimeout(r,80));
  }
  throw Error('Timed out waiting for '+code);
 }
 const path=join(__dirname,process.argv.includes('--staged')?'dist/win/resources/app':'','index.html');
 await win.loadFile(path);
 await js("Object.assign(localStorage,{course:'orsk',model:'es24',graphicsQuality:'low',lane:'3'});0");
 await win.loadFile(path);
 await js(`window.el=id=>document.getElementById(id);
 window.visible=id=>el(id).getClientRects().length>0;
 window.click=id=>el(id).click();0`);
 win.focus();page.focus();
 await until("visible('practice')&&!el('modal').open&&document.hasFocus()&&document.querySelector('[data-tool=body]')?.style.top");
 await js("click('bots');click('sprintMode');0");
 await until("visible('botGo')");
 const pause=process.argv.includes('--pause');
 await js(`window.log={notes:[],calls:[],ready:null,paused:0,redraws:0};
 const raf=requestAnimationFrame.bind(window);
 window.requestAnimationFrame=fn=>raf(t=>{
  if(!log.notes.length)return fn(t);
  log.redraws++;
 });
 const wait=WebGL2RenderingContext.prototype.clientWaitSync;
 WebGL2RenderingContext.prototype.clientWaitSync=function(...args){
  const result=wait.apply(this,args);
  if(result===this.CONDITION_SATISFIED||result===this.ALREADY_SIGNALED)log.ready=performance.now();
  return result;
 };
 const start=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(...args){
  if([660,1320].includes(this.frequency.value)){
   log.notes.push([this.frequency.value,performance.now(),args[0]]);
   if(log.notes.length===2&&${pause})setTimeout(()=>{
    const at=performance.now();
    click('botBar');
    setTimeout(()=>{
     log.paused=performance.now()-at;
     click('botGo');
    },1300);
   },310);
  }
  return start.apply(this,args);
 };
 const begin=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  if(args[2]>.38)log.calls.push(args[2]);
  return begin.apply(this,args);
 };
 el('botCount').value=7;
 el('botCount').dispatchEvent(new Event('change'));
 click('botGo');
 dispatchEvent(new KeyboardEvent('keydown',{code:'Space',cancelable:true}));0`);
 await until("log.notes.length>=4");
 await new Promise(r=>setTimeout(r,600));
 const result=await js("({...log,speed:el('roadSpeed').textContent,volts:el('railVolts').textContent,time:el('lapClock').textContent})");
 const {notes,ready,paused,calls,redraws}=result,first=notes[0][1];
 const times=notes.map(([,t],i)=>Math.round(t-first-(i>1?paused:0)));
 console.log(JSON.stringify({times,...result}));
 assert.ok(ready!==null&&ready<=first&&redraws>0);
 assert.equal(!!paused,pause);
 assert.deepEqual(notes.map(a=>a[0]),[660,660,660,1320]);
 assert.equal(calls.length,2);
 for(let i=1;i<4;i++)assert.ok(Math.abs(times[i]-1000*i)<150);
 assert.equal(result.speed,'0');assert.equal(result.volts,'0,0');assert.equal(result.time,'0,000');
 console.log('Clock without frames OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

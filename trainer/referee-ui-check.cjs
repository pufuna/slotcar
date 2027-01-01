// Run electron referee-ui-check.cjs [--shots DIRECTORY] [--small]. Isolated profile, real decoded clips.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-judge-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   import {takes,clipTime} from './referee.js';
   window.clips=[];window.offsets=[];
   const beginClip=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    const key=Object.keys(takes).find(k=>takes[k].some(v=>clipTime(v[0])===args[1]));
    if(key){window.clips.push(key);window.offsets.push(args[1])}
    return beginClip.apply(this,args);
   };
  `;
  buildSync({stdin:{contents:extra+fs.readFileSync(join(__dirname,'scene.js'),'utf8'),resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'referee-ui-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   console.log('Wait',code);
   const timeout=Date.now()+300000;
   while(Date.now()<timeout&&!error){
    if(await js(code))return;
    await sleep(180);
   }
   throw Error(error||'Timeout '+code);
  }
  async function shot(name){
   if(at<0)return;
   // On software WebGL the compositor may still present the old desk
   // several frames after the panel has reached its final size.
   const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   await frames();await frames();
   fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',model:'"+(small?'prod32':'es32')+"',prod32Tyres:'colour',lane:'3',graphicsQuality:'low'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.tab=()=>document.querySelector('[data-page=sound]').click();0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  w.focus();page.focus();
  await js("click('homeSetup');tab();0");
  await until("shown('judgePlay')&&document.hasFocus()");
  const bounds=await js("['settings','sound','settingsPage','judgeAudition'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth])");
  console.log(bounds);for(const [,width] of bounds)assert.ok(width<=1);
  assert.equal(await js("el('judgeGain').value"),'72');
  assert.equal(await js("el('judgeDuck').value"),'30');
  assert.equal(await js("new Set([...el('judgeExample').options].map(o=>o.value)).size"),36);
  assert.equal(await js("el('judgeMode').value"),'race');
  await js("slide('judgeMode','marshal');slide('judgeGain',87);slide('judgeDuck',45);click('judgePlay');0");
  await until("clips.includes('under')");
  await until("el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("localStorage['prefs-judgeDuck']==='45'&&localStorage['prefs-judgeGain']==='87'&&localStorage['prefs-judgeMode']==='marshal'"));
  await shot('judge');
  for(let n=2;n<=4;n++){
   await js("click('judgePlay');0");
   await until("clips.length==="+n);
   await until("el('judgePlay').ariaPressed==='false'");
  }
  assert.ok(await js("new Set(offsets).size===3&&offsets[0]===offsets[3]"));
  console.log('Three takes and repeat OK');
  await js("clips.length=0;slide('judgeExample','lane8');click('judgePlay');0");
  await until("clips.includes('lane8')");
  await js("slide('judgeGain',0);0");
  await until("el('judgePlay').disabled");
  await js("click('judgePlay');click('defaults');0");
  await until("el('judgeGain').value==='72'&&el('judgeDuck').value==='30'&&!el('judgePlay').disabled&&el('judgeMode').value==='race'");
  assert.deepEqual(await js('clips'),['lane8']);
  await js("click('close');0");
  await until("shown('practice')&&!el('modal').open");
  if(small){
   await js("click('bots');0");await until("shown('botGo')");
   await js("slide('botCount',1);click('botGo');0");
   await until("clips.includes('ready')");
   await until("clips.includes('start')");
   await js("click('botBar');0");await until("shown('botGo')");
   await js("click('botGo');0");await until("!el('modal').open");
   assert.deepEqual(await js('clips.slice(0,3)'),['lane8','ready','start']);
   assert.equal(await js("clips.filter(k=>k==='start').length"),1);
  }
  console.log('Calls',await js('clips'));
  assert.equal(error,undefined);
  console.log('Judge preview, gain, defaults'+(small?' and start':'')+' OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

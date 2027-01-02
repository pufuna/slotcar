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
   window.clips=[];window.offsets=[];window.tones=[];
   window.chooseTake=n=>document.querySelector('[data-take="'+n+'"]').click();
   window.pinned=()=>+el('judgeTake').querySelector('[aria-pressed=true]').dataset.take;
   window.isTake=(key,n,i=-1)=>clips.at(i)===key&&offsets.at(i)===clipTime(takes[key][n-1][0]);
   window.checkMix=()=>[announcer.status?.focus,announcer.status?.tick];
   window.readSession=()=>JSON.stringify([game.clock,game.s,game.laps,game.damage,game.mechanics,game.tyres,game.contact.lane]);
   const beginTone=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(...args){
    if([660,1320].includes(this.frequency.value))window.tones.push(this.frequency.value);
    return beginTone.apply(this,args);
   };
   const beginClip=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    // Joint clicks also start 0.1 s into a buffer. Check the duration too.
    const key=Object.keys(takes).find(k=>takes[k].some(v=>clipTime(v[0])===args[1]&&args[2]===v[1]));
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
  assert.equal(await js("el('judgeTone').value"),'baritone');
  assert.ok(await js("el('judgeOptions').scrollWidth<=el('judgeOptions').clientWidth+1"));
  assert.equal(await js("new Set([...el('judgeExample').options].map(o=>o.value)).size"),37);
  assert.equal(await js("el('judgeExample').querySelector('[value=marshals]').text"),'Маршалы!');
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
  await js("slide('judgeTone','original');click('judgePlay');0");
  await until("clips.length===5&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("localStorage['prefs-judgeTone']==='original'&&offsets[4]===offsets[0]"));
  await shot('original');
  await js("slide('judgeTone','low');slide('judgeTone','original');slide('judgeTone','baritone');slide('judgeExample','marshals');click('judgePlay');0");
  await until("clips.includes('marshals')");
  await until("el('judgePlay').ariaPressed==='false'");
  await shot('marshals');
  await js("slide('judgeExample','under');0");
  console.log('Three takes and repeat OK');
  const before=await js("readSession()");
  await js(`window.listen=m=>document.querySelector('[data-listen='+m+']').click();
   clips.length=0;listen('start');0`);
  assert.equal(await js("el('softStart').checked&&shown('checkStart')&&!shown('judgeExample')"),true);
  assert.equal(await js("el('soundCheck').getBoundingClientRect().bottom<=el('settingsPage').getBoundingClientRect().bottom"),true);
  await shot('start');
  await js("click('judgePlay');0");
  await until("clips.includes('start')");
  await until("el('judgePlay').ariaPressed==='false'");
  assert.deepEqual(await js('clips'),['ready','start']);
  assert.deepEqual(await js('tones'),[660,660,660,1320]);
  await js("click('softStart');listen('field');clips.length=0;click('judgePlay');0");
  await until("clips.includes('under')");
  await until("el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("localStorage['prefs-softStart']==='false'&&shown('judgeExample')&&!shown('checkStart')"));
  assert.deepEqual(await js('clips'),['under']);
  assert.deepEqual(await js('tones'),[660,660,660,1320]);
  await shot('field');
  await js("click('judgePlay');0");
  await until("clips.length===2&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("offsets.at(-2)===offsets[0]&&offsets.at(-1)===offsets[1]"));
  await js("listen('voice');click('judgePlay');0");
  await until("clips.length===3&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("offsets.at(-1)===offsets[0]"));
  assert.equal(await js("localStorage['prefs-judgeTone']"),'baritone');
  console.log('Rapid switching and separate audition takes OK');
  assert.equal(await js("pinned()"),0);
  await js("clips.length=0;chooseTake(3);slide('judgeExample','start');slide('judgeTone','original');click('judgePlay');0");
  await until("clips.length===1&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("pinned()===3&&isTake('start',3)"));
  await js("slide('judgeTone','low');click('judgePlay');0");
  await until("clips.length===2&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("isTake('start',3)"));
  await shot('fixed');
  await js("slide('judgeTone','baritone');listen('start');click('judgePlay');0");
  await until("clips.length===4&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("isTake('ready',3,-2)&&isTake('start',3)"));
  await js("listen('field');chooseTake(2);slide('judgeExample','last');click('judgePlay');0");
  await until("clips.length===5&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("pinned()===2&&isTake('last',2)"));
  await shot('lap');
  await js("listen('voice');chooseTake(0);click('judgePlay');0");
  await until("clips.length===6&&el('judgePlay').ariaPressed==='false'");
  assert.ok(await js("pinned()===0&&isTake('last',1)"));
  await js("chooseTake(1);0");
  console.log('Pinned take in both voices and all modes OK');
  await js("clips.length=0;listen('start');slide('judgeGain',0);click('judgePlay');0");
  await until("tones.length>=5");
  await js("click('judgePlay');listen('voice');slide('judgeGain',87);0");
  assert.deepEqual(await js('clips'),[]);
  assert.equal(await js("readSession()"),before);
  console.log('Audition, isolated clocks, muted start, and cancel OK');
  await js("slide('judgeGain',0);el('motorCheck').scrollIntoView();click('listenOwn');0");
  await until("checkMix()[0]==='own'&&checkMix()[1]>12");
  assert.ok(await js("el('listenOwn').ariaPressed==='true'&&shown('motorLine')&&!shown('checkLine')"));
  const switched=await js("var tick=checkMix()[1];click('listenGrid');checkMix()[1]===tick&&checkMix()[0]==='grid'");
  assert.ok(switched);
  await js("slide('reverb',0);slide('widthStereo',25);0");
  await until("checkMix()[1]>tick+10&&el('listenGrid').ariaPressed==='true'");
  assert.ok(await js("el('motorCheck').scrollWidth<=el('motorCheck').clientWidth+1&&el('judgePlay').ariaPressed==='false'"));
  await shot('motors');
  await js("click('listenGrid');slide('reverb',100);slide('widthStereo',100);slide('judgeGain',87);0");
  await until("!shown('motorLine')&&el('listenGrid').ariaPressed==='false'");
  assert.equal(await js("readSession()"),before);
  assert.deepEqual(await js('clips'),[]);
  await js("el('judgeControls').scrollIntoView();click('listenOwn');0");
  console.log('Solo and full field switch on one clock without judge or live wear OK');
  assert.ok(await js("!el('judgePlay').disabled"));
  await js("clips.length=0;slide('judgeExample','lane8');click('judgePlay');0");
  await until("clips.includes('lane8')");
  await js("slide('judgeGain',0);0");
  await until("el('judgePlay').disabled");
  await js("click('judgePlay');slide('judgeTone','original');click('defaults');0");
  assert.ok(await js("el('judgeTone').value==='baritone'&&localStorage['prefs-judgeTone']==='baritone'"));
  await until("el('judgeGain').value==='72'&&el('judgeDuck').value==='30'&&!el('judgePlay').disabled&&el('judgeMode').value==='race'");
  assert.deepEqual(await js('clips'),['lane8']);
  assert.ok(await js("el('softStart').checked&&pinned()===0"));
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

// Run electron truer-check.cjs [--shots DIRECTORY] [--small] [--formula]. Seed wear only in a temporary build.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-truer-'));
 try{
  for(const name of ['index.html','ui.css'])fs.copyFileSync(join(__dirname,name),join(dir,name));
  fs.cpSync(join(__dirname,'fonts'),join(dir,'fonts'),{recursive:true});
  const formula=process.argv.includes('--formula');
  const small=formula||process.argv.includes('--small'),at=process.argv.indexOf('--shots');
  const extra=`
   window.used=()=>{
    game.tyres.advance(690,690,.78);
    Object.assign(game.mechanics,{dry:.83,support:.58,bearing:.41,gear:.21,axleTurns:108300,motorTurns:583220});
    game.motorTemp=52;desk.refresh(true);
   };
   window.readModel=()=>JSON.stringify([game.mechanics,game.damage,game.motorTemp,game.tyres,game.s,game.clock,game.v,game.laps.length]);
  `;
  buildSync({stdin:{contents:fs.readFileSync(join(__dirname,'scene.js'),'utf8')+extra,resolveDir:__dirname},
   bundle:true,minify:true,outfile:join(dir,'scene.min.js')});
  const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
   webPreferences:{partition:'truer-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   if(!code.includes('padKeys'))console.log('Wait',code);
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
   fs.writeFileSync(join(process.argv[at+1],(formula?'formula-':small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',model:'"+(formula?'f132':small?'prod32':'es32')+"',prod32Tyres:'colour',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.ready=()=>shown('truerPanel')&&el('rollTruer').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  await js('used()');
  const before=await model();
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  if(small){
   await js("click('wearButton');0");await until("shown('tyreLathe')");
   await js("click('tyreLathe');0");
  }else key('T');
  await until("ready()&&!el('modal').open");
  const diameter=await js("read('truerTarget')");
  console.log('Target',diameter);
  assert.ok(await js("read('truerLimit').includes('0,8')"));
  await shot('truer');
  const bounds=await js("['truerPanel','truerBar','rollHead'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth,el(id).scrollHeight-el(id).clientHeight])");
  console.log(bounds);
  for(const [,w,h] of bounds)assert.ok(w<=1&&h<=1);
  assert.equal(await js("el('truerGearRow').hidden"),formula);
  assert.ok(await js("el('truerFit').disabled&&el('truerMore').disabled"));
  if(small){
   await js("click('truerStock')");await until("el('modal').open&&shown('wheelLathe')");
   key('Escape');
   await until("!el('modal').open&&ready()&&el('deskStage').contains(el('pitCanvas'))");
   assert.deepEqual(await model(),before);
   key('Left');await until("!el('truerMore').disabled");
   key('Right');await until("el('truerMore').disabled");
   if(at>=0){
    // Use real pointer events on the 3D switch, then on the feed wheel.
    const point=(type,x,y)=>page.sendInputEvent({type,x,y,button:'left',clickCount:1});
    for(const type of ['mouseMove','mouseDown','mouseUp'])point(type,445,282);
    await until("!el('truerFeed').disabled");
    point('mouseDown',595,390);point('mouseMove',595,382);point('mouseUp',595,382);
    await until("+el('truerFeed').value>0");
    await js("click('truerReset')");
   }
   key('Space');await until("!el('truerFeed').disabled");
   await js("slide('truerFeed',982)");
   await until("read('truerCutR')!=='0,000'");
   assert.equal(await js("read('truerCutL')"),'0,000');
   await shot('first-contact');
   await js("window.dispatchEvent(new Event('blur'));0");
   assert.ok(await js("el('truerFeed').disabled&&!el('truerReset').disabled"));
   assert.deepEqual(await model(),before);
   await js("click('truerReset')");
   assert.equal(await js("read('truerCutR')"),'0,000');
   key('Escape');await until("shown('practice')");
   assert.deepEqual(await model(),before);
   key('V');await until("shown('rollBar')");
   await js("click('rollMeasure');0");await until("shown('measurePanel')");
   w.focus();page.focus();
   await js(`window.padKeys=[];
    window.pad={connected:true,index:0,id:'Bench',mapping:'standard',axes:[0,0,0,0],
     buttons:Array.from({length:17},()=>({value:0}))};
    navigator.getGamepads=()=>{
     const k=padKeys.shift();pad.buttons.forEach((b,i)=>b.value=+(k===i));return [pad];
    };0`);
   await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
   await js("padKeys.push(3,-1)");await until("ready()");
   await js("padKeys.push(2,-1)");
  }else await js("click('truerAuto')");
  await until("!el('truerFit').disabled");
  assert.deepEqual(await model(),before);
  assert.equal(await js("read('truerLeft')"),await js("read('truerRight')"));
  assert.ok(diameter.includes(await js("read('truerLeft')")));
  await shot('trued');
  if(small)await js("padKeys.push(9,-1)");
  else await js("click('truerFit')");
  await until("shown('measurePanel')&&!shown('truerPanel')");
  const after=await model(),t=after[3];
  assert.ok(Math.abs(t.initial-.6)<1e-8);
  assert.equal(t.seconds,before[3].seconds);assert.equal(t.surfaceAge,before[3].surfaceAge);
  assert.equal(t.leftLoss,0);assert.equal(t.rightLoss,0);
  after[3]=before[3];assert.deepEqual(after,before);
  assert.ok(diameter.includes(await js("read('measureValue')")));
  assert.ok(await js("read('measureDelta').includes('0,000')"));
  await shot('verified');
  assert.equal(error,undefined);
  console.log('Truing, fit and contact measurement OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

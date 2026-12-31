// Run electron measure-check.cjs [--shots DIRECTORY] [--small] [--formula]. Seed wear only in a temporary build.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-measure-'));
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
   webPreferences:{partition:'measure-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){
    console.error(e.message);error=e.message;
   }
  });
  async function until(code){
   if(!code.includes('padKeys'))console.log('Wait',code);
   const timeout=Date.now()+140000;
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
   await frames();await frames();await frames();
   fs.writeFileSync(join(process.argv[at+1],(formula?'formula-':small?'small-':'')+name+'.jpg'),(await page.capturePage()).toJPEG(95));
   console.log(name);
  }
  const file=join(dir,'index.html');
  const blank=join(dir,'init.html');
  fs.writeFileSync(blank,'<!doctype html>');
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',model:'"+(formula?'f132':small?'prod24':'es32')+"',lane:'3',graphicsQuality:'"+(small?'low':'ultra')+"'});0");
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;
   window.ready=()=>shown('measurePanel')&&el('rollMeasure').ariaPressed==='true';0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  const model=async()=>JSON.parse(await js('readModel()'));
  await js('used()');
  const before=await model();
  const key=keyCode=>{
   for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode});
  };
  if(small){
   await until("!!document.querySelector('[data-tool=measure]')?.style.top");
   await shot('tool-on-desk');
   const {x,y}=await js("(()=>{const b=document.querySelector('[data-tool=measure]').getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}})()");
   for(const type of ['mouseMove','mouseDown','mouseUp'])page.sendInputEvent({type,x,y,button:'left',clickCount:1});
  }else{
   await js("click('homeCamera');0");await until("shown('pitRoll')");
   await js("click('pitRoll');click('rollMeasure');0");
  }
  await until("ready()");
  const checkSize=async()=>{
   const boxes=await js("['measurePanel','measureBar','rollHead'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth,el(id).scrollHeight-el(id).clientHeight])");
   console.log('Bounds',boxes);
   for(const [,w,h] of boxes)assert.ok(w<=1&&h<=1);
  };
  const select=key=>js("document.querySelector('[data-station="+key+"]').click()");
  const value=()=>js("+el('measureRange').value");
  const sizes=before[3],diam=loss=>Math.round((sizes.freshRadius-loss)*2000);
  assert.equal(await value(),diam(sizes.leftLoss));
  await shot('micrometer');
  await checkSize();
  if(small&&at<0)await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  if(small){
   // Move the thimble on the canvas in the fixed 950 x 580 viewport.
   for(const [type,x] of [['mouseMove',757],['mouseDown',757],['mouseMove',781],['mouseUp',781]]){
    page.sendInputEvent({type,x,y:204,button:'left',clickCount:1});
    await sleep(120);
   }
   await until("+el('measureRange').value>+el('measureRange').min");
   await js("slide('measureRange',1)");
  }
  await js("click('measureAction')");await until("+el('measureRange').value===25000");
  await js("click('measureAction')");await until("el('measureLess').disabled");
  assert.equal(await value(),diam(sizes.leftLoss));
  await select('right');assert.equal(await value(),diam(sizes.rightLoss));
  await js("click('measureMore')");assert.equal(await value(),diam(sizes.rightLoss)+1);
  await js("slide('measureRange',1)");assert.equal(await value(),diam(sizes.rightLoss));
  await select('frame');
  await js("click('measureFit')");
  assert.equal(await value(),50*Math.floor(sizes.clearance*20+1e-8));
  assert.ok(await js("el('measureNote').classList.contains('ok')"));
  await shot('feeler');
  await checkSize();
  await js("click('measureMore');click('measureAction')");
  assert.ok(await js("el('measureNote').classList.contains('warn')"));
  if(formula){
   assert.equal(sizes.gearGap,null);
   assert.ok(await js("document.querySelector('[data-station=gear]').hidden"));
   key('Down');await until("document.querySelector('[data-station=left]').ariaPressed==='true'");
  }else{
   await select('gear');await js("click('measureFit')");
   assert.ok(await js("el('measureNote').classList.contains('ok')"));
   assert.equal(await value(),50*Math.floor(sizes.gearGap*20+1e-8));
   if(!small)await shot('gear-gap');
  }
  await js("click('rollCoast')");await until("shown('coastPanel')&&!shown('measureBar')");
  key('N');await until("ready()");
  key('Down');await until("document.querySelector('[data-station=right]').ariaPressed==='true'");
  key('M');await until("shown('meshPanel')&&!shown('measurePanel')");
  key('Escape');await until("shown('practice')");
  key('V');await until("shown('rollBar')");
  assert.deepEqual(await model(),before);
  // One edge per poll. A long render must not simulate holding the D-pad.
  w.focus();page.focus();
  await js(`window.padKeys=[];
   window.testPad={connected:true,index:0,id:'Desk',mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({value:0}))};
   navigator.getGamepads=()=>{
    const down=padKeys.shift();
    testPad.buttons.forEach((b,i)=>b.value=+(down===i));
    return [testPad];
   };0`);
  await until("document.hasFocus()&&el('noPad').hidden&&el('padMenus').checked");
  async function press(n){
   await js('padKeys.push('+n+',-1)');
   await until('!padKeys.length');
  }
  console.log('Controller ready');
  await press(11);await until('ready()');
  await press(13);await press(13);
  assert.ok(await js("document.querySelector('[data-station=frame]').ariaPressed==='true'"));
  await press(2);
  assert.equal(await value(),50*Math.floor(sizes.clearance*20+1e-8));
  await press(15);await press(0);
  assert.ok(await js("el('measureNote').classList.contains('warn')"));
  await press(1);await until("shown('practice')&&!shown('measurePanel')&&!shown('measureBar')");
  assert.deepEqual(await model(),before);
  assert.equal(error,undefined);
  console.log('Both wheels, chassis, gear availability, controls and saved state OK');
 }finally{
  fs.rmSync(dir,{recursive:true,force:true});
 }
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

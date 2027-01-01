// Run electron armature-check.cjs [--shots DIRECTORY] [--small] [--brushes] after npm run build.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const brushes=process.argv.includes('--brushes');
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const win=new BrowserWindow({width:small?950:1280,height:small?580:760,useContentSize:true,frame:false,
  webPreferences:{partition:'armature-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 const file=join(__dirname,'index.html');
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 async function until(code){
  const limit=Date.now()+240000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  throw Error('Timed out waiting for '+code);
 }
 async function shot(name){
  await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  if(at>=0){
   // Software WebGL can still be presenting the previous surface when
   // the DOM already reports the new slider or selected cover.
   if(brushes){
    await page.capturePage();
    await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   }
   fs.writeFileSync(join(process.argv[at+1],name+'.jpg'),(await page.capturePage()).toJPEG(97));
  }
  console.log(name);
 }
 await win.loadFile(file);
 const id=small?'prod24':'es32',quality=small?'low':'high';
 await js(`Object.assign(localStorage,{course:'orsk',graphicsQuality:'${quality}',model:'${id}',
  'setup-es32':JSON.stringify({frame:'horky',rotor:'z25'}),'setup-prod24':JSON.stringify({arm12:'ps',carbon:'k476',spring:'c255',shunts:'silver'})});0`);
 await win.loadFile(file);
 await js(`window.el=id=>document.getElementById(id);
  window.shown=id=>!!el(id).getClientRects().length;
  window.click=id=>el(id).click();
  window.view=name=>document.querySelector('#rotorAngles [data-focus="'+name+'"]').click();0`);
 await until("shown('practice')");
 const key='setup-'+id,before=await js("localStorage['"+key+"']");
 await js("click('homePair');0");
 await until("shown('kitMotor')");
 if(brushes){
  await js("click('kitMotor');click('motorBrushes');0");
  await until("shown('brushWear')&&el('brushLoss').textContent==='0%'");
  assert.match(await js("el('fitHint').textContent"),/Износ щёток · 0%/);
  assert.equal(await js(`['brushWear','fitReset','brushLoss','fitHint'].every(id=>{
   const r=el(id).getBoundingClientRect();
   return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
  })`),true);
  await shot('assembled');
  await js("click('brushOpen');0");
  await shot('fresh');
  await js("el('brushWear').value=87;el('brushWear').dispatchEvent(new Event('input',{bubbles:true}));0");
  await until("el('brushLoss').textContent==='87%'");
  assert.match(await js("el('fitHint').textContent"),/Износ щёток · 0%/);
  await shot('worn');
  await js("click('brushFace');0");
  assert.equal(await js("el('brushWear').value"),'87');
  await js("click('fitReset');0");
  await until("el('brushLoss').textContent==='0%'&&el('brushWear').value==='0'");
  await js("el('brushWear').value=100;el('brushWear').dispatchEvent(new Event('input'));click('motorMain');0");
  await until("!shown('brushWear')");
  await js("click('motorBrushes');0");
  await until("shown('brushWear')&&el('brushLoss').textContent==='0%'");
  await js("click('kitGear');0");await until("!shown('brushWear')");
  assert.equal(await js("localStorage['"+key+"']"),before);
  console.log(id,quality,'brushes OK');
  app.exit(0);
  return;
 }
 await js("click('kitMotor');view('rotorSide');0");
 await until("shown('armTurn')&&el('armAngle').textContent==='0°'");
 assert.match(await js("el('fitHint').textContent"),/Износ коллектора/);
 assert.equal(await js(`['armTurn','fitReset','armAngle','fitHint'].every(id=>{
  const r=el(id).getBoundingClientRect();
  return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>0&&r.bottom<=innerHeight
 })`),true);
 await shot('stand');
 await js("el('armTurn').value=73;el('armTurn').dispatchEvent(new Event('input',{bubbles:true}));0");
 await until("el('armAngle').textContent==='73°'");
 await shot('turn');
 await js("view('rotorEnd');0");await until("!shown('armTurn')");
 await js("view('rotorSide');0");await until("shown('armTurn')&&el('armAngle').textContent==='73°'");
 await js("click('fitReset');0");await until("el('armAngle').textContent==='0°'&&el('armTurn').value==='0'");
 await js("click('kitGear');0");await until("!shown('armTurn')");
 assert.equal(await js("localStorage['"+key+"']"),before);
 console.log(id,quality,'OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});

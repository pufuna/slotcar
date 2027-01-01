// Run after npm run build with Electron. Isolated storage and real settings panel.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const w=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
  webPreferences:{partition:'travel-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=w.webContents,js=code=>page.executeJavaScript(code);
 let error;
 page.on('console-message',e=>{
  if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message;
 });
 async function until(code){
  const timeout=Date.now()+240000;
  while(Date.now()<timeout&&!error){
   if(await js(code))return;
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw Error(error||'Timeout '+code);
 }
 const file=join(__dirname,'index.html');
 async function settings(){
  await w.loadFile(file);
  await js(`window.el=id=>document.getElementById(id);
   window.shown=id=>!!el(id)?.getClientRects().length;
   window.click=id=>el(id).click();
   window.slide=(id,n)=>{el(id).value=n;el(id).dispatchEvent(new Event('input'))};
   window.read=id=>el(id).textContent;0`);
  await until("shown('practice')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
  await js("click('homeSetup');document.querySelector('[data-page=controls]').click();0");
  await until("shown('travelRoll')");
  console.log(await js("read('stageTitle')"));
  assert.match(await js("read('stageTitle')"),/дорожка 3$/);
 }
 // Seed the file origin without building a redundant 3D workshop.
 page.session.webRequest.onBeforeRequest((request,done)=>done({cancel:request.resourceType==='script'}));
 await w.loadFile(file);
 page.session.webRequest.onBeforeRequest(null);
 await js("Object.assign(localStorage,{course:'anaconda',model:'prod24',lane:'5',graphicsQuality:'low','key-gas-anaconda-3':'[30,55,80,100]'});0");
 await settings();
 assert.ok(await js("el('travelSoft').ariaPressed==='true'&&read('travelX')==='55 мс'"));
 await js("click('travelRoll');el('settingsPage').scrollTop=el('settingsPage').scrollHeight;0");
 await until("read('travelZ')==='Сразу'&&read('travelX')==='Сразу'&&read('travelV')==='42 мс'&&read('travelFull')==='75 мс'");
 assert.ok(await js("localStorage['key-gas-anaconda-3']==='[30,55,80,75,55]'"));
 const bounds=await js("['settings','controls','settingsPage','keyTravel'].map(id=>[id,el(id).scrollWidth-el(id).clientWidth])");
 console.log(bounds);for(const [,width] of bounds)assert.ok(width<=1);
 const visible=await js(`(()=>{
  const box=el('settingsPage').getBoundingClientRect(),panel=el('keyTravel').getBoundingClientRect();
  return panel.top>=box.top&&panel.bottom<=box.bottom;
 })()`);
 assert.ok(visible,'The entire response panel must fit at the bottom of the settings page');
 if(at>0){
  for(let i=0;i<4;i++)await js("new Promise(r=>requestAnimationFrame(()=>r(true)))");
  fs.writeFileSync(join(process.argv[at+1],(small?'small-':'')+'roll.jpg'),(await page.capturePage()).toJPEG(95));
 }
 if(!small)await settings();
 assert.ok(await js("el('travelRoll').ariaPressed==='true'&&el('keyStart').value==='55'"));
 await js("slide('keyGas1',75);slide('keyStart',50);slide('keyRise',200);0");
 assert.ok(await js("!document.querySelector('#travelModes [aria-pressed=true]')&&read('travelX')==='100 мс'"));
 await js("click('travelDirect');0");
 assert.ok(await js("el('keyStart').disabled&&read('travelFull')==='Сразу'"));
 await js("click('travelRoll');click('defaults');0");
 assert.ok(await js("el('travelDirect').ariaPressed==='true'&&el('keyStart').disabled&&localStorage['key-gas-anaconda-3']==='[30,55,80,0,0]'"));
 assert.equal(error,undefined);
 console.log('Travel modes, stages, graph and defaults OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

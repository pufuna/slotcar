// Run electron pickup-check.cjs [--shots DIRECTORY] [--small] after npm run build.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const small=process.argv.includes('--small'),at=process.argv.indexOf('--shots');
 const id=process.argv.includes('--formula')?'f132':small?'es32':'es24';
 const win=new BrowserWindow({width:small?950:1440,height:small?580:870,useContentSize:true,frame:false,
  webPreferences:{partition:'pickup-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 let error;
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message))error=event.message;
 });
 async function until(code){
  const limit=Date.now()+240000;
  while(Date.now()<limit){
   if(error)throw Error(error);
   if(await js('Boolean('+code+')'))return;
   await sleep(120);
  }
  throw Error('Timed out waiting for '+code);
 }
 const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
 async function shot(name){
  await frames();
  if(at>0){
   await page.capturePage();await frames();
   fs.writeFileSync(join(process.argv[at+1],id+'-'+name+'.jpg'),(await page.capturePage()).toJPEG(95));
  }
  console.log(id,name);
 }
 const file=join(__dirname,'index.html');
 page.session.webRequest.onBeforeRequest((d,done)=>done({cancel:d.resourceType==='script'}));
 await win.loadFile(file);page.session.webRequest.onBeforeRequest(null);
 await js("Object.assign(localStorage,{course:'ufa',model:'"+id+"',lane:'7',graphicsQuality:'"+(small?'low':'high')+"'});0");
 await win.loadFile(file);
 win.focus();page.focus();
 await js(`window.el=id=>document.getElementById(id);
  window.shown=id=>!!el(id)?.getClientRects().length;
  window.click=id=>el(id).click();
  window.turn=value=>{el('pickupTurn').value=value;el('pickupTurn').dispatchEvent(new Event('input'))};
  window.state=()=>[el('pickupAngle').textContent,el('pickupAbove').ariaPressed,shown('pickupCheck'),shown('finish')];
  window.inside=id=>{const e=el(id),b=e.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.bottom<=innerHeight&&b.right<=innerWidth&&b.height>0&&e.scrollWidth<=e.clientWidth+1};
  window.settings=()=>JSON.stringify([localStorage['setup-'+localStorage.model],localStorage.lane,localStorage.model]);
  0`);
 await until("shown('homeInspect')&&!el('modal').open&&!!document.querySelector('[data-tool=body]')?.style.top");
 const before=await js('settings()');
 await js("click('homeInspect');0");
 await until("shown('brush')");
 await js("click('brush');0");
 await until("shown('pickupCheck')");
 assert.deepEqual(await js('state()'),['0°','false',true,false]);
 assert.ok(await js("inside('pickupCheck')&&inside('pickupReset')"));
 await shot('braids');
 await js("turn(-45);0");
 assert.deepEqual(await js('state()'),['-45°','false',true,false]);
 await shot('left');
 await js("click('pickupAbove');0");
 assert.deepEqual(await js('state()'),['-45°','true',true,false]);
 await shot('lugs');
 await js("turn(45);0");
 assert.deepEqual(await js('state()'),['+45°','true',true,false]);
 await shot('right');
 await js("click('pickupReset');0");
 assert.deepEqual(await js('state()'),['0°','true',true,false]);
 await shot('centre');
 await js("turn(13);click('slot');0");
 assert.ok(await js("!shown('pickupCheck')&&shown('previewPosition')"));
 await js("el('previewPosition').value=650;el('previewPosition').dispatchEvent(new Event('input'));0");
 await shot('slot');
 await js("click('brush');0");
 assert.deepEqual(await js('state()'),['0°','false',true,false]);
 // Send one snapshot per button press through the actual device reader.
 await js(`window.pad={index:0,id:"QA",connected:true,mapping:"standard",axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  el('padMenus').checked=true;
  window.press=-1;
  navigator.getGamepads=()=>{
   pad.buttons.forEach((b,i)=>{b.value=+(i===press);b.pressed=!!b.value});
   press=-1;return [pad]
  };0`);
 await frames();
 const tap=async n=>{await js('window.press='+n);await frames()};
 await tap(8);
 assert.deepEqual(await js('state()'),['0°','true',true,false]);
 assert.equal(await js('document.activeElement.id'),'pickupTurn');
 await tap(15);
 assert.equal(await js('state()[0]'),'+1°');
 await tap(8);await tap(14);await tap(14);
 assert.deepEqual(await js('state()'),['-1°','false',true,false]);
 await tap(0);
 assert.equal(await js('state()[0]'),'0°');
 console.log('Gamepad View, left, right, A OK');
 await js("click('tuneFromView');0");
 await until("shown('homeInspect')&&!shown('pickupCheck')");
 assert.equal(await js('settings()'),before);assert.equal(error,undefined);
 console.log('Pickup sides, limits, slot, reset and return OK');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});

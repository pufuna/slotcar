// Run with electron controller-check.cjs after npm run build. A virtual pair
// of USB gamepads and a serial stream exercise the actual game frame loop.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:960,height:580,frame:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-controller'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){console.log(e.message);app.exit(3)}});
 const file=require('node:path').join(__dirname,'index.html');
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low',view:'pilot'});0");
 await w.loadFile(file);w.focus();wc.focus();
 await js(`window.el=id=>document.getElementById(id);
 window.click=id=>el(id).click();
 window.newPad=(id,index=0)=>({id,index,connected:true,mapping:'standard',axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({value:0,pressed:false}))});
 window.a=newPad('A');window.b=newPad('A',1); window.pads=[a];
 Object.defineProperty(navigator,'getGamepads',{value:()=>pads});
 window.set=(p,x)=>p.buttons[7]={value:x,pressed:x>.5};
 window.state=()=>[document.body.classList.contains('driving'),el('pct').textContent,el('roadSpeed').textContent,el('message').textContent,document.hasFocus(),
   el('connection').textContent,el('raw').textContent,el('gasResume').checked];
 window.frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(state()))));
 frames()`);
 const step=async(code,running,gas,waiting=false)=>{
  const v=await js(code+';frames()');
  assert.equal(v[4],true,'test window lost focus');
  assert.equal(v[0],running,code+' '+v);
  assert.equal(parseInt(v[1])>0,gas,code+' '+v);
  if(waiting)assert.match(v[3],/Отпустите курок/);
 };
 const until=async predicate=>{
  const limit=Date.now()+45000;
  while(Date.now()<limit){
   if(await js('Boolean('+predicate+')'))return;
   await new Promise(r=>setTimeout(r,110));
  }
  throw Error('Timed out waiting for '+predicate+' '+await js('state()'));
 };
 await step("click('practice')",true,false);
 await step("set(a,.66)",true,true);
 await step("pads=[]",false,false);
 await step("pads=[a]",false,false,true);
 await step("set(a,0)",false,false);
 await step("set(a,.32)",true,true);
 await step("set(b,1);pads=[null,b]",false,false,true);
 await step("click('run')",true,false,true);
 await step("click('pause')",false,false,true);
 await step("set(b,0)",false,false);
 await step("pads=[]",false,false);
 await step("pads=[a]",false,false,true);
 console.log('Replug, fallback and resume with held triggers OK');
 // A lost signal is not a new zero, and an unrelated pad is not the driver.
 await step("set(a,NaN)",false,false);
 await step("set(a,.46)",false,false,true);
 await step("set(a,0)",false,false);
 await step("set(a,.42);pads=[a,b]",true,true);
 assert.equal(await js("new Set([...el('devices').options].map(o=>o.textContent)).size"),2);
 await step("pads=[a]",true,true);
 await step("a.buttons[9].value=1;dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:a}))",false,false,true);
 await step("a.buttons[9].value=0;set(a,0)",false,false);
 await step("set(a,.29)",true,true);
 console.log('Invalid signal, inactive controller and same-frame reconnect OK');
 w.hide();
 await until("!document.hasFocus()&&!state()[0]");
 w.show();w.focus();wc.focus();
 await until('document.hasFocus()');
 await step("void 0",false,false,true);
 await step("set(a,0)",false,false);
 await step("set(a,.26)",true,true);
 await step("dispatchEvent(new Event('blur'));a.buttons[9].value=1;dispatchEvent(new Event('focus'))",false,false,true);
 await step("a.buttons[9].value=0;set(a,0)",false,false);
 await step("set(a,.26)",true,true);
 console.log('Lost focus and fresh squeeze OK');
 await step("click('pause')",false,false,true);
 await step("click('pad')",false,false);
 await js(`window.level=160;
  const encoder=new TextEncoder();
  const stream=new ReadableStream({start(controller){
   // A software GPU can block a JS timer for more than 450 ms. Deliver
   // one sample immediately before each frame and let reader.read settle.
   // Keep the real clock running so stopping the feed tests the watchdog.
   const send=()=>controller.enqueue(encoder.encode('pult/'+level+'/0\\n'));
   const raf=window.requestAnimationFrame;
   let live=true;
   window.requestAnimationFrame=cb=>raf.call(window,time=>{
    if(live)send();
    queueMicrotask(()=>cb(time));
   });
   window.stopFeed=()=>{live=false;window.requestAnimationFrame=raf};
   send();
  },cancel(){stopFeed()}});
  Object.defineProperty(navigator,'serial',{value:{
   requestPort:async()=>({open:async()=>{},readable:stream,close:async()=>{}})}});
  click('serial');0`);
 await until("el('raw').textContent==='160'");
 await js("click('idle');level=20;0");
 await until("el('raw').textContent==='20'");
 await js("click('peak');0");
 await until("el('connection').textContent.includes('Газ поступает')");
 await step("click('graphicsDone')",false,false,true);
 // Wait for the serial sample itself before checking the response.
 await js('level=160');
 await until("el('raw').textContent==='160'");
 await step("void 0",false,false);
 await js('level=60');
 await until("el('raw').textContent==='60'");
 await step("void 0",true,true);
 await js('stopFeed();0');
 await until("el('connection').textContent.includes('Сигнал VSC потерян')");
 await step("void 0",false,false,true);
 await step("set(a,0)",false,false);
 await step("set(a,.33)",true,true);
 console.log('Reversed VSC, signal timeout and gamepad fallback OK');
 await step("click('pause');click('gasResume')",false,false,true);
 await step("set(a,0)",false,false);
 const manual=await js("set(a,.37);frames()");
 assert.equal(manual[0],false);
 assert.doesNotMatch(manual[3],/нажатие газа/);
 await step("set(a,0);click('run')",true,false);
 await step("set(a,.4)",true,true);
 console.log('Manual resume setting OK');
 const devices="click('pad');document.querySelector('[data-page=devicesPage]').click()";
 const input=code=>js(code+';frames()');
 const calibration=()=>js("localStorage.getItem('pad:'+JSON.stringify(['A',4,17]))");
 await input("click('pause');set(a,0);a.axes[2]=1;"+devices);
 await input("click('padFind');a.axes[2]=-1");
 await input("a.axes[2]=1");
 assert.equal(await js("el('padUse').hidden"),false);
 assert.equal(await js("el('channels').value"),'a2');
 await input("a.axes[2]=0");
 assert.ok(Math.abs(parseInt(await js("el('padPct').textContent"))-50)<3);
 assert.equal(await calibration(),null);
 await input("click('padFind');a.axes[2]=1");
 assert.equal(await js("el('channels').value"),'b7');
 await input("click('padFind');a.axes[2]=-1;set(a,1)");
 assert.match(await js("el('padNote').textContent"),/несколько/);
 assert.equal(await calibration(),null);
 await input("a.axes[2]=1;set(a,0);click('padFind');a.axes[2]=-1");
 await input("a.axes[2]=1;void 0");
 await input("click('padUse')");
 const saved=JSON.stringify({channel:'a2',zero:1,peak:-1});
 assert.equal(await calibration(),saved);
 await input("click('padFind');set(a,1)");
 await input("set(a,0)");
 await input("click('graphicsDone')");
 assert.equal(await calibration(),saved);
 await step("pads=[]",false,false);
 await step("a.axes[2]=-1;pads=[a]",false,false,true);
 await step("a.axes[2]=1;click('run')",true,false);
 await step("a.axes[2]=.44",true,true);
 await step("a.axes=[]",false,false);
 await step("a.axes=[0,0,-1,0]",false,false,true);
 await step("a.axes[2]=1;click('run')",true,false);
 await step("a.axes[2]=.47",true,true);
 console.log('Search, preview, cancel, conflicting inputs, save and restored axis OK');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),420000);

// Run with electron input-clock-check.cjs after npm run build.
// Test actual bundled UI on its own isolated clock, independent of GPU speed.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
const path=require('node:path');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:900,height:556,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'input-clock'}});
 const wc=win.webContents;
 wc.on('console-message',e=>{if(e.level==='error')console.error(e.message)});
 const js=code=>wc.executeJavaScript(code);
 const file=path.join(__dirname,'index.html');
 await win.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low',view:'pilot'});0");
 await win.loadFile(file);win.focus();wc.focus();
 await js(`new Promise(resolve=>{
  const raf=window.requestAnimationFrame.bind(window);
  window.afterPaint=()=>new Promise(resolve=>raf(()=>raf(()=>resolve(true))));
  let pending=[],clock=performance.now()+1000;
  window.requestAnimationFrame=cb=>pending.push(cb);
  raf(()=>{
   Object.defineProperty(performance,'now',{value:()=>clock});
   window.pass=ms=>{clock+=ms};
   window.frameFor=ms=>{
    pass(ms);const callbacks=pending;pending=[];
    for(const fn of callbacks)fn(clock);
    return statusOf();
   };
   window.el=id=>document.getElementById(id);
   window.click=id=>el(id).click();
   window.sendKey=(code,down=true)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}));
   window.statusOf=()=>({
    running:document.body.classList.contains('driving'),focus:document.hasFocus(),
    t:Number(el('lapClock').textContent.replace(',','.')),
    lap:el('lap').textContent,gas:el('pct').textContent,speed:el('roadSpeed').textContent,
    volts:el('railVolts').textContent
   });
   resolve(true);
  });
 })`);
 const drive=await js("frameFor(50);click('practice');frameFor(60);sendKey('KeyZ');for(let i=0;i<5;i++)frameFor(180);sendKey('KeyZ',false);statusOf()");
 assert.ok(drive.running&&drive.focus&&drive.t>0&&drive.gas==='30%');
 const stop=await js("click('pause');frameFor(40)");
 const back=await js("pass(930);click('run');frameFor(25)");
 assert.ok(!stop.running&&stop.gas==='0%'&&back.running);
 assert.equal(stop.t,drive.t);
 assert.equal(Math.round((back.t-stop.t)*1000),25);
 console.log('Clock paused at',stop.t,'resumed at',back.t);
 const short=await js("click('reset');click('run');frameFor(80);pass(10);sendKey('Space');pass(120);sendKey('Space',false);frameFor(30)");
 const late=await js("click('reset');click('run');frameFor(80);pass(150);sendKey('Space');frameFor(10)");
 assert.equal(short.gas,'0%');assert.ok(+short.speed>0);
 assert.equal(late.gas,'100%');assert.ok(+short.speed>+late.speed);
 console.log('120 ms vs 10 ms',short.speed,late.speed);
 // Split the same 160 ms into 10 ms frames. Compare the rendered readings
 // from the exact same game, without needing access to internal state.
 const many=await js("sendKey('Space',false);click('reset');click('run');frameFor(80);frameFor(10);sendKey('Space');for(let i=0;i<12;i++)frameFor(10);sendKey('Space',false);frameFor(30)");
 assert.deepEqual(many,short);
 const pause=await js("sendKey('Space');dispatchEvent(new Event('blur'));frameFor(40)");
 assert.equal(pause.running,false);assert.equal(pause.gas,'0%');
 const after=await js("pass(1200);sendKey('Escape');frameFor(25)");
 assert.equal(after.gas,'0%');assert.ok(after.running);
 assert.equal(Math.round((after.t-pause.t)*1000),25);
 const parked=await js("sendKey('Space',false);sendKey('KeyZ');frameFor(150);click('workshop');frameFor(50)");
 assert.ok(await js("document.body.classList.contains('atDesk')"));
 assert.ok(!parked.running);
 const resumed=await js("pass(60000);click('practice');frameFor(25)");
 assert.ok(resumed.running);assert.equal(resumed.gas,'0%');
 assert.equal(Math.round((resumed.t-parked.t)*1000),25);
 console.log('Identical split frames, blur, pause and 60 s parked at desk OK');
 // A tap queued immediately before restart or a lane change is discarded.
 const fresh=await js("sendKey('KeyZ',false);sendKey('Space');pass(100);sendKey('Space',false);click('reset');click('run');frameFor(160)");
 assert.deepEqual([fresh.t,fresh.speed,fresh.gas,fresh.lap],[0,'0','0%','1']);
 const lane=await js("sendKey('KeyV');pass(60);sendKey('Digit2');frameFor(40);sendKey('KeyV',false);click('run');frameFor(120)");
 assert.equal(await js("el('badge').textContent"),'2');
 assert.deepEqual([lane.t,lane.speed,lane.gas,lane.lap],[0,'0','0%','1']);
 console.log('Restart and practice lane change discard buffered commands');
 // A late USB report belongs to its 240 Hz tick, even if the whole
 // approach and the acceleration appear in a single rendered frame.
 await js(`window.device={id:'USB',connected:true,index:0,mapping:'standard',axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
 navigator.getGamepads=()=>[device];
 window.squeeze=value=>{
   device.timestamp=performance.now();
   device.buttons[7].value=value ? .025+.965*value : 0;
 };
 window.begin=()=>{
   for(const k of ['Space','KeyZ','KeyX'])sendKey(k,false);
   squeeze(0);click('reset');click('run');frameFor(100);
 };
 window.put=value=>{
   for(const k of ['Space','KeyZ','KeyX'])sendKey(k,false);
   if(value)sendKey(value===.3?'KeyZ':value===.55?'KeyX':'Space');
 };
 begin();`);
 for(const [a,b] of [[0,1],[.3,.55],[.55,0]]){
  const pair=[];
  for(const input of ['put','squeeze']){
   const state=await js(`begin();${input}(${a});frameFor(100);pass(150);${input}(${b});frameFor(10)`);
   assert.ok(state.running&&state.focus);
   assert.equal(state.gas,Math.round(100*b)+'%');
   pair.push(state);
  }
  assert.deepEqual(pair[0],pair[1]);
  console.log('Keyboard and pad',a,b,pair[0].speed,'km/h');
 }
 // Compare one long frame with a draw just before the same adjustment.
 await js(`window.tune=(code,n=1)=>{
  sendKey('KeyB');
  for(let i=0;i<n;i++){sendKey(code);sendKey(code,false)}
  sendKey('KeyB',false);
 };
 window.adjustRun=(braking,split)=>{
  begin();put(1);frameFor(150);
  if(braking)put(0);
  if(split)frameFor(120);else pass(120);
  tune(braking?'ArrowUp':'ArrowRight',braking?9:7);
  const state=frameFor(40);
  const result={state,brake:el('bl').textContent,choke:localStorage['control-choke']};
  put(0);tune(braking?'ArrowDown':'ArrowLeft',braking?9:6);
  return result;
 };0`);
 for(const braking of [true,false]){
  const slow=await js('adjustRun('+braking+',false)');
  const fast=await js('adjustRun('+braking+',true)');
  assert.deepEqual(slow,fast);
  assert.equal(slow.choke,braking?'0':'6');
  assert.equal(slow.brake,braking?'100%':'55%');
  console.log('Split frames match',JSON.stringify(slow));
 }
 const result=await js(`begin();put(.3);frameFor(140);
 tune('ArrowRight',2);
 window.dpad=(i,v)=>{device.timestamp=performance.now();device.buttons[i].value=v};
 dpad(6,1);dpad(15,1);frameFor(20);frameFor(120);
 [el('choke').value,el('viewFeedback').textContent,el('viewFeedback').hidden,el('pct').textContent]`);
 assert.deepEqual(result,['3','Чок · Ступень 3 из 6',false,'30%']);
 const shot=async name=>{
  if(!process.argv.includes('--shots'))return;
  await js("afterPaint()");
  const dir=process.argv[process.argv.indexOf('--shots')+1];
  require('node:fs').writeFileSync(path.join(dir,name+'.jpg'),(await wc.capturePage()).toJPEG(93));
 };
 await shot('choke');
 const help=await js(`dpad(15,0);dpad(6,0);sendKey('F1');sendKey('F1',false);frameFor(50);
 [el('keyRows').textContent,el('cameraHelp').getBoundingClientRect().top,el('cameraHelp').getBoundingClientRect().bottom,innerHeight]`);
 assert.match(help[0],/Чок 0–6/);
 assert.ok(help[1]>=0&&help[2]<=help[3]);
 await shot('help');
 const backStep=await js(`sendKey('F1');sendKey('F1',false);dpad(6,1);dpad(14,1);frameFor(20);
 dpad(14,0);dpad(6,0);frameFor(20);el('choke').value`);
 assert.equal(backStep,'2');
 await js("tune('ArrowLeft',3);put(0);frameFor(20)");
 assert.equal(await js("el('choke').value"),'0');
 console.log('Keyboard and pad dial changes, help and limits OK');
 const tap=await js("begin();pass(25);put(1);pass(70);put(0);frameFor(65)");
 assert.ok(+tap.speed>0&&tap.gas==='0%');
 await js(`(async()=>{
  click('pause');click('pad');
  let stream;
  const encoder=new TextEncoder(),readable=new ReadableStream({start(c){stream=c}});
  Object.defineProperty(navigator,'serial',{value:{
   requestPort:async()=>({open:async()=>{},readable,close:async()=>{}})}});
  window.report=async level=>{
   stream.enqueue(encoder.encode('pult/'+level+'/0\\n'));
   await new Promise(resolve=>setTimeout(resolve,0));
   if(el('raw').textContent!==String(level))throw Error('Missing VSC level '+level);
  };
  click('serial');await report(160);click('idle');await report(20);click('peak');
  click('graphicsDone');await report(160);begin();
 })()`);
 const vsc=await js(`(async()=>{
   pass(25);await report(20);pass(70);await report(160);return frameFor(65);
 })()`);
 assert.deepEqual(vsc,tap);
 console.log('Serial tap between two frames',vsc.speed,'km/h');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),440000);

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
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),240000);

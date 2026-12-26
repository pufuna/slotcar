// Run with electron grid-check.cjs after npm run build.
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
 const start=await js(`(()=>{
  window.tones=[];
  const on=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
   const f=this.frequency.value;
   if(f===660||f===1320)tones.push([f,performance.now()]);
   return on.apply(this,args);
  };
  frameFor(40);click('bots');click('sprintMode');el('botCount').value=1;el('botLaps').value=5;click('botGo');
  sendKey('Space');frameFor(50);
  for(let i=0;i<26&&!tones.some(([f])=>f===1320);i++)frameFor(173);
  return [tones.map(([f,t])=>[f,Math.round(t-tones[0][1])]),statusOf(),el('botBar').textContent];
 })()`);
 console.log('Green',JSON.stringify(start));
 const [tones,grid]=start;
 assert.deepEqual(tones.map(a=>a[0]),[660,660,660,1320]);
 for(const [i,[,time]] of tones.entries())assert.ok(time>=i*1000&&time<i*1000+173);
 assert.equal(grid.speed,'0');assert.equal(grid.volts,'0,0');
 assert.equal(grid.t,0);assert.equal(grid.gas,'0%');
 const live=await js('frameFor(80)');
 assert.equal(live.gas,'100%');assert.ok(+live.speed>0);
 const first=await js(`(()=>{
  frameFor(50);sendKey('Space',false);click('pause');
  document.querySelector('#botRows tr.me .pilotTimes').click();
  return ['bookStartTitle','bookGas','bookLine','bookRaceTime'].map(id=>el(id).textContent);
 })()`);
 console.log('Viewed from pause',first);
 assert.equal(first[0],'Время заезда');assert.equal(first[1],'0,000 с');
 assert.notEqual(first[2],'—');assert.equal(first[3],'0,129 с');
 const second=await js(`(()=>{
  click('bookClose');click('botAgain');sendKey('KeyZ');
  frameFor(50);frameFor(50);frameFor(250);click('pause');frameFor(180);
  sendKey('KeyZ',false);pass(3000);click('botGo');frameFor(50);
  return [el('botBar').textContent,tones.map(([f])=>f),statusOf()];
 })()`);
 console.log('Restart and pause during countdown',JSON.stringify(second));
 assert.match(second[0],/Старт через 3/);
 assert.deepEqual(second[1],[660,660,660,1320,660]);
 assert.equal(second[2].speed,'0');
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),240000);

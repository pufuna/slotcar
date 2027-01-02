// Run with electron pico-check.cjs after npm run build. Only this test
// needs Python 3, not the trainer. The generated HID reports are decoded
// into the normalized values exposed by a browser's Gamepad API.
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
const reports=JSON.parse(execFileSync(python,['-B',join(__dirname,'../controller/sample_reports.py')],{encoding:'utf8'}));
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:960,height:580,frame:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-pico'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){console.log(e.message);app.exit(3)}});
 const file=join(__dirname,'index.html');
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'ufa',model:'prod24',graphicsQuality:'low',view:'pilot'});0");
 await w.loadFile(file);w.focus();wc.focus();
 await js(`window.el=id=>document.getElementById(id);
 window.click=id=>el(id).click();
 window.pads=[];
 Object.defineProperty(navigator,'getGamepads',{value:()=>pads});
 window.state=()=>[document.body.classList.contains('driving'),el('pct').textContent,el('roadSpeed').textContent,el('message').textContent,document.hasFocus()];
 window.frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(state()))));
 frames()`);
 const step=async(label,code)=>{
  const v=await js(code+';frames()');assert.ok(v[4],'test window lost focus');console.log(label,JSON.stringify(v));return v;
 };
 const packets=Object.fromEntries(Object.entries(reports).map(([name,s])=>{
  const data=Buffer.from(s,'hex');
  assert.equal(data.length,16);
  const bits=data.readUInt32LE(12);
  return [name,{id:'Slotcar Pico',connected:true,index:0,mapping:'',
   axes:Array.from({length:6},(_,i)=>data.readInt16LE(2*i)/32767),
   buttons:Array.from({length:32},(_,i)=>({pressed:Boolean(bits & 1<<i),value:bits>>>i&1}))}];
 }));
 await js("window.samples="+JSON.stringify(packets)+";pads=[samples.rest];frames()");
 await step('practice',"click('practice')");
 await step('cal',"click('pause');click('pad');document.querySelector('[data-page=devicesPage]').click()");
 const change=(name)=>js("pads=[samples."+name+"];frames()");
 await js("click('padFind');0");
 for(const name of ['mid','full','mid','rest'])await change(name);
 assert.equal(await js("el('channels').value"),'a2');
 assert.equal(await js("el('padUse').hidden"),false);
 await js("click('padUse');0");
 for(const [name,value] of [['rest','0%'],['full','100%']]){
   await change(name);
   assert.equal(await js("el('padPct').textContent"),value);
 }
 for(const name of ['chokeUp','config','chokeDown']){
  await change(name);
  const display=await js("el('picoValues').textContent");console.log(display);
  assert.match(display,/Скорость 50% · Тормоз 65% · Чок 100%/);
  assert.ok(display.includes('Ступень '+(name==='chokeDown'?0:1)));
  if(name==='config')assert.match(display,/100 Ом · Турбо вкл/);
 }
 await change('release');
 await step('exit',"click('graphicsDone')");
 const check=async name=>{
   const [run,pct]=await change(name);
   assert.ok(run);console.log(name,run,pct);
   return parseInt(pct);
 };
 const mid=await check('mid'),soft=await check('soft');
 assert.ok(soft>0&&soft<mid);
 // Keyboard shortcuts must leave the saved dials alone while Pico is in use.
 const priority=await js(`(()=>{
  const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}));
  const read=()=>[el('bl').textContent,el('choke').value];
  const before=read();
  key('KeyB',true);
  const notices=['ArrowRight','ArrowUp'].map(code=>{
   key(code,true);key(code,false);return el('viewFeedback').textContent;
  });
  key('KeyB',false);
  return {before,after:read(),notices};
 })()`);
 assert.deepEqual(priority.before,priority.after);
 assert.deepEqual(priority.notices,['Чок Pico · Ступень 0 · Регулятор на пульте','Тормоз Pico · 65% · Регулятор на пульте']);
 console.log('Pico dial priority OK');
 assert.equal(await check('full'),82);
 assert.equal(await check('turbo'),100);
 await step('gpio17',"pads=[samples.pause]");
 assert.equal((await js("state()"))[0],false);
 console.log('PASS');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),280000);

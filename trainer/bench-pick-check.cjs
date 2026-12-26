// Run electron bench-pick-check.cjs after npm run build. A fresh in-memory
// profile checks the game through the actual canvas, not through button.click().
// Add --pad to check D-pad reachability on all four workbenches.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1240,height:752,useContentSize:true,frame:false,
  webPreferences:{partition:'tools-check',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 const page=win.webContents,js=code=>page.executeJavaScript(code);
 const file=join(__dirname,'index.html');
 async function until(code){
  const limit=Date.now()+60000;
  while(Date.now()<limit){
   if(await js('Boolean('+code+')'))return;
   await sleep(140);
  }
  throw Error('Timed out waiting for '+code);
 }
 page.on('console-message',event=>{
  if(/Uncaught|CONTEXT_LOST|Shader Error/.test(event.message)){
   console.error(event.message);app.exit(1);
  }
 });
 const {presets}=await import('./pit-parts.js');
 await win.loadFile(file);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'prod32'});0");
 for(const [variant,preset] of presets.entries()){
  await js("localStorage.setItem('pit-desk-v1',"+JSON.stringify(JSON.stringify(preset))+");0");
  if(variant===1)win.setContentSize(950,580);
  await win.loadFile(file);
  win.focus();page.focus();
  await js(`window.el=id=>document.getElementById(id);
   window.tool=id=>document.querySelector('[data-tool='+id+']');0`);
  const ready="!el('modal').open&&el('practice').getClientRects().length&&tool('tyres')?.style.top";
  await until(ready);
  if(process.argv.includes('--pad')){
   await until("document.hasFocus()");
   const graph=await js(`(async()=>{
    // Replay each path from a neutral pad to test all routes through the
    // live layout. A single up/down traversal can miss an entire row.
    const {padUI}=await import('./pad-ui.js');
    const poll=padUI({inspect:()=>false,desk:{active:true},running:()=>false});
    const pad={index:1,id:'Desk',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
    let now=0;
    const tick=()=>poll(pad,'',now+=20,.02);
    function press(button){
     pad.buttons[button].value=1;tick();pad.buttons[button].value=0;tick();
    }
    function follow(path){
     window.dispatchEvent(new Event('blur'));tick();
     for(const button of path)press(button);
     return document.querySelector('.padFocus');
    }
    const paths=new Map(),initial=follow([13]);
    if(!initial)throw Error('Missing focus');
    paths.set(initial,[13]);
    for(const [el,path] of paths){
     for(const key of [12,13,14,15]){
      const n=follow([...path,key]);
      if(n&&!paths.has(n))paths.set(n,[...path,key]);
     }
    }
    const all=[...document.querySelectorAll('button[data-tool]')].filter(e=>e.getClientRects().length);
    const missing=all.filter(e=>!paths.has(e)).map(e=>e.dataset.tool);
    const inks=all.filter(e=>e.dataset.ink).length;
    return {stops:all.length,missing,inks,keyCount:all.filter(e=>e.tabIndex>=0).length};
   })()`);
   console.log(variant,graph);
   assert.deepEqual(graph.missing,[]);
   assert.equal(graph.keyCount,graph.stops-Math.max(0,graph.inks-1));
   // Start on the first stop and let Chromium do forward Tab traversal.
   const count=await js(`(()=>{
    const list=[...document.querySelectorAll('button[data-tool]')].filter(e=>e.getClientRects().length&&e.tabIndex===0);
    window.tabStops=new Set();
    document.addEventListener('focusin',e=>{if(e.target.dataset.tool)tabStops.add(e.target.dataset.tool)});
    list[0].focus();tabStops.add(list[0].dataset.tool);
    return list.length;
   })()`);
   for(let i=1;i<count;i++){
    for(const type of ['keyDown','keyUp'])page.sendInputEvent({type,keyCode:'Tab'});
   }
   await until("tabStops.size==="+count);
   console.log(variant,count,'Tab stops OK');
   continue;
  }
  const checks=[['tyres','tyrePanel','backTyres'],['gear','kitGear']];
  if(preset[13]===0)checks.push(['service','drivePanel','driveBack'],['motor','kitMotor'],['wheels','kitWheels']);
  for(const [key,panel,back] of checks){
   await until(ready);
   await js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
   const [x,y,node]=await js(`(()=>{
    const r=tool('${key}').getBoundingClientRect();
    const [x,y]=[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];
    return [x,y,document.elementFromPoint(x,y)?.tagName];
   })()`);
   console.log(variant,key,x,y,node);
   assert.equal(node,'CANVAS');
   page.sendInputEvent({type:'mouseMove',x,y});
   for(const type of ['mouseDown','mouseUp'])page.sendInputEvent({type,button:'left',clickCount:1,x,y});
   await until("el('modal').open");
   const selected=await js("!el('tunePanel').hidden?document.querySelector('#kitTabs [aria-pressed=true]')?.id:document.querySelector('#modal>section:not([hidden])')?.id");
   assert.equal(selected,panel,variant+' '+key+' picked '+selected);
   await js("el('"+(back??'tuneCancel')+"').click();0");
  }
  await until(ready);
  console.log(variant,'tools OK');
 }
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),480000);

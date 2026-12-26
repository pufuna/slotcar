// Run after npm run build with electron repair-check.cjs. --staged
// exercises the exact HTML, CSS and bundle staged for Windows.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1060,height:656,frame:false,useContentSize:true,
  webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'test-repair'}});
 const wc=w.webContents,js=s=>wc.executeJavaScript(s);
 const file=join(__dirname,process.argv.includes('--staged')?'dist/win/resources/app':'','index.html');
 async function until(code){
  for(let i=0;i<240;i++){if(await js(code))return;await sleep(250)}
  throw Error('Timeout '+code);
 }
 wc.on('console-message',e=>{if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message)){console.log(e.message);app.exit(3)}});
 await w.loadFile(file);
 await js("Object.assign(localStorage,{course:'anaconda',model:'es24',lane:0,graphicsQuality:'low'});0");
 await w.loadFile(file);
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  window.shown=id=>!!el(id)?.getClientRects().length;
  window.parts=()=>[...el('tuneService').querySelectorAll('[data-part]')].map(b=>[b.dataset.part,b.disabled,b.getAttribute('aria-pressed'),b.innerText]);
  window.all=()=>document.querySelector('#tuneService>div button').click();
  window.piece=key=>document.querySelector('#tuneService [data-part="'+key+'"]').click();
  window.before=el('badge').textContent;
  window.eventTime='';
  const observer=new MutationObserver(()=>{
   if(!el('message').textContent.startsWith('Круг ·'))return;
   observer.disconnect();
   window.eventTime=el('message').textContent;
   click('badge');
   el('options').querySelector('button[aria-pressed=false]').click();
  });
  observer.observe(el('message'),{childList:true,subtree:true,characterData:true});
  click('practice');0`);
 await until("document.body.classList.contains('driving')");
 wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
 await until("!!eventTime&&!el('modal').open&&el('badge').textContent!==before");
 wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
 console.log('Lane transfer',await js("[eventTime,before,el('badge').textContent]"));
 await js("click('workshop');0");
 await until('shown("benchStatus")');
 assert.match(await js("el('benchStatus').innerText"),/ремонт/i);
 await js("click('benchStatus');0");await until("shown('repairPanel')");
 const initial=await js('parts()');
 console.log('Parts',initial);
 assert.ok(initial.filter(([,disabled])=>!disabled).length>=2);
 const status=()=>js("[el('shellOffset').textContent,el('leftFold').textContent,el('rightFold').textContent,el('rollBefore').textContent]");
 const first=await status();
 await js('all();0');
 assert.equal(await js("el('shellOffset').textContent"),'По центру');
 await js("piece('body');0");
 assert.deepEqual(await status(),first);
 assert.equal(await js("parts().find(p=>p[0]==='body')[2]"),'false');
 await js("click('tuneCancel');0");await until("!el('modal').open");
 // Store the damaged car and select a different class. Previewing a
 // repair from the drawer is reversible until the chassis is selected.
 await js("click('modelCard');0");await until("shown('rackList')");
 const choose=id=>js("document.querySelector('[data-take="+id+"]').click();0");
 await choose('prod24');await until("shown('tuneApply')");
 await js("click('tuneApply');0");await until("shown('modelCard')&&!el('modal').open");
 assert.doesNotMatch(await js("el('benchStatus').innerText"),/ремонт/i);
 await js("click('modelCard');0");await until("shown('rackList')");
 assert.match(await js("document.querySelector('[data-take=es24]').title"),/ремонт/i);
 await choose('es24');await until("shown('tuneApply')");
 assert.match(await js("document.querySelector('#frameCards [aria-pressed=true] small').innerText"),/нужен ремонт/i);
 await js("click('kitRepair');0");await until("shown('repairPanel')");
 assert.deepEqual(await js('parts()'),initial);
 await js("all();click('tuneCancel');0");await until("shown('rackList')&&!el('modal').open");
 await choose('es24');await until("shown('tuneApply')");
 await js("click('tuneApply');0");await until("shown('modelCard')&&!el('modal').open");
 assert.match(await js("el('benchStatus').innerText"),/ремонт/i);
 await js("click('benchStatus');0");await until("shown('repairPanel')");
 assert.deepEqual(await js('parts()'),initial);
 assert.deepEqual(await status(),first);
 console.log('Same damage and free roll after returning to the class');
 await js("all();click('tuneApply');0");await until("!el('modal').open");
 assert.doesNotMatch(await js("el('benchStatus').innerText"),/ремонт/i);
 await js("click('practice');0");await until("document.body.classList.contains('driving')");
 console.log('Repairs and restart OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),300000);

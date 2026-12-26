// Run electron context-check.cjs after npm run build. Simulate losing the
// WebGL context without interrupting the OS, touching the player's profile,
// or reloading the renderer.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');

async function test(){
 const w=new BrowserWindow({width:980,height:615,useContentSize:true,frame:false,webPreferences:{
  backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'context-check'
 }});
 const wc=w.webContents,page=join(__dirname,'index.html');
 const js=code=>wc.executeJavaScript(code);
 let error;
 wc.on('console-message',e=>{
  if(/INVALID_OPERATION|WebGLProgram: Shader Error|Uncaught/.test(e.message))error=e.message;
 });
 await w.loadFile(page);
 await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'es32',lane:7});0");
 await w.loadFile(page);
 await js(`window.el=id=>document.getElementById(id);
  window.click=id=>el(id).click();
  const canvas=el('screen');
  window.gl=canvas.getContext('webgl2');
  window.ext=gl.getExtension('WEBGL_lose_context');
  window.lost=window.restored=0;
  canvas.addEventListener('webglcontextlost',()=>lost++);
  canvas.addEventListener('webglcontextrestored',()=>restored++);
  window.switchTo=name=>{click('location');document.querySelector('#venueOptions [data-id='+name+']').click()};
  window.frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));
  window.signal=name=>new Promise(r=>canvas.addEventListener(name,()=>r(true),{once:true}));
  frames()`);
 assert.ok(await js('!!ext'),'This GPU driver must support WEBGL_lose_context');
 const driving="document.body.classList.contains('driving')";
 for(const [index,name] of ['ufa','orsk'].entries()){
  await js("switchTo('"+name+"');frames()");
  assert.equal(await js('localStorage.course'),name);
  assert.equal(await js('lost'),index);
  await js((index?"click('run')":"click('practice')")+";frames()");
  assert.ok(await js(driving));
  await js("window.loss=signal('webglcontextlost');ext.loseContext();loss");
  assert.ok(await js("gl.isContextLost()&&!el('message').hidden"));
  assert.equal(await js(driving),false);
  await js("window.restore=signal('webglcontextrestored');ext.restoreContext();restore");
  await js('frames()');
  assert.equal(await js('restored'),index+1);
  assert.ok(await js("!gl.isContextLost()&&el('message').textContent.includes('Пауза')"));
  assert.equal(await js(driving),false);
  await js("click('run');frames()");
  assert.ok(await js(driving+"&&gl.getError()===gl.NO_ERROR"));
  assert.equal(error,undefined);
  await js("click('pause');frames()");
  console.log(name,'paused, restored and resumed');
 }
}
app.whenReady().then(test).then(()=>app.exit(0),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),300000);

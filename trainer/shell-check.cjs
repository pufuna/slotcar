// Run electron shell-check.cjs [--staged] [--shots DIRECTORY] with a fresh build.
const {app,BrowserWindow}=require('electron');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(join(app.getPath('temp'),'slotcar-controls-'));
 try{
  const path=join(__dirname,process.argv.includes('--staged')?'dist/win/resources/app':'');
  for(const name of ['index.html','ui.css','scene.min.js'])fs.copyFileSync(join(path,name),join(dir,name));
  const blank=join(dir,'init.html'),file=join(dir,'index.html');
  fs.writeFileSync(blank,'<!doctype html>');
  const w=new BrowserWindow({width:1100,height:670,useContentSize:true,frame:false,
   webPreferences:{partition:'drive-controls',sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const page=w.webContents,js=code=>page.executeJavaScript(code);
  let error;
  page.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message;
  });
  async function until(code){
   const timeout=Date.now()+130000;
   while(Date.now()<timeout&&!error){
    if(await js(code))return;
    await new Promise(r=>setTimeout(r,200));
   }
   throw Error(error||'Timeout '+code);
  }
  const frames=()=>js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  const shot=async name=>{
   const at=process.argv.indexOf('--shots');
   if(at<0)return;
   // Software WebGL may still be presenting the table when the dialog
   // has its final DOM bounds. Wait for the composited frames as well.
   await frames();await frames();await frames();
   fs.writeFileSync(join(process.argv[at+1],name+'.jpg'),(await page.capturePage()).toJPEG(94));
  };
  async function enter(){
   await w.loadFile(file);
   await js(`window.el=id=>document.getElementById(id);
    window.shown=id=>!!el(id)?.getClientRects().length;
    window.click=id=>el(id).click();
    window.set=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('input',{bubbles:true}))};
    window.tab=id=>document.querySelector('[data-page='+id+']').click();
    window.read=()=>[el('motorGain').valueAsNumber,el('gearGain').valueAsNumber,el('shellMotion').checked];0`);
   await until("shown('homeSetup')&&!!document.querySelector('[data-tool=body]')?.style.top");
   await js("click('homeSetup');0");await until("shown('shellMotion')");
  }
  await w.loadFile(blank);
  await js("Object.assign(localStorage,{course:'orsk',graphicsQuality:'low',model:'es32','prefs-motorGain':'37'});0");
  await enter();
  assert.deepEqual(await js('read()'),[37,37,true]);
  await js("el('shellMotion').scrollIntoView({block:'center'});0");
  await shot('graphics');
  await js("click('shellMotion');tab('sound');0");
  await until("shown('gearGain')");
  await js("set('motorGain',72);set('gearGain',55);0");
  assert.deepEqual(await js('read()'),[72,55,false]);
  await shot('sound');
  await enter();
  assert.deepEqual(await js('read()'),[72,55,false]);
  await js("tab('sound');click('defaults');0");
  assert.deepEqual(await js('read()'),[100,100,false]);
  await js("tab('graphics');click('defaults');0");
  assert.deepEqual(await js('read()'),[100,100,true]);
  console.log('Legacy level, independent mix, persistence and page defaults OK');
  await js("click('graphicsDone');click('homeInspect');0");
  await until("shown('previewPlay')");
  await js("if(el('previewPlay').ariaPressed!=='true')click('previewPlay');0");
  await until("el('previewPosition').valueAsNumber>0");
  await js("click('previewPlay');0");
  const position=await js("el('previewPosition').valueAsNumber");
  await frames();
  assert.equal(await js("el('previewPosition').valueAsNumber"),position);
  assert.equal(error,undefined);
  console.log('Preview runs and pauses OK');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

// Exercise only the signed-in runner's own freshly installed copy.
const { _electron }=require('playwright-core');
const {join}=require('node:path');
const {mkdirSync}=require('node:fs');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const assert=require('node:assert/strict');

async function run(){
 const mode=process.argv[2];
 assert.ok(['verify','update'].includes(mode));
 assert.equal(process.platform,'win32');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.GITHUB_REPOSITORY,'pufuna/slotcar');
 const target=process.env.TARGET;
 const update=mode==='update';
 const expected=update?process.env.BASELINE:target;
 const executablePath=join(process.env.LOCALAPPDATA,'Programs','Slotcar Training','app','Slotcar.exe');
 mkdirSync('screens',{recursive:true});
 const app=await _electron.launch({executablePath,timeout:90000});
 const errors=[];
 let page,exited=false;
 app.once('close',()=>{exited=true});
 const capture=async name=>page.screenshot({path:'screens/'+mode+'-'+name+'.png',timeout:30000});
 try{
  page=await app.firstWindow({timeout:90000});
  page.setDefaultTimeout(75000);
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  page.on('console',message=>{
   if(message.type()==='error')console.error(message.text().slice(0,200));
  });
  const click=selector=>page.locator(selector).click();
  await page.waitForFunction(()=>document.querySelector('[data-tool=body]')?.style.top||
    document.querySelector('#message')?.textContent?.includes('WebGL'));
  assert.ok(await page.locator('#practice').isVisible(),'Workbench did not render');
  assert.equal(await page.locator('#buildID').textContent(),'v'+expected);
  const gpu=await page.locator('#screen').evaluate(canvas=>{
   const gl=canvas.getContext('webgl2');
   if(!gl||gl.isContextLost())return;
   const ext=gl.getExtension('WEBGL_debug_renderer_info');
   return gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  });
  assert.ok(gpu,'No working WebGL2 context');
  console.log('Workbench ready',expected,gpu);
  await capture('workbench');
  await click('#homeSetup');
  await click('[data-page=sound]');
  const gain=page.locator('#judgeGain');
  if(update){
   assert.equal(await gain.inputValue(),'72');
   await gain.press('Home');
   await gain.press('PageUp');
   const value=await gain.inputValue();
   assert.equal(value,'10');
   console.log('Set voice preference to',value);
  }else{
   assert.equal(await gain.inputValue(),'10');
   assert.equal(await page.locator('#judgeDuck').inputValue(),'30');
   const tone=page.locator('#judgeTone');
   assert.equal(await tone.inputValue(),'baritone');
   await tone.selectOption('original');
   assert.equal(await page.evaluate(()=>localStorage['prefs-judgeTone']),'original');
   await tone.selectOption('low');
   assert.equal(await page.evaluate(()=>localStorage['prefs-judgeTone']),'low');
   await tone.selectOption('baritone');
   assert.equal(await page.evaluate(()=>localStorage['prefs-judgeTone']),'baritone');
   console.log('All three judge tones verified');
   assert.equal(await page.locator('#judgeExample option').count(),37);
   assert.equal(await page.locator('#judgeExample option[value=marshals]').textContent(),'Маршалы!');
   console.log('Preserved voice preference, new default and all 37 commands verified');
   await capture('sound');
  }
  await click('#close');
  await click('#homeUpdate');
  await page.locator('#updateAction:enabled').waitFor();
  const status=await page.locator('#updateStatus').textContent();
  console.log('Update check',status);
  await capture('updates');
  assert.deepEqual(errors,[]);
  if(!update){
   assert.equal(status,'Установлена последняя версия.');
   return;
  }
  assert.equal(await page.locator('#updateAction').textContent(),'Установить '+target);
  if(process.env.METHOD==='installer')return;
  assert.equal(process.env.METHOD,'game');
  const pid=await app.evaluate(()=>process.pid);
  await click('#updateAction');
  const dialog=await execFile('powershell.exe',['-NoProfile','-NonInteractive','-File',join(__dirname,'confirm.ps1'),String(pid)],{timeout:50000});
  console.log(dialog.stdout.trim());
  // A native dialog must close before a network download is possible.
  await page.waitForFunction(()=>!document.querySelector('#updateStatus').textContent.startsWith('Подтвердите'),null,{timeout:30000})
   .catch(err=>{if(!page.isClosed()&&!exited)throw err});
  if(!exited&&!page.isClosed())await page.waitForFunction(()=>!document.querySelector('#updateAction').disabled,null,{timeout:320000})
   .catch(err=>{if(!page.isClosed()&&!exited)throw err});
  if(!exited&&!page.isClosed()){
   const message=await page.locator('#updateStatus').textContent().catch(()=>null);
   if(message)assert.equal(message,'Запускается установка…');
  }
  if(!exited)await app.waitForEvent('close',{timeout:60000});
  console.log('Game closed for the installer');
 }catch(error){
  if(page&&!page.isClosed())await capture('error').catch(()=>{});
  throw error;
 }finally{
  if(!exited)await app.close();
 }
}
run().catch(error=>{console.error(error);process.exitCode=1});

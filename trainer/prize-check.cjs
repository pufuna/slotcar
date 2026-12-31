// electron prize-check.cjs --out DIR [--small] [--model prod24 | --all]
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-awards-'));
 const option=key=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:null;
 const small=process.argv.includes('--small'),all=process.argv.includes('--all');
 const out=option('--out');
 try{
  const file=path.join(dir,'index.html');
  const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">'+html.slice(html.indexOf('<link rel="stylesheet"'),html.indexOf('<script src="scene.min.js"')));
  const w=new BrowserWindow({width:small?816:1384,height:small?560:836,frame:false,useContentSize:true,
   webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true,partition:'prizes'}});
  const wc=w.webContents,js=code=>wc.executeJavaScript(code);
  const code=buildSync({entryPoints:[path.join(__dirname,'prize-check.js')],bundle:true,write:false}).outputFiles[0].text;
  let error;
  wc.on('console-message',e=>{
   if(/INVALID_|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message;
  });
  await w.loadFile(file);w.focus();wc.focus();
  await js(code+';window.startAwards()');
  const {classes}=await import('./classes.js');
  let previous;
  for(const id of all?classes.map(c=>c.id):[option('--model')||'prod24']){
   const names=await js('openAward('+JSON.stringify(id)+')');
   assert.equal(names.length,id==='f132'?2:3);
   async function state(index){
    assert.equal(error,undefined);
    const info=await js('prizeInfo()');
    assert.equal(info.gl,0);
    assert.ok(info.open&&info.space&&info.target,JSON.stringify(info));
    assert.equal(info.active,index);
    for(const name of index<2?names:[names[index-2]])assert.ok(info.text.includes(name));
   }
   async function snap(tag){
    const data=await js('photo()');
    if(out)fs.writeFileSync(path.join(out,id+'-'+tag+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
    return data;
   }
   await state(0);
   const full=await snap('prizes');
   if(!all){
    await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');
    if(out)fs.writeFileSync(path.join(out,id+'-window.jpg'),(await wc.capturePage()).toJPEG(97));
    await js('press(5)');await state(0);
    const turned=await snap('turn');
    assert.ok(full!==turned);
    assert.equal(await js('selectAt(.17,.08)'),-1);
    await state(0);
    assert.equal(await js('selectAt(.17,.88)'),3);
    await state(3);
    assert.equal(await js('selectAt(.5,.4)'),0);
    await state(0);
    assert.ok(turned===await js('photo()'));
    await js('press(4)');assert.ok(full===await js('photo()'));
    await js('press(2)');await state(1);
    const cars=await snap('cars');
    assert.ok(full!==cars);
    assert.equal(await js('selectAt(.85,.45)'),names.length===2?2:4);
    assert.equal(await js('selectAt(.4,.4)'),1);
    assert.ok(cars===await js('photo()'));
    for(let i=0;i<names.length;i++){
     await js('choose('+(i+2)+')');await state(i+2);
     await snap('place'+(i+1));
    }
    await js('press(3)');await state(0);
    assert.ok(full===await js('photo()'));
   }
   const memory=await js('leaveAward()');
   assert.equal(memory.buttons,0);
   if(previous)assert.deepEqual(memory,previous);
   previous=memory;
   console.log(id,names.join(' / '),memory);
  }
  assert.equal(error,undefined);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

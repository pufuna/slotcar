// Standalone WebGL regression check. Execute with electron render-check.cjs.
// Add --full-hd to check Low and Ultra using the actual 1080p preset scales.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fullHD=process.argv.includes('--full-hd'),bench=process.argv.includes('--bench');
// --surfaces DIR saves real hall renders and checks image stability.
const output=process.argv.indexOf('--surfaces');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-render-'));
 try{
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  const page=path.join(dir,'check.html');
  fs.writeFileSync(page,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">');
  const code=buildSync({entryPoints:[path.join(__dirname,bench?'bench-check.mjs':'render-check.mjs')],write:false,bundle:true}).outputFiles[0].text;
  let failure;
  app.on('child-process-gone',(_,details)=>{
   if(details.type==='GPU'&&details.reason!=='clean-exit')failure=details.reason;
  });
  w.webContents.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST/.test(e.message))failure=e.message;
  });
  if(bench){
   console.log('view,level,width,height,calls,triangles');
   for(const level of [0,3]){
    await w.loadFile(page);
    const rows=await w.webContents.executeJavaScript(code+'\nwindow.checkDeskViews('+level+')');
    assert.equal(failure,undefined);
    assert.deepEqual(rows.map(row=>row[0]),['desk','drawer','drive','motor','row','parked']);
    for(const row of rows){
     const [id,q,width,height,calls,triangles]=row;
     assert.deepEqual([q,width,height],level?[3,2400,1350]:[0,1440,810]);
     assert.ok(calls>0&&triangles>0);
     if(id==='drive'||id==='motor')assert.ok(triangles<145000&&triangles>50000,id+' detail');
     if(id==='row'||id==='parked')assert.ok(calls<850,id+' background cars');
     console.log(row.join(','));
    }
   }
   console.log('PASS');return;
  }
  if(output===-1)console.log('track,model,camera,level,width,height,calls,triangles,whole');
  for(const id of ['orsk','ufa','kuznetsk','umelets','anaconda']){
   await w.loadFile(page);
   if(output!==-1){
    const dir=process.argv[output+1];
    fs.mkdirSync(dir,{recursive:true});
    const rows=await w.webContents.executeJavaScript(code+'\nwindow.checkViews('+JSON.stringify(id)+',false,true)');
    assert.equal(failure,undefined);
    assert.equal(rows.length,id==='orsk'||id==='umelets'?4:1);
    for(const {jpeg,...row} of rows){
     assert.ok(row.calls>0&&row.triangles>0);
     assert.ok(jpeg.startsWith('data:image/jpeg;base64,')&&jpeg.length>20000,id+' '+row.key+' missing picture');
     console.log(JSON.stringify(row));
     fs.writeFileSync(path.join(dir,id+'-'+row.key+'.jpg'),Buffer.from(jpeg.split(',')[1],'base64'));
     if(row.motion)assert.ok(row.motion.aligned<1,id+' '+row.key+' unstable reprojection');
    }
    continue;
   }
   const rows=await w.webContents.executeJavaScript(code+'\nwindow.checkViews('+JSON.stringify(id)+','+fullHD+')');
   assert.equal(failure,undefined);
   assert.equal(rows.length,fullHD?2:6);
   for(const row of rows){
    const [,,view,level,width,height,calls,triangles,whole]=row;
    assert.ok(calls>0&&triangles>0);
    if(fullHD)assert.deepEqual([width,height],level===3?[2400,1350]:[1440,810]);
    if(view==='pilot'){
     assert.ok(whole-triangles>20000,id+' offscreen table');
     const ultra=fullHD&&level===3;
     assert.ok(calls<(ultra?640:320)&&triangles<(ultra?1000000:650000),id+' start grid');
    }
    if(view==='close')assert.ok(whole>650000,id+' close hardware');
    console.log(row.join(','));
   }
  }
  console.log('PASS');
 }finally{fs.unlinkSync(path.join(dir,'check.html'));fs.rmdirSync(dir)}
}).then(()=>app.quit(),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),840000);

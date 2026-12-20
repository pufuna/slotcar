// Standalone WebGL regression check. Execute with electron render-check.cjs.
// Add --full-hd to check Low and Ultra using the actual 1080p preset scales.
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fullHD=process.argv.includes('--full-hd');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-render-'));
 try{
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  const page=path.join(dir,'check.html');
  fs.writeFileSync(page,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">');
  const code=buildSync({entryPoints:[path.join(__dirname,'render-check.mjs')],write:false,bundle:true}).outputFiles[0].text;
  let failure;
  app.on('child-process-gone',(_,details)=>{
   if(details.type==='GPU'&&details.reason!=='clean-exit')failure=details.reason;
  });
  w.webContents.on('console-message',e=>{
   if(/INVALID_OPERATION|WebGLProgram: Shader Error|CONTEXT_LOST/.test(e.message))failure=e.message;
  });
  console.log('track,model,camera,level,width,height,calls,triangles');
  for(const id of ['orsk','ufa','kuznetsk','umelets','anaconda']){
   await w.loadFile(page);
   const rows=await w.webContents.executeJavaScript(code+'\nwindow.checkViews('+JSON.stringify(id)+','+fullHD+')');
   assert.equal(failure,undefined);
   assert.equal(rows.length,fullHD?2:6);
   for(const row of rows){
    const [,,view,level,width,height,calls,triangles]=row;
    assert.ok(calls>0&&triangles>0);
    if(fullHD)assert.deepEqual([width,height],level===3?[2400,1350]:[1440,810]);
    if(view==='pilot'){
     const ultra=fullHD&&level===3;
     assert.ok(calls<(ultra?640:320)&&triangles<(ultra?1000000:650000),id+' start grid');
    }
    if(view==='close')assert.ok(triangles>650000,id+' close hardware');
    console.log(row.join(','));
   }
  }
  console.log('PASS');
 }finally{fs.unlinkSync(path.join(dir,'check.html'));fs.rmdirSync(dir)}
}).then(()=>app.quit(),err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),420000);

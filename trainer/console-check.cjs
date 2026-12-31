// electron console-check.cjs [--out DIR] [--all] [--track orsk] [--movie | --stroke | --distance | --stance] [--ultra]
const {app,BrowserWindow}=require('electron');
const {buildSync}=require('esbuild');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
app.whenReady().then(async()=>{
 const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'slotcar-pilots-'));
 try{
  const file=path.join(dir,'index.html');
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><base href="'+pathToFileURL(__dirname+path.sep).href+'">');
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
  const code=buildSync({entryPoints:[path.join(__dirname,'console-check.js')],bundle:true,write:false}).outputFiles[0].text;
  const movie=process.argv.includes('--movie'),stroke=process.argv.includes('--stroke');
  const stance=process.argv.includes('--stance');
  const distance=process.argv.includes('--distance'),ultra=process.argv.includes('--ultra');
  const at=process.argv.indexOf('--out'),all=process.argv.includes('--all'),track=process.argv.indexOf('--track');
  let error;
  w.webContents.on('console-message',e=>{
   if(/INVALID_|Shader Error|CONTEXT_LOST|Uncaught/.test(e.message))error=e.message;
  });
  for(const id of all?['orsk','ufa','kuznetsk','anaconda','umelets']:[track>0?process.argv[track+1]:'orsk']){
   await w.loadFile(file);
   const rows=await w.webContents.executeJavaScript(code+';window.capture('+JSON.stringify(id)+','+(ultra?3:all?0:2)+','+(!all||ultra)+','+movie+','+stroke+','+distance+','+stance+')');
   assert.equal(error,undefined);
   if(distance){
    assert.equal(rows.length,6);
    for(let i=0;i<rows.length;i+=2){
     const full=rows[i],adaptive=rows[i+1];
     assert.equal(full.key,'full-'+adaptive.key);
     assert.equal(full.n,adaptive.n);
     assert.equal(full.calls,adaptive.calls);
     assert.ok(adaptive.triangles<=full.triangles);
     if(adaptive.key==='row')assert.ok(adaptive.triangles<full.triangles);
     if(adaptive.key==='rest')assert.ok(full.jpeg===adaptive.jpeg,'close-up changed');
    }
   }
   if(stroke){
    assert.equal(rows.length,11);
    for(let i=0;i<9;i++)assert.equal(rows[i].pull,(i/8)**2);
   }
   if(movie){
    assert.equal(rows.length,120);assert.ok(rows.some(x=>x.pull>0));
   }
   for(const {key,jpeg,...r} of rows){
    console.log(id,key,JSON.stringify(r));
    if(at>0)fs.writeFileSync(path.join(process.argv[at+1],id+'-'+key+'.jpg'),Buffer.from(jpeg.split(',')[1],'base64'));
    assert.ok(r.calls>0&&r.triangles>0&&r.n>0);
    if(key==="row")assert.equal(r.n,8);
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});

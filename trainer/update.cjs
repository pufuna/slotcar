const fs=require('node:fs/promises');
const {createHash}=require('node:crypto');
const path=require('node:path');
const repo='pufuna/slotcar';
const endpoint='https://api.github.com/repos/'+repo+'/releases/latest';
const limit=512*1024*1024;
const parse=v=>/^(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/.test(v)?v.split('.').map(Number):null;
function release(info,current){
 const version=info.tag_name?.replace(/^v/,'');
 const a=parse(version),b=parse(current);
 if(!a||!b||info.draft||info.prerelease)throw Error('release');
 const index=a.findIndex((v,i)=>v!==b[i]);
 if(index===-1||a[index]<b[index])return null;
 const name='Slotcar-Training-'+version+'.exe';
 const url='https://github.com/'+repo+'/releases/download/'+info.tag_name+'/'+name;
 const file=info.assets?.find(asset=>asset.name===name&&asset.browser_download_url===url);
 if(!file||!/^sha256:[0-9a-f]{64}$/.test(file.digest)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>limit)throw Error('release');
 return {version,name,url,digest:file.digest,size:file.size};
}
async function check(request,current){
 const response=await request(endpoint,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Accept:'application/vnd.github+json'}});
 if(response.status===404)return {status:'empty'};
 if(!response.ok)throw Error('network');
 const candidate=release(await response.json(),current);
 return candidate?{status:'available',candidate}:{status:'current'};
}
const origins=new Set(['https://github.com','https://release-assets.githubusercontent.com','https://objects.githubusercontent.com']);
function trustedAsset(url){
 try{
  const parsed=new URL(url);
  return origins.has(parsed.origin)&&parsed.protocol==='https:'&&!parsed.username&&!parsed.password;
 }catch{return false}
}
// Electron net.fetch may leave Response.url empty. Track every redirect
// ourselves so the installer never follows a redirect to an untrusted site.
function installerRequest(net,url,{signal}){
 return new Promise((resolve,reject)=>{
  if(!trustedAsset(url)||signal.aborted)return reject(Error('network'));
  const request=net.request({url,method:'GET',redirect:'manual',useSessionCookies:false});
  let redirects=0,stream;
  function stop(){
   const error=Error('network');
   reject(error);
   stream?.destroy(error);
   request.abort();
  }
  signal.addEventListener('abort',stop,{once:true});
  request.on('close',()=>signal.removeEventListener('abort',stop));
  request.on('error',error=>{reject(error);stream?.destroy(error)});
  request.on('redirect',(_status,method,next)=>{
   if(method!=='GET'||++redirects>5||!trustedAsset(next))return stop();
   url=next;
   request.followRedirect();
  });
  request.on('response',response=>{
   if(response.statusCode!==200)return stop();
   stream=response;
   resolve({ok:true,url,body:response});
  });
  request.end();
 });
}
async function download(request,asset,root,progress){
 const response=await request(asset.url,{signal:AbortSignal.timeout(300000),cache:'no-store'});
 if(!response.ok||!trustedAsset(response.url))throw Error('network');
 const folder=await fs.mkdtemp(path.join(root,'slotcar-update-'));
 const file=path.join(folder,asset.name);
 try{
  const out=await fs.open(file,'wx');
  let total=0,last=-1;const hash=createHash('sha256');
  try{
   for await(const part of response.body){
    total+=part.length;
    if(total>asset.size)throw Error('integrity');
    hash.update(part);await out.writeFile(part);
    const pct=Math.floor(total*100/asset.size);
    if(pct!==last){last=pct;progress(pct)}
   }
   await out.sync();
  }finally{await out.close()}
  if(total!==asset.size||'sha256:'+hash.digest('hex')!==asset.digest)throw Error('integrity');
  return file;
 }catch(error){await fs.rm(folder,{recursive:true,force:true});throw error}
}
module.exports={release,check,download,installerRequest};

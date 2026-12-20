const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('displayOptions',{
 read:()=>ipcRenderer.invoke('display:read'),
 set:(name,on)=>ipcRenderer.invoke('display:set',name,on),
 restart:()=>ipcRenderer.send('display:restart')
});
contextBridge.exposeInMainWorld('raceSnapshot',()=>ipcRenderer.invoke('trainer:shot'));
contextBridge.exposeInMainWorld('trainerPaste',()=>{
 if(document.activeElement?.id==='reply')ipcRenderer.send('trainer:paste-invite');
});
contextBridge.exposeInMainWorld('trainerUpdates',{
 openReleases:()=>ipcRenderer.invoke('trainer:releases'),
 check:()=>ipcRenderer.invoke('trainer:check'),
 install:()=>ipcRenderer.invoke('trainer:install'),
 progress:fn=>ipcRenderer.on('trainer:progress',(_,pct)=>fn(pct))
});

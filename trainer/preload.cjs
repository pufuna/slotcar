const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('trainerUpdates',{
 check:()=>ipcRenderer.invoke('trainer:check'),
 install:()=>ipcRenderer.invoke('trainer:install'),
 progress:fn=>ipcRenderer.on('trainer:progress',(_,pct)=>fn(pct))
});

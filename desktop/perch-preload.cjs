const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('perch',{listen:fn=>ipcRenderer.on('perch',(_,v)=>fn(v)),ready:()=>ipcRenderer.send('perch-ready')});

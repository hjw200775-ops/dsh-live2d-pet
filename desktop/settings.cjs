const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('options',{
  act:(action,value)=>ipcRenderer.send('options',action,value),
  listen:fn=>ipcRenderer.on('prefs',(_,data)=>fn(data))
})

const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('perch',{
 performing:on=>ipcRenderer.send('idle-performance',on),
 settings:()=>ipcRenderer.send('options','open'),
 zoom:dir=>ipcRenderer.send('options',dir>0?'larger':'smaller'),
 recover:()=>ipcRenderer.send('options','recover'),
 voice:fn=>ipcRenderer.on('voice',(_,v)=>fn(v)),
 ended:id=>ipcRenderer.send('voice-ended',id),
 listen:fn=>ipcRenderer.on('perch',(_,v)=>fn(v)),
 rendered:()=>ipcRenderer.send('perch-rendered'),
 ready:()=>ipcRenderer.send('perch-ready'),
 hit:on=>ipcRenderer.send('body-hit',on),
 pat:type=>ipcRenderer.send('pat',type),
 recall:()=>ipcRenderer.send('recall'),
 slide:(phase,x,y)=>ipcRenderer.send('slide-seat',phase,x,y),
 hold:(on,contact)=>ipcRenderer.send('hold',on,contact)
});

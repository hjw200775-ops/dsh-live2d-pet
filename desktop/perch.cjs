const {app,BrowserWindow,screen,ipcMain,globalShortcut,Tray,Menu,nativeImage}=require('electron');
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),readline=require('node:readline');
const [modelFile,qa]=process.argv.slice(2);
app.setPath('userData',path.join(app.getPath('temp'),'DeepSeekPerch'));
let pet,tray,server,watch,timer,drop,target,ready=false,closing=false;
const log=(...v)=>{if(qa)fs.appendFileSync(path.join(qa,'events.txt'),JSON.stringify(v)+'\n')};
function stop(){const w=watch;watch=null;if(w)w.kill();clearInterval(timer)}
function show(bounds,state,squash=0){
 pet.setBounds(bounds,false);
 if(!pet.isVisible())pet.showInactive();
 pet.webContents.send('perch',{state,squash});
}
function fall(reason){
 stop();
 if(!pet.isVisible())return;
 const b=pet.getBounds(),work=screen.getDisplayMatching(b).workArea;
 const floor=work.y+work.height-b.height,start=performance.now();
 log('fall',reason,b.y,floor);
 timer=setInterval(()=>{
   const f=drop(b.y,floor,(performance.now()-start)/1000);
   show({...b,y:Math.round(f.y)},f.done?'ground':'fall',f.squash);
   if(f.done){clearInterval(timer);log('land',pet.getBounds().y)}
 },16);
}
function attach(){
 if(!ready||closing)return;
 stop();
 const child=watch=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(__dirname,'edge-watch.ps1'),qa?String(target.getNativeWindowHandle().readUInt32LE()):'0'],{windowsHide:true});
 const failed=reason=>{if(child===watch&&!closing){log('end',reason);fall(reason);if(!pet.isVisible())stand()}};
 child.on('error',e=>failed(e.message));child.stderr.on('data',s=>log('error',s.toString().slice(0,200)));
 child.on('exit',()=>{if(child===watch) setTimeout(()=>failed('exit'),100)});
 readline.createInterface({input:child.stdout}).on('line',line=>{
   if(child!==watch)return;
   const [id,x,y,r,b]=line.split(' ').map(Number);
   if(!id||!Number.isFinite(b))return failed(line);
   const p=screen.screenToDipPoint({x,y}),end=screen.screenToDipPoint({x:r,y:b});
   const a=anchor({...p,width:end.x-p.x,height:end.y-p.y},screen.getDisplayNearestPoint(p).workArea);
   if(!a)return failed('no space');
   show(a,'sit');log('attach',id,p,pet.getBounds());
 });
}
function stand(){
 const w=screen.getPrimaryDisplay().workArea;
 show({x:w.x+w.width-305,y:w.y+w.height-470,width:263,height:470},'ground');
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function test(){
 const w=screen.getPrimaryDisplay().workArea;
 for(const action of ['minimize','close']){
  target=new BrowserWindow({width:600,height:300,x:w.x+80,y:w.y+290,title:'R9 · Windows 窗沿测试',autoHideMenuBar:true,backgroundColor:'#d5e4fe'});
  await target.loadURL('data:text/html,<body style="background:%23d5e4fe">R9 Live2D</body>');
  target.focus();await wait(400);log('target',target.getNativeWindowHandle().readUInt32LE());attach();await wait(3000);
  target.setPosition(w.x+165,w.y+255);await wait(650);
  fs.writeFileSync(path.join(qa,action+'.png'),(await pet.webContents.capturePage()).toPNG());
  target[action]();await wait(1950);
  if(!target.isDestroyed())target.destroy();
 }
 app.quit();
}
let anchor;
app.whenReady().then(async()=>{
 ({anchor,drop}=await import('../src/runtime/perch.mjs'));
 const {startViewer}=await import('../src/viewer-server.js');
 server=await startViewer({modelFile,coreFile:path.join(app.getPath('home'),'.dsh/live2d/live2dcubismcore.min.js'),seatPreview:true});
 if(server.error)throw Error(server.error);
 pet=new BrowserWindow({width:300,height:530,frame:false,transparent:true,show:false,skipTaskbar:true,focusable:false,alwaysOnTop:true,hasShadow:false,webPreferences:{preload:path.join(__dirname,'perch-preload.cjs'),backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});
 pet.setIgnoreMouseEvents(true);
 pet.webContents.on('console-message',(_,level,msg)=>{if(level>=2)log(msg.slice(0,160))});
 ipcMain.once('perch-ready',()=>{ready=true;if(qa)test().catch(e=>{log(e.stack);app.quit()});else attach()});
 if(!qa){
 tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'tray.png')).resize({width:16,height:16}));
 tray.setToolTip('DeepSeek 酱 R9 · Ctrl+Alt+J 坐到当前窗口');
 tray.setContextMenu(Menu.buildFromTemplate([{label:'两秒后坐到前台窗口',click:()=>setTimeout(attach,2000)},{label:'跳下',click:()=>fall('manual')},{label:'退出 R9',click:()=>app.quit()}]));
 globalShortcut.register('Ctrl+Alt+J',attach);
 globalShortcut.register('Ctrl+Alt+K',()=>fall('manual'));
 }
 await pet.loadURL(server.url);
}).catch(e=>{log(e.stack);console.error(e);app.quit()});
app.on('before-quit',()=>{closing=true;stop();globalShortcut.unregisterAll();tray?.destroy();server?.close()});

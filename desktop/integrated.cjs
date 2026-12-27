const {app,BrowserWindow,screen,ipcMain,powerMonitor,clipboard,shell,Menu,Tray,nativeImage,globalShortcut}=require('electron')
const path=require('path'),fs=require('fs')
const bounded=(x,a,b)=>Math.min(b,Math.max(a,x))
const size=z=>({width:Math.round(263*z),height:Math.round(470*z)})
const frame=(b,z)=>({x:b.x-Math.round(110*z),y:b.y,width:Math.round(483*z),height:Math.round(720*z)})

async function setup(dir,qa,native=false){
 const {sanitizeDesktopPreferences,restoreGroundX}=await import('../src/desktop/preferences.mjs')
 const {defaultWardrobe,MOTION_CONTROLS}=await import('../src/runtime/wardrobe.mjs')
 const {formatBalance}=await import('../src/balance.mjs')
 const {createDesktopLink}=await import('../src/activity.js')
 const file=path.join(dir,'preferences.json'),logs=path.join(dir,'logs')
 fs.mkdirSync(logs,{recursive:true})
 const log=message=>{try{fs.appendFileSync(path.join(logs,'desktop.log'),new Date().toISOString()+' '+message+'\n')}catch{}}
 let saved={}
 try{saved=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch{}
 let prefs=sanitizeDesktopPreferences(saved),paused=false,panel,pet,tray,userHidden=false
 let activity=createDesktopLink({staleMs:4300}),status=activity.snapshot(),notice,ops,zoom=prefs.zoom
 let hover=saved.hover===true,air=hover?saved.air:null
 let anchor=Number.isFinite(saved.anchor)?saved.anchor:null
 const {recoveryGate}=await import('../src/desktop/recovery-gate.mjs')
 const recovery=recoveryGate()
 let motion={id:0},loaded=false,autonomy=saved.autonomy!==false,voice=saved.voiceOptIn===true&&saved.voice===true,bubbles=saved.bubbles!==false,online=false
 const { createLookOptions } = await import("./look-options.mjs");
 let availability = 'off', desired = saved.theme === 'festive' ? 'festive' : 'original'
 let pending = false, restoreStock = false, stopped = false
 let wardrobeInstaller, wardrobeDownload
 function bindWardrobeInstaller(installer) { wardrobeInstaller=installer }
 function setWardrobeDownload(status) { wardrobeDownload=status;send() }
 function syncWardrobe(){
   if(stopped||!pending||!lookOptions.state.ready||lookOptions.state.busy)return
   pending=false
   const appearance=restoreStock||availability!=='ready'?'original':desired
   restoreStock=false
   if(lookOptions.look.appearance===appearance)return
   if(appearance==='original'&&availability==='ready'&&desired==='festive')pending=true
   void lookOptions.choose({shape:lookOptions.look.shape,appearance},true)
 }
 function setWardrobe(value){
   if(availability==='ready'&&value!=='ready')restoreStock=true
   availability=value
   pending=true
   send()
   queueMicrotask(syncWardrobe)
 }
 const lookOptions = createLookOptions({
   shape: prefs.wardrobe.body,
   theme: "original",
   write(target) {
     const nextPrefs = { ...prefs, wardrobe: { ...prefs.wardrobe, body: target.shape } };
     persistLook(nextPrefs, target.appearance);
     desired = target.appearance;
     prefs = nextPrefs;
   },
   onState() { send(); if(pending)queueMicrotask(syncWardrobe); },
   onError() { log("Look update failed."); }
 });
 const { randomBytes } = require("node:crypto");
 function persistLook(nextPrefs, theme) {
   const snapshot = { ...saved, ...nextPrefs, anchor, hover, air, autonomy, voice, voiceOptIn: voice, bubbles, theme };
   const tmp = file + "." + randomBytes(8).toString("hex") + ".tmp";
   let fd = fs.openSync(tmp, "wx");
   try {
     fs.writeFileSync(fd, JSON.stringify(snapshot));
     fs.closeSync(fd);
     fd = undefined;
     fs.renameSync(tmp, file);
   } catch {
     if (fd !== undefined) {
       try { fs.closeSync(fd); } catch { }
     }
     try { fs.unlinkSync(tmp); } catch { }
     throw new Error("persist-look-failed");
   }
 }
 function persist() {
   try {
     persistLook(prefs, desired);
   } catch {
     log("Save failed.");
   }
 }
 const remember=(b)=>{
  if(!b)return
  const mid=b.x+Math.round(b.width/2)
  if(mid!==anchor){anchor=mid;persist()}
 }
 const restore=()=>{
  const w=(screen.getAllDisplays().find(d=>anchor!=null&&anchor>=d.workArea.x&&anchor<d.workArea.x+d.workArea.width)||screen.getPrimaryDisplay()).workArea
  const {width,height}=size(zoom)
  return {width,height,x:restoreGroundX(anchor,w,width),y:w.y+w.height-height}
 }
 function send(){
  if(!panel||panel.isDestroyed()||!loaded)return
  const text=status.connected?({idle:'待机',answering:'回答中',thinking:({deep:'推理输出中',normal:'处理中',waiting:'等待响应'})[status.thinkingPhase]||'思考中',error:'出错'})[status.mode]:'未连接'
  panel.webContents.send('prefs',{status:'DSH '+text+(status.activeCount>1?' ×'+status.activeCount:''),balance:status.connected?formatBalance(status.balance):'',prefs:{...prefs,paused,hover},lookControl:{...lookOptions.state,availability,download:wardrobeDownload}})
 }
 function open(){
  if(!panel||panel.isDestroyed()){
   loaded=false
   panel=new BrowserWindow({show:false,frame:false,transparent:true,resizable:false,skipTaskbar:true,width:320,height:510,alwaysOnTop:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'settings.cjs')}})
   panel.webContents.setWindowOpenHandler(()=>({action:'deny'}))
   panel.webContents.on('will-navigate',event=>event.preventDefault())
   panel.loadURL(new URL('settings.html',ops.url).href).catch(()=>log('设置加载失败'))
  }
  const p=screen.getCursorScreenPoint(),a=screen.getDisplayNearestPoint(p).workArea
  panel.setPosition(Math.round(bounded(p.x+340<a.x+a.width?p.x+18:p.x-338,a.x,a.x+a.width-320)),Math.round(bounded(p.y-58,a.y,a.y+a.height-510)))
  panel.show();send()
 }
 function recover(options){
  if(!pet||pet.isDestroyed()||pet.webContents.isDestroyed())return
  const result=recovery.request(performance.now(),options)
  if(result==='pending')return
  if(result==='limit'){
   log('绘制器一分钟内连续恢复三次，暂停自动重试')
   tray?.displayBalloon({title:'桌宠画面恢复暂停',content:'请在托盘菜单中选择“重新加载画面”。'})
   return
  }
  log('重新加载绘制器');pet.webContents.reloadIgnoringCache()
 }
 function show(){
  userHidden=false;ops.restoreVisible();pet.showInactive()
 }
 function act(key,value){
  if(!pet||pet.isDestroyed())return
  switch(key){
   case 'open':return open()
   case 'ready':loaded=true;return send()
   case 'close':return panel.hide()
   case 'quit':return app.quit()
   case 'recover':return recover()
   case 'refresh':return activity.requestRefresh()
   case 'follow':prefs.mouseFollow.enabled=!prefs.mouseFollow.enabled;break
   case 'radius':prefs=sanitizeDesktopPreferences({mouseFollow:{radius:value}},prefs);break
   case 'host':prefs.quitWithHost=!prefs.quitWithHost;break
   case 'pin':prefs.alwaysOnTop=!prefs.alwaysOnTop;pet.setAlwaysOnTop(prefs.alwaysOnTop);break
   case 'install-wardrobe':
     if (availability==='missing'||availability==='binding')return wardrobeInstaller?.start()
     return
   case 'cancel-wardrobe':return wardrobeInstaller?.cancel()
   case "theme":
     if (availability !== 'ready') return;
     if (value === 'original' && lookOptions.look.appearance === 'original' && !lookOptions.state.busy) {
       desired = 'original'; persist(); send(); return
     }
     return lookOptions.choose({ shape: lookOptions.look.shape, appearance: value });
   case "restore":
     if(lookOptions.state.busy)return
     if(lookOptions.look.appearance==='festive')return lookOptions.choose({shape:lookOptions.look.shape,appearance:'original'})
     prefs.wardrobe=defaultWardrobe()
     lookOptions.setOriginalShape(prefs.wardrobe.body)
     break
   case 'dress':
    if(!value||!Object.hasOwn(prefs.wardrobe,value.key))return
    if (lookOptions.state.busy) { return; }
    if (value.key === "body" && lookOptions.look.appearance==='festive') {
      return lookOptions.choose({ shape: value.value, appearance: 'festive' });
    }
    if (value.key === 'body' && !lookOptions.setOriginalShape(value.value))return
    prefs=sanitizeDesktopPreferences({wardrobe:{...prefs.wardrobe,[value.key]:value.value}},prefs);break
   case 'pause':if(!ops.busy())paused=!paused;break
   case 'auto':paused=false;motion={id:motion.id+1,key:'Auto'};break
   case 'motion':
    if(!MOTION_CONTROLS.some(([id])=>value===id))return
    paused=false;ops.quiet();motion={id:motion.id+1,key:value};break
   case 'hover':hover=!hover;if(!hover){air=null;ops.land()}break
   case 'land':paused=false;ops.land();break
   case 'search':case 'hide':case 'down':paused=false;ops[key]();break
   case 'larger':case 'smaller':case 'reset':{
    const z=key==='reset'?1:bounded(Math.round(100*zoom*(key==='larger'?1.1:1/1.1))/100,.25,3)
    if(z!==zoom&&ops.resize(size(z)))prefs.zoom=zoom=z
    break
   }
   default:return
  }
  persist();send();build()
 }
 function build(){
  if(!tray)return
  const item=(label,key)=>({label,click:()=>act(key)})
  const check=(label,checked,change)=>({label,type:'checkbox',checked,click:i=>{change(i.checked);persist()}})
  tray.setContextMenu(Menu.buildFromTemplate([
   item('R23.1 S4 FINAL RC3 · 设置','open'),{label:'显示',click:show},{label:'隐藏',click:()=>{userHidden=true;pet.hide()}},
   check('置顶',prefs.alwaysOnTop,()=>act('pin')),check('随 DSH 退出',prefs.quitWithHost,()=>act('host')),
   {type:'separator'},check('中文语音朗读',voice,v=>ops.voice(voice=v)),check('显示回复气泡',bubbles,v=>ops.bubbles(bubbles=v)),
   ...native?[]:[check('在线主动搭话（使用 DSH 密钥，可能计费）',online,v=>ops.online(online=v))],
   {label:'清除候选版互动记忆',click:ops.clear},check('自主活动',autonomy,v=>ops.auto(autonomy=v)),
   check('空中松手后悬停',hover,()=>act('hover')),item('落回桌面','land'),
   item('寻找窗沿','search'),item('躲到边缘','hide'),item('跳下 / 出来','down'),
   {type:'separator'},{label:'复制姿态参数',click:async()=>{
    const value=await pet.webContents.executeJavaScript('window.poseSnapshot?.()')
    if(value)clipboard.writeText(JSON.stringify(value,null,2))
   }},{label:'打开候选日志目录',click:()=>shell.openPath(logs)},{label:'重新加载画面',click:()=>recover({manual:true})},item('退出 S4 FINAL RC3','quit')]))
 }
 function attach(window,callbacks){
  pet=window;ops=callbacks;pet.setAlwaysOnTop(prefs.alwaysOnTop)
  if(!qa){ops.auto(autonomy);ops.voice(voice);ops.bubbles(bubbles)}
  ipcMain.on('options',(event,key,value)=>{
   if(event.sender===panel?.webContents||(event.sender===pet.webContents&&['open','recover','larger','smaller'].includes(key)))act(key,value)
  })
  pet.webContents.on('render-process-gone',(_,info)=>{if(info.reason!=='clean-exit')recover({crashed:true})})
  ipcMain.on('perch-ready',event=>{if(event.sender===pet.webContents)recovery.ready()})
  pet.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  pet.webContents.on('will-navigate',event=>event.preventDefault())
  activity.subscribe(s=>{
   if(s.connected!==status.connected)log(s.connected?'DSH 已连接':'DSH 断开')
   status=s;send()
   if(native&&tray){
    const label=!s.connected?'等待 DSH':s.mode==='thinking'?({normal:'处理工具任务',deep:'推理中',waiting:'等待响应'}[s.thinkingPhase]||'思考中'):({idle:'已连接 · 待机',answering:'回复中',error:'任务异常'}[s.mode]||s.mode)
    tray.setToolTip('DeepSeek 酱 · RC3 · '+label+(s.activeCount>1?' ×'+s.activeCount:''))
   }
   if(s.balance?.low&&s.balance.noticeKey!==notice){
    notice=s.balance.noticeKey;tray?.displayBalloon({title:'DeepSeek 酱 · 余额提醒',content:formatBalance(s.balance)})
   }
   if(!s.balance?.low)notice=undefined
   if(s.event==='disconnect'&&prefs.quitWithHost)app.quit()
  })
  if(qa)return
  log('启动 R23.1 S4 FINAL RC3')
  tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'tray.png')).resize({width:16,height:16}))
  tray.setToolTip('DeepSeek 酱 · R23.1 S4 FINAL RC3')
  tray.on('click',open);build()
  for(const [key,action] of [['J','search'],['K','down'],['H','hide']]){
   if(!globalShortcut.register('Ctrl+Alt+'+key,()=>act(action)))globalShortcut.register('Ctrl+Alt+Shift+'+key,()=>act(action))
  }
  powerMonitor.on('resume',()=>{if(!userHidden)show()})
  powerMonitor.on('unlock-screen',()=>{if(!userHidden)show()})
  app.on('second-instance',show)
 }
 return {activity,attach,restore,remember,act,setWardrobe,bindWardrobeInstaller,setWardrobeDownload,get look(){return lookOptions.look},bindLooks:lookOptions.bindLooks,get voiceEnabled(){return voice},get hover(){return hover},get air(){return air},get body(){return prefs.wardrobe.body},
  saveAir(value){if(air!==value){air=value;persist()}},
  get panel(){return panel},get zoom(){return zoom},get paused(){return paused},get adjusting(){return !!panel?.isVisible()},
  get follow(){return prefs.mouseFollow},get hidden(){return userHidden},
  payload:()=>({autonomy:!qa&&autonomy&&!panel?.isVisible(),wardrobe:({ ...prefs.wardrobe, body: lookOptions.renderShape }),mode:status.mode,phase:status.thinkingPhase,motion,paused}),
  close(){stopped=true;activity.dispose();tray?.destroy()}}
}
module.exports={setup,frame,size}

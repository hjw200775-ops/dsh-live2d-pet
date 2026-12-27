const {app,BrowserWindow,screen,ipcMain,globalShortcut,Tray,Menu,nativeImage}=require('electron');
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),readline=require('node:readline');
const [modelFile,arg]=process.argv.slice(2);
const personal=arg==='--personal'||['personalwindow','personaltest'].includes(process.argv[4]);
let companion,petting=false,patUntil=0;
if(personal)app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
const expressive=personal||arg==='--expressive'||['talkwindow','talktest'].includes(process.argv[4]);
const social=expressive||process.argv.includes('--social')||['socialwindow','socialtest'].includes(process.argv[4]);
const refined=social||arg==='--refined'||['mixedtest','mixedwindow'].includes(process.argv[4]);
// One renderer pixel per desktop pixel. Restrict this policy to the R19
// pet process so a WM_DPICHANGED cannot resize the character mid-stroke.
if(refined&&process.platform==='win32')app.commandLine.appendSwitch('force-device-scale-factor','1');
const detailed=refined||arg==='--detail'||['detail','detailtest','windowtest'].includes(process.argv[4]);
const fine=detailed||arg==='--locks'||['locks','locktest','lockseam'].includes(process.argv[4]);
const guard=fine||arg==='--contact'||['contact','contacttest','seamtest'].includes(process.argv[4]);
const joint=guard||arg==='--joint'||['joint','jointtest'].includes(process.argv[4]);
const wrist=joint||arg==='--wrist'||['wrist','wristtest'].includes(process.argv[4]);
const grabbing=wrist||arg==='--grab'||process.argv[4]==='grab';
const qa=arg==='--personal'||arg==='--expressive'||arg==='--social'||arg==='--refined'||arg==='--detail'||arg==='--locks'||arg==='--contact'||arg==='--joint'||arg==='--wrist'||arg==='--fusion'||arg==='--grab'?undefined:arg;
const portraitFile=(grabbing||arg==='--fusion'||process.argv[4]==='fusion')?(process.env.DSH_R231_FACE||path.join(app.getPath('home'),'.dsh/live2d/deepseek-chan/大肥鱼.model3.json')):undefined;
const version=personal?'R23.1':expressive?'R21':social?'R20':refined?'R19':detailed?'R18':fine?'R17':guard?'R16':joint?'R15':wrist?'R14':grabbing?'R13':portraitFile?'R12':'R11';
const live=!!qa&&['dragtest','wristtest','jointtest','contacttest','seamtest','locktest','lockseam','detailtest','mixedtest','socialtest','talktest','personaltest'].includes(process.argv[4]);
const recording=live&&personal&&process.argv.includes('--film');
let recordingGrip='';
const scripted=recording&&process.argv.includes('--window-input')
const pointerTest={x:1130,y:530,down:false}
const readCursor=()=>scripted?{x:pointerTest.x,y:pointerTest.y}:screen.getCursorScreenPoint()

const integrated=require('./integrated.cjs')
const nativeDSH=personal&&!qa&&process.argv.includes('--native-dsh')
let nativeRegistration
const stateDir=qa||process.env.DSH_R231_STATE||path.resolve(__dirname,'../../state')
fs.mkdirSync(stateDir,{recursive:true})
app.setPath('userData',path.join(stateDir,'electron'))
if(!qa&&!app.requestSingleInstanceLock()){app.exit(0);process.exit(0)}
let nativeClosing=false,statusRetry,drawn
function recordLaunch(stage){
 if(!nativeDSH)return
 try{
  const dir=path.join(stateDir,'logs')
  fs.mkdirSync(dir,{recursive:true})
  fs.appendFileSync(path.join(dir,'desktop.log'),new Date().toISOString()+' RC3 '+process.pid+' '+stage+'\n')
 }catch{}
}
function publishDrawState(rendered,attempt=0){
 if(!nativeRegistration||nativeClosing)return
 clearTimeout(statusRetry)
 drawn=rendered
 const target=path.join(stateDir,'native-status.json')
 const tmp=target+'.'+process.pid+'.tmp'
 try{
  fs.writeFileSync(tmp,JSON.stringify({pid:process.pid,full:nativeRegistration.full,rendered}))
  fs.renameSync(tmp,target)
  recordLaunch(rendered?'frame-submitted':'frame-pending')
 }catch(err){
  if(attempt<4)statusRetry=setTimeout(()=>publishDrawState(rendered,attempt+1),60)
  else recordLaunch('status-write-failed '+err.code)
 }
}
let wardrobe;
if(nativeDSH){
 recordLaunch('starting')
 app.on('before-quit',()=>{
  if(wardrobe?.quit.waiting)return;
  nativeClosing=true
  clearTimeout(statusRetry)
  recordLaunch(drawn?'quit':'quit-before-frame')
  nativeRegistration?.release()
 })
 process.on('exit',()=>nativeRegistration?.release())
}
let desk,zoom=()=>desk?.zoom||1
let throwY=0,dragStep,throwX=0,vy=0,previous=0;let pet,tray,server,watch,timer,anchor,drop,ease,target,mode='ground',at=0,b,start,goal,edge=0,front,holdOffset,side=1,auto=true,windows=[],floor,vx=0,lastCursor,button=false,releaseFrames=0;
// Buffer only high-rate QA samples. A synchronous disk write at each
// cursor tick can stall the input loop and distort the measurement.
let samples='';
function flushSamples(){
 if(samples){fs.appendFileSync(path.join(qa,'events.txt'),samples);samples=''}
}
const log=(...v)=>{
 if(!qa)return;
 samples+=JSON.stringify(v)+'\n';
 if(!personal||!['actual','move','fallFrame'].includes(v[0]))flushSamples();
};
const clamp=(v,a,z)=>Math.max(a,Math.min(z,v));
const splitTest=live&&['seamtest','lockseam'].includes(process.argv[4]);
let landingSpan,spaces,lastDisplay,displays=[];
function refreshDisplays(){
 displays=screen.getAllDisplays().map(({id,bounds,workArea,scaleFactor})=>{
   const mid={x:Math.floor(bounds.width/2),y:Math.floor(bounds.height/2)};
   const center=screen.dipToScreenPoint({x:bounds.x+mid.x,y:bounds.y+mid.y});
   return {id,bounds,workArea,scaleFactor,physical:{x:Math.round(center.x-mid.x*scaleFactor),y:Math.round(center.y-mid.y*scaleFactor)}};
 });
 if(social&&qa&&displays.length===1){
   const d=displays[0],half=Math.floor(d.workArea.width/2);
   displays=[0,1].map(i=>{
     const bounds={...d.workArea,x:d.workArea.x+i*half,width:half};
     return {...d,id:i,bounds,workArea:bounds,physical:{x:bounds.x,y:bounds.y}};
   });
   log('simulatedSplit');
 }
 log('displays',displays);
 if(mode==='hover'&&desk?.air&&b){
   const fixed=support.airBounds(desk.air,displays,b);
   if(fixed){b=fixed;saveFeet()}
 }
}
function atCursor(p){
 if(social&&qa)return spaces.displayAt(p,displays)||displays[0];
 const id=screen.getDisplayNearestPoint(p).id;
 return displays.find(d=>d.id===id)||displays[0];
}
function areas(){
 if(!splitTest)return screen.getAllDisplays().map(d=>d.workArea);
 const d=screen.getPrimaryDisplay().workArea,half=Math.floor(d.width/2);
 return [{...d,width:half},{...d,x:d.x+half,width:d.width-half}];
}
function zoneAt(p){
 if(social&&qa)return atCursor(p).workArea;
 if(!splitTest)return screen.getDisplayNearestPoint(p).workArea;
 const parts=areas();
 return parts[Number(p.x>=parts[1].x)];
}
const work=()=>splitTest?zoneAt({x:b.x+b.width/2}):screen.getDisplayMatching(b).workArea;
let lastMove=0,strokeLimit,stroke;
let dialogue,speech,showText=true,readyAt=0;
let observe,pending,flightTime,look,chase;
function notify(type,state){
 if(type!=='motion'&&performance.now()<performingUntil)return;
 const event={version:1,type,state,at:Math.round(performance.now())};
 if(companion)companion.notify(type,state,performance.now());
 else if(type==='greet'||type==='invite')dialogue?.initiate(type,performance.now());
 if(qa&&expressive&&type==='greet'&&mode==='ground'&&!fs.existsSync(path.join(qa,'hello.png'))){
   setTimeout(async()=>{
     log('hello',speech?.mode,speech?.talking,speech?.mouth,await pet.webContents.executeJavaScript("(()=>{const el=document.body.lastElementChild;return [el.tagName,el.textContent.length,getComputedStyle(el).opacity,el.offsetWidth]})()"));
     await pet.webContents.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
     fs.writeFileSync(path.join(qa,'hello.png'),(await pet.webContents.capturePage()).toPNG());
   },personal?1900:240);
 }
 app.emit('pet-behavior',event);log('behavior',event);
}
function depart(action){
 if(mode==='hold'||mode==='rise')return;
 pending=action;
 enter(mode==='sit'?'rise':'fall');
}
function saveFeet(){
 desk.saveAir(support.airAnchor(b,atCursor({x:Math.round(b.x+b.width/2),y:b.y+b.height-1})));
}
function enter(next){
 if(next!=='sit')pan=null;
 if(mode==='hover'&&next!=='hover')desk.saveAir(null);
 if(next==='hover'){
   const d=atCursor({x:Math.round(b.x+b.width/2),y:b.y+b.height-1});
   b=support.airBounds(support.airAnchor(b,d),displays,b);
   saveFeet();
 }
 if(next!==mode)petting=false;
 if(personal&&(next==='ground'||next==='sit'))travelAfter=next==='sit'?56+Math.random()*44:40+Math.random()*24;
 if(next==='hold'||next==='ground'||next==='fall'){
   if(manualSeat)quietUntil=performance.now()+9000;
   manualSeat=undefined;hidden=false;
 }
 if(social){
   if(next==='hold')pending=null;
   notify('motion',next);
 }
 if(guard&&mode==='hold'&&next!=='hold')watch?.stdin.write('stop\n');
 throwY=next==='fall'&&mode==='hold'?vy:0;
 throwX=next==='fall'&&mode==='hold'?vx*128:0;start={...b};at=performance.now();mode=next;log(next,b,edge);
 if(next==='ground')desk?.remember(b);
 if(next==='fall')floor=work().y+work().height-b.height;
}
let unfold=0,taken=0;
let support,pan;
let pickup,placement,manualSeat,hidden=false,blockedAt,returnFrom=1,peekLevel=0,nearEdge=false;
let ledges=[],quietUntil=0;
let performingUntil=0,travelAfter=40+Math.random()*24
ipcMain.on('idle-performance',(event,on)=>{
 if(event.sender===pet?.webContents)performingUntil=on?performance.now()+7000:performance.now()+750
})
function recall(){
 if(mode!=='peek'&&!(mode==='hide'&&hidden))return;
 returnFrom=Math.abs(peekLevel);
 quietUntil=performance.now()+14000;
 enter('return');
}
function supported(now){
 const w=ledges.find(v=>v.id===manualSeat.id);
 manualSeat.margin=support.halfSeat(desk.body,b.width);
 const dest=placement.follow(manualSeat,w,displays);
 if(dest){blockedAt=undefined;return dest}
 // Brief z-order and resize transients should not unseat the character.
 if(w&&now-(blockedAt??=now)<140)return goal;
 return null;
}
let strokeId=0,pressId=0,carry=0,carryGoal=0;
function captureStroke(name,ms){
 const id=strokeId;
 setTimeout(async()=>{
   if(pet.isDestroyed()||id!==strokeId)return;
   const frame=await pet.webContents.capturePage();
   const save=()=>fs.writeFileSync(path.join(qa,(id>1?id+'-':'')+name+ms+'.png'),frame.toPNG());
   // Keep PNG encoding and file writes out of the measured mouse loop.
   if(personal&&mode==='hold')app.once('before-quit',save);
   else save();
 },ms);
}
// Convert an automatic seat into a manual ratio without re-entering
// sit. No reset of the leg clock or the original pressed material point.
function slideSeat(phase,x,y){
 if(phase==='end'){pan=null;return}
 if(mode!=='sit'||!Number.isFinite(x)||!Number.isFinite(y))return;
 const w=ledges.find(v=>v.id===edge);
 if(!w)return;
 if(phase==='start'){
   pan={x,y,id:edge};
   pet.setIgnoreMouseEvents(false);
   return;
 }
 if(phase!=='move'||!pan||pan.id!==edge)return;
 const dx=support.cursorDelta(pan,{x,y},displays);
 pan={id:edge,x,y};
 const seat={id:edge,width:b.width,height:b.height,ratio:manualSeat?.ratio??.54,margin:support.halfSeat(desk.body,b.width)};
 const next=support.slideSeat(seat,w,displays,dx);
 if(!next)return;
 const dest=placement.follow(next,w,displays);
 if(!dest)return;
 manualSeat=next;blockedAt=undefined;
 goal={...dest};b={...dest};
 quietUntil=performance.now()+60000;
 if(live)log('slide',edge,x,y,next.ratio,b.x,b.y,w.spans);
}
function release(contact){
 if(mode!=='hold')return;
 const outside=detailed?spaces.outsideDesktop(b,lastDisplay,displays):[b.x,b.x+b.width-1].some(x=>!(splitTest?areas():screen.getAllDisplays().map(d=>d.bounds)).some(d=>x>=d.x&&x<d.x+d.width&&b.y+b.height/2>=d.y&&b.y+b.height/2<d.y+d.height));
 if(joint&&live&&!recording)for(const ms of [80,180,350,590,1050]){
   captureStroke('release',ms);
 }
 if(personal&&contact){
   const hip={x:b.x+contact.x*zoom(),y:b.y+contact.y*zoom()};
   if(scripted)log('testLedges',ledges,lastCursor);
   const result=placement.choose({hip,b,pointer:lastCursor,windows:ledges,displays,vx,vy,hover:desk.hover&&b.y+b.height<work().y+work().height-4,margin:support.halfSeat(desk.body,b.width)});
   if(live)log('placement',result.kind,hip,vx,vy,result.bounds);
   if(result.kind==='hover')return enter('hover');
   if(result.kind==='sit'){
     manualSeat=result;blockedAt=undefined;edge=result.id;
     goal={...b};quietUntil=performance.now()+60000;
     return enter('sit');
   }
   if(result.kind==='hide'){
     hidden=true;nearEdge=false;side=result.side;goal=result.bounds;
     return enter('hide');
   }
 }
 if(outside&&!personal)hide();
 else{
   enter('fall');
   if(live&&personal){
     const hit=drop(start.y,floor,0,throwY,start.y-work().y).hit;
     log('flight',strokeId,hit,throwY,throwX);
     if(!recording)for(const delay of [90,240])captureStroke('impact'+delay+'-',Math.round(hit*1000)+delay);
   }
 }
}
function hold(on,contact){
 if(!on)return release(contact);
 // A missed pointer-up must not turn the next click into a 100 px
 // mouse jump on the old grip. IPC is ordered per renderer.
 if(personal&&on.pressId&&on.pressId!==pressId&&mode==='hold')release();
 if(!b||mode==='hold')return;
 pressId=on.pressId||0;
 lastCursor=readCursor();
 if(detailed)lastDisplay=atCursor(lastCursor);
 holdOffset=joint&&Number.isFinite(on.x)&&Number.isFinite(on.y)?
   {x:Math.round(on.x*zoom()),y:Math.round(on.y*zoom())}:{x:lastCursor.x-b.x,y:lastCursor.y-b.y};
 // Blend away the small intentional dead zone over the first 85 ms.
 // Subsequent pointer travel is still applied at full speed.
 pickup=personal&&on.fromPat?{
   dx:clamp(lastCursor.x-b.x-holdOffset.x,-24,24),
   dy:clamp(lastCursor.y-b.y-holdOffset.y,-16,16)
 }:null;
 taken=0;unfold=personal?Math.round(clamp(on.unfold||0,-132,132)*zoom()):0;
 carry=0;carryGoal=personal?Math.round(clamp(on.carry||0,0,230)*zoom()):0;
 releaseFrames=0;vx=vy=0;enter('hold');
 if(fine)stroke=strokeLimit(personal);
 if(guard){lastMove=at;watch?.stdin.write('hold\n')}
 if(live){
   strokeId++;
   if(!recording)for(const ms of (wrist?[450,1800,2650,7500]:[600,1800,2650]))captureStroke('drag',ms);
 }
}
function hide(){
 if(personal&&['hide','peek','return'].includes(mode))return;
 if(social&&mode!=='ground'&&mode!=='hold')return depart('hide');
 if(social&&mode==='hold')return;
 const w=work();side=b.x+b.width/2<w.x+w.width/2?-1:1;
 if(personal){
   const available=[side,-side].map(s=>placement.edgeAt({x:w.x+(s>0?w.width:0),y:b.y+b.height*.5},displays,b)).find(Boolean);
   if(!available)return;
   side=available.side;
 }
 goal={...b,x:side<0?w.x:w.x+w.width-b.width,y:clamp(b.y,w.y,w.y+w.height-b.height)};
 enter('hide');
}
function search(manual=false){
 if(mode==='hold')return;
 const p=windows.find(v=>v.clear&&v.id===front)||windows.find(v=>v.clear);
 if(!p){if(!manual)hide();return}
 if(social&&(mode==='sit'||mode==='hover'))return depart('search');
 if(social&&mode!=='ground')return;
 edge=p.id;goal=p.bounds;flightTime=.82+Math.min(1.6,Math.abs(goal.x-b.x)/1800);enter('hop');
}
function lerp(u){
 for(const k of ['x','y','width','height'])b[k]=Math.round(start[k]+(goal[k]-start[k])*u);
}
// Synchronous Windows messages may nest inside a bounds change.
let ticking=false,perchReady=false;
function tick(){
 if(ticking||!perchReady||!pet||pet.isDestroyed())return;
 ticking=true;
 try{updateFrame()}finally{ticking=false}
}
function updateFrame(){
 const now=performance.now();
 if(guard&&mode==='hold'&&now-previous<3){
   if(!personal)return;
   const cursor=readCursor();
   if(cursor.x===lastCursor.x&&cursor.y===lastCursor.y)return;
 }
 const dt=clamp((now-previous)/1000,personal?.001:.004,.04),t=(now-at)/1000;previous=now;
 const standing=mode==='hover'?'ground':mode;
 const hostState=desk?.activity.snapshot();
 speech=dialogue?.frame(now,standing,hostState);
 const autonomous=!pan&&mode!=='hover'&&!desk?.adjusting&&!desk?.paused&&!desk?.hidden&&auto&&!petting&&!hidden&&now>=patUntil&&now>=quietUntil;
 companion?.tick(now,standing,speech,autonomous,hide);
 if(speech)speech.showBubbles=showText;
 if(speech&&!showText)speech.text='';
 let squash=0,peek=0,bend=0,lean=0;
 if(social){
   const sample=qa&&!live&&mode==='ground'&&t<(expressive?3.7:2)?{x:b.x+b.width*.84,y:b.y+62}:readCursor();
   look=observe(dt,standing,sample,b,autonomous&&now>=readyAt,desk?.follow);
 }
 if(mode==='hold'){
   const p=readCursor(),w=zoneAt(p);
   const display=detailed?atCursor(p):null;
   const base=display?spaces.rebase(b,holdOffset,lastDisplay,display):b;
   const prior=display&&lastDisplay.id!==display.id?
     spaces.logicalPoint(spaces.physicalPoint(lastCursor,lastDisplay),display):lastCursor;
   const changed=p.x!==prior.x||p.y!==prior.y;
   const sampleDt=guard&&changed?clamp((now-lastMove)/1000,.004,.04):dt;
   const cap=fine?stroke(prior,p,(now-lastMove)/1000):116;
   if(changed)lastMove=now;
   // Input reports can arrive closer together than the device sampling
   // interval. Only coherent strokes qualify for the larger coalesced-sample limit.
   const followDt=guard&&changed?Math.max(sampleDt,cap/8400):sampleDt;
   // Transfer window-local offset without counting it as pointer speed.
   const slide=Math.min(carryGoal-carry,Math.round(720*dt),Math.max(0,w.y+w.height-base.height-base.y));
   if(slide){
     carry+=slide;holdOffset.y-=slide;
   }
   // Move the screen window and the renderer pin in opposite directions
   // while unfolding a concealed grip. Keep it out of throw velocity.
   const transfer=Math.round(unfold*ease(t/.33))-taken;
   if(transfer){taken+=transfer;holdOffset.x-=transfer}
   const residual=pickup&&t<.085?1-ease(t/.085):0;
   const anchor=residual?{x:Math.round(holdOffset.x+pickup.dx*residual),y:Math.round(holdOffset.y+pickup.dy*residual)}:holdOffset;
   const next=dragStep(base,p,anchor,followDt,w,display?spaces.neighbors(display,displays):areas(),joint,cap);
   // A repeated mouse sample is not a sudden stop.
   const dx=next.x-base.x-transfer,dy=next.y-base.y-slide;
   if(!guard||changed||dx||dy||now-lastMove>20){
     const alpha=1-Math.exp(-sampleDt*22);
     vx+=alpha*(clamp(dx/sampleDt/1500,-1,1)-vx);
     vy+=alpha*(clamp(dy/sampleDt/1500,-1,1)-vy);
   }
   if(live)log('move',now,p.x,p.y,next.x,next.y,vx,vy,w.x);
   Object.assign(b,next);lastCursor=p;lastDisplay=display;
   if(scripted?pointerTest.down:button)releaseFrames=0;
   else if((!qa||live)&&watch&&t>.3){
     releaseFrames+=guard?dt:1;
     if(releaseFrames>=(guard ? .15 : 10))release();
   }
 }else if(mode==='fall'){
   const f=drop(start.y,floor,t,personal?throwY:undefined,start.y-work().y);
   const zone=guard?landingSpan(work(),areas(),start.height):screen.getDisplayMatching(start).workArea;
   const end=clamp(start.x+throwX,zone.x,zone.x+zone.width-start.width);
   const inside=clamp(start.x,zone.x,zone.x+zone.width-start.width);
   b.x=Math.round(personal?start.x+(inside-start.x)*ease(t/.32)+(end-inside)*f.drift:
     start.x+(end-start.x)*(1-Math.exp(-8*t)));
   b.y=social&&start.y>floor?Math.round(start.y+(floor-start.y)*ease(t/.3)):Math.round(f.y);
   squash=f.squash;
   if(social){bend=personal?0:squash;lean=throwX/160*Math.exp(-5*t)}
   if(f.done){
     enter('ground');
     const next=pending;pending=null;
     if(next==='hide')hide();
     if(next==='search')search(true);
   }
 }else if(mode==='ground'){
   if(autonomous&&(!personal||t>travelAfter&&now>performingUntil)&&!speech?.busy&&(!expressive||now>readyAt+2400)&&t>(speech?.seekDelay||4)&&(!social||t>7||look.nod<.01))search();
 }else if(mode==='rise'){
   const found=manualSeat?{bounds:supported(now)}:windows.find(v=>v.id===edge);
   if(!found?.bounds)enter('fall');
   else{
     const arc=ease(t/.68);
     const y=found.bounds.y-Math.round(Math.min(54,Math.max(0,found.bounds.y-work().y))*arc);
     b=chase(b,{...found.bounds,y},dt);
     bend=.45*Math.sin(Math.PI*arc);
     if(t>=.68)enter('fall');
   }
 }else if(mode==='hop'||mode==='sit'){
   const found=manualSeat?{bounds:supported(now)}:windows.find(v=>v.id===edge);
   if(!found?.bounds)enter('fall');
   else{
     goal=manualSeat?.kind==='sit'&&t<.55?Object.fromEntries(Object.keys(start).map(k=>[k,start[k]+(found.bounds[k]-start[k])*ease(t/.55)])):
       social?chase(goal,found.bounds,dt):found.bounds;
     if(mode==='hop'){
       if(social){
         const wind=.24,duration=flightTime;
         const u=clamp((t-wind)/duration,0,1);
         bend=t<wind?Math.sin(Math.PI*t/wind):.65*Math.sin(Math.PI*u);
         lean=Math.tanh((goal.x-start.x)/380)*Math.sin(Math.PI*u);
         lerp(ease(u));b.y-=Math.round(64*Math.sin(Math.PI*u)**2);
         if(u>=1)enter('sit');
       }else{
       const duration=Math.min(1.65,.72+Math.abs(goal.x-start.x)/2250);lerp(ease(t/duration));b.y-=Math.round(52*Math.sin(Math.PI*clamp(t/duration,0,1)));
       if(t>=duration)enter('sit');
       }
     }else{
       b=social?goal:detailed?spaces.followSeat(b,goal,dt):{...goal};
       if(autonomous&&!speech?.busy&&(personal?t>travelAfter&&now>performingUntil:t>45))hide();
     }
   }
 }else if(mode==='hide'&&hidden){
   const u=ease(t/.72);
   lerp(u);
   peek=side*.568*u;
   lean=side*.45*Math.sin(Math.PI*u);
   if(t>=.72)enter('peek');
 }else if(mode==='hide'){
   const travel=social?Math.max(1.1,Math.abs(goal.x-start.x)/980):1.1;
   lerp(ease(t/travel));
   if(social){
     const u=clamp(t/travel,0,1);
     lean=side*Math.sin(Math.PI*u);
     bend=.42*Math.sin(Math.PI*u)*Math.sin(t*10)**2;
   }
   peek=side*(personal?.568:1)*ease((t-travel+.5)/.75);
   if(t>travel+.55)enter('peek');
 }else if(mode==='peek'){
   const p=readCursor(),x=b.x+(side>0?b.width:0);
   nearEdge=Math.hypot(p.x-x,p.y-b.y-b.height*.27)<(nearEdge?125:99);
   peek=side*placement.peekAmount(t,nearEdge,hidden||personal);
   if(!hidden&&t>4.8)recall();
 }else if(mode==='return'){
   const glance=Math.min(.44,returnFrom);
   peek=side*(returnFrom+(glance-returnFrom)*ease(t/.34)-glance*ease((t-.44)/.63));
   if(t>1.16)enter('fall');
 }
 peekLevel=peek;
 b.x=Math.round(b.x);b.y=Math.round(b.y);
 const old=pet.getBounds();
 // Keep the logical desktop bounds unchanged. The wrist pivot can put the
 // feet below the old viewport and the free hand beyond either side.
 const frame=desk?integrated.frame(b,zoom()):wrist?{x:b.x-110,y:b.y,width:b.width+220,height:b.height+250}:b;
 if(Object.keys(frame).some(k=>frame[k]!==old[k])){
   pet.setBounds(frame,false);
   if(refined){
     const res=pet.getBounds();
     if(res.width!==frame.width||res.height!==frame.height)pet.setBounds(frame,false);
   }
 }
 if(live&&guard&&mode==='fall')log('fallFrame',now,b.x,b.y,squash);
 if(live&&joint&&mode==='hold'){
   const actual=pet.getBounds();
   log('actual',now,lastCursor.x,lastCursor.y,actual.x+110,actual.y,holdOffset.x,holdOffset.y);
 }
 const zone=wrist&&mode==='hold'?work():null;
 if(speech&&desk){
   const area=zone||work();
   const {mood,bond}=companion.context();
   speech.touchContext={mood,bond,seat:mode==='sit',expression:speech.mood};
   speech.insets=[area.x-frame.x,frame.x+frame.width-area.x-area.width,area.y-frame.y].map(x=>Math.max(0,x));
 }
 const cursor=readCursor();pet.webContents.send('perch',{desktop:desk?.payload(),taken:taken/zoom(),edgeSide:personal&&mode==='peek'?side:0,sliding:hidden&&mode==='hide',speech,carry:carry/zoom(),pressId,signal:social?{...look,bend,lean}:undefined,stage:desk?{width:483,height:720}:refined?{width:frame.width,height:frame.height}:undefined,room:zone?Math.max(0,zone.y+zone.height-b.y-b.height)/zoom():null,pointer:[(cursor.x-frame.x)/zoom(),(cursor.y-frame.y)/zoom()],remaining:mode==='fall'?(floor-b.y)/Math.max(1,floor-start.y):1,state:standing,squash,peek,vx:mode==='hold'?vx:0,vy:mode==='hold'?vy:0});
}
function begin(){
 const w=screen.getPrimaryDisplay().workArea;
 b=desk?desk.restore():{x:w.x+w.width-330,y:w.y+w.height-470,width:263,height:470};
 if(expressive)readyAt=performance.now()+1800;
 const saved=desk?.hover&&support.airBounds(desk.air,displays,b);
 if(saved)b=saved;
 pet.setBounds(desk?integrated.frame(b,zoom()):refined?{...b,x:b.x-110,width:b.width+220,height:b.height+250}:b);pet.showInactive();enter(saved?'hover':'ground');
 watch=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(__dirname,'edges.ps1'),String(pet.getNativeWindowHandle().readUInt32LE()),personal?'direct':guard?'contact':'normal',scripted?String(process.pid):'0'],{windowsHide:true});
 watch.stdin.on('error',e=>log('timer',e.message));
 watch.stderr.on('data',s=>log('watch',s.toString().slice(0,200)));
 watch.on('error',e=>log(e.message));
 watch.on('exit',()=>{ledges=[];windows=[];watch=null});
 readline.createInterface({input:watch.stdout}).on('line',line=>{
   if(line==='tick'){if(mode==='hold')tick();return}
   const [head,...rows]=line.split('|');[front,button]=head.split(' ').map(Number);
   if(personal){
     ledges=[];
     for(const row of rows){
       const [id,x,y,right,bottom,clear,...ends]=row.trim().split(' ').map(Number);
       if(qa&&(target?.isDestroyed()||id!==target?.getNativeWindowHandle().readUInt32LE()))continue;
       const spans=[];
       for(let i=0;i+1<ends.length;i+=2)spans.push([ends[i],ends[i+1]]);
       ledges.push({id,x,y,width:right-x,height:bottom-y,spans,clear});
     }
   }
   windows=personal?ledges.map(w=>({
     id:w.id,clear:w.clear,bounds:placement.automaticSeat(w,displays,b,support.halfSeat(desk.body,b.width))
   })).filter(v=>v.bounds):rows.map(row=>{
     const [id,x,y,right,bottom,clear]=row.split(' ').map(Number);
     if(detailed)return {id,clear,bounds:spaces.windowSeat({x,y,width:right-x,height:bottom-y},displays,anchor)};
     const p=screen.screenToDipPoint({x,y}),q=screen.screenToDipPoint({x:right,y:bottom});
     return {id,clear,bounds:anchor({...p,width:q.x-p.x,height:q.y-p.y},screen.getDisplayNearestPoint(p).workArea)};
   }).filter(v=>v.bounds&&(!qa||(!target?.isDestroyed()&&v.id===target?.getNativeWindowHandle().readUInt32LE())));
 });
 // Respond to native pointer movement without waiting for the next
 // polling interval. Coalesce move notifications from the window itself
 // and never change window geometry inside a Windows message callback.
 if(personal&&process.platform==='win32'){
   // The helper only signals movement. Read the latest DIP coordinates
   // here, using exactly the same constraints as the periodic fallback.
   pet.hookWindowMessage(0x8229,()=>{
     if(mode!=='hold'||ticking)return;
     const p=readCursor();
     if(p.x!==lastCursor.x||p.y!==lastCursor.y)tick();
   });
   let queued=false;
   pet.hookWindowMessage(0x0200,()=>{
     if(queued||mode!=='hold')return;
     queued=true;
     setImmediate(()=>{
       queued=false;
       if(mode!=='hold'||pet.isDestroyed())return;
       const p=readCursor();
       if(p.x!==lastCursor.x||p.y!==lastCursor.y)tick();
     });
   });
 }
 timer=setInterval(tick,8);
 if(qa&&process.argv.includes('--integration-check')){
   auto=false;
   require('../tools/integration-check.cjs')({pet,desk,dir:qa,register:v=>target=v,
    snapshot:()=>({mode,b,frame:pet.getBounds(),status:desk.activity.snapshot(),zoom:zoom()}),
    place:()=>{const dest=windows.find(w=>w.clear);if(!dest)throw Error('Missing ledge');search(true)},
    hide,recall,down:()=>depart(null)}).catch(e=>{log(e.stack);app.quit()})
   return
 }
 if(recording){
   auto=false;
   log('handle',pet.getNativeWindowHandle().readUInt32LE(),screen.getAllDisplays().length);
   if(scripted){
     require(process.argv.includes('--scales')?'../../scales.cjs':process.argv.includes('--soak')?'../../soak.cjs':process.argv.includes('--s1')?'../../session.cjs':'../tools/window-input.cjs')({pet,desk,dialogue,dir:qa,p:pointerTest,register:v=>target=v,
       state:()=>({state:mode,id:strokeId,grip:recordingGrip,peek:peekLevel})}).catch(e=>{log(e.stack);app.quit()});
     return
   }
   if(process.argv.includes('--pat-check')){
     require('../tools/pat-session.cjs')({pet,dir:qa,area:w,
       register:v=>{target=v},seek:()=>search(true),hide,
       state:()=>({state:mode,id:strokeId,carry,grip:recordingGrip,peek:peekLevel})})
       .catch(e=>{log(e.stack);app.quit()});
     return;
   }
   const stop=require('../tools/record-window.cjs')(pet,qa,()=>({state:mode,grip:recordingGrip,id:strokeId,carry}));
   setTimeout(async()=>{await stop();app.quit()},20500);
 }else if(live){auto=false;if(splitTest)log('testAreas',areas());setTimeout(async()=>{log('bounds',pet.getBounds());fs.writeFileSync(path.join(qa,'idle.png'),(await pet.webContents.capturePage()).toPNG())},1200);log('handle',pet.getNativeWindowHandle().readUInt32LE(),screen.getAllDisplays().length);setTimeout(()=>app.quit(),personal?21500:16000)}else if(qa)test().catch(e=>{log(e.stack);app.quit()});
}

const wait=t=>new Promise(r=>setTimeout(r,t));
async function test(){
 const w=social?displays.find(d=>d.bounds.x===0).workArea:screen.getPrimaryDisplay().workArea;
 const crossing=['windowtest','mixedwindow','socialwindow','talkwindow','personalwindow'].includes(process.argv[4]);
 target=new BrowserWindow({width:620,height:360,x:w.x+(crossing?w.width-950:120),y:w.y+370,title:version,alwaysOnTop:true,autoHideMenuBar:true,show:false,focusable:!crossing});
 await target.loadURL('data:text/html,<body style="background:%23dce7fe">'+version+'</body>');
 target.showInactive();target.moveTop();
 const snap=async name=>{fs.writeFileSync(path.join(qa,name+'.png'),(await pet.webContents.capturePage()).toPNG());log('frame',name,mode,speech?.mood,speech?.talking)};
 if(crossing){
   const peer=displays.find(d=>d.workArea.x>=w.x+w.width);
   if(!peer)throw Error('No adjacent right monitor');
   auto=false;
   for(let i=0;i<55&&!windows.some(v=>v.clear);i++)await wait(100);
   if(social){
     auto=true;
     if(expressive){
       for(let i=0;i<45&&!speech?.talking;i++)await wait(50);
       await wait(240);
     }else await wait(950);
     await snap('gaze');
     for(let i=0;i<100&&mode!=='sit';i++){await wait(100);if(mode==='hop'&&performance.now()-at>550&&!fs.existsSync(path.join(qa,'jump.png')))await snap('jump')}
     await wait(1450);
   }else{search(true);await wait(2700)}
   log('handles',pet.getNativeWindowHandle().readUInt32LE(),target.getNativeWindowHandle().readUInt32LE());
   const record=async name=>{
     await snap(name);
     log('seatCheck',name,mode,pet.getBounds(),target.getBounds(),windows.find(v=>v.id===edge)?.bounds);
   };
   await record('primary');
   if(expressive){
     for(const [ms,name] of [[550,'thinking'],[850,'happy'],[1550,'shy'],[1000,'sad']]){
       await wait(ms);await snap(name);
     }
   }
   const pos=target.getBounds(),end=peer.workArea.x+Math.min(380,peer.workArea.width-640);
   for(let i=1;i<=72;i++){
     target.setPosition(Math.round(pos.x+(end-pos.x)*ease(i/72)),pos.y,false);
     await wait(24);
   }
   await wait(650);await record('secondary');
   target.minimize();await wait(1750);await record('minimized');
   if(personal){
     companion.ingest({mode:'idle',mood:'happy',serial:77,text:'太好啦！'},performance.now(),mode);
     for(let i=0;i<150&&!speech.jump;i++)await wait(50);
     await wait(340);await snap('joy');
     companion.ingest({mode:'idle',mood:'shy',serial:78,text:'有点害羞。'},performance.now(),mode);
     for(let i=0;i<180&&mode!=='peek';i++)await wait(70);
     await wait(1400);await snap('bashful');
     auto=false;
     for(let i=0;i<80&&mode!=='ground';i++)await wait(100);
   }
   if(social){
     auto=false;target.restore();target.showInactive();await wait(800);
     search(true);await wait(3200);await snap('resit');
     hide();await wait(370);await snap('rise');
     for(let i=0;i<100&&mode!=='peek';i++)await wait(100);
     await wait(1600);await snap('peek');
     await wait(5100);await snap('returned');
   }
   target.destroy();app.quit();return;
 }
 await wait(7800);await snap('sit');
 const mouse=type=>pet.webContents.sendInputEvent({type,button:'left',clickCount:1,x:Math.round(b.width*.5)+(wrist?110:0),y:Math.round(b.height*.26)});
 mouse('mouseDown');await wait(850);await snap('lift');
 mouse('mouseUp');await wait(200);await snap('drop');
 await wait(1400);await snap('ground');
 hide();await wait(3250);await snap('peek');
 await wait(4900);await snap('return');
 if(grabbing){
   auto=false;
   for(const [kind,x,y] of [['head',.5,.234],['collar',.5,.315],['left',.343,.437],['right',.657,.437],...(wrist?[['wristL',.29,.501],['wristR',.71,.501]]:[])]){
     const input=type=>pet.webContents.sendInputEvent({type,button:'left',clickCount:1,x:Math.round(b.width*x)+(wrist?110:0),y:Math.round(b.height*y)});
     input('mouseDown');await wait(800);await snap(kind);
     input('mouseUp');await wait(950);
   }
 }
 app.quit();
}
app.whenReady().then(async()=>{
 support=await import('../src/runtime/support.mjs');
 placement=await import('../src/runtime/placement.mjs');
 if(social){
   const behavior=await import('../src/runtime/behavior.mjs');
   observe=behavior.attention(notify);chase=behavior.chase;
 }
 if(detailed){
   spaces=await import('../src/runtime/screens.mjs');
   refreshDisplays();
   for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,refreshDisplays);
 }
 if(guard)({landingSpan}=await import('../src/runtime/contact.mjs'));
 ({dragStep,strokeLimit}=await import('../src/runtime/lift.mjs'));
 ({anchor,drop}=await import('../src/runtime/perch.mjs'));
 if(social){
   const fit=anchor;
   anchor=(rect,work)=>fit(rect,work,470);
 }
 ({ease}=await import('../src/runtime/seat.mjs'));
 const {startViewer}=await import('../src/viewer-server.js');
 if(expressive)dialogue=(await import('../src/runtime/dialogue.mjs')).conversation();
 if(personal)desk=await integrated.setup(stateDir,!!qa,nativeDSH);
 const bridgeFile=expressive?path.join(stateDir,personal?'r22-dialogue.json':'r21-dialogue.json'):undefined;
 if(personal){
   const {personality}=await import('../src/runtime/personality.mjs');
   const file=path.join(path.dirname(bridgeFile),'r22-memory.json');
   let saved;
   try{saved=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
   companion=require('./companion.cjs')({profile:personality(saved),fresh:personality,file,dialogue,log,mute:!!qa,
     send:value=>{if(pet&&!pet.isDestroyed())pet.webContents.send('voice',value)}});
   ipcMain.on('voice-ended',(_,id)=>companion.ended(id));
 }
 wardrobe=personal&&!qa?await require('./boot-coats.cjs').createWardrobe({
   app, desk, ipcMain, stateDir, portraitFile,
   coreFile:process.env.DSH_R231_CORE||path.join(app.getPath('home'),'.dsh/live2d/live2dcubismcore.min.js')
 }):null
 server=await startViewer({wardrobe:wardrobe?.gate,wardrobeDir:wardrobe?.root,bridgeFile,activity:desk?.activity,multiplex:!!desk,nativeDSH,persona:()=>nativeDSH?undefined:companion?.context(),onDialogue:expressive?input=>{
   if(input.activityOnly)dialogue.ingest(input,performance.now());
   else if(companion)companion.ingest(input,performance.now(),mode);else dialogue.ingest(input,performance.now());
   if(qa)log('dialogue',input.mode,input.mood);
 }:undefined,modelFile,portraitFile,coreFile:process.env.DSH_R231_CORE||path.join(app.getPath('home'),'.dsh/live2d/live2dcubismcore.min.js'),seatPreview:true});
 if(server.error)throw Error(server.error);
 if(nativeDSH){
   const dir=process.env.RC3_TEST_HOME?path.join(stateDir,'test-home','.dsh','live2d'):path.join(app.getPath('home'),'.dsh','live2d')
   try{
     nativeRegistration=require('./native-link.cjs').register(dir,bridgeFile)
     publishDrawState(false)
   }catch{
     fs.writeFileSync(path.join(stateDir,'native-status.json'),JSON.stringify({pid:process.pid,error:true}))
     app.quit();return
   }
 }
 pet=new BrowserWindow({width:300,height:530,frame:false,transparent:true,show:false,skipTaskbar:true,focusable:false,alwaysOnTop:true,hasShadow:false,webPreferences:{preload:path.join(__dirname,'roam-preload.cjs'),backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});
 pet.setIgnoreMouseEvents(true,{forward:true});
 pet.webContents.on('console-message',(_,level,msg)=>{if(recording&&/^grab:(head|collar|left|right|body)$/.test(msg))recordingGrip=msg.slice(5);
   if(level>=3||msg.startsWith('grab:'))log(msg.slice(0,160))});
 // Start each renderer generation with the same initialization order.
 const suspendFrames=()=>{
   perchReady=false
   if(nativeDSH&&drawn!==false)publishDrawState(false)
 }
 pet.webContents.on('render-process-gone',(_,info)=>{
   suspendFrames()
   recordLaunch('renderer-gone '+info.reason+' '+info.exitCode)
 })
 pet.webContents.on('did-start-navigation',(_event,_url,inPlace,main)=>{if(main&&!inPlace)suspendFrames()})
 if(nativeDSH)ipcMain.on('perch-rendered',event=>{
   if(event.sender!==pet.webContents||event.senderFrame!==pet.webContents.mainFrame||!perchReady)return
   publishDrawState(true)
 })
 ipcMain.on('perch-ready',event=>{
  if(event.sender!==pet.webContents)return
  perchReady=true
  if(!timer)begin()
  else {if(mode==='hold')release();pressId=0;petting=false;pan=null;pet.setIgnoreMouseEvents(true,{forward:true})}
 });
 if(personal)ipcMain.on('slide-seat',(event,...args)=>{if(event.sender===pet.webContents)slideSeat(...args)});
 if(personal)ipcMain.on('pat',(event,type)=>{
   if(event.sender!==pet.webContents||!['ground','sit','hover'].includes(mode))return;
   if(type==='start'){
     petting=true;
     pet.setIgnoreMouseEvents(false);
   }else if(petting){
     petting=false;
     patUntil=performance.now()+1050;
     if(['hold','stroke','rub'].includes(type))companion.pat(speech?.busy);
   }
   if(live)log('pat',type,mode);
 });
 ipcMain.on('body-hit',(_,on)=>{if(live)log('hit',on);if(!pan&&!petting&&mode!=='hold')pet.setIgnoreMouseEvents(!on,{forward:true})});
 ipcMain.on('hold',(event,on,contact)=>{if(event.sender===pet.webContents)hold(on,contact)});
 if(personal)ipcMain.on('recall',event=>{if(event.sender===pet.webContents)recall()});
 if(desk){
  desk.attach(pet,{url:server.url,voice:v=>companion.toggle(v),bubbles:v=>showText=v,
   online:v=>companion.online(v),clear:()=>companion.reset(),auto:v=>auto=v,
   quiet:()=>quietUntil=performance.now()+10000,busy:()=>petting||mode==='hold',
   land:()=>{if(mode==='hover'){quietUntil=performance.now()+14000;depart(null)}},
   search:()=>search(true),hide,down:()=>mode==='peek'?recall():depart(null),
   restoreVisible(){
    if(!b)return
    if(mode==='peek')recall()
    if(!displays.some(d=>b.x+b.width>d.workArea.x&&b.x<d.workArea.x+d.workArea.width&&b.y+b.height>d.workArea.y&&b.y<d.workArea.y+d.workArea.height)){
     b=desk.restore();enter('ground')
    }
   },
   resize(dim){
    if(!b||pan||petting||!['sit','ground','peek','hover'].includes(mode))return false
    if(mode==='hover'){
     b=support.airBounds(desk.air,displays,dim);saveFeet();return true
    }
    const area=work(),seat=mode==='sit'
    if(seat){
     const ledge=ledges.find(v=>v.id===edge)
     const next={...(manualSeat||{id:edge,ratio:.54}),...dim,margin:support.halfSeat(desk.body,dim.width)}
     const dest=placement.follow(next,ledge,displays)
     if(!dest)return false
     manualSeat=next;b={...dest};start={...dest};goal={...dest}
    }else{
     const x=mode==='peek'?area.x+(side>0?area.width-dim.width:0):b.x+(b.width-dim.width)/2
     b={...dim,x:Math.round(clamp(x,area.x,area.x+area.width-dim.width)),
       y:Math.round(Math.min(area.y+area.height-dim.height,mode==='peek'?b.y:area.y+area.height))}
     start={...b};goal={...b}
     if(mode==='ground')desk.remember(b)
    }
    return true
   }})
 }else if(!qa){
 tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'tray.png')).resize({width:16,height:16}));
 tray.setToolTip(`DeepSeek 酱 ${version} · 轻放窗沿或屏幕两侧`);
 const down=()=>{if(personal&&mode==='peek')return recall();if(social)return depart(null);if(mode!=='hold')enter('fall')};
 tray.setContextMenu(Menu.buildFromTemplate([...(personal?[
   {label:'中文语音朗读',type:'checkbox',checked:false,click:i=>companion.toggle(i.checked)},
   {label:'在线主动搭话（使用 DSH 密钥，可能计费）',type:'checkbox',checked:false,click:i=>companion.online(i.checked)},
   {label:'清除互动记忆',click:()=>companion.reset()}
 ]:[]),...(expressive?[{label:'显示回复气泡',type:'checkbox',checked:true,click:item=>{showText=item.checked}}]:[]),{label:'自主活动',type:'checkbox',checked:true,click:item=>{auto=item.checked}},{label:'寻找窗沿',click:()=>search(true)},{label:'躲到边缘',click:hide},{label:'跳下',click:down},{label:`退出 ${version}`,click:()=>app.quit()}]));
 globalShortcut.register('Ctrl+Alt+J',()=>search(true));
 globalShortcut.register('Ctrl+Alt+K',down);
 globalShortcut.register('Ctrl+Alt+H',hide);
 }
 const suffix=(grabbing?'-grab':'')+(wrist?'-wrist':'')+(joint?'-joint':'')+(guard?'-contact':'')+(fine?'-locks':'')+(detailed?'-detail':'')+(refined?'-refined':'')+(social?'-social':'')+(expressive?'-expressive':'')+(personal?'-personal':'')+(desk?.voiceEnabled?'-voice':'')+(qa&&refined?'-measure':'');
 if(wardrobe)await wardrobe.boot(pet,server.url,suffix,server.coatURL);else await pet.loadURL(server.url+suffix);
}).catch(e=>{recordLaunch('startup-failed');log(e.stack);console.error(e);app.quit()});
app.on('before-quit',()=>{if(wardrobe?.quit.waiting)return;flushSamples();desk?.close();companion?.close();clearInterval(timer);watch?.kill();globalShortcut.unregisterAll();tray?.destroy();server?.close()});

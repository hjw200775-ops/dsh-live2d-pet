const {spawn}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
module.exports=function({profile,fresh,file,dialogue,send,log,mute}){
 let committed;
 let online=false,enabled=false,pending,worker,id=0,voice='',feedback,settle,reminder=0,jump=-1e5;
 function remember(type,mood){
   profile.remember(type,mood);
   try{
     fs.writeFileSync(file+'.tmp',JSON.stringify(profile.snapshot()));
     fs.renameSync(file+'.tmp',file);
   }catch{log('memory-unavailable')}
 }
 function cancel(){
   clearTimeout(settle);worker?.kill();worker=null;id++;
   if(voice)send(null);
   voice='';
 }
 function speak(text){
   cancel();if(!enabled||!text)return;
   const token=id;voice=text;
   const p=worker=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(__dirname,'voice.ps1')],{windowsHide:true,timeout:10000});
   let wav='';
   p.stdin.on('error',()=>{});p.stdout.on('data',b=>wav+=b);
   p.on('error',()=>{if(token===id)cancel()});
   p.on('close',code=>{
     if(token!==id)return;
     worker=null;
     if(code||!wav.startsWith('UklG'))return cancel();
     // Decode in Node once. Send only the exact PCM file bytes over IPC.
     const bytes=Buffer.from(wav.trim(),'base64');
     const data=bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:
       bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
     send({wav:data,mute,id:token});
     settle=setTimeout(cancel,30000);
   });
   p.stdin.end(Buffer.from(text).toString('base64')+'\n');
 }
 function initiate(type,now,line){
   const before=dialogue.frame(now,'ground');
   if(before.busy||before.text)return;
   dialogue.initiate(type,now,line||profile.line(type));
   const reply=dialogue.frame(now,'ground');
   if(reply.mode==='local'){remember(type,reply.mood);speak(reply.text)}
 }
 return {
   toggle(value){enabled=value;if(!enabled)cancel()},
   online(value){online=value;if(!online)pending=null},
   pat(busy){remember('pat',busy||voice?undefined:'happy')},
   reset(){profile=fresh();remember()},
   context(){return {...profile.context(),generate:!!pending,id:pending?.id}},
   ended(token){if(id===token)cancel()},
   notify(type,state,now){
     if(type==='motion'){
       if(!['ground','sit','peek'].includes(state)){pending=null;cancel()}
       if(state==='hold')feedback=null;
       if(['hold','sit','return'].includes(state))remember(state);
     }else if(now>=reminder&&!voice&&!pending&&!dialogue.frame(now,state).busy){
       reminder=now+60000;
       if(online)pending={type,id:Date.now(),until:now+10000};
       else initiate(type,now);
     }
   },
   ingest(input,now,state){
     if(input.cancelled===true&&input.mode==='idle'){
       // Let a user stop settle without an immediate autonomous invitation.
       reminder=Math.max(reminder,now+15000);
       pending=feedback=null;cancel();dialogue.ingest(input,now);return;
     }
     if(input.generated){
       if(pending?.id===input.generated){initiate(pending.type,now,input.text);pending=null}
       return;
     }
     // A turn can stream many cumulative excerpts. Only a final status
     // should schedule local speech or write a reply to memory.
     const key=input.mode==='idle'&&input.text&&input.serial!=null?
       JSON.stringify([input.serial,input.last,input.text]):null;
     if(key&&key===committed)return;
     pending=null;cancel();dialogue.ingest(input,now);
     if(input.disconnected){feedback=null;return}
     if(input.mode==='answering'){feedback=null;return}
     if(input.mode==='thinking'){feedback=null;return}
     if(input.mode==='error'){remember(null,'sad');feedback=null;return}
     if(!input.text)return;
     clearTimeout(settle);
     settle=setTimeout(()=>{
       committed=key;remember('reply',input.mood);
       feedback={mood:input.mood,until:performance.now()+18000};
       if(['ground','sit'].includes(state))speak(input.text);
     },50);
   },
   tick(now,state,speech,auto,hide){
     if(pending)speech.busy=true;
     if(pending&&now>pending.until){initiate(pending.type,now);pending=null}
     const safe=state==='ground'||state==='sit';
     const saved=profile.snapshot();
     if((safe||state==='peek')&&speech.mode==='idle'&&!speech.text){speech.mood=saved.mood;speech.intensity=saved.intensity}
     if(voice&&(safe||state==='peek')){speech.text=voice;speech.busy=true}
     speech.personal=true;speech.audio=enabled;
     if(feedback&&now>feedback.until)feedback=null;
     if(auto&&safe&&!speech.busy&&feedback){
       const mood=feedback.mood;feedback=null;
       if(mood==='shy'){log('gesture','shy');hide()}
       if(mood==='happy'&&state==='ground'){jump=now;log('gesture','happy')}
     }
     const u=(now-jump)/850;
     if(state!=='ground')jump=-1e5;
     if(state==='ground'&&u>=0&&u<1){
       speech.busy=true;speech.jump=Math.sin(Math.PI*u)**2;
     }
   },
   close:cancel
 };
};

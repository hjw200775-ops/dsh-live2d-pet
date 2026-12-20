import {readFile} from 'node:fs/promises';

const moods=['happy','curious','shy','sad','angry','surprised','calm'];
export function emotion(text,explicit){
 if(moods.includes(explicit))return explicit;
 if(/抱歉|遗憾|难过|失败|sorry|😢/iu.test(text))return 'sad';
 if(/生气|愤怒|😠/u.test(text))return 'angry';
 if(/害羞|不好意思|☺/u.test(text))return 'shy';
 if(/惊讶|居然|哇|😮/u.test(text))return 'surprised';
 if(/[?？]|好奇/u.test(text))return 'curious';
 if(/开心|太好|完成|成功|喜欢|谢谢|😊/u.test(text))return 'happy';
 return 'calm';
}

// Keep only a rolling excerpt of visible assistant output. No prompts,
// reasoning, tool arguments, session identifiers or errors leave DSH.
export function dialogueStream(){
 let owner,letters=[],serial=0,mode='idle',mood='calm',last=0;
 return (event,p,now=Date.now())=>{
   const id=p?.agent?.id,frame=p?.frame,chunk=frame?.chunk;
   if(typeof id!=='string')return;
   if(event==='agent/status'&&p.status==='running'||event==='agent/assistant-stream'&&frame?.type==='start'){
     owner=id;letters=[];mode='thinking';mood='curious';
   }else if(owner!==id)return;
   else if(event==='agent/error'||chunk?.type==='finish'&&chunk.reason?.kind==='error'){
     mode='error';mood='sad';letters=[];owner=undefined;
   }else if(mode==='answering' && event==='agent/assistant-stream' &&
            ['tool-call-delta','reasoning-delta'].includes(chunk?.type)){
     mode='thinking';mood='curious';letters=[];
   }else if(event==='agent/status'){
     mode='idle';owner=undefined;
     if(p.cancelled===true){
       letters=[];mood='calm';
       return {mode,mood,cancelled:true};
     }
   }else if(event==='agent/assistant-stream'&&frame?.type==='chunk'&&chunk?.type==='text-delta'&&typeof chunk.text==='string'&&chunk.text){
     mode='answering';
     letters=[...letters,...Array.from(chunk.text.slice(-160))].slice(-40);
     mood=emotion(letters.join(''),chunk.emotion??p.emotion);
     last=now;serial++;
   }else return;
   return {mode,mood,serial,text:letters.join('').replace(/\*\*(?=\S)|(?<=\S)\*\*/gu,''),last};
 };
}

export function publishDialogue(file,persona){
 const receive=dialogueStream();
 let ping=0,pending,busy=false,closed=false,ack=0;
 async function flush(){
   if(busy||closed||(!pending&&(!persona||Date.now()-ping<1000)))return;
   ping=Date.now();
   busy=true;
   const data=pending||{mode:'idle',poll:true};pending=null;
   try{
     const info=JSON.parse(await readFile(file,'utf8'));
     if(!Number.isInteger(info.port)||info.port<1||info.port>65535||!/^[a-f0-9]{48}$/.test(info.token))return;
     const res=await fetch('http://127.0.0.1:'+info.port+'/bridge',{
       method:'POST',redirect:'error',signal:AbortSignal.timeout(900),
       headers:{Authorization:'Bearer '+info.token,'Content-Type':'application/json'},
       body:JSON.stringify(data)
     });
     if(res.ok)ack=Date.now();
     if(persona&&res.ok)void persona.update((await res.json()).persona,data=>{if(!pending)pending=data});
   }catch{/* R21 is optional and may be offline. */}
   finally{busy=false}
 }
 const timer=setInterval(flush,85);timer.unref();
 return {
   ready:()=>!closed&&ack>0&&Date.now()-ack<4200,
   receive(event,p){const data=receive(event,p);if(data)pending=data},
   close(){closed=true;persona?.close();clearInterval(timer);pending=null}
 };
}

// All times in milliseconds. The host supplies visible text, not audio.
const styles={
 calm:[0,0,0,0,0,0],happy:[.78,.25,.45,3,2,.14],
 shy:[.4,-.14,.66,-5,-3,.03],curious:[.16,.38,.08,6,3,.06],
 sad:[-.55,-.32,.17,-3,-5,0],angry:[-.45,-.43,.19,2,-2,.08],
 surprised:[.05,.72,.2,-4,5,.17]
};
export function conversation(){
 let until=0,started=0,spoken=0,mode='idle',mood='calm',line='',previous='',cool=0;
 function speak(text,now){
   if(!text)return;
   line=text;spoken=Math.max(now,Math.min(now+1200,spoken))+Math.min(3800,Array.from(text).length*142);
 }
 return {
   ingest(input,now){
     if(input.cancelled===true&&input.mode==='idle'){
       line=previous='';spoken=until=0;mode='idle';mood='calm';return;
     }
     if(input.activityOnly){
       if(mode!=='thinking')return;
       if(input.mode==='error'){
         mode='error';mood='sad';started=now;until=now+3200;
       }else until=now;
       return;
     }
     const text=typeof input.text==='string'?Array.from(input.text).slice(-40).join('').replace(/\s+/g,' '):'';
     if(input.disconnected){
       line=previous='';spoken=0;started=now;until=now+1650;
       mode='disconnect';mood='sad';return;
     }
     if(input.mode==='idle'&&!text&&mode!=='answering'){if(mode!=='error')until=now;return}
     if(input.mode==='thinking'||input.mode==='error'){
       line=previous='';spoken=0;started=now;
     }
     if(input.mode==='answering'||input.mode==='idle'){
       const token=input.serial+'-'+input.last;
       if(token!==previous&&text){
         if(mode!=='answering')started=now;
         const old=mode==='answering'?line:'';if(!old)spoken=0;
         speak(text,now);
         if(old){
           // DSH publishes a sliding 40-code-point excerpt, not a full transcript.
           const before=Array.from(old),after=Array.from(text);
           let overlap=Math.min(before.length,after.length);
           while(overlap&&before.slice(-overlap).join('')!==after.slice(0,overlap).join(''))overlap--;
           if(overlap)spoken=Math.min(spoken,now+Math.max(600,(after.length-overlap)*145));
         }
         previous=token;
       }
     }
     mode=input.mode;
     mood=Object.hasOwn(styles,input.mood)?input.mood:'calm';
     until=mode==='thinking'?30000+now:Math.max(now+3200,spoken+850);
   },
   initiate(type,now,custom){
     if(now<until||now<cool)return;
     started=now;mode='local';mood=type==='greet'?'happy':'curious';
     speak(custom||(type==='greet'?'嗨，你来啦！':'休息一下，陪我聊聊天吗？'),now);
     until=spoken+1100;cool=now+60000;
   },
   frame(now,state,host){
     // Long tasks can remain quiet for more than the local text timeout.
     // Only live bridge heartbeats can extend their attention window.
     if(host?.connected&&['thinking','answering'].includes(host.mode)&&now>=until){
       if(mode!=='thinking'){started=now;mode='thinking';mood='curious';line='';spoken=0}
       until=now+250;
     }
     if(now>=until){mode='idle';mood='calm';line='';spoken=0}
     const safe=['ground','sit','peek'].includes(state);
     const t=Math.max(0,now-started);
     const chars=Array.from(line);
     const ch=chars[Math.floor(t/142)%Math.max(1,chars.length)];
     const talking=safe&&now<spoken&&!!line;
     const pause=/[，。！？、,.!?\s]/u.test(ch||'');
     return {mood:safe?mood:'calm',text:safe?line:'',mode,talking,
       mouth:talking&&!pause ? .12+.61*Math.sin(Math.PI*t/142)**2:0,
       seekDelay:{happy:3,curious:3.4,shy:6,sad:7,angry:5,surprised:5}[mood]||4,
       busy:mode==='thinking'||talking};
   }
 };
}

export function emotionLayer(){
 const current=new Array(7).fill(0);
 return (p,d,dt,time,grip,seat)=>{
   const target=styles[d.mood]||styles.calm;
   for(let i=0;i<7;i++){
     const a=1-Math.exp(-dt*(i===6?32:7));
     current[i]+=((i===6?d.mouth:target[i]*(d.intensity??1))-current[i])*a;
   }
   const [smile,brow,cheek,tilt,lift,arm,mouth]=current.map(x=>x*(1-grip));
   const beat=Math.sin(time*4.2),weight=(1-seat)*arm;
   const add=(key,value)=>{p[key]=(p[key]||0)+value};
   add('ParamMouthOpenY',mouth);add('ParamMouthForm',smile);
   add('ParamCheek',cheek);
   for(const side of ['L','R']){
     add('ParamBrow'+side+'Y',brow);
     add('ParamBrow'+side+'Angle',-brow*.45);
   }
   add('ParamAngleZ',tilt);add('ParamAngleY',lift+mouth*2+((d.personal||d.audio)&&lift<0?Math.min(0,lift+3)*2:0));
   add('ParamEyeBallY',lift*.05);add('ParamEyeBallX',tilt*.035);
   // Couple the seated leg rhythm to expression without changing the seat anchor.
   const swing=seat*(smile*.16+lift*.018);
   for(const side of ['L','R']){
     const key='ParamHipSwing'+side;
     if(p[key]!=null)p[key]=Math.max(-1,Math.min(1,p[key]*(1+swing)));
   }
   add('ParamBodyAngleZ',tilt*.32+beat*weight*4);
   add('ParamLiftArmL',weight*(.7+.26*beat));
   add('ParamLiftArmR',weight*(.48-.2*beat));
   add('ParamPelvis',weight*beat*.37);add('ParamSkirtFollow',weight*beat*.45);
 };
}


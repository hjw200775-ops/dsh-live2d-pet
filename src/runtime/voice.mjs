export function amplitude(samples,rate,seconds){
 const i=Math.floor(seconds*rate);
 if(i<0||i>=samples.length)return 0;
 let sum=0;
 const end=Math.min(samples.length,i+Math.ceil(rate*.035));
 for(let j=i;j<end;j++)sum+=samples[j]**2;
 return Math.min(.84,Math.max(0,Math.sqrt(sum/(end-i))-.008)*5);
}
// Fast path for the Windows SpeechSynthesizer's mono PCM16 output.
// Other WAV layouts and codecs stay on the Web Audio decoder.
export function speechPCM(ctx,bytes){
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<44||bytes.byteLength>8388608)return null;
 const v=new DataView(bytes),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 if(u32(0)!==0x46464952||u32(4)!==bytes.byteLength-8||u32(8)!==0x45564157||u32(12)!==0x20746d66)return null;
 const fmt=u32(16),rate=u32(24);
 if((fmt!==16&&fmt!==18)||u16(20)!==1||u16(22)!==1||u16(32)!==2||u16(34)!==16||
    rate<8000||rate>96000||u32(28)!==rate*2)return null;
 const pos=20+fmt;
 if(pos+8>bytes.byteLength||u32(pos)!==0x61746164)return null;
 const n=u32(pos+4);
 if(!n||n%2||pos+8+n!==bytes.byteLength)return null;
 const samples=ctx.createBuffer(1,n/2,rate);
 const out=samples.getChannelData(0);
 for(let i=0;i<out.length;i++)out[i]=v.getInt16(pos+8+i*2,true)/32768;
 return samples;
}
export function playback(enabled=false){
 let ctx,node,data,start,epoch=0,opening=0,peak=0,frames=0;
 // Audio device discovery can block the renderer on Windows.
 // Warm it during model startup only when speech was enabled at launch.
 if(enabled){
   try{ctx=new AudioContext();ctx.suspend().catch(()=>{})}catch{/* retry on first utterance */}
 }
 function stop(){
   epoch++;node?.stop();node=null;data=null;
 }
 window.perch.voice(async message=>{
   stop();
   if(!message)return;
   const token=epoch;
   try{
     ctx??=new AudioContext();
     await ctx.resume();
     if(token!==epoch)return;
     const bytes=message.wav instanceof ArrayBuffer?message.wav:
       Uint8Array.from(atob(message.wav),v=>v.charCodeAt(0)).buffer;
     const audio=speechPCM(ctx,bytes)??await ctx.decodeAudioData(bytes);
     if(token!==epoch)return;
     const source=ctx.createBufferSource(),gain=ctx.createGain();
     source.buffer=audio;gain.gain.value=message.mute?0:.72;
     source.connect(gain).connect(ctx.destination);
     node=source;data=audio;start=ctx.currentTime;peak=frames=0;
     source.onended=()=>{
       if(message.mute)console.info('grab:audio '+JSON.stringify({duration:audio.duration,frames,peak}));
       if(node===source){node=null;data=null;window.perch.ended(message.id)}
     };
     source.start();
   }catch{if(token===epoch)window.perch.ended(message.id)}
 });
 return (dt,fallback=0)=>{
   const target=data?amplitude(data.getChannelData(0),data.sampleRate,ctx.currentTime-start):fallback;
   opening+=(target-opening)*(1-Math.exp(-dt*35));
   if(data){frames++;peak=Math.max(peak,opening)}
   return opening;
 };
}

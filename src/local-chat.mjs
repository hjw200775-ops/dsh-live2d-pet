import {createInterface} from 'node:readline'
import {randomUUID} from 'node:crypto'

// Dedicated, opt-in DSH provider call for a single pet conversation.
// No agent tools, desktop data, account credentials or prior sessions.
export async function chatTurn(llm,input,receive,signal){
 const id=randomUUID(),agent={id}
 const emit=(event,p)=>receive(event,{agent,...p})
 emit('agent/status',{status:'running'})
 let reply=''
 try{
  const call=await llm.prepareCall({provider:'localpet',model:'qwen3.5:2b',maxTokens:96},signal)
  const options={...call.config,signal,sessionId:id,
   system:'你是安静、好奇、有点害羞的桌宠深酱。用一句自然的中文直接回应，尽量不超过30字。不解释角色设定。',
   messages:[{id:randomUUID(),role:'user',source:{kind:'pet-chat'},content:[{type:'text',text:input}]}]}
  let deep=false
  for await(const chunk of call.stream(options)){
   if(chunk.type==='reasoning-delta'&&!deep){
    deep=true
    emit('agent/assistant-stream',{frame:{type:'chunk',chunk:{type:'reasoning-delta'}}})
   }
   if(chunk.type==='finish'&&chunk.reason?.kind==='error')throw Error('provider')
   if(chunk.type!=='text-delta'||!chunk.text)continue
   reply+=chunk.text
   emit('agent/assistant-stream',{frame:{type:'chunk',chunk:{type:'text-delta',text:chunk.text}}})
  }
  if(!reply.trim())throw Error('empty')
  emit('agent/status',{status:'idle'})
  return reply.trim()
 }catch(error){emit('agent/error',{});throw error}
}
export function localChat(ctx,receive,ready){
 if(process.env.RC2_LOCAL_CHAT!=='localpet')return
 ctx.inject(['llm'],scope=>scope.effect(()=>{
  const abort=new AbortController()
  const input=createInterface({input:process.stdin,output:process.stdout,terminal:false})
  let busy=false,attempts=0
  const ask=async line=>{
   if(!line.trim()||abort.signal.aborted)return
   if(busy){console.log('RC2 reply  请稍等，我还在想上一个问题。');return}
   if(line.length>512){console.log('RC2 reply  单轮闲聊限 512 字符。');return}
   busy=true
   try{
    const text=await chatTurn(scope.llm,line,receive,AbortSignal.any([abort.signal,AbortSignal.timeout(125000)]))
    console.log('RC2 reply  深酱  '+text.replace(/[\x00-\x1f]/g,' '))
   }catch(e){console.log('RC2 reply  本机闲聊暂不可用',e.name,['empty','provider'].includes(e.message)?e.message:'local model unavailable')}
   finally{busy=false}
  }
  const timer=setInterval(()=>{
   if(!ready()&&++attempts<100)return
   clearInterval(timer)
   console.log('RC2 localpet  /  '+(ready()?'已连接桌宠':'桌宠未就绪，可在终端读回复')+'。单轮闲聊，空行退出。')
  },150)
  input.on('line',ask)
  return ()=>{clearInterval(timer);abort.abort();input.close()}
 }))
}




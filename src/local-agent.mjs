import {readerTool} from './reader.mjs';
import {randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {createInterface} from 'node:readline'
export function localAgent(ctx,ready){
 if(!process.env.RC2_AGENT_HOME)return
 const fromDSH=createRequire(process.env.RC2_AGENT_HOME+'/lib/bin.js')
 const {installModelSelection}=fromDSH('@deepseek-ai/dsh-agent')
 const {defineTool}=fromDSH('@deepseek-ai/dsh-tools')
 const {createUserMessage}=fromDSH('@deepseek-ai/dsh-llm')
 ctx.inject(['agents','sessions'],scope=>scope.effect(()=>{
   const input=createInterface({input:process.stdin,terminal:false})
   let busy=false
   async function run(task){
     if(!task.trim()||busy)return
     busy=true
     let unsubscribe,handle,answer
     try{
       const sessionId='session-'+randomUUID()
       handle=await scope.agents.create({sessionId,meta:{cwd:process.cwd()},
         agentOptions:{provider:'localpet',model:'qwen3.5:2b',reasoningEffort:'minimal'},
         setup:agentCtx=>{installModelSelection(agentCtx)}})
       const {agent}=handle
       await agent.whenIdle()
       await scope.get('agentPresets').select(agent,'petreader')
       agent.ctx.tools.register(defineTool(readerTool(process.cwd(),task)))
       let text='',reason
       unsubscribe=agent.ctx.on('session/event',(s,event)=>{
         if(s!==agent.session)return
         console.log('RC2 event',Date.now(),event.type)
         if(event.type==='assistant/message'){
            const msg=event.data.message.content.filter(x=>x.type==='text').map(x=>x.text).join('')
            if(msg)text=msg
         }
         if(event.type==='turn/end')reason=event.data.reason
       })
       agent.followup(createUserMessage({content:[{type:'text',text:task}],source:{kind:'user'}}))
       await agent.whenIdle()
       await scope.sessions.flush(agent.session)
       if(reason?.kind==='error')throw Error(reason.error?.message||'Agent error')
       answer=(text||'未得到文本').replace(/[\x00-\x1f]/g,' ')
     }catch(e){console.warn('agent error',e.name,e.code);answer='任务暂不可用，请检查本机 Ollama 与工作目录。'}
     finally{
       unsubscribe?.()
       try{await handle?.dispose()}catch{console.warn('Agent cleanup failed')}
       busy=false
       console.log('RC2 reply  '+answer)
     }
   }
   const timer=setInterval(()=>{if(ready()){clearInterval(timer);console.log('RC2 ready')}},200)
   input.on('line',run)
   return ()=>{clearInterval(timer);input.close()}
 }))
}






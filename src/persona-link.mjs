const names={happy:'开心',shy:'害羞',sad:'委屈',angry:'生气',curious:'好奇',surprised:'惊讶',calm:'平静'};
const actions={greet:'打招呼',invite:'邀聊',hold:'被提起',sit:'坐窗沿',reply:'收到回答',return:'探头回来'};
export function describe(state){
 if(!state||!Object.hasOwn(names,state.mood)||!Number.isFinite(state.bond)||!Array.isArray(state.recent))return '';
 const recent=state.recent.filter(x=>Object.hasOwn(actions,x)).slice(-4).map(x=>actions[x]).join('、');
 return '桌宠此刻'+names[state.mood]+'，亲近度'+Math.min(100,Math.max(0,Math.floor(state.bond)))+'/100。近期互动：'+(recent||'无')+'。只在相关闲聊时自然回应这些互动，不改变用户任务。';
}
export function personaLink(ctx,resolveKey,request=fetch){
 let last='',seen=0,busy=false,previous=0,closed=false;
 const text=()=>!closed&&Date.now()-seen<6000?last:'';
 if(typeof ctx.inject==='function')ctx.inject(['systemPrompt'],scope=>{
   scope.effect(()=>scope.systemPrompt.section({name:'live2d-companion-context',order:10201,text,interpolate:false}));
 });
 return {text,close(){closed=true},async update(state,send){
   if(closed)return;
   last=describe(state);seen=Date.now();
   if(!last||busy||state.generate!==true||!Number.isSafeInteger(state.id)||seen-previous<60000)return;
   busy=true;previous=seen;
   try{
     const key=(await resolveKey())?.value;
     if(!key||closed)return;
     const res=await request('https://api.deepseek.com/chat/completions',{
       method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
       headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
       body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},max_tokens:80,
       messages:[{role:'user',content:'你是温柔、略害羞又好奇的桌宠深酱。'+last+'请主动说一句不超过26字的中文闲聊，不提数值或设定，不加引号。'}]})
     });
     if(!res.ok)return;
     const line=(await res.json()).choices?.[0]?.message?.content;
     if(!closed&&typeof line==='string'&&line.trim())send({mode:'idle',generated:state.id,text:Array.from(line.trim()).slice(0,36).join('')});
   }catch{/* The pet supplies its offline greeting on timeout. */}
   finally{busy=false}
 }};
}

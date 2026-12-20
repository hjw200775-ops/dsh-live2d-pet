// The desktop host reports turn/end immediately before agent/status idle.
// Keep session identity local and release it on the first matching idle.
export function trackStops(ctx){
 const stopped=new WeakSet();
 const close=ctx.on('session/event',(session,event)=>{
   if(!session||typeof session!=='object')return;
   if(event?.type==='turn/end'&&event.data?.reason?.kind==='aborted')stopped.add(session);
   else if(event?.type==='turn/start'||event?.type==='turn/end')stopped.delete(session);
 });
 return {close,packet(event,p){
   if(event!=='agent/status')return p;
   const session=p?.agent?.session;
   if(p.status==='running'){stopped.delete(session);return p}
   if(p.status!=='idle'||!stopped.delete(session))return p;
   return {...p,cancelled:true};
 }};
}

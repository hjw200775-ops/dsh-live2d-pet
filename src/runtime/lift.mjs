const limit=(n,a,b)=>Math.max(a,Math.min(b,n));
export function dragStep(b,p,offset,dt,work,displays,precise=false,cap=116){
 const desired={x:p.x-offset.x,y:p.y-offset.y};
 // Keep the grasp point continuous across adjacent work areas, including vertical stacks.
 for(const axis of ['x','y']){
   const span=axis==='x'?'width':'height',other=axis==='x'?'y':'x',size=axis==='x'?'height':'width';
   const adjacent=displays.filter(d=>p[other]>=d[other]&&p[other]<d[other]+d[size]);
   const before=adjacent.some(d=>d[axis]+d[span]===work[axis]);
   const after=adjacent.some(d=>work[axis]+work[span]===d[axis]);
   const pad=axis==='x'?b.width/2:0;
   // The transparent origin can go above the screen. Keep the grabbed
   // point reachable all the way to the top without changing the floor.
   const above=axis==='y'&&precise?limit(offset.y,0,b.height):pad;
   desired[axis]=limit(desired[axis],work[axis]-(before?b[span]:above),work[axis]+work[span]-b[span]+(after?b[span]:pad));
 }
 const dx=desired.x-b.x,dy=desired.y-b.y;
 // Track normal cursor samples directly. Bound discontinuities such as
 // pointer warps, leaving physical damping to the joint chain.
 const gain=precise?Math.min(1,Math.min(cap,8400*dt)/Math.max(1,Math.hypot(dx,dy))):Math.min(1-Math.exp(-dt*92),Math.min(68,3900*dt)/Math.max(1,Math.hypot(dx,dy)));
 return {x:Math.round(b.x+dx*gain),y:Math.round(b.y+dy*gain)};
}
export function inertia(){
 let x=0,y=0,dx=0,dy=0,stress=0;
 return (dt,u,v)=>{
   dt=limit(dt,.001,.05);
   const count=Math.ceil(dt*120),h=dt/count;
   for(let i=0;i<count;i++){
     dx+=(210*(u-x)-22*dx)*h;dy+=(185*(v-y)-21*dy)*h;
     x+=dx*h;y+=dy*h;
   }
   stress+=(Math.min(1,Math.hypot(u,v))-stress)*(1-Math.exp(-dt*7));
   return {x:limit(x,-1,1),y:limit(y,-1,1),stress};
 };
}
export function liftPose(p,t,g,m){
 const f=Math.sin(t*8.3),k=Math.sin(t*8.3-.9),energy=m.stress;
 p.ParamLiftArmL=g*(.49+.31*f+.16*m.x);
 p.ParamLiftArmR=g*(.49-.31*k-.16*m.x);
 p.ParamBodyAngleZ-=3*m.x;
 p.ParamAngleY=-6*m.y;
 p.ParamEyeBallX-=.55*m.x;
 p.ParamEyeBallY=-.38*m.y;
 p.ParamBrowLY=p.ParamBrowRY=g*(.24+.52*energy);
 p.ParamMouthForm=-.56*g;
 p.ParamMouthOpenY=g*(.25+.12*k+.49*energy);
 p.ParamCheek=.48*g;
 p.ParamEyeLOpen*=1-.52*energy;
 p.ParamEyeROpen*=1-.52*energy;
 return p;
}

// A coalesced sample on an established fast stroke can exceed the warp
// guard. Never extrapolate past the reported position or across a reversal.
export function strokeLimit(timed=false){
 let dx=0,dy=0,streak=0;
 return (prev,p,elapsed)=>{
   const x=p.x-prev.x,y=p.y-prev.y;
   const size=Math.hypot(x,y),prior=Math.hypot(dx,dy);
   if(!size)return 116;
   const aligned=prior>=36&&elapsed<=.055&&dx*x+dy*y>.91*size*prior;
   // Two merged, accelerating reports can just exceed the fixed ratio.
   // Require a long sampling interval and tighter direction agreement.
   const merged=timed&&elapsed>=.025&&size<=Math.min(272,5600*elapsed)&&
     dx*x+dy*y>.98*size*prior;
   // A longer gap needs several *independent* fast samples before it.
   // Repeated positions do not build confidence. Never extrapolate.
   const straight=dx*x+dy*y>.99*size*prior;
   const sustained=timed&&streak>=3&&straight&&elapsed>=.045&&elapsed<=.072&&
     size<=Math.min(336,5600*elapsed,prior*3.7);
   const fast=size>=55&&size<=116&&elapsed>=.006&&elapsed<=.025;
   streak=fast?(straight?Math.min(3,streak+1):1):0;
   dx=x;dy=y;
   if(sustained)return Math.max(size,116);
   return aligned&&size<=Math.min(merged?272:224,prior*(merged?3.15:2.65))?Math.max(116,size):116;
 };
}

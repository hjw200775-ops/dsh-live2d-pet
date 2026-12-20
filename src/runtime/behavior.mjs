import {ease} from './seat.mjs';

// Desktop coordinates stay in the main process. Only relative attention
// and semantic events need to cross a future dialogue bridge.
export function attention(emit){
 let x=0,y=0,dwell=0,cool=0,pulse=2,armed=true,idle=0;
 return (dt,state,p,b,enabled,follow)=>{
   const dx=(p.x-b.x-b.width/2)/b.height,dy=(b.y+b.height*.22-p.y)/b.height;
   const distance=Math.hypot(dx,dy),active=enabled&&['ground','sit','peek'].includes(state);
   const inRange=follow?.enabled&&(!follow.radius||distance*b.height<=follow.radius);
   const focus=follow?(inRange&&['ground','sit','peek'].includes(state)?1:0):(active?1-ease((distance-.65)/2):0);
   const a=1-Math.exp(-dt*7);
   x+=(focus*Math.tanh(dx*2)-x)*a;
   y+=(focus*Math.tanh(dy*2)-y)*a;
   cool-=dt;pulse+=dt;
   if(distance>.8)armed=true;
   dwell=active&&distance<.53?dwell+dt:0;
   idle=active?idle+dt:0;
   if(!active)pulse=2;
   if(cool<=0&&((armed&&dwell>.48)||idle>13)){
     const greet=armed&&dwell>.48;
     emit(greet?'greet':'invite',state);
     pulse=idle=0;cool=9;armed=false;
   }
   return {x,y,nod:pulse>=1.15?0:Math.sin(Math.PI*pulse/1.15)**2};
 };
}

export function blendBody(){
 let bend=0,lean=0,nod=0;
 return (p,dt,signal,grip)=>{
   const a=1-Math.exp(-dt*14),free=1-grip;
   bend+=((signal.bend||0)-bend)*a;
   lean+=((signal.lean||0)-lean)*a;
   nod+=((signal.nod||0)-nod)*a;
   p.ParamEyeBallX=(p.ParamEyeBallX||0)+signal.x*.7*free;
   p.ParamEyeBallY=(p.ParamEyeBallY||0)+signal.y*.48*free;
   p.ParamAngleX=signal.x*9*free;
   p.ParamAngleY=(signal.y*6-nod*8)*free;
   p.ParamAngleZ+=(nod*4-lean*3)*free;
   p.ParamBodyAngleZ+=(lean*4+nod*1.7)*free;
   p.ParamSkirtFollow+=lean*.19*free;
   for(const side of ['L','R']){
     p['ParamKneeFlex'+side]+=bend*.32*free;
     p['ParamAnkleRoll'+side]+=bend*.12*free;
   }
   return bend*.034*free;
 };
}

// A window can be snapped across the desktop in one OS notification.
export function chase(current,target,dt){
 const next={};
 for(const key of ['x','y','width','height']){
   const delta=target[key]-current[key];
   const limit=dt*(key==='x'||key==='y'?2700:360);
   const step=Math.sign(delta)*Math.min(limit,Math.abs(delta)*(1-Math.exp(-35*dt)));
   next[key]=Math.abs(delta)<4?target[key]:current[key]+(Math.round(step)||Math.sign(delta));
 }
 return next;
}

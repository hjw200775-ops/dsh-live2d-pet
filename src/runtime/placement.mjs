import {interval} from './support.mjs';
import {ease} from './seat.mjs';
import {displayAt,logicalPoint,physicalPoint} from './screens.mjs';
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));

// Win32 strips and ratios stay physical. Project both ends with the
// scale of the monitor under the contact, never the window centre.
export function follow(p,w,displays){
 if(!w||w.id!==p.id)return;
 const x=w.x+w.width*p.ratio,top={x,y:w.y};
 const d=displayAt(top,displays);
 if(!d||w.height<80*d.scaleFactor)return;
 const margin=p.margin??84*p.width/263,half=margin*d.scaleFactor;
 const span=interval(w,x,displays);
 if(!span||x-half<span[0]-1e-6||x+half>span[1]+1e-6)return;
 const q=logicalPoint(top,d),a=d.workArea;
 const {width,height}=p;
 const y=Math.round(q.y-height*.515);
 // The top of the viewport may be off-screen. Only the support
 // itself must be visible, with room for the hanging legs below.
 if(q.y<a.y||y+height>a.y+a.height)return;
 return {x:Math.round(q.x-width/2),y,width,height};
}

export function automaticSeat(w,displays,{width,height},margin){
 return follow({id:w.id,ratio:.54,width,height,margin},w,displays);
}

export function edgeAt(hip,displays,b){
 for(const d of displays){
   const a=d.workArea;
   if(hip.y<a.y||hip.y>=a.y+a.height||a.height<b.height||a.width<b.width)continue;
   for(const side of [-1,1]){
     const end=a.x+(side>0?a.width:0);
     const distance=(end-hip.x)*side;
     if(distance>88||distance< -24)continue;
     const y=clamp(Math.round(hip.y-b.height*.55),a.y,a.y+a.height-b.height);
     // Compare physical rectangles over the character's full height,
     // including staggered seams and a taskbar at the inner boundary.
     const wall=physicalPoint({x:d.bounds.x+(side>0?d.bounds.width:0),y},d);
     const seam=displays.some(o=>o.id!==d.id&&
       Math.abs(o.physical.x+(side<0?o.bounds.width*o.scaleFactor:0)-wall.x)<1.5&&
       o.physical.y<wall.y+b.height*d.scaleFactor&&
       o.physical.y+o.bounds.height*o.scaleFactor>wall.y);
     if(!seam)return {kind:'hide',side,bounds:{...b,x:end-(side>0?b.width:0),y}};
   }
 }
}

export function choose({hip,b,windows,displays,vx,vy,pointer,hover=false,margin}){
 const fall={kind:'fall'};
 if(Math.hypot(vx,vy)>.36)return fall;
 const edge=edgeAt(hip,displays,b);
 if(edge&&edge.side*vx>=-.11)return edge;
 if(vy<-.15||Math.abs(vx)>.29)return fall;
 let best=hover?{kind:'hover'}:fall,error=Infinity;
 for(const d of displays){
   const pt=physicalPoint(hip,d);
   if(displayAt(pt,displays)!==d)continue;
   for(const w of windows){
     const dy=(w.y-pt.y)/d.scaleFactor;
     // A raised wrist can be pinned to the very first screen row while
     // the hips still hang below the ledge. Prefer a direct hip match.
     const ceiling=pointer&&pointer.y>=d.bounds.y&&pointer.y<=d.workArea.y+32&&
       (w.y-d.physical.y)/d.scaleFactor<=b.height*.515&&dy>=-b.height*.515;
     if((dy< -34&&!ceiling)||dy>54||Math.abs(dy)>=error)continue;
     const p={id:w.id,...(margin!=null?{margin}:{}),ratio:(pt.x-w.x)/w.width,width:b.width,height:b.height};
     const bounds=follow(p,w,displays);
     if(bounds){best={...p,kind:'sit',bounds};error=Math.abs(dy)}
   }
 }
 return best;
}

export function peekAmount(t,near,manual){
 if(!manual)return near?1:1-.48*ease((t-.4)/.75)*ease((4.5-t)/.8);
 const phase=t%7;
 return .568-(near?0:.102*ease((phase-.85)/.84)*ease((3.65-phase)/.87));
}

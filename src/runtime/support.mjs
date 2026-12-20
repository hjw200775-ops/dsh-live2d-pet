import {displayAt,logicalPoint,physicalPoint} from './screens.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// A persistent foot point is local to the work area. Resizing the pet
// changes the rectangle above it, never the saved zoom or support height.
export function airAnchor(b,d){
 const a=d.workArea;
 return {id:d.id,u:(b.x+b.width/2-a.x)/a.width,v:(b.y+b.height-a.y)/a.height};
}
export function airBounds(anchor,displays,{width,height}){
 if(!anchor||!Number.isFinite(anchor.u)||!Number.isFinite(anchor.v)||!displays.length)return;
 const d=displays.find(d=>d.id===anchor.id)??displays[0],a=d.workArea;
 return {width,height,x:Math.round(a.x+clamp(a.width*anchor.u-width/2,Math.min(0,(a.width-width)/2),Math.max(0,a.width-width))),
   y:Math.round(a.y+clamp(a.height*anchor.v-height,Math.min(0,a.height-height),a.height-height))};
}
export const halfSeat=(body,width)=>({type1:55,type2:22}[body]??84)*width/263;
export function intent(dx,dy,sliding){
 if(Math.abs(dy)>=(sliding?22:16))return 'lift';
 if(sliding||Math.abs(dx)>=8&&Math.abs(dx)>1.5*Math.abs(dy))return 'slide';
 return 'wait';
}
export function waistHit(body,x,y,short=true){
 const [top,bottom,radius]=body==='type1'?[2460,3425,700]:body==='type2'?[2000,2285,180]:[3000,4440,1040];
 const hem=short?bottom:({type1:4070,type2:2440}[body]??5150);
 return y>=top-150*radius/1040&&y<=hem&&Math.abs(x-1874.5)<=radius*(short?1:1.2);
}

// At a screen seam the same strip may be supported by two work areas.
// Keep distances physical until the final window position is resolved.
function workStrips(displays,y){
 const strips=[];
 for(const d of displays){
   const a=d.workArea,left=physicalPoint(a,d),right=left.x+a.width*d.scaleFactor;
   if(y>=left.y&&y<left.y+a.height*d.scaleFactor)strips.push([left.x,right]);
 }
 const out=[];
 for(const [l,r] of strips.sort((a,b)=>a[0]-b[0])){
   const last=out.at(-1);
   if(last&&l<=last[1]+.5)last[1]=Math.max(last[1],r);
   else out.push([l,r]);
 }
 return out;
}
export function interval(w,x,displays){
 const span=w.spans.find(([l,r])=>x>=l&&x<=r);
 const strip=workStrips(displays,w.y).find(([l,r])=>x>=l&&x<=r);
 if(!span||!strip)return;
 return [Math.max(span[0],strip[0]),Math.min(span[1],strip[1])];
}
export function slideSeat(p,w,displays,dx){
 if(!w||w.id!==p.id||!Number.isFinite(dx))return;
 const x=w.x+p.ratio*w.width,range=interval(w,x,displays);
 if(!range)return;
 const [l,r]=range;
 const half=p.margin??halfSeat('default',p.width);
 let dest=clamp(x+dx,l,r);
 for(let i=0;i<3;i++){
   const d=displayAt({x:dest,y:w.y},displays)??displayAt({x,y:w.y},displays);
   if(!d)return;
   const m=Math.ceil(half*d.scaleFactor);
   if(r-l<2*m)return;
   const q=clamp(dest,l+m,r-m);
   if(q===dest)break;
   dest=q;
 }
 return {...p,ratio:(dest-w.x)/w.width};
}
export function cursorDelta(prev,next,displays){
 const toPhysical=p=>{
   const d=displays.find(({bounds:a})=>p.x>=a.x&&p.x<a.x+a.width&&p.y>=a.y&&p.y<a.y+a.height);
   return d?physicalPoint(p,d):p;
 };
 return toPhysical(next).x-toPhysical(prev).x;
}

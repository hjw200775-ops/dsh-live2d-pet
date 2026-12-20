// Keep Windows physical coordinates separate from Electron logical units.
// A point belongs to one display. Never subtract corners mapped at two DPIs.
export function logicalPoint(p,d){
 return {x:d.bounds.x+(p.x-d.physical.x)/d.scaleFactor,
         y:d.bounds.y+(p.y-d.physical.y)/d.scaleFactor};
}
export function physicalPoint(p,d){
 return {x:d.physical.x+(p.x-d.bounds.x)*d.scaleFactor,
         y:d.physical.y+(p.y-d.bounds.y)*d.scaleFactor};
}
export function displayAt(p,list){
 return list.find(d=>p.x>=d.physical.x&&p.y>=d.physical.y&&
   p.x<d.physical.x+Math.round(d.bounds.width*d.scaleFactor)&&
   p.y<d.physical.y+Math.round(d.bounds.height*d.scaleFactor));
}
export function windowSeat(rect,list,anchor){
 const top={x:rect.x+rect.width*.54,y:rect.y};
 const d=displayAt(top,list);
 if(!d)return null;
 const seat=logicalPoint(top,d),width=rect.width/d.scaleFactor;
 const bounds=anchor({x:seat.x-width*.54,y:seat.y,width,height:rect.height/d.scaleFactor},d.workArea);
 if(bounds){
   const half=bounds.width*d.scaleFactor/2;
   if(displayAt({x:top.x-half,y:top.y},list)&&displayAt({x:top.x+half,y:top.y},list))
     bounds.x=Math.round(seat.x-bounds.width/2);
 }
 return bounds;
}
export function rebase(b,offset,from,to){
 if(from.id===to.id)return b;
 const old={x:b.x+offset.x,y:b.y+offset.y};
 const next=logicalPoint(physicalPoint(old,from),to);
 return {...b,x:next.x-offset.x,y:next.y-offset.y};
}

// Use virtual adjacent rectangles in the current display's local scale for
// clamping only. A taskbar may separate work areas at a shared screen edge.
export function neighbors(d,list){
 return list.map(other=>{
   if(other.id===d.id)return d.workArea;
   const a=logicalPoint(other.physical,d);
   const w=other.bounds.width*other.scaleFactor/d.scaleFactor;
   const h=other.bounds.height*other.scaleFactor/d.scaleFactor;
   const result={x:a.x,y:a.y,width:w,height:h};
   for(const [axis,size] of [['x','width'],['y','height']]){
     const start=d.bounds[axis],end=start+d.bounds[size];
     if(Math.abs(a[axis]+result[size]-start)<1.1)result[axis]=d.workArea[axis]-result[size];
     if(Math.abs(a[axis]-end)<1.1)result[axis]=d.workArea[axis]+d.workArea[size];
   }
   return result;
 });
}
export function followSeat(current,goal,dt){
 const t=1-Math.exp(-Math.min(.04,dt)*35);
 const next={};
 for(const key of ['x','y','width','height']){
   const delta=goal[key]-current[key];
   next[key]=Math.abs(delta)<2?goal[key]:Math.round(current[key]+delta*t);
 }
 return next;
}

// Check the actual outer desktop edge, not a gap in logical coordinates.
export function outsideDesktop(b,d,list){
 return [b.x,b.x+b.width-1].some(x=>!displayAt(physicalPoint({x,y:b.y+b.height/2},d),list));
}

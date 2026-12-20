// Both passes share the same canvas. Apply the extra roll only on the
// outermost read so mesh bindings still sample unrotated source vertices.
const U=3749, origin=3848.5;
export const swayAngle=f=>f.body*(4.95+1.58*f.seat)*Math.PI/180;
export function installSwayArc(model,...cores){
 let depth=0,last,cos,sin,seat;
 for(const core of cores){
  const read=core.getDrawableVertices.bind(core), buffers=[];
  core.getDrawableVertices=i=>{
   const f=model.tapCarry||model.tapMotion;
   if(depth||f?.kind!=='chest'||!f.body)return read(i);
   let v;
   depth++;
   try {v=read(i)} finally {depth--}
   if(f!==last){
    seat=f.seat;
    const a=swayAngle(f);
    cos=Math.cos(a)-1;sin=Math.sin(a);last=f;
   }
   const out=buffers[i]??=new Float32Array(v.length);
   const pivot=(origin-3190)/U;
   for(let j=0;j<v.length;j+=2){
    const x=v[j],y=v[j+1]-pivot;
    const u=Math.min(1,Math.max(0,(y*U+1460-760*seat)/(1820-760*seat)));
    const w=u*u*(3-2*u);
    out[j]=v[j]+w*(x*cos-y*sin);
    out[j+1]=v[j+1]+w*(x*sin+y*cos);
   }
   return out;
  };
 }
}

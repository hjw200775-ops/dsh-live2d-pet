// Source canvas units. Blend the clavicle into the upper rib cage and let
// the shoulder blade slide up as the arm clears shoulder height.
const unit=3749;
const sat=x=>Math.max(0,Math.min(1,x));
function ease(x){x=sat(x);return x*x*(3-2*x)}
export const chestLayer=n=>(n>=283&&n<=365)||n===438||n===439||n===537;

export function shoulderLoad(side,load,upper,head=0,sway=0){
 const tension=sat(Math.abs(load));
 const rotation=ease((upper-.38)/1.62);
 const up=side*(.38*tension+.62*rotation);
 const headWeight=sat(head);
 return {up,head:headWeight,shift:sway*headWeight,
   active:Math.abs(up)+headWeight>.00001};
}

export function displacement(x,y,state){
 const {up,head,shift}=state;
 // Positive load is the character's right shoulder on the viewer's left.
 const out=-Math.sign(up)*x;
 const shoulder=ease((out+105)/570);
 const far=ease((-out-65)/365);
 const axilla=ease((out-240)/175)*ease((y-2110)/245)*(1-ease((y-2355)/330));
 const rib=1-ease((y-2150)/845);
 const center=1-ease(Math.abs(x)/470);
 const neck=ease((y-1500)/430);
 const force=Math.abs(up);
 const lift=force*(162*shoulder-29*far+19*center+32*axilla);
 const hang=head*(28-17*center)+shift*x*.026;
 return {
   x:rib*neck*(up*(25*shoulder-30*axilla-13*center)+shift*29),
   y:rib*neck*(hang-lift)
 };
}

// The same field is evaluated in rest space for all overlapping clothing
// layers. Storing the weights in rest space avoids motion-induced sliding.
export function girdle(d){
 const rest=d.ids.map((id,i)=>chestLayer(Number(id.slice(12)))?d.vertexPositions[i].slice():null);
 const data=new Map();
 return (i,v,state)=>{
   if(!state.active||!rest[i])return v;
   if(!data.has(i))data.set(i,new Float32Array(v.length));
   const out=data.get(i),base=rest[i];
   for(let j=0;j<v.length;j+=2){
     const offset=displacement(base[j]*unit,3848.5-base[j+1]*unit,state);
     out[j]=v[j]+offset.x/unit;
     out[j+1]=v[j+1]-offset.y/unit;
   }
   return out;
 };
}

// Cache barycentric weights at rest, then follow those vertices each frame.
export function materialPoint(core,n,x,y){
 const d=core._model.drawables,idx=d.ids.indexOf('ArtMeshLayer'+n);
 const v=d.vertexPositions[idx],indices=d.indices[idx];
 for(let k=0;k<indices.length;k+=3){
   const a=2*indices[k],b=2*indices[k+1],c=2*indices[k+2];
   const ux=v[b]-v[a],uy=v[b+1]-v[a+1],vx=v[c]-v[a],vy=v[c+1]-v[a+1];
   const dx=x/3749-v[a],dy=(3848.5-y)/3749-v[a+1],det=ux*vy-vx*uy;
   if(Math.abs(det)<1e-12)continue;
   const u=(dx*vy-dy*vx)/det,w=(ux*dy-uy*dx)/det;
   if(u<0||w<0||u+w>1)continue;
   return ()=>{
     const r=core.getDrawableVertices(idx);
     const at=i=>r[a+i]*(1-u-w)+r[b+i]*u+r[c+i]*w;
     return [3749*at(0),3848.5-3749*at(1)];
   };
 }
 throw Error('Shoulder landmark missing on '+n);
}

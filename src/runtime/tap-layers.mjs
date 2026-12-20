import {orderById} from './base-layers.mjs';
import {physicalArm,portraitArm} from './retarget.mjs';
import {portraitBodice,physicalBodice} from './bodice.mjs';
const U=3749,Y=3848.5,between=(n,a,b)=>n>=a&&n<=b;

// Material coordinates let us read the alpha atlas and locate a region
// in its neutral mesh, even when the face tilts or the sleeve is raised.
export function intersect(v,ix,x,y){
 for(let j=0;j<ix.length;j+=3){
   const a=2*ix[j],b=2*ix[j+1],c=2*ix[j+2];
   const ax=v[b]-v[a],ay=v[b+1]-v[a+1],bx=v[c]-v[a],by=v[c+1]-v[a+1];
   const det=ax*by-ay*bx;
   if(Math.abs(det)<1e-12)continue;
   const u=((x-v[a])*by-(y-v[a+1])*bx)/det,w=(ax*(y-v[a+1])-ay*(x-v[a]))/det;
   if(u<0||w<0||u+w>1)continue;
   return (p,k)=>p[a+k]*(1-u-w)+p[b+k]*u+p[c+k]*w;
 }
}
export function region(portrait,n,id,x,y){
 const arm=portrait?portraitArm(n):physicalArm(id);
 if(arm)return y>=3240||portrait&&n>=303?'wrist':'body';
 if(portrait){
   if(between(n,116,157))return n<137?'left':'right';
   if(between(n,164,236)||between(n,105,115))return 'skirt';
   if(portraitBodice(n)||between(n,159,163)||n===237||n===70)
     return y<2250?'collar':'chest';
   if(between(n,289,302)||n>=395||n<29){
     if((between(n,399,561)||n===582||n===583)&&Math.abs(x)>88&&Math.abs(x)<350&&between(y,1590,1890))return 'cheek';
     return y<1950?'head':'hair';
   }
   if(n<64)return 'tail';
 }else{
   if(between(n,91,97)||between(n,105,118))return 'left';
   if(between(n,98,104)||between(n,119,132))return 'right';
   if(n===90||between(n,135,155))return 'skirt';
   if(physicalBodice(n)||n===134||n===156)return y<2250?'collar':'chest';
   if(n<9)return 'tail';
 }
 return 'body';
}
export function firstVisible(stack,sample){
 for(let j=stack.length-1;j>=0;j--){
   const entry=stack[j],s=sample(entry);
   if(s&&s.alpha>36/255)return s;
 }
}

// Record the exact renderer pass order. No second animation update and
// no continuous GPU readbacks. Sample atlas texels only on button-down.
export function tapLayers(){
 const stack=[],canvas=document.createElement('canvas');
 canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 // Read the existing atlas on demand. Decoding a 4096 PNG in the
 // pointerdown handler can stall the first response for several frames.
 let renderer,body;
 const pixel=new Uint8Array(16);
 function texel(texture,sx,sy){
   const gl=renderer?.gl;
   const source=texture._glTextures?.[renderer?.CONTEXT_UID]?.texture;
   if(!gl||!source||gl.isContextLost()||!gl.isTexture(source))return;
   const x=Math.floor(sx-.5),y=Math.floor(sy-.5);
   if(x<0||y<0||x>=texture.realWidth-1||y>=texture.realHeight-1)return;
   const target=gl.READ_FRAMEBUFFER??gl.FRAMEBUFFER;
   const prev=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING??gl.FRAMEBUFFER_BINDING);
   const frame=gl.createFramebuffer();
   if(!frame)return;
   try{
     gl.bindFramebuffer(target,frame);
     gl.framebufferTexture2D(target,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,source,0);
     if(gl.checkFramebufferStatus(target)!==gl.FRAMEBUFFER_COMPLETE)return;
     gl.readPixels(x,y,2,2,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     // Match this Electron build's drawImage(HTMLImageElement) filter.
     // It uses 4-bit fractional source coordinates and truncates alpha.
     const u=Math.floor((sx-.5-x)*16),v=Math.floor((sy-.5-y)*16);
     const top=pixel[3]*(16-u)+pixel[7]*u;
     const bottom=pixel[11]*(16-u)+pixel[15]*u;
     return Math.floor((top*(16-v)+bottom*v)/256)/255;
   }finally{
     gl.bindFramebuffer(target,prev);
     gl.deleteFramebuffer(frame);
   }
 }
 function watch(model,portrait){
   if(!portrait)body=model;
   const core=model.internalModel.coreModel,d=core._model.drawables;
   const visible=core.getDrawableDynamicFlagIsVisible.bind(core);
   const parts=d.ids.map((id,i)=>({id,i,portrait,n:portrait||d.count!==421?d.renderOrders[i]:orderById[id],rest:d.vertexPositions[i].slice(),model,core,d}));
   core.getDrawableDynamicFlagIsVisible=i=>{
     if(!visible(i))return false;
     if(d.opacities[i]>.14)stack.push(parts[i]);
     return true;
   };
 }
 function pick(px,py){
   const x=(px-U/2)/U,y=(Y-py)/U;
   function alpha({model,core,d},i,at){
     const uv=core.getDrawableVertexUvs(i);
     const texture=model.textures[core.getDrawableTextureIndices(i)].baseTexture,image=texture.resource.source;
     const sx=at(uv,0)*image.width,sy=(1-at(uv,1))*image.height;
     const value=texel(texture,sx,sy);
     if(value!==undefined)return value;
     ctx.clearRect(0,0,1,1);
     ctx.drawImage(image,sx-.5,sy-.5,1,1,0,0,1,1);
     return ctx.getImageData(0,0,1,1).data[3]/255;
   }
   return firstVisible(stack,part=>{
     const {d,core,i,n,id,rest,portrait}=part;
     // The basin casts a translucent shadow over the face. Its solid rim still intercepts touches.
     if(portrait&&n===705&&id==='ArtMesh157')return;
     const at=intersect(core.getDrawableVertices(i),d.indices[i],x,y);
     if(!at)return;
     let opacity=d.opacities[i]*alpha(part,i,at);
     if(opacity<.14)return;
     if(d.maskCounts[i]){
       let outside=1;
       for(const m of d.masks[i]){
         const uv=intersect(core.getDrawableVertices(m),d.indices[m],x,y);
         if(uv)outside*=1-alpha(part,m,uv);
       }
       opacity*=core.getDrawableInvertedMaskBit(i)?outside:1-outside;
     }
     const rx=at(rest,0)*U,ry=Y-at(rest,1)*U;
     // On the miniature body the apron covers most of the palm. Its exposed
     // forearm and cuff are only a few pixels wide. Respect the layer test
     // above so neither the apron nor the hair can trigger a hidden hand.
     const cuff=portrait&&body?.outfit?.body==='type2'&&
       (between(n,81,89)||between(n,98,104));
     return {kind:cuff?'wrist':region(portrait,n,id,rx,ry),side:x<0?-1:1,alpha:opacity,id,n};
   });
 }
 return {watch,pick,reset:r=>{renderer=r;stack.length=0}};
}

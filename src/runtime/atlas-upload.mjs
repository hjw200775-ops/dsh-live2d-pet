// One-shot optimization for PIXI ImageResource. Retain the original image
// for hit testing and WebGL context restoration. No texture files change.
export async function prepareAtlases(model,makeBitmap=globalThis.createImageBitmap){
 if(!makeBitmap||model.internalModel?.textureFlipY)return;
 await Promise.all((model.textures||[]).map(async texture=>{
   const base=texture.baseTexture,res=base?.resource;
   if(!res?.source||res.createBitmap||res.bitmap||res.destroyed||
      typeof res.upload!=='function'||res.preserveBitmap)return;
   const source=res.source,alpha=res.alphaMode??base.alphaMode;
   let bitmap;
   try{
     bitmap=await makeBitmap(source,{premultiplyAlpha:alpha===1?'premultiply':'none'});
   }catch{return}
   if(res.destroyed||res.source!==source||res.bitmap||res.createBitmap){
     bitmap.close();return;
   }
   const upload=res.upload;
   res.bitmap=bitmap;
   res.upload=function(...args){
     this.upload=upload;
     this.createBitmap=true;
     try{return upload.apply(this,args)}
     finally{
       this.createBitmap=false;
       if(this.bitmap===bitmap){bitmap.close();this.bitmap=null}
     }
   };
 }));
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareAtlases} from '../src/runtime/atlas-upload.mjs';

function rig(){
 const resource={source:{},createBitmap:false,upload(){return this.createBitmap?this.bitmap:this.source}};
 return {resource,model:{internalModel:{textureFlipY:false},textures:[{baseTexture:{alphaMode:1,resource}}]}};
}
test('atlas consumes one premultiplied bitmap then returns to source on reupload',async()=>{
 const {resource,model}=rig();
 let closed=0;
 const original=resource.upload,bitmap={close:()=>closed++};
 await prepareAtlases(model,async(image,opts)=>{
  assert.equal(image,resource.source);assert.equal(opts.premultiplyAlpha,'premultiply');return bitmap;
 });
 assert.equal(resource.upload(),bitmap);
 assert.equal(closed,1);assert.equal(resource.bitmap,null);
 assert.equal(resource.upload,original);assert.equal(resource.upload(),resource.source);
});
test('bitmap unavailable, failed or vertically flipped keeps normal image uploads',async()=>{
 const {resource,model}=rig(),original=resource.upload;
 await prepareAtlases(model,null);
 await prepareAtlases(model,async()=>{throw Error('unsupported')});
 model.internalModel.textureFlipY=true;
 let calls=0;
 await prepareAtlases(model,async()=>{calls++});
 assert.equal(calls,0);assert.equal(resource.upload,original);
});
test('closing during decode releases bitmap and leaves the old resource untouched',async()=>{
 const {resource,model}=rig(),original=resource.upload;
 let closed=0;
 const loading=prepareAtlases(model,async()=>({close(){closed++}}));
 resource.destroyed=true;await loading;
 assert.equal(closed,1);assert.equal(resource.upload,original);
});

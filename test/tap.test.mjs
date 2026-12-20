import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intersect,region,firstVisible} from '../src/runtime/tap-layers.mjs';
import {shortPress,react,response,stepTap,tapArm} from '../src/runtime/tap-response.mjs';
import {limitPose} from '../src/runtime/landing.mjs';

test('tap follows a deformed triangle back to its atlas, skipping collapsed faces',()=>{
 const p=intersect([0,0,0,3,6,0],[0,0,0,0,1,2],3,.75);
 assert.equal(p([0,0,0,1,1,0],0),.5);
 assert.equal(p([0,0,0,1,1,0],1),.25);
 assert.equal(intersect([0,0,0,3,6,0],[0,1,2],5,1),undefined);
});
test('first opaque front mesh wins even over another model and a masked hole passes through',()=>{
 const leg={kind:region(false,93,'ArtMeshLayer479',0,5590),alpha:1};
 const skirt={kind:region(true,228,'ArtMesh479',0,3850),alpha:.97};
 const stack=[leg,skirt,{alpha:.04}];
 assert.equal(firstVisible(stack,x=>x).kind,'skirt');
 skirt.alpha=0;assert.equal(firstVisible(stack,x=>x).kind,'left');
 leg.alpha=36/255;assert.equal(firstVisible(stack,x=>x),undefined);
});
test('visible regions distinguish layers and left and right',()=>{
 for(const [portrait,n,id,x,y,kind] of [[true,408,'ArtMesh106',-170,1755,'cheek'],[true,591,'ArtMesh20',0,980,'head'],[true,393,'ArtMesh384',0,2100,'collar'],[true,337,'ArtMesh415',172,2460,'chest'],[false,198,'ArtMeshLayer312',172,2460,'chest'],[false,87,'ArtMeshLayer495',900,3510,'wrist'],[false,181,'ArtMeshLayer334',0,3000,'body'],[false,100,'ArtMeshLayer472',200,5100,'right'],[true,118,'ArtMesh584',0,5520,'left'],[true,139,'ArtMesh653',0,5520,'right']])
  assert.equal(region(portrait,n,id,x,y),kind);
});
test('time and maximum excursion independently cancel taps',()=>{
 assert(shortPress(220,5.99));assert(!shortPress(221,0));assert(!shortPress(30,6));assert(!shortPress(-1,0));
});
test('legacy actions only on crown and collar',()=>{
 const hits=[],m={reactToClick:k=>hits.push(k)};let time=0;
 for(const kind of ['cheek','head','wrist','body','chest','collar','skirt','left','right'])react(m,{kind,side:1},time+=3000);
 assert.deepEqual(hits,['head','body']);
});
test('cheek blinks first, turns away, looks back then fades',()=>{
 assert.equal(response('cheek',64,-1).blink,1);
 assert.equal(response('cheek',64,-1).blush,0);
 assert.equal(response('cheek',286,1).turn,-1);
 assert(response('cheek',681,1).gaze>0);
 assert.equal(response('cheek',1080,1),undefined);
});
test('knee, hip and foot keep sitting rhythm on the other side',()=>{
 for(const [kind,s,u] of [['left','L','R'],['right','R','L']]){
  const m={},p={ParamSeat:1,ParamKneeFlexL:.3,ParamKneeFlexR:.3,ParamHipSwingL:0,ParamHipSwingR:0,ParamAnkleRollL:.5,ParamAnkleRollR:-.5};
  react(m,{kind,side:1},0);stepTap(m,p,193,'sit');limitPose(p);
  assert(p['ParamKneeFlex'+s]>.7);assert.equal(p['ParamKneeFlex'+u],.3);
  assert.equal(p['ParamHipSwing'+u],0);assert.equal(p.ParamSeat,1);
  assert(response(kind,310,1).toe>0&&response(kind,660,1).toe<0);
 }
});
test('same-area taps produce one bounded sway with damped cloth response',()=>{
 const m={extras:{}},pose={ParamBodyAngleZ:.6};
 for(let t=0;t<=400;t+=50)react(m,{kind:'chest',side:-1},t);
 assert.equal(m.lastTap.time,0);stepTap(m,pose,103,'ground');
 assert(m.extras.ChestY1>.019&&m.extras.ChestY1<.020);assert(pose.ParamBodyAngleZ>.6);assert(pose.ParamMouthOpenY>0);
 stepTap(m,pose,382,'ground');assert(m.extras.ChestY1<.146&&m.extras.ChestY1>.143);assert(pose.ParamTorsoX>10&&pose.ParamTorsoX<15);
 stepTap(m,pose,400,'hold');assert.equal(m.lastTap,null);assert(!m.tapMotion);
});
test('shoulder initiates torso gesture, cuff and hair settle last',()=>{
 const a=t=>response('body',t,1);
 assert(a(80).shoulder>0&&a(80).arm===0);assert(a(150).arm>0&&a(150).cuff===0);
 assert(a(700).arm===0&&a(700).cuff>0&&a(700).hair>0);
});
test('wrist only drives contacted arm',()=>{
 const l={side:1,upper:0,elbow:0,hand:0},r={...l,side:-1},f=response('wrist',146,1);
 assert.equal(tapArm(l,f),l);assert(tapArm(r,f).hand>0);
});

test('first tap reuses live atlas, restores GL bindings, preserves filtered mask edges',async t=>{
 const {tapLayers}=await import('../src/runtime/tap-layers.mjs');
 let filtered=0,edge=false,bound=7,deleted=0;
 const ctx={clearRect(){},drawImage(){},getImageData(){filtered++;return {data:[0,0,0,10]}}};
 const prev=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document});
 const gl={isTexture:()=>true,isContextLost:()=>false,getParameter:()=>bound,createFramebuffer:()=>8,
   bindFramebuffer(target,id){bound=id},deleteFramebuffer(){deleted++},framebufferTexture2D(){},
   checkFramebufferStatus:()=>1,FRAMEBUFFER_COMPLETE:1,
   readPixels(x,y,w,h,fmt,type,data){assert.equal(bound,8);data.fill(255);if(edge){data.fill(0);data[15]=255;}}};
 const d={ids:['ArtMeshLayer362'],renderOrders:[198],opacities:[1],maskCounts:[0],indices:[[0,1,2]],
   vertexPositions:[[-1,-1,1,-1,0,1]]};
 const core={_model:{drawables:d},getDrawableVertices:()=>d.vertexPositions[0],getDrawableTextureIndices:()=>0,
   getDrawableVertexUvs:()=>Array(3).fill([128/256,128/256]).flat(),getDrawableDynamicFlagIsVisible:()=>true};
 const baseTexture={realWidth:256,realHeight:256,resource:{source:{width:256,height:256}},_glTextures:{2:{texture:{}}}};
 const taps=tapLayers();
 taps.watch({internalModel:{coreModel:core},textures:[{baseTexture}]},false);
 taps.reset({gl,CONTEXT_UID:2});core.getDrawableDynamicFlagIsVisible(0);
 assert.equal(taps.pick(1874,2600).kind,'chest');
 assert.equal(filtered,0);assert.equal(bound,7);
 edge=true;
 assert.equal(taps.pick(1874,2600).alpha,63/255);
 assert.equal(filtered,0);assert.equal(bound,7);assert.equal(deleted,2);
 baseTexture._glTextures={};
 assert.equal(taps.pick(1874,2600),undefined);
 assert.equal(filtered,1);
});

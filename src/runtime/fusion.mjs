import {bindSecondaryMotion} from './secondary-binding.mjs';
import {prepareAtlases} from './atlas-upload.mjs';
import {orderById} from './base-layers.mjs';
import {tapLayers} from './tap-layers.mjs';
import {portraitArm,physicalArm} from './retarget.mjs';
import {portraitBodice,physicalBodice,wearBodice} from './bodice.mjs';
const between=(v,a,b)=>v>=a&&v<=b;
// Freeze membership at rest. Animated render-order changes must never reassign a hair strand.
export function layer(source,order){
 if(source==='portrait'){
   if(order<29)return 'back';
   if(between(order,289,302)||order>=395)return 'front';
 }else if(order<9||between(order,39,227))return 'body';
 return 'skip';
}

function partition(model,source,pass,body){
 const core=model.internalModel.coreModel,raw=core._model;
 const d=raw.drawables;
 if(d.count!==(source==='portrait'?715:421)||raw.canvasinfo.CanvasWidth!==3749||raw.canvasinfo.CanvasHeight!==7697)
   throw Error('R12 模型版本不匹配 '+source);
 raw.update();
 const orders=source==='portrait'?Array.from(d.renderOrders):d.ids.map(id=>orderById[id]);
 if(orders.some(n=>!Number.isInteger(n)))throw Error('Unknown layer in R4-4');
 const groups=orders.map(n=>layer(source,n));
 const visible=core.getDrawableDynamicFlagIsVisible.bind(core);

 core.getDrawableDynamicFlagIsVisible=i=>{
   if(source==='portrait'&&body.original){
     // A chibi face spans the entire shoulder. Put the pointing hand
     // above its cheek, retaining Cubism visibility and clip masks.
     const finger=body.outfit.body==='type2'&&between(orders[i],303,322);
     return pass()===(finger?'finger':'original')&&visible(i);
   }
   const order=orders[i];
   if(body.armSide){
     if(source==='body'&&physicalArm(d.ids[i])===body.armSide)return false;
     if(source==='portrait'&&portraitArm(order)===body.armSide)return pass()==='front'&&visible(i);
   }
   if(wearBodice(body)){
     if(source==='body'&&physicalBodice(order))return false;
     if(source==='portrait'&&portraitBodice(order))return pass()==='front'&&visible(i);
   }
   if(source==='portrait'&&body?.outfit?.skirt){
     if(between(order,106,115))return pass()==='back'&&visible(i);
     if(between(order,197,236))return pass()==='skirt'&&visible(i);
   }
   // Front hem covers the thighs. Keep sleeves, belt and bodice in
   // front of that hem, below the face and front hair.
   if(source==='body'&&body.outfit?.skirt&&groups[i]==='body'&&
      (between(order,45,89)||between(order,156,227)))return pass()==='upper'&&visible(i);
   if(groups[i]!==pass())return false;
   if(source==='body'&&body?.outfit){
     const n=orders[i];
     if(body.outfit.skirt&&(n===90||between(n,135,155)))return false;
     if(body.outfit.tail&&n<9)return false;
     if(body.outfit.shoes&&[92,94,95,96,97,99,101,102,103,104].includes(n))return false;
   }
   return visible(i);
 };
}

export async function fuse(body,getPose,grabbing=false){
 const bodyReady=prepareAtlases(body);
 const head=await PIXI.live2d.Live2DModel.from(new URL('portrait/model.model3.json',location.href).href,
   {autoUpdate:false,autoInteract:false,motionPreload:'NONE'});
 await Promise.all([bodyReady,prepareAtlases(head)]);
 const internal=head.internalModel,core=internal.coreModel;
 internal.motionManager.stopAllMotions();
 if(grabbing){
   const {hair}=await import('./grab.mjs');
   hair(internal,getPose);
   body.portraitCore=core;
 }
 let pass='back';
 partition(body,'body',()=>pass,body);
 if(body.connected&&window.perch?.settings){
   const {integrate}=await import('./integration.mjs');
   await integrate(body,core);
 }
 partition(head,'portrait',()=>pass,body);
 if(body.decorate){
   const tap=body.tapLayers=tapLayers();
   tap.watch(body,false);tap.watch(head,true);
   body.measureTap=location.hash.endsWith('-measure');
 }
 const ids=new Set(core._model.parameters.ids);
 internal.on('beforeModelUpdate',()=>{
   for(const [id,value] of Object.entries({...getPose(),...body.extras})){
     if(ids.has(id))core.setParameterValueById(id,value);
   }
 });
 const earCore=core, earParameters=earCore._model?.parameters;
 const earSway=bindSecondaryMotion({
   ids:Array.from(earParameters?.ids||[]),
   minimumValues:Array.from(earParameters?.minimumValues||[]),
   maximumValues:Array.from(earParameters?.maximumValues||[]),
   read:index=>earCore.getParameterValueByIndex(index),
   write:(index,value)=>earCore.setParameterValueByIndex(index,value),
   drivers:[['ParamBodyAngleY',.10],['ParamAngleZ',.065]],
   channels:[['LEar1',.16],['LEar2',.40],['LEar3',.75],['REar1',-.16],['REar2',-.40],['REar3',-.75]],
 });
 const reduceEarMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
 internal.on('beforeModelUpdate',()=>earSway(performance.now(),reduceEarMotion.matches));
 const draw=body._render.bind(body);
 body._render=renderer=>{
   body.tapLayers?.reset(renderer);
   const matrix=body.worldTransform,{tx,ty}=matrix;
   if((body.pin||body.contact)&&body.deltaTime){
     // Resolve the grabbed triangle on this frame, before either model draws.
     const frameTime=body.deltaTime;
     for(const model of [body,head]){
       model.internalModel.update(frameTime,body.elapsedTime);
       model.deltaTime=0;
       model.elapsedTime=body.elapsedTime;
     }
     body.pin?.(matrix);
   }
   // The body matrix is restored after drawing. Retain the displayed
   // transform for hit testing if the next press interrupts recovery.
   if(body.connected)body.displayTransform=head.worldTransform;
   head.worldTransform.copyFrom(matrix);
   // The first pass consumes deltaTime. Front and back use one Cubism update.
   if(body.deltaTime)head.update(body.deltaTime);
   // Each Cubism renderer owns its mask framebuffer. Its mesh coordinates
   // are stable across this model's split passes until the next update.
   const renderers=[body.internalModel.renderer,internal.renderer];
   const token=body.disableFrameReuse?null:{};
   for(const r of renderers)r.fusionFrame=token;
   try{
     if(body.original){
       pass='original';head._render(renderer);
       if(body.outfit.body==='type2'&&body.extras.Movement3){pass='finger';head._render(renderer)}
       return;
     }
     pass='back';head._render(renderer);
     pass='body';draw(renderer);
     if(body.outfit?.skirt){
       pass='skirt';head._render(renderer);
       pass='upper';draw(renderer);
     }
     pass='front';head._render(renderer);
   }finally{
     for(const r of renderers)r.fusionFrame=null;
     matrix.tx=tx;matrix.ty=ty;
   }
 };
 body.once('destroyed',()=>head.destroy());
}

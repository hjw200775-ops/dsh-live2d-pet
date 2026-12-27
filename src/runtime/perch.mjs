import {syncCaptionPriority} from './caption-priority.mjs';
import {finishActivePointer} from './pointer-release.mjs';
import {deferQuietFrame} from './frame-pace.mjs';
import {installSwayArc} from './sway-arc.mjs';

import {react,shortPress,tapArm,tapClothing} from './tap-response.mjs';
import {intent,waistHit} from './support.mjs';
import {retarget} from './retarget.mjs';
import {headGesture,caress,respond} from './caress.mjs';
import {skeleton,applySkeleton} from './skeleton.mjs';
import {releasedHeight} from './traction.mjs';
import {secondary,drapeMesh} from './drape.mjs';
import {landing,limitPose,travel} from './landing.mjs';
import {hangingMesh} from './hanging.mjs';
import {connectNeck} from './neck.mjs';
import {attachNeck,settlePose} from './attachment.mjs';
import {playback} from './voice.mjs';
import {emotionLayer} from './dialogue.mjs';
import {blendBody} from './behavior.mjs';
import {bindBodice} from './bodice.mjs';
import {garments} from './garments.mjs';
import {locks} from './locks.mjs';
import {contact} from './contact.mjs';
import {articulate,jointMotion,swing} from './joints.mjs';
import {bearing,wristSide,shoulder,weight,reaction,fatigue,phase} from './wrist.mjs';
import {grab,recatch,suspension,hang,legClearance} from './grab.mjs';
import {inertia,liftPose} from './lift.mjs';
export function anchor(rect,work,maxHeight=560){
 const h=Math.floor(Math.min(maxHeight,(rect.y-work.y-5)/.456,(work.y+work.height-rect.y)/.42,rect.width*2.4));
 if(h<205||rect.height<65)return null;
 const width=Math.round(h*.56);
 return {width,height:h,x:Math.round(Math.min(work.x+work.width-width,Math.max(work.x,rect.x+rect.width*.54-width/2))),y:Math.round(rect.y-h*.515)};
}
export function drop(y,floor,t,velocity,room){
 if(velocity!==undefined)return landing(y,floor,t,velocity,room);
 const distance=Math.max(0,floor-y),hit=Math.sqrt(distance/1250),after=Math.max(0,t-hit);
 return {y:Math.min(floor,y+1250*t*t),squash:after<.32?Math.sin(after*Math.PI/.32)*Math.exp(-after*4):0,done:t>=hit+.32};
}
export function support(core){
 const d=core._model.drawables,base=core.getDrawableVertices.bind(core),buffers=new Map();
 let amount=0;
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 core.getDrawableVertices=i=>{
   const v=base(i),id=Number(d.ids[i].replace('ArtMeshLayer',''));
   const arm=id>=493&&id<=536,leg=id===479||id===472;
   if(!amount||(!arm&&!leg))return v;
   if(!buffers.has(i))buffers.set(i,new Float32Array(v.length));
   const out=buffers.get(i);
   for(let j=0;j<v.length;j+=2){
     const x=v[j]*3749,y=3848.5-v[j+1]*3749,side=Math.sign(x);
     let dx=0,dy=0;
     if(arm){
       const reach=smooth((y-2400)/1200),palm=smooth((y-3560)/440);
       dx=side*(136*reach+85*palm);dy=205*reach-205*palm;
     }else{
       const thigh=smooth((y-3700)/780)*(1-smooth((y-4500)/1150));
       dx=thigh*(x-side*330)*.085;dy=-thigh*108;
     }
     out[j]=v[j]+dx*amount/3749;out[j+1]=v[j+1]-dy*amount/3749;
   }
   return out;
 };
 return s=>{amount=s};
}
export function runPerch(core,model,app,width,height,seatPose,ease,setPose){
 const apply=support(core),blend=blendBody();let signal,speech,bubble;
 const emote=emotionLayer(),voice=location.hash.includes('-personal')?playback(location.hash.includes('-voice')):null;
 const measure=model.refined&&location.hash.endsWith('-measure');
 let measured='',stageWidth=innerWidth,stageHeight=innerHeight;
 function setStage(width,height){
   stageWidth=width;stageHeight=height;
   app.view.style.width=width+'px';app.view.style.height=height+'px';
   app.renderer.resize(width,height);
   if(model.connected){app.view.style.width='100%';app.view.style.height='100%'}
 }
 // The OS sends intermediate WM_DPICHANGED sizes during monitor handoff.
 // Only resize the model for a deliberate pose or view size change.
 if(model.refined)setStage(483,720);
 const connected=!!model.connected;
 const solve=connected?skeleton():null;
 const applyLimbs=connected?hangingMesh(core):null;
 const neck=connected?attachNeck(core,model.portraitCore):null;
 const settle=connected?settlePose():null;
 const chain=connected?null:suspension();
 const joints=model.joints&&!connected?jointMotion():null,pendulum=joints?swing():null;
 const wrist=model.wrists,raise=model.joints?articulate(core,connected,connected):wrist?shoulder(core):null,loadStep=bearing();
 let room=0,carry=0,side=0,age=0,remaining=1,releaseTime=0,lastX=0,lastY=0;
 let kind='body',pinWeight=0,lastCuff;
 const grabbing=!!model.portraitCore;
 const follow=connected?secondary():null,drape=connected?drapeMesh(core):null;
 const clear=grabbing?legClearance(core):null;
 const protect=model.contact?contact(core,model.portraitCore):null;
 const clothing=connected&&model.decorate?garments(core,model.portraitCore,model):null;
 const bodice=clothing?bindBodice(core,model.portraitCore,model):null;
 const strands=model.locks?locks(core,model.portraitCore,model.detailed,model.refined,clothing):null;
 document.querySelectorAll('header,footer,#ledge').forEach(e=>e.remove());
 document.body.style.background='transparent';
 let state='ground',progress=0,bounce=0,elapsed=0,previous=performance.now();
 let tapPress;
 let misses=0,pointer,pressId=0,drag=false,dragPointerId=null,hit=false,peek=0,shift=0,grip=0,velocity=0,sway=0;
 const fit=clothing?retarget(core,model.portraitCore,model):null;
 const roam=!!window.perch.hold,advanced=core._model.parameters.ids.includes('ParamLiftArmL'),spring=inertia();let vertical=0;
 const touch=connected&&window.perch.pat?caress():null;
 let taken=0,pressed,recalling,edgeSide=0,sliding=false;
 if(model.tapLayers){
   tapClothing(model,core,false);tapClothing(model,model.portraitCore,true);
   // Native torso keys replace the old reactive vertex offsets.
 }
 const bridge=clothing?connectNeck(model,core,model.portraitCore):null;
 if(model.tapLayers)installSwayArc(model,core,model.portraitCore);
 const distance=(a,b)=>Math.hypot(a.screenX-b.screenX,a.screenY-b.screenY);
 const newPress=(down,binding,hit)=>({down,binding,hit,start:performance.now(),travel:0});
 function promote(){
   const {down,binding}=tapPress;
   tapPress=null;beginDrag(down,binding);
 }
 function releaseTap(press,e){
   const now=performance.now();
   if(e.type==='pointerup'&&shortPress(now-press.start,Math.max(press.travel,distance(press.down,e))))react(model,press.hit,now);
   hit=null;
 }
 let seatPress;
 function endSeatPress(){
   if(!seatPress)return;
   seatPress=null;hit=null;
   window.perch.slide('end');
 }
 function trackSeat(e){
   if(!seatPress||e.pointerId!==seatPress.down.pointerId)return;
   const {down,binding,moving}=seatPress;
   seatPress.travel=Math.max(seatPress.travel,distance(down,e));
   const result=intent(e.screenX-down.screenX,e.screenY-down.screenY,moving);
   if(result==='lift'){
     endSeatPress();beginDrag(down,binding);
   }else if(result==='slide'){
     seatPress.moving=true;window.perch.slide('move',e.screenX,e.screenY);
   }
 }
 function checkRecall(e){
   if(!recalling||recalling.pointerId!==e.pointerId)return;
   if(Math.hypot(e.screenX-recalling.screenX,e.screenY-recalling.screenY)<8)return;
   const down=recalling;recalling=null;
   beginDrag(down,undefined,down.clientX-stageWidth/2);
 }
 function pick(local){
   const x=local.x*3749/width,y=local.y*7697/height;
   return model.pick?.(x,y)??grab(core,x,y,model.portraitCore,model.armSide);
 }
 function releaseContact(){
   const m=model.displayTransform||model.worldTransform;
   const p=m.apply({x:width*.5,y:height*(model.hipY??3963.955)/7697});
   return {x:p.x-110,y:p.y};
 }
 function finishTouch(now,cancel){
   if(!pressed)return;
   const cheek=pressed.hit?.kind==='cheek';
   const kind=touch.end(now,cancel||cheek&&pressed.gesture.sample(now)==='pending');
   window.perch.pat(kind);
   if(!cancel&&shortPress(now-pressed.start,pressed.travel)&&(kind==='tap'||cheek&&kind==='cancel'))react(model,pressed.hit,now);
   pressed=null;hit=null;
 }
 function checkTouch(now,e){
   if(!pressed)return;
   const {down,binding,gesture}=pressed;
   if(e&&e.pointerId!==down.pointerId)return;
   if(e)pressed.travel=Math.max(pressed.travel,distance(down,e));
   const result=e?gesture.sample(now,e.screenX-down.screenX,e.screenY-down.screenY):gesture.sample(now);
   if(!pressed.acknowledged&&['stroke','hold','rub'].includes(result)){
     pressed.acknowledged=true;
     react(model,{kind:'stroke',gesture:result,side:gesture.x<0?-1:1},now);
   }
   if(result==='rub'&&!pressed.rubbed){
     pressed.rubbed=true;
     if(model.lastTap?.gesture!=='rub')react(model,{kind:'stroke',gesture:result,side:gesture.x<0?-1:1},now);
   }
   if(result==='drag'){
     // Keep the original material point. No pat completion or bond
     // update on promotion to the R22.9 grab solver.
     touch.end(now,true);pressed=null;
     beginDrag(down,binding);
   }else if(result==='cancel')finishTouch(now,true);
 }
 if(roam){
   window.addEventListener('pointerdown',event=>{
     const e=connected?{button:event.button,isPrimary:event.isPrimary,target:event.target,pointerId:event.pointerId,
       screenX:event.screenX,screenY:event.screenY,clientX:event.clientX*stageWidth/innerWidth,
       clientY:event.clientY*stageHeight/innerHeight}:event;
     if(model.desktop?.paused)return;
     if(e.button!==0||e.isPrimary===false||pressed||seatPress||tapPress||drag||recalling)return;
     model.cancelClick?.();
     if(edgeSide){
       try{e.target.setPointerCapture(e.pointerId)}catch{return}
       recalling=e;return;
     }
     if(touch&&grabbing&&(state==='ground'||state==='sit')){
       const local=(model.displayTransform||model.worldTransform).applyInverse({x:e.clientX,y:e.clientY});
       const binding=pick(local);
       const target=model.tapLayers?.pick(local.x*3749/width,local.y*7697/height);
       if(binding.kind==='head'&&(!target||target.kind==='head'||target.kind==='cheek')){
         const gesture=headGesture(performance.now(),(local.x/width-.5)*model.width);
         try{e.target.setPointerCapture(e.pointerId)}catch{return}
         pressed={gesture,...newPress(e,binding,target)};
         touch.begin(gesture);window.perch.pat('start');return;
       }
       if(state==='sit'&&window.perch.slide&&binding.kind==='body'&&
          waistHit(model.outfit?.body,local.x*3749/width,local.y*7697/height,model.outfit?.skirt)){
         try{e.target.setPointerCapture(e.pointerId)}catch{return}
         seatPress={...newPress(e,binding,target),moving:false};
         window.perch.slide('start',e.screenX,e.screenY);
         return;
       }
       if(model.tapLayers){
         try{e.target.setPointerCapture(e.pointerId)}catch{return}
         tapPress=newPress(e,binding,target);
         return;
       }
     }
     beginDrag(e);
   });
   window.addEventListener('pointermove',e=>{
     if(seatPress)return trackSeat(e);
     if(tapPress){
       if(e.pointerId!==tapPress.down.pointerId)return;
       if(distance(tapPress.down,e)>=6)promote();
       return;
     }
     checkRecall(e);checkTouch(performance.now(),e)});
   function endWindowDrag(e) {
     const result = finishActivePointer(dragPointerId, e);
     if (result === "ignore") return;
     drag = false;
     dragPointerId = null;
     window.perch.hold(false, result === "release" && connected ? releaseContact() : null);
   }
   const up=e=>{
     if(e.type==='pointerup'&&e.button!==0)return;
     if(tapPress){
       if(e.pointerId!==tapPress.down.pointerId)return;
       releaseTap(tapPress,e);tapPress=null;return;
     }
     if(seatPress){
       if(e.pointerId!==seatPress.down.pointerId)return;
       if(e.type==='pointerup')trackSeat(e);
       if(seatPress){if(!seatPress.moving)releaseTap(seatPress,e);return endSeatPress()}
     }
     if(recalling){
       if(e.pointerId!==recalling.pointerId)return;
       if(e.type==='pointerup')checkRecall(e);
       if(recalling){
         recalling=null;hit=null;
         if(e.type==='pointerup')window.perch.recall();
         return;
       }
     }
     if(pressed){
       if(e.pointerId!==pressed.down.pointerId)return;
       const now=performance.now();
       if(e.type==='pointerup')checkTouch(now,e);
       if(pressed)return finishTouch(now,e.type!=='pointerup');
     }
     endWindowDrag(e);
   };
   window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
   window.addEventListener('blur',endWindowDrag);
   window.addEventListener('lostpointercapture',e=>{
     if(tapPress?.down.pointerId===e.pointerId){tapPress=null;hit=null}
     if(seatPress?.down.pointerId===e.pointerId)endSeatPress();
     if(recalling?.pointerId===e.pointerId)recalling=null;
     if(pressed?.down.pointerId===e.pointerId)finishTouch(performance.now(),true);
     endWindowDrag(e);
   });
 }
 function beginDrag(e,prepared,unfold=0){
     taken=0;
     let shiftRoom=0;
     if(grabbing){
       const anchor={x:e.clientX,y:e.clientY};
       const local=(model.displayTransform||model.worldTransform).applyInverse(anchor);
       const hitBinding=prepared||pick(local);
       // A fast handoff can arrive before the first falling frame.
       const airborne=connected&&(state==='fall'||state==='hold');
       const retry=airborne&&recatch(hitBinding,lastCuff,anchor,state==='hold'?0:releaseTime,
         p=>(model.displayTransform||model.worldTransform).apply({x:p.x*width/3749,y:p.y*height/7697}));
       const binding=retry?.binding??hitBinding;
       const pressedAt=performance.now();
       lastCuff=null;
       kind=binding.kind;
       side=wrist?wristSide(binding):0;
       if(side)console.info('grab:wrist'+(side>0?'L':'R'));
       console.info('grab:'+kind);
       carry=0;
       // A second, lower wrist can inherit a whole arm length of offset.
       // Transfer the excess to the window gradually, preserving the
       // world position of the clicked triangle and the visible shoe.
       if(connected&&side)shiftRoom=Math.max(0,Math.round(anchor.y-250));
       // After an arm-to-head transfer, inherited space above the head
       // must not stop the cursor at the top work-area boundary.
       else if(airborne&&(kind==='head'||kind==='collar')){
         const neutral=kind==='head'?110:155;
         // Use the measured screen point, even if the old pin has
         // already been cleared by the first frame of a long descent.
         shiftRoom=Math.max(0,Math.round(anchor.y-neutral));
       }
       pinWeight=1;
       model.pin=matrix=>{
         const p=binding.point();
         const current=matrix.apply({x:p.x*width/3749,y:p.y*height/7697});
         if(connected){
           const held=state==='hold'||drag;
           if(held){
             const correction=retry?1-ease(Math.min(1,(performance.now()-pressedAt)/140)):0;
             lastX=anchor.x-current.x+(retry?.dx||0)*correction-taken;
             // A re-grab can inherit the previous wrist's full vertical
             // offset even if the new binding is on the head.
             lastY=Math.min(room,anchor.y-carry-current.y+(retry?.dy||0)*correction);
             if(side)lastCuff={binding,x:current.x+lastX,y:current.y+lastY};
           }
           const retain=held?1:1-ease(releaseTime/(side?.5:.35));
           matrix.tx+=lastX*retain;
           matrix.ty+=!held&&state==='fall'?releasedHeight(lastY,room,remaining):lastY*retain;
           return;
         }
         if(wrist&&side){
           if(state==='hold'||drag){
             lastX=anchor.x-current.x;lastY=Math.min(room,anchor.y-current.y);
           }
           const retain=state==='hold'||drag?1:1-ease(releaseTime/.45);
           matrix.tx+=lastX*retain;
           matrix.ty+=lastY*(state==='fall'?Math.max(0,Math.min(1,remaining)):retain);
           return;
         }
         matrix.tx+=(anchor.x-current.x)*pinWeight;
         matrix.ty+=(anchor.y-current.y)*pinWeight;
       };
     }
     dragPointerId=e.pointerId;drag=true;window.perch.hold(model.joints?{pressId:++pressId,unfold,x:e.clientX-110,y:e.clientY,carry:shiftRoom,fromPat:!!prepared}:true);
     try{e.target.setPointerCapture(e.pointerId)}catch{}
 }
 window.perch.listen(v=>{
   if(model.refined&&v.stage&&(stageWidth!==v.stage.width||stageHeight!==v.stage.height)){
     setStage(v.stage.width,v.stage.height);
   }
   signal=v.signal;speech=v.speech;model.dialogueBusy=!!(speech?.busy||speech?.text);model.touchContext=speech?.touchContext;model.desktop=v.desktop;
   syncCaptionPriority(model,speech,v.desktop?.mode);
   if(speech){
     if(!bubble){
       bubble=document.createElement('div');
       bubble.style.cssText='position:fixed;top:6px;left:12px;box-sizing:border-box;max-height:94px;overflow:hidden;white-space:pre-wrap;transition:opacity 100ms ease;opacity:0;padding:7px 10px;border-radius:14px;background:#f5f9ffed;color:#243856;font:14px/1.4 Microsoft YaHei,sans-serif;overflow-wrap:anywhere;box-shadow:0 2px 7px #19396633;pointer-events:none;z-index:5';
       document.body.appendChild(bubble);
     }
     bubble.dataset.role="reply";
     // A new task owns the next paint, even if the previous line was fading.
     // Keep the normal opacity transition for an unhurried idle dismissal.
     if(speech.showBubbles===false||(!speech.text&&(
        speech.mode==='thinking'||speech.mode==='error'||speech.mode==='disconnect'||
        v.desktop?.mode==='thinking'||v.desktop?.mode==='error'))){
       if(!bubble.hidden){
         bubble.hidden=true;
         bubble.textContent='';
         bubble.style.opacity=0;
       }
     }
   }
   // Discard a late fall from the previous press before it can cancel
   // pointer capture or reset the new anchor during a rapid re-grab.
   if(connected&&v.pressId!=null&&v.pressId!==pressId)return;
   if(v.room!=null)room=v.room;
   remaining=v.remaining??1;
   if(v.state==='hold'){
     carry=v.carry||0;taken=v.taken||0;
     if(state!=='hold'&&(!connected||state!=='fall'||releaseTime>.42))age=0;
   }
   if(state==='hold'&&v.state!=='hold')releaseTime=0;
   if(state==='fall'&&v.state!=='fall')lastY=0;
   sliding=v.sliding;
   edgeSide=v.edgeSide||0;
   if(!edgeSide)recalling=null;
   pointer=v.pointer;peek=v.peek||0;velocity=v.vx||0;vertical=v.vy||0;
   if(state==='hold'&&v.state!=='hold'){drag=false;dragPointerId=null;hit=null}
   if(tapPress&&state!==v.state){tapPress=null;hit=null}
   if(seatPress&&v.state!=='sit')endSeatPress();
   if(pressed&&state!==v.state)finishTouch(performance.now(),true);
   if(state!==v.state){elapsed=0;state=v.state}
   bounce=v.squash;
 });
 const pixel=new Uint8Array(4);
 let sampleX,sampleY,sampleAt=-Infinity,wasPaused=false;
 let warmupFrames=3,reportedDraw=false;
 function tick(now){
   if(deferQuietFrame(now-previous,model.desktop,
     (state==='ground'||state==='sit')&&elapsed>.55&&!sliding&&!edgeSide,
     hit||pressed||drag||tapPress||seatPress||recalling||model.motionActive||
     model.dialogueBusy||model.tapCue||model.tapCarry||model.tapMotion||speech?.mouth>0)){
     requestAnimationFrame(tick);return;
   }
   // The first atlas upload blocks the next frame. Keep that delay out
   // of the Cubism physics integrator while its particles settle.
   const dt=warmupFrames>0?1/60:Math.max(.001,Math.min(.05,(now-previous)/1000));
   if(warmupFrames>0)warmupFrames--;
   previous=now;elapsed+=dt;
   if(model.desktop?.paused&&state==='ground'&&!pressed&&!drag){
     if(pointer&&(!wasPaused||sampleX!==pointer[0]||sampleY!==pointer[1])){
       const [x,y]=pointer,gl=app.renderer.gl;
       wasPaused=true;sampleX=x;sampleY=y;pixel.fill(0);
       app.renderer.render(app.stage);
       if(x>=0&&y>=0&&x<stageWidth&&y<stageHeight)
         gl.readPixels(Math.floor(x*gl.drawingBufferWidth/stageWidth),gl.drawingBufferHeight-1-Math.floor(y*gl.drawingBufferHeight/stageHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
       if(hit!==(pixel[3]>36)){hit=pixel[3]>36;window.perch.hit(hit)}
     }
     requestAnimationFrame(tick);return
   }
   wasPaused=false;
   if(tapPress&&now-tapPress.start>220)promote();
   checkTouch(now);
   const pat=touch?.step(now,dt);
   const sit=state==='sit';
   if(state==='hold')age+=dt;else releaseTime+=dt;
   const renderWidth=model.refined?stageWidth:innerWidth,renderHeight=model.refined?stageHeight:innerHeight;
   const liftFraction=Math.min(1,room/(.36*(renderHeight-250)));
   const force=solve?.(dt,{held:state==='hold',kind,side,room,height:renderHeight-250,
     vx:velocity,vy:vertical,bounce,age});
   const load=force?.load??(wrist?loadStep(dt,state==='hold'?side*liftFraction:0):0);
   const viewH=renderHeight-(wrist?250:0),viewW=renderWidth-(wrist?220:0);
   progress=Math.min(1,Math.max(0,progress+dt*(sit?1.08:signal&&state==='rise'?-1.65:-3.5)));
   const s=ease(progress),w=s*ease((elapsed-.65)/.8)*Number(sit);
      const approach=1-Math.exp(-dt*12);
   grip=force?.grip??(grip+(Number(state==='hold')-grip)*approach);
   if(!recalling)shift=sliding?peek:shift+(peek-shift)*approach;
   sway+=(w-sway)*approach;
   const pose=seatPose(now/1000,s,roam?sway*(1-.42*(pat?.load||0)):w);
   const motion=force?.motion??spring(dt,velocity,vertical),rhythm=now/1000;
   if(roam&&!connected)struggle(pose,rhythm,grip,shift,motion.x);
   if(connected){
     pose.ParamEyeBallX=-shift*.9;
     pose.ParamBodyAngleZ-=shift*5;pose.ParamAngleZ-=shift*10;
   }
   const extra=signal?blend(pose,dt,signal,grip):0;
   const jump=speech?.jump||0;
   const compress=extra+((sit||signal)?.022*Math.sin(Math.PI*progress)**2:0)+(connected?0:.06*bounce);
   if(measure){
     const metric=[innerWidth,innerHeight,devicePixelRatio,Math.min(viewH,viewW*height/width)*devicePixelRatio].join(',');
     if(metric!==measured){console.info('grab:viewport '+metric);measured=metric}
   }
   const scale=Math.min(viewH/height,viewW/width)*(grabbing&&!connected?1-.055*grip:1);
   model.scale.set(scale*(1+compress*.33),scale*(1-compress));
      model.x=(renderWidth-model.width)/2+shift*viewW*.99;
   model.y=viewH*(.041*(1-s)+compress*(.95-.435*s));
   const blink=Math.pow(Math.max(0,Math.cos(now*.00083)),180);
   pose.ParamEyeLOpen=pose.ParamEyeROpen=1-blink;
   pose.ParamBodyAngleZ+=Math.sin(progress*Math.PI)*1.8;
   // Rotate around the face, leaving the hem behind the display edge.
   const q=grabbing&&!connected?chain(dt,kind,grip,motion):null;
   if(grabbing&&!drag&&state!=='hold'){
     pinWeight*=Math.exp(-dt*14);
     if(pinWeight<.001&&(!(connected||side)||state!=='fall'))model.pin=null;
   }
   const flex=Math.sin(age*6)*(1-.64*phase(age).hurt);
   const arm=joints&&q?joints(dt,load,q.arm,flex):q?.arm;
   const lean=force?.lean??((q?.angle||0)+(pendulum?pendulum(dt,load,motion.x):load*.135));
   const angle=-.74*shift+lean;
   const cloth=follow?.(dt,lean,force.turn,motion.x,grip,force.impact,force.center);
   drape?.(cloth);
   if(connected)model.y+=model.height*travel*force.impact/7697;
   const cx=model.width*.5,cy=model.height*.235;
   model.rotation=angle;
   model.x+=cx*(1-Math.cos(angle))+cy*Math.sin(angle);
   model.y+=cy*(1-Math.cos(angle))-cx*Math.sin(angle);
   if(!connected)model.y+=grip*Math.sin(now*.011)*renderHeight*.008;
   if(advanced&&!connected)liftPose(pose,rhythm,grip,motion);
   if(q)hang(pose,rhythm,grip,q);
   if(wrist&&q){
     weight(pose,load,q);
     fatigue(pose,age,grip);
     reaction(pose,age,grip,motion.stress,blink);
     raise(load,arm,q.head*grip,q.x);
   }
   if(connected){
     // Smooth only the authored base. Dynamic joint states already have
     // velocities and must never pass through a second pose filter.
     settle(pose,dt,0);
     applySkeleton(pose,force);
     applyLimbs(force.limbs);
     reaction(pose,age,grip,motion.stress,blink);
   }
   if(speech){
     if(voice&&speech.audio)speech.mouth=voice(dt,speech.mouth);
     emote(pose,speech,dt,now/1000,grip,s);
     if(jump){model.y-=jump*viewH*.074;pose.ParamKneeFlexL+=jump*.22;pose.ParamKneeFlexR+=jump*.22}
   }
   if(pat)respond(pose,pat,s,speech?.busy||speech?.mouth>0);
   model.captured=side&&(drag||state==='hold'||grip>.08)?kind:null;
   model.speaking=speech?.busy||speech?.mouth>0;
   model.decorate?.(pose,state,pat,now,dt,grip,s);
   if(connected){
     limitPose(pose);
     const reach=model.reach;
     const arms=reach?force.arms.map(a=>{
       if(reach.idleArm){
         const [upper,elbow,hand]=reach.idleArm(a.side)
         return {...a,idleJoint:true,wave:reach.wave,upper:a.upper+upper,elbow:a.elbow+elbow,hand:a.hand+hand}
       }
       const hi=a.side<0?reach.greet:0;
       return {...a,upper:a.upper+reach.stretch*1.23+hi*(.74+.07*reach.beat),
         elbow:a.elbow+reach.stretch*.16+hi*(.59-.13*reach.beat),hand:a.hand+hi*.22*reach.beat};
     }):force.arms;
     const posedArms=model.tapMotion?arms.map(a=>tapArm(a,model.tapMotion)):arms;
     model.variantArms=model.outfit?.body==='type1'?posedArms:null;
     raise(force.load,posedArms,force.head+.57*(pat?.load||0),motion.x+.55*(pat?.body||0));
   }
   bridge?.(pose,pat,dt);
   neck?.(pat,(model.tapCarry||model.tapMotion)?.roll,bridge&&!model.original?pose:null);
   apply(s*(1-grip));clear?.();protect?.();clothing?.step(pose,cloth);bodice?.();
   strands?.(dt,pat?{x:motion.x-.86*pat.hair+.68*(model.tapMotion?.hair||0),y:motion.y+.42*pat.load}:motion,cloth);
   if(fit)model.y+=model.height*fit(s,pose,cloth)/7697;
   if(bubble){
     const cue=model.tapCue||model.tapCarry||model.tapMotion;
     const local=!model.captionBlocked&&!model.lastTap?.quiet&&!model.speaking;
     const line=speech?.showBubbles===false?'':speech?.text||(local?cue?.caption:'')||'';
     if(line&&bubble.hidden)bubble.hidden=false;
     if(line&&bubble.textContent!==line){
       bubble.textContent=line;
       bubble.scrollTop=bubble.scrollHeight;
     }
     // Stay on the wider side of the head, even when the transparent
     // margins of the pet window cross the monitor boundary.
     if(line){
       const layout=bubbleLayout(innerWidth,speech?.insets,model.outfit?.body);
       const key=[layout.left,layout.right,layout.top,layout.maxWidth].join(',');
       if(key!==bubble.dataset.layout){
         bubble.dataset.layout=key;
         Object.assign(bubble.style,layout);
         bubble.scrollTop=bubble.scrollHeight;
       }
     }
     bubble.style.opacity=speech?.text?1:line?cue.alpha:0;
   }
   setPose(pose);
   model.update(dt*1000);app.renderer.render(app.stage);
   if(!reportedDraw&&!app.renderer.gl.isContextLost()){
     reportedDraw=true;
     window.perch.rendered?.();
   }
   if(pointer&&!drag&&!tapPress&&!pressed&&!seatPress&&!recalling){
     const [x,y]=pointer,gl=app.renderer.gl;
     if(x===sampleX&&y===sampleY&&now-sampleAt<32&&(!hit||!misses)){
       requestAnimationFrame(tick);return;
     }
     sampleAt=now;sampleX=x;sampleY=y;
     let body=false;
     if(x>=0&&y>=0&&x<renderWidth&&y<renderHeight){

       gl.readPixels(Math.floor(x*gl.drawingBufferWidth/renderWidth),
         gl.drawingBufferHeight-1-Math.floor(y*gl.drawingBufferHeight/renderHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
       body=pixel[3]>36;
     }
     misses=body?0:misses+1;if(hit!==body&&(body||edgeSide||misses>=3)){hit=body;window.perch.hit(hit)}
   }
   requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);window.perch.ready();
}

export function struggle(p,t,g,shift,velocity){
 const f=Math.sin(t*10.5),k=Math.sin(t*10.5-.7);
 const mix=(key,v)=>{p[key]=(1-g)*p[key]+g*v};
 mix('ParamHipSwingL',.43+.39*f);
 mix('ParamHipSwingR',-.43+.39*f);
 mix('ParamAnkleRollL',.18+.54*k);
 mix('ParamAnkleRollR',-.18+.54*k);
 mix('ParamKneeFlexL',.45+.38*f);
 mix('ParamKneeFlexR',.45-.38*f);
 mix('ParamSkirtFollow',.46*k);
 mix('ParamPelvis',.42*Math.sin(t*7));
 p.ParamBodyAngleZ+=g*(2.8*k-6*velocity)-shift*5;
 p.ParamAngleZ+=g*(4*f-5*velocity)-shift*10;
 p.ParamEyeBallX=-shift*.9;
 p.ParamMouthOpenY=g*(.28+.22*f);
 return p;
}

// The short bodies stand on the same baseline. Place their text closer
// to the crown, while leaving the lower part of the viewport for motion.
export function bubbleLayout(width,[l,r,top]=[0,0,0],body='default'){
 const right=l>r,scale=width/483;
 const compact=width<240;
 const offset=body==='type2'?270:body==='type1'?120:0;
 const room=compact?width-l-r:width*.367-Math.min(l,r);
 const limit=Math.max(36,Math.min(172,Math.floor(room)-12));
 const y=compact?(body==='default'?185:body==='type1'?35:162):offset;
 return {left:right?'auto':(l+6)+'px',right:right?(r+6)+'px':'auto',
   top:(Math.max(top,Math.round(y*scale))+6)+'px',maxWidth:limit+'px',
   maxHeight:Math.min(94,Math.floor(scale*210))+'px',
   padding:compact?'4px 6px':'7px 10px',fontSize:limit<125?'12px':'14px'};
}

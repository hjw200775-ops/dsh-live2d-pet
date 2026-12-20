import {idleDirector,playIdle} from './idle-director.mjs'
import {stepTap} from './tap-response.mjs'
import {composeTargets,MOTION_CONTROLS} from './wardrobe.mjs'
import {thinkingHand,handEntry,handReturn,createThinkingFace} from './thinking-accents.mjs'
import {createIdleMotion} from './idle-motion.mjs'
import {clickMotionGroups,clickMotionWait} from './click-motion.mjs'

// Read the original Cubism motion curves without starting an independent
// motion manager that would reset the R23 grip, face or seated pose.
const cubic=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
export function sampleCurve(values,t){
 let [x,y]=values
 if(t<x)return y
 for(let i=2;i<values.length;){
  const kind=values[i++],end=i+(kind===1?4:0),nx=values[end],ny=values[end+1]
  if(t<nx){
   if(kind===2)return y
   if(kind===3)return ny
   if(kind===0)return y+(ny-y)*(t-x)/(nx-x)
   let lo=0,hi=1
   for(let k=0;k<14;k++){
    const mid=(lo+hi)/2
    if(cubic(x,values[i],values[i+2],nx,mid)<t)lo=mid
    else hi=mid
   }
   return cubic(y,values[i+1],values[i+3],ny,(lo+hi)/2)
  }
  x=nx;y=ny;i=end+2
 }
 return y
}
async function clips(){
 const entry=new URL('portrait/model.model3.json',location.href)
 const groups=(await (await fetch(entry)).json()).FileReferences.Motions
 const keys=[...MOTION_CONTROLS.map(([key])=>key),'Answering','Return','Flinch','Thinking']
 const out={}
 await Promise.all(keys.map(async key=>{
  const file=groups[key]?.[0]?.File
  if(!file)return
  const res=await fetch(new URL(file,entry))
  if(!res.ok)throw Error('无法加载动作 '+key)
  const clip=await res.json()
  out[key]={duration:clip.Meta.Duration,curves:clip.Curves.filter(c=>c.Target==='Parameter')}
 }))
 return out
}
const role={FingerOut:'finger',GrassOut:'grass',Answering:'answer',FingerBack:'default',GrassBack:'default',Return:'default'}
const isArm=id=>/^(Movement[123]|Param(36|39|40|41|42|43|56|57|59|60|61|62))$/.test(id)
// key13 gates both droplet groups. Each also needs its own motion and
// opacity channels (ArtMesh144–149). Rewind only behind the fade.
export function sweatBurst(seconds,enabled){
 if(!enabled)return {SweatBurst1:0,SweatBurst2:0,SweatBurst3:0,SweatBurst4:0}
 const a=(seconds/2.3)%1,b=(a+.5)%1
 const fade=x=>{
  const k=Math.min(1,x/.19,(1-x)/.24)
  return k*k*(3-2*k)
 }
 return {SweatBurst1:a,SweatBurst2:fade(a),SweatBurst3:b,SweatBurst4:fade(b)}
}
export async function integrate(body,core){
 const library=await clips(),idle=createIdleMotion(),face=createThinkingFace()
 const direct=idleDirector()
 let queue=[],nextAt=0,temporary=false,autoProp=false,wasActive=false
 body.cancelClick=()=>{queue=[];if(temporary)manual=null;temporary=false}
 body.reactToClick=(kind,now)=>{
  const groups=clickMotionGroups(kind,{mode:body.desktop?.mode,locked:!!manual||!!gesture})
  if(!groups)return
  queue=groups;nextAt=now+540
 }
 let last=0,manual,hand='default',arm,gesture,previous='idle',held={},snapshot={}
 window.poseSnapshot=()=>snapshot
 body.decorate=(pose,state,pat,now,dt,grip,seat)=>{
  const d=body.desktop
  if(!d)return
  const {wardrobe:w,mode,phase,motion}=d
  const targets=composeTargets(w,mode)
  // R23.1 ships the long skirt. Entering a DSH gesture must keep it.
  targets.Clothes1=w.skirt?1:0
  const touched=pat&&(pat.load>.01||pat.weight>.01||pat.tap>.01)
  const supported=(state==='ground'||state==='sit')&&grip<.01
  const free=supported&&state==='ground'&&seat<.01&&!touched
  const time=now/1000
  if(last!==motion.id){
   last=motion.id;queue=[];temporary=false
   const key=motion.key
   if(key==='Auto'){manual=gesture=null}
   else if(key in role){manual=role[key]==='default'?null:role[key];gesture=null}
   else if(library[key]){gesture={key,start:time};manual=null}
  }
  if(mode==='error'&&previous!=='error'&&!gesture)gesture={key:'Flinch',start:time}
  previous=mode
  // A body tap is reported just before the main process acknowledges
  // release. Allow that acknowledgement, then cancel on any later grab.
  if((state==='hold'&&now>nextAt-400)||mode!=='idle'){
   queue=[];if(temporary)manual=null;temporary=false
  }
  const guarding=body.lastTap?.kind==='chest'&&now-body.lastTap.time<2150
  const available=d.autonomy&&supported&&!touched&&!guarding&&!body.speaking&&mode==='idle'&&!d.paused
  if(autoProp&&!available){
    queue=[];if(temporary)manual=null;temporary=false;autoProp=false
  }
  if(autoProp&&!queue.length&&!arm&&!manual&&hand==='default')autoProp=false
  const act=direct(dt,available&&!gesture&&!manual&&!arm&&!queue.length&&hand==='default',state)
  if(act&&(act.k==='grass'||act.k==='point')){
    queue=act.k==='grass'?['GrassOut','GrassBack']:['FingerOut','FingerBack']
    nextAt=now;autoProp=true
  }
  const active=!!act||autoProp
  if(active!==wasActive){window.perch?.performing?.(active);wasActive=active}
  if(queue.length&&supported&&!touched&&now>=nextAt){
   const key=queue.shift()
   if(key in role){manual=role[key]==='default'?null:role[key];temporary=!!manual}
   else gesture={key,start:time}
   nextAt=now+clickMotionWait(key,0)
  }
  if(!arm&&hand==='default')held={Movement1:0,Movement2:0,Movement3:0,Param56:1,Param57:0}
  const wanted=manual??(mode==='answering'?'answer':thinkingHand(mode,phase))
  if(supported&&!arm&&hand!==wanted){
   const key=hand!=='default'?(hand==='answer'?'Return':handReturn(hand)):
     wanted==='answer'?'Answering':handEntry(wanted)
   if(library[key])arm={key,start:time}
  }
  const addition={}
  if(arm){
   const clip=library[arm.key],age=time-arm.start
   for(const {Id,Segments} of clip.curves)if(isArm(Id))held[Id]=sampleCurve(Segments,age)
   if(age>=clip.duration){hand=role[arm.key];arm=null;if(hand==='default')held={}}
  }
  if(gesture&&time-gesture.start>=library[gesture.key].duration)gesture=null
  const playing=gesture?.key||(mode==='thinking'?'Thinking':null)
  const relaxed=free&&!playing&&mode==='idle'&&!arm&&hand==='default'
  const rest=idle.valueAt(time,relaxed,{looking:Math.abs(pose.ParamAngleX||0)>2,resting:relaxed})
  if(free)Object.assign(addition,rest)
  if(playing&&!touched&&state!=='hold'){
   const clip=library[playing],age=gesture?time-gesture.start:time%clip.duration
   for(const {Id,Segments} of clip.curves){
    const value=sampleCurve(Segments,age)
    if(isArm(Id)&&!arm&&hand==='default')addition[Id]=value
    else if(/^key/.test(Id))targets[Id]=Math.max(targets[Id]||0,value)
    else if(/^(Angle|Position)[XYZ]$/.test(Id))addition[Id]=value
    else if(/^ParamEye/.test(Id)||(/^ParamMouth/.test(Id)&&!body.speaking))pose[Id]=value
   }
  }
  const accents=face.valueAt(time,mode==='thinking'?phase:null,!supported||touched||!!manual||!!gesture)
  for(const [key,v] of Object.entries(accents))if(v)targets[key]=Math.max(targets[key]||0,v)
  for(const k of ['X','Y','Z'])pose['ParamAngle'+k]=(pose['ParamAngle'+k]||0)+(addition['Angle'+k]||0)
  if(free){
   body.y-=(addition.PositionY||0)*.95
   body.x+=(addition.PositionX||0)*.6
   const legs=(addition.LEGAngleZ2||0)*.03
   for(const side of ['L','R'])pose['ParamHipSwing'+side]+=legs
  }
  // The selected mesh never depends on occupation of either hand.
  body.original=w.body!=='default'||w.lean
  const key=arm?.key||hand
  const side=/^(Answering|Return|answer)$/.test(key)?'left':
    key!=='default'||playing==='Escape'?'right':null
  body.armSide=side&&side!==body.captured?side:null
  const transition=arm??(playing==='Escape'?gesture:null)
  const age=transition?time-transition.start:1
  const duration=transition?library[transition.key].duration:2
  body.armMix=Math.min(1,5*(transition&&/Back|Return/.test(transition.key)?duration-age:
    transition?.key==='Escape'?Math.min(age,duration-age):age))
  // Keep the clip clock alive during a grab. Only the occupied limb
  // yields to its cuff constraint, including the prop and all masks.
  if(side&&side===body.captured){
    for(const id of Object.keys({...held,...addition}))if(isArm(id))addition[id]=id==='Param56'?1:0
  }
  body.reach=null
  if(supported&&seat>0){
    const stretch=playing==='Stretch'?(addition.PositionY||0)/5.2:0
    const greet=playing==='Hello'?(addition.PositionY||0)/3.2:0
    const twist=playing==='Escape'?(addition.PositionX||0)/20:0
    pose.ParamBodyAngleZ+=seat*(twist*5+stretch*1.8)
    if(stretch||greet)body.reach={stretch:seat*stretch,greet:seat*greet,beat:Math.sin((time-gesture.start)*10)}
  }
  if(act&&!autoProp)playIdle(act,pose,body,seat)
  body.outfit=w
  body.extras={...targets,...held,...addition}
  stepTap(body,pose,now,state)
  Object.assign(body.extras,sweatBurst(time,body.extras.key13))
  body.motionActive=!!(act||autoProp||arm||playing||manual||gesture||touched||hand!=='default')
  snapshot={state,mode,idleAction:autoProp?'prop':act?.k,original:body.original,motion:arm?.key||playing||hand,values:{...pose,...body.extras}}
 }
}

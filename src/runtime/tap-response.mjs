import {choose,vary,feedback,contextualLine} from './feedback.mjs';
import {orderById} from './base-layers.mjs';
import {shy,expression,fabricRelease,followBreath} from './shy-sway.mjs';
import {portraitBodice,physicalBodice} from './bodice.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const ramp=x=>clamp(x)**2*(3-2*clamp(x));
const wave=(t,start,peak,end)=>ramp((t-start)/(peak-start))*(1-ramp((t-peak)/(end-peak)));
export function shortPress(ms,distance){return ms>=0&&ms<=220&&distance<6}

// One clock for the whole reaction. No impulses are accumulated on repeat.
export function response(kind,t,side){
 if(kind==='chest')return shy(t,side);
 const f={kind,side};
 if(t<0||t>=1080)return;
 if(kind==='cheek'){
   f.blink=wave(t,0,64,174);
   f.turn=-side*wave(t,54,286,850);
   f.blush=wave(t,109,309,1010);
   f.gaze=-side*(wave(t,30,210,528)-.32*wave(t,462,640,943));
 }else if(kind==='left'||kind==='right'){
   f.support=wave(t,0,170,730);
   f.knee=wave(t,32,226,653);
   f.toe=wave(t,123,337,642)-.28*wave(t,575,737,975);

 }else if(kind==='wrist'){
   // Local withdrawal leads the forearm; the upper arm settles last.
   f.wrist=wave(t,0,133,448)-.15*wave(t,416,540,774);
   f.forearm=wave(t,28,176,513)-.12*wave(t,479,601,804);
   f.upperArm=wave(t,62,218,579)-.09*wave(t,532,655,856);
 }else if(kind==='body'||kind==='skirt'){
   f.shoulder=wave(t,0,137,484);
   f.turn=-side*.69*wave(t,54,245,724);
   f.arm=wave(t,97,303,649);
   f.cuff=wave(t,182,410,798)-.16*wave(t,798,870,976);
   f.hair=side*(wave(t,206,462,761)-.33*wave(t,712,844,1024));
 }else return;
 return f;
}
export function react(model,hit,now){
 if(!hit)return;
 const {kind,side}=hit;
 const prev=model.lastTap;
 // A rapid follow-up can hit an adjacent layer during the side dodge.
 // Let the shoulder and gaze return before restarting.
 if(prev?.kind==='chest'&&now-prev.time<2150&&
    (kind==='chest'||kind==='wrist'||kind==='collar'))return;
 const upgrade=kind==='stroke'&&hit.gesture==='rub'&&prev?.gesture!=='rub';
 if(prev?.kind===kind&&now-prev.time<430&&!upgrade)return;
 model.lastTap={...hit,time:now,variant:choose(model,kind,now,hit.gesture),
   quiet:!!model.captionBlocked||!!model.dialogueBusy||now-(model.lastCaptionTime??-Infinity)<1050};
 if(!model.lastTap.quiet){
   model.lastCaptionTime=now;
   model.lastTap.contextLine=contextualLine(model,model.lastTap);
 }
 if(model.measureTap)console.info('tap:'+kind+':'+hit.id);
 if(kind==='head'||kind==='collar')model.reactToClick?.(kind==='head'?'head':'body',now);
}
// Cancel input immediately, but let the previous pose settle independently.
// Keep one last rendered sample, never a queue of old clicks.
function releasePose(model,t,now,seat){
 const last=model.tapMotion;
 if(last?.kind==='chest' && model.tapOwner!==t){
   model.releaseStart={last,now,duration:t?245:195};
 }
 model.tapOwner=t;
 const r=model.releaseStart;
 if(!r)return null;
 const u=(now-r.now)/r.duration;
 if(u>=1){model.releaseStart=null;return null;}
 const w=1-ramp(u),f={...r.last,seat};
 for(const k of ['body','face','torso','roll','cloth','clothX','hemY','hemX','blink','blush','shy','breath','alpha'])f[k]*=w;
 f.releaseWeight=w;
 return f;
}
// Preserve the running swing and compress only the tap toward the joint limit.
function legOffset(base,delta,seat){
 if(!seat||!delta)return base+delta;
 const room=Math.max(0,1-Math.sign(delta)*base);
 const free=.4*room,excess=Math.abs(delta)-free;
 if(excess<=0)return base+delta;
 const span=room-free;
 const soft=free+(span?span*Math.tanh(excess/span):0);
 return base+delta*(1-seat)+Math.sign(delta)*seat*soft;
}
// Keep only the last touch contribution. Live tracking, blinking and speech
// continue updating underneath it when a new gesture interrupts the old one.
const faceKeys=['ParamAngleX','ParamAngleY','ParamAngleZ','ParamEyeBallX','ParamEyeBallY',
 'ParamEyeLOpen','ParamEyeROpen','ParamBrowLY','ParamBrowRY','ParamCheek'];
const value=(p,k)=>p[k]??(k.endsWith('Open')?1:0);
export function stepTap(model,pose,now,state){
 const prior=model.faceSample;
 if(!prior&&(!model.lastTap||now-model.lastTap.time>2500)&&!model.tapCarry)
   return renderTap(model,pose,now,state);
 const base=faceKeys.map(k=>value(pose,k));
 renderTap(model,pose,now,state);
 const owner=model.lastTap;
 if(prior&&prior.owner!==owner&&now-prior.time<120)
   model.faceBlend={start:now,delta:prior.delta};
 const blend=model.faceBlend;
 if(blend){
   const w=1-ramp((now-blend.start)/155);
   if(!w)model.faceBlend=null;
   else faceKeys.forEach((k,i)=>{
     if(pose[k]!=null||blend.delta[i])pose[k]=value(pose,k)*(1-w)+(base[i]+blend.delta[i])*w;
   });
 }
 model.faceSample=model.faceBlend||owner&&now-owner.time<2450?
   {owner,time:now,delta:faceKeys.map((k,i)=>value(pose,k)-base[i])}:null;
}
function renderTap(model,pose,now,state){
 if(state!=='sit'&&state!=='ground')model.lastTap=null;
 pose.ParamTorsoX=0;
 const t=model.lastTap;
 const prev=model.tapMotion;
 const changed=t!==model.tapOwner;
 let tail=model.tapCarry=releasePose(model,t,now,pose.ParamSeat||0);
 // Pointer-up may be timestamped slightly after this render frame.
 const age=t?Math.max(0,now-t.time):0;
 const active=model.tapMotion=t&&(t.kind==='chest'?shy(age,t.side,pose.ParamSeat||0):response(t.kind,age,t.side));
 if(active)vary(active,t.variant,age);
 if(changed)model.faceTail=prev?.kind==='cheek'&&active?.kind==='cheek'?prev:null;
 if(model.faceTail&&active){
   const w=1-ramp((now-t.time)/175);
   for(const k of ['turn','gaze','blush'])active[k]=active[k]*(1-w)+model.faceTail[k]*w;
   if(!w)model.faceTail=null;
 }
 if(active?.kind==='chest')followBreath(active,t,pose.ParamBreath);
 if(tail&&active?.kind==='chest'){
   for(const k of ['body','face','torso','roll','cloth','clothX','hemY','hemX','blink','blush','shy','breath','alpha'])
     active[k]=tail[k]+active[k]*(1-tail.releaseWeight);
   tail=model.tapCarry=null;
 }
 if(tail){
   expression(model,pose,tail);
   model.extras.ChestY1=tail.cloth*.43;
   model.extras.ChestX1=tail.cloth*tail.side*.035+tail.clothX*.26;
   if(tail.blush)model.extras.key7=Math.max(model.extras.key7||0,tail.blush*.9);
 }
 feedback(model,pose,t,age);
 const f=active;
 if(!f)return;
 if(f.kind==='chest')expression(model,pose,f);
 if(f.blink){
   for(const s of ['L','R'])pose['ParamEye'+s+'Open']*=1-f.blink;
 }
 if(f.blush)model.extras.key7=Math.max(model.extras.key7||0,f.blush*.9);
 if(f.gaze)pose.ParamEyeBallX=f.gaze*.7;
 if(f.turn){pose.ParamAngleX=(pose.ParamAngleX||0)+f.turn*8;pose.ParamAngleZ=(pose.ParamAngleZ||0)-f.turn*6}
 if(f.shoulder)pose.ParamBodyAngleZ-=f.side*f.shoulder*3.4;
 if(f.support||f.knee||f.toe){
   const s=f.kind==='left'?'L':'R',sign=s==='L'?1:-1;
   const weight=sign*f.support*(1-(pose.ParamSeat||0));
   if(weight){
     pose.ParamBodyAngleZ=(pose.ParamBodyAngleZ||0)-1.65*weight;
     pose.ParamAngleZ=(pose.ParamAngleZ||0)+1.15*weight;
     pose.ParamPelvis=(pose.ParamPelvis||0)-.12*weight;
   }
   const key='ParamKneeFlex'+s;
   pose[key]+=(1-pose[key])*.71*f.knee;
   const hip='ParamHipSwing'+s,ankle='ParamAnkleRoll'+s;
   const seat=clamp(pose.ParamSeat||0);
   pose[hip]=legOffset(pose[hip]||0,sign*(.31*f.knee+.09*f.toe),seat);
   pose[ankle]=legOffset(pose[ankle]||0,sign*.78*f.toe,seat);
 }
 if(f.cloth||f.clothX){
   model.extras.ChestY1=f.cloth*.43;
   model.extras.ChestX1=f.cloth*f.side*(f.kind==="chest"?.035:.16)+(f.clothX||0)*.26;
 }
}
export function tapArm(a,f){
 if(!f)return a;
 const lift=a.side===-f.side?f.wrist||0:0;
 const fore=a.side===-f.side?f.forearm||0:0;
 const upper=a.side===-f.side?f.upperArm||0:0;
 if(!lift&&!fore&&!upper&&!f.arm&&!f.cuff)return a;
 return {...a,upper:a.upper+.16*(f.arm||0)+.085*upper,
   elbow:a.elbow+.075*(f.arm||0)+.15*fore,
   hand:a.hand+.18*(f.cuff||0)+.32*lift};
}

// Apply the same local displacement to fasteners, trim and their masks.
// R11 lacks ChestX1/Y1. The portrait also has its own smaller native curve.
export function tapClothing(model,core,portrait){
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const parts=Array.from(portrait?d.renderOrders:d.ids.map(id=>orderById[id]),(n,i)=>{
   const shirt=portrait?portraitBodice(n)||n===240:n===159||physicalBodice(n);
   const shoulder=portrait?n>=250&&n<=275:n>=165&&n<=180;
   if(!shirt&&!shoulder)return;
   const rest=d.vertexPositions[i],across=new Float32Array(rest.length/2),delay=new Float32Array(rest.length/2),weights=new Float32Array(rest.length/2);
   for(let j=0;j<rest.length;j+=2){
     const y=3848.5-rest[j+1]*3749;
     across[j/2]=Math.tanh(rest[j]*3749/285);
     delay[j/2]=shoulder?0:ramp((y-2140)/540);
     weights[j/2]=shoulder?1-ramp((y-2190)/580):ramp((y-1980)/380)*(1-ramp((y-2500)/375));
   }
   return {weights,delay,across,shoulder,out:new Float32Array(rest.length)};
 });
 core.getDrawableVertices=i=>{
   const v=read(i),p=parts[i],f=p?.shoulder?model.tapMotion:(model.tapCarry||model.tapMotion);
   if(!p||!f)return v;
   const amount=p.shoulder?f.shoulder:f.cloth;
   const lag=p.shoulder?0:(f.clothX||0);
   if(!amount&&!lag&&(p.shoulder||(!f.hemX&&!f.hemY)))return v;
   const scale=portrait?core.fit?.upper??1:1;
   const releasing=!f.releaseWeight&&!p.shoulder&&f.kind==="chest"&&f.time>1949&&f.time<2445;
   const dy=(f.hemY??amount??0)-(amount||0),dx=(f.hemX??lag)-lag;
   for(let j=0;j<v.length;j+=2){
     const mix=p.delay[j/2],w=p.weights[j/2]*scale/3749;
     const k=w*(releasing?fabricRelease(f,mix,p.across[j/2]):(amount||0)+mix*dy);
     p.out[j]=v[j]+k*(p.shoulder?-Math.sign(v[j])*19:f.side*(f.kind==="chest"?3:11))+w*(lag+mix*dx)*46;
     p.out[j+1]=v[j+1]+k*(p.shoulder?54:portrait?42:57);
   }
   return p.out;
 };
}

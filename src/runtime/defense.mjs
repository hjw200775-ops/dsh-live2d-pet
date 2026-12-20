import {preserve} from './contact.mjs';
// Time is measured from release. Coordinates are in the original canvas.
const sat=t=>Math.max(0,Math.min(1,t));
function ease(t){t=sat(t);return t*t*(3-2*t)}
const between=(n,a,b)=>n>=a&&n<=b;
const U=3749,Y=3848.5;

// Closed-form underdamped step, normalized at its first extremum.
// Absolute time keeps missed frames and repeated pose reads deterministic.
export function springStep(ms,peak,decay){
 if(ms<=0)return 0;
 if(ms===peak)return 1;
 const a=Math.PI*ms/peak;
 return (1-Math.exp(-decay*a)*(Math.cos(a)+decay*Math.sin(a)))/
        (1+Math.exp(-decay*Math.PI));
}
function timing(t,side){
 const sweep=(start,rise,release,fall,damp,stop=1740)=>{
  const move=springStep(t-start,rise,damp)-springStep(t-release,fall,damp);
  return move*(1-ease((t-stop+210)/210));
 };
 const reflex=sweep(8,144,155,338,.85);
 const guard=sweep(126,265,520,478,.99);
 const dodge=sweep(31,198,454,365,.88,2100);
 const look=sweep(601,327,1210,623,1.03,2100);
 const yaw=side*(-sweep(101,249,670,455,1.08)+.29*sweep(960,321,1300,397,1.18));
 const waist=side*(-sweep(205,396,820,532,1.12)+.105*sweep(1240,255,1490,233,1.2));
 const lean=1.22*sweep(53,353,616,573,1.12);
 return {yaw,waist,lean,turn:side*(-1.93*dodge+1.32*look),
  roll:-side*(.101*sweep(42,261,497,496,.97)-.045*look),
  pitch:2.3*reflex-12.7*sweep(97,238,561,515,1.05)+1.28*look,
  recoil:.94*reflex+.28*guard,shrink:reflex+.46*guard};
}

// The eyes return before the chin. The arm nearest the contact
// draws in at the side seam, leaving the face and neckline clear.
export function shy(t,side,seat=0){
 if(t<0||t>=2700)return;
 const fade=(a,b)=>ease((t-a)/(b-a));
 const beat=(a,b,c,d)=>fade(a,b)*(1-fade(c,d));
 const pulse=(a,b,c)=>beat(a,b,b,c);
 const motion=timing(t,side);
 // Thorax initiates the dodge. The belt turns before the hip catches
 // the weight and the free knee trails the change in support.
 const load=beat(148,540,640,1340)-.11*pulse(1080,1390,1715);
 const catchBend=pulse(115,428,843)-.12*pulse(737,960,1280);
 const trail=beat(255,618,705,1440)-.08*pulse(1260,1510,1730);
 return {...motion,load,catchBend,trail,kind:'chest',time:t,side,seat,
  weight:beat(68,334,450,1110)-.082*pulse(839,1150,1510),
  sink:pulse(64,264,685)-.13*pulse(549,789,1070),
  hem:pulse(178,420,739)-.39*pulse(670,968,1395),
  tuck:beat(54,304,545,1270),fold:beat(93,364,667,1510),
  fingers:beat(167,471,923,1710),balance:pulse(92,374,863)-.22*pulse(750,1020,1445),
  cloth:.19*pulse(0,80,206)-.078*pulse(206,303,453),
  blink:beat(0,62,121,252),
  blush:.86*beat(115,576,1290,2700),
  glance:side*(-.65*beat(80,265,373,624)+.92*beat(456,674,1250,1860)),
  brow:.71*pulse(9,150,386)-.72*beat(351,652,1270,1790),
  gasp:.43*pulse(24,157,348),
  pout:beat(291,620,1280,1870),
  hair:-side*(.7*pulse(55,240,545)-.4*pulse(464,752,1250)+.15*pulse(975,1290,1688))
 };
}
export function expression(model,p,f){
 const e=model.extras;
 if(!model.original)e.ParamBodyAngleX=6.5*f.yaw*(1-.28*f.seat);
 p.ParamAngleY=(p.ParamAngleY||0)+f.pitch;
 p.ParamEyeBallX=f.glance;
 p.ParamEyeBallY=-.35*f.pout;
 const intent=ease(f.time/45)*(1-ease((f.time-1290)/580));
 for(const s of ['L','R']){
  const eye='ParamEye'+s+'Open';
  p[eye]=(p[eye]??1)*(1-intent)+intent*(1-.37*f.pout);
  p['ParamBrow'+s+'Y']=f.brow*(s==='L'?.94:1);
 }
 if(!model.speaking){
  p.ParamMouthOpenY=Math.max(p.ParamMouthOpenY||0,f.gasp);
  p.ParamMouthForm=(p.ParamMouthForm||0)*(1-f.pout)-.66*f.pout;
  e.Mouthpucker=.46*f.pout;
 }
}
// Rig groups are taken from rest render orders. The glove, trim and
// fingers keep their own UVs. Arms stay in their native draw order.
export function segment(portrait,n){
 if(!portrait){
  if(n<46||n>89)return;
  const left=n<=53||between(n,62,75),m=n<=61?(left?n:n-8):(left?n:n-14);
  const bone=m===46||between(m,66,71)?0:between(m,48,53)?2:1;
  return {side:left?-1:1,bone};
 }
 if(between(n,250,257))return {side:n<254?1:-1,bone:0};
 if(!between(n,73,104))return;
 const left=n>=90;
 const upper=left?n===100:n===84||n===85;
 return {side:left?-1:1,bone:upper?0:n<=(left?95:78)?2:1};
}
export function activeArm(model,part){
 const f=model.tapMotion;
 return f?.kind==='chest'&&part&&model.armSide!==(part.side<0?'left':'right')&&
   f.time<1750;
}
export function ribProjection(x,y,f){
 if(y>=3500)return [0,0];
 const chest=ease((y-1880)/510),base=ease((y-2550)/750);
 const belt=ease((y-2300)/680)*(1-ease((y-2980)/520));
 const yaw=f.yaw*(1-.15*f.seat),waist=f.waist*(1-.65*f.seat);
 const angle=.55*yaw*(1-base)+.19*waist*belt;
 // Rounded transverse sections, tapering into the neck and waistband.
 const radius=428-85*base;
 const u=x/radius;
 const z=(164+116*chest-102*base)/(1+1.20*u*u);
 const sn=Math.sin(angle),cs=Math.cos(angle);
 const depth=-x*sn+z*(cs-1);
 const scale=3400/(3400-depth);
 const projected=(x*cs+z*sn)*scale;
 const bend=1-ease((y-2200)/1030);
 const dx=projected-x-76*yaw*bend+34*waist*belt;
 const dy=(y-2260)*(scale-1)-depth*.18+51*yaw*bend*Math.tanh(x/350)
          +35*yaw*yaw*bend+10*waist*belt*Math.tanh(u);
 return [dx,dy];
}

// All layers sample the same rest coordinates. Lower-body falloff
// reaches zero before the ankle and during supported sitting.
export function transfer(x,y,f){
 if(f.seat===1||y>=6360||f.load===undefined)return [0,0];
 const leg=1-ease((y-3850)/2510),trunk=ease((y-2150)/1220);
 const belt=ease((y-2380)/560)*(1-ease((y-3100)/810));
 const pelvis=ease((y-2590)/860)*(1-ease((y-3870)/1050));
 const knee=ease((y-3900)/1080)*(1-ease((y-4980)/1380));
 const u=Math.tanh(x/380),free=.5+.5*f.side*Math.tanh(x/165);
 const a=.31*f.waist*belt;
 const z=205/(1+(x/375)**2);
 const twist=Math.sin(a)*z+(Math.cos(a)-1)*x;
 const carry=trunk*leg*(205*f.load-92*f.weight);
 const flex=knee*(free*64*f.trail+(1-free)*12*f.load);
 const dx=twist-f.side*(carry+flex);
 const dy=leg*(46*f.catchBend+f.side*58*u*pelvis*f.load)
          +knee*free*42*f.trail+36*u*a;
 return [dx*(1-f.seat),dy*(1-f.seat)];
}

// One continuous displacement across the corset, hem and upper thighs.
// Fade through the shins to zero above the shoe. Never move a seat contact.
export function backAt(x,y,f){
 const rib=1-ease((y-2100)/1290),shoulder=ease((Math.abs(x)-125)/286);
 const near=Math.sign(x)===f.side?1:.65;
 const support=(1-f.seat)*(1-ease((y-3880)/2570));
 const shift=92*f.weight*support;
 // On a ledge the skirt can trail below the buttocks, never at the support.
 const sway=14*f.hem*ease((y-3040)/1280)*(1-ease((y-4320)/920))*
   (1-f.seat*(1-ease((y-4040)/420)));
 // The centre of the collar and the placket project forward of the
 // shoulder pivots. Evaluate the SAME surface for both costumes and
 // the clavicle sampled by chain(), before the neck reads its socket.
 const [dx,dy]=ribProjection(x,y,f);
 const [tx,ty]=transfer(x,y,f);
 return [dx+tx-f.side*(shift+sway+rib*(133*f.lean+18*f.seat*f.weight))
    -rib*x*(.052*f.shrink+.034*f.recoil*shoulder),
    dy+ty+support*(56*f.sink+f.side*x*.048*f.weight)
    +rib*(-47*f.recoil-91*shoulder*f.shrink*near+f.side*x*.045*f.lean)];
}
// A wide skirt sits in front of the resting fingers. As the shoulder
// pulls away, let the wrist trail at the seam without changing draw order.
export function chain(f,side,wide=false){
 const clearance=wide?(1-f.seat):0;
 const near=side===f.side;
 const pull=near?f.tuck:f.balance;
 const fold=near?f.fold:f.balance;
 const a0=Math.atan2(133,690),b0=Math.atan2(327,600);
 const l1=Math.hypot(133,690),l2=Math.hypot(327,600);
 const len1=l1-(near?26:4)*pull;
 const len2=l2-(near?114-65*clearance:12)*fold;
 const upper=a0+(near?-.075+.16*clearance:.094)*pull;
 const lower=b0+(near?-.34+.59*clearance:.071)*fold;
 const hand=lower+(near?-(.146+.14*clearance)*f.fingers:.046*fold);
 const curl=near?.79*f.fingers:.23*f.fingers;
 const [dx,dy]=backAt(side*405,2220,f);
 const sx=405+side*dx,sy=2220+dy;
 const ex=sx+Math.sin(upper)*len1,ey=sy+Math.cos(upper)*len1;
 const wx=ex+Math.sin(lower)*len2,wy=ey+Math.cos(lower)*len2;
 const bone=(x,y,a,ox,oy,b,l)=>{
   const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
   return (px,py)=>{
    const along=((px-x)*sa+(py-y)*ca)*l,across=(px-x)*ca-(py-y)*sa;
    return [ox+along*sb+across*cb,oy+along*cb-across*sb];
   };
 };
 return {ex,ey,wx,wy,curl,bones:[bone(405,2220,a0,sx,sy,upper,len1/l1),
  bone(538,2910,b0,ex,ey,lower,len2/l2),bone(865,3510,b0,wx,wy,hand,1-.24*curl)]};
}
// Keep the original supporting palm and wrist on the ledge. The upper
// sleeve takes the full shoulder travel, the elbow absorbs the rest.
export function freeArmWeight(arm,y,seat){
 return 1-seat*(arm.bone===2?1:ease((y-2210)/1130));
}
export function installDefense(model,core,portrait){
 // Blend against the existing idle motion on the R11 body only.
 if(!portrait)model.internalModel.on('beforeModelUpdate',()=>{
  const f=model.tapMotion;
  if(model.original||f?.kind!=='chest')return;
  const w=ease(f.time/310)*ease((2560-f.time)/710);
  const id='ParamBodyAngleX',idle=core.getParameterValueById(id);
  core.setParameterValueById(id,idle*(1-w)+6.5*f.yaw*(1-.28*f.seat));
 });
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const parts=Array.from(d.renderOrders,(n,i)=>{
  const arm=segment(portrait,n);
  const torso=portrait?between(n,70,72)||between(n,159,163)||between(n,237,249)||between(n,258,288)||between(n,323,347)||between(n,368,394):
   n===45||n===133||n===134||between(n,156,227);
  const lower=portrait?between(n,64,69)||between(n,105,158)||between(n,164,236):
    between(n,39,44)||between(n,90,132)||between(n,135,155);
  if(!arm&&!torso&&!lower)return;
  const rest=d.vertexPositions[i].slice();
  return {arm,n,rest,solve:torso&&!arm?preserve(rest,d.indices[i]):null,out:new Float32Array(rest.length)};
 });
 let last,arms;
 core.getDrawableVertices=i=>{
  const v=read(i),part=parts[i],f=model.tapMotion;
  if(!part||f?.kind!=='chest')return v;
  const {arm,n,rest,out}=part;
  if(portrait&&!model.original&&!(between(n,323,347)||between(n,368,394)||
    between(n,106,115)||between(n,197,236)))return v;
  if(arm&&!activeArm(model,arm))return v;
  if(f!==last){
   const wide=model.outfit?.skirt===false;
   const armPose=model.original?{...f,yaw:0,waist:0,load:undefined}:f;
   last=f;arms={1:chain(armPose,1,wide),'-1':chain(armPose,-1,wide)};
  }
  const fit=portrait&&model.original?core.fit:null;
  const scale=fit?.upper??1;
  // Restrict the curved surface to the fused body.
  const motion=model.original?{...f,yaw:0,waist:0,load:undefined}:f;
  for(let j=0;j<v.length;j+=2){
   const x=rest[j]*U,y=Y-rest[j+1]*U;
   if(arm){
    // Apply the offset from rest to the animated mesh. The idle arm,
    // seated angle and ongoing cuff movement continue underneath.
    let z=y,bx=x*arm.side;
    if(arm.bone===2){
     const depth=ease((z-3620)/350)*arms[arm.side].curl;
     bx+=(971+.30*(z-3740)-bx)*depth*.68;
     z-=depth*62;
    }
    const [px,py]=arms[arm.side].bones[arm.bone](bx,z);
    const k=freeArmWeight(arm,y,f.seat)*scale/U;
    out[j]=v[j]+(px*arm.side-x)*k;
    out[j+1]=v[j+1]-(py-y)*k;
   }else{
    const [dx,dy]=backAt(x,y,motion);
    out[j]=v[j]+dx*scale/U;out[j+1]=v[j+1]-dy*scale/U;
   }
  }
  return part.solve&&!model.original?part.solve(out):out;
 };
}

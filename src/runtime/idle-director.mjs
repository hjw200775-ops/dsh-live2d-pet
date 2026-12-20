// Seconds on the renderer clock. Each movement has separate anticipation,
// neck, body, eye and release curves. Randomness is sampled only at boundaries.
export const repertoire=['wave','stretch','wink','ponder','sleepy','giggle','listen','inspect','bob','sway','peekUp','nod','grass','point']
const sat=x=>Math.min(1,Math.max(0,x))
const ease=x=>{x=sat(x);return x*x*(3-2*x)}
const family=k=>['grass','point'].includes(k)?'prop':['sleepy','stretch'].includes(k)?'rest':['listen','inspect','peekUp','ponder'].includes(k)?'look':k
export function idleDirector(random=Math.random){
 let interrupted=false,past=[],bag=[],wait=2.8+random()*2,active=null,previous='',side=1
 return function step(dt,enabled,state){
  if(!enabled||previous&&previous!==state){
   previous=state;active=null;if(!interrupted)wait=3+random()*3;interrupted=true;return null
  }
  previous=state;interrupted=false
  if(active){
   active.t+=dt
   if(active.t<active.length)return active
   active=null;wait=3.4+random()*4.8+(random()<.14?4:0)
  }
  wait-=dt
  if(wait>0)return null
  if(!bag.length)bag=[...repertoire]
  let pool=bag.filter(k=>!past.includes(k)&&family(k)!==family(past[0]))
  if(!pool.length)pool=bag.filter(k=>!past.slice(0,4).includes(k))
  if(!pool.length)pool=bag
  const k=pool[Math.floor(random()*pool.length)]
  bag.splice(bag.indexOf(k),1);past=[k,...past].slice(0,6)
  side=random()<.7?-side:side
  active={k,t:0,side,amount:.86+random()*.2,length:(['stretch','sleepy'].includes(k)?4.6:family(k)==='prop'?4:3.1)+random()*.8}
  return active
 }
}
export function playIdle(a,p,model,seat){
 const {k,t,side:d,amount}=a,u=t/a.length
 const pulse=(start,peak,hold,end)=>ease((u-start)/(peak-start))*ease((end-u)/(end-hold))
 const eyes=pulse(0,.09,.66,.86),head=pulse(.035,.27,.63,.96),chest=pulse(.09,.36,.69,1)
 const beat=Math.sin(t*7.8),slow=Math.sin(u*2*Math.PI)
 let x=0,y=0,z=0,gx=0,gy=0,smile=0,open=0,blush=0,close=0,wink=0,lift=0,greet=0,swing=0
 switch(k){
  case 'wave': greet=pulse(.08,.32,.68,.97);z=-8*head;smile=.92*head;open=.2*greet;gx=-.3*eyes;break
  case 'stretch': lift=pulse(.13,.42,.6,.98);y=13*lift-5*pulse(0,.09,.12,.25);z=5*slow*lift;close=pulse(.2,.32,.57,.72);open=.42*lift;smile=.5*head;break
  case 'wink': wink=pulse(.23,.3,.43,.56);z=12*head;smile=head;blush=.66*chest;open=.17*wink;break
  case 'ponder': x=9*head;y=4*head;gy=.72*eyes;gx=.53*eyes;z=-9*head;open=.15*head;break
  case 'sleepy': close=pulse(.09,.24,.62,.81);y=-14*head+5*beat*pulse(.66,.73,.79,.92);z=10*chest;open=.38*pulse(.23,.38,.51,.69);break
  case 'giggle': close=.92*pulse(.15,.26,.54,.73);smile=head;open=(.32+.14*beat)*head;blush=.63*chest;z=6*head;y=(2+3*Math.sin(t*12))*head;break
  case 'listen':x=16*head;gx=.85*eyes;z=12*chest;y=3*head;open=.18*head;break
  case 'inspect':gx=.7*eyes;gy=-.78*eyes;y=-13*head;x=9*head;z=-5*chest;swing=.23*chest;break
  case 'bob': y=(3+5*beat)*head;smile=.9*head;open=.23*head;lift=.32*chest*(1+.23*beat);break
  case 'sway':z=12*slow*head;gx=-.52*slow*eyes;swing=.43*slow*chest;smile=.8*chest;break
  case 'peekUp':x=16*slow*head;gx=.86*Math.cos(u*5)*eyes;gy=.72*eyes;y=12*head;z=4*chest;break
  case 'nod':y=-10*head*(.55+.55*Math.sin(t*5));close=pulse(.15,.22,.3,.4);smile=.87*chest;break
  case 'point':case 'grass':x=8*head;z=-6*head;gx=.48*eyes;smile=.65*chest;break
 }
 const add=(id,v)=>p[id]=(p[id]||0)+v*amount
 add('ParamAngleX',x*d);add('ParamAngleY',y);add('ParamAngleZ',z*d)
 add('ParamBodyAngleZ',d*(z*.29+swing*7));add('ParamPelvis',d*swing*(1-seat*.7))
 add('ParamSkirtFollow',-d*swing*.6)
 for(const [key,v] of [['ParamEyeBallX',d*gx],['ParamEyeBallY',gy],['ParamMouthForm',smile],['ParamMouthOpenY',open],['ParamCheek',blush]]){
  add(key,v);p[key]=Math.min(1,Math.max(key.includes('Ball')||key.endsWith('Form')?-1:0,p[key]))
 }
 for(const s of ['L','R']){
  const key='ParamEye'+s+'Open'
  p[key]=(p[key]??1)*(1-close)*(s===(d>0?'L':'R')?1-wink:1)
  add('ParamBrow'+s+'Y',smile*.27-close*.2)
 }
 // Shift weight before the hand rises. Keep the seated pelvis on the ledge.
 const prep=pulse(.015,.12,.15,.31),support=pulse(.04,.29,.66,.96)
 const settle=pulse(.74,.86,.89,1)
 const weight=({wave:1,stretch:.4*slow,wink:.68,inspect:.73,listen:-.52,
   ponder:.42,giggle:.18,bob:.18*beat,sway:.52*slow,peekUp:.35*slow,nod:.15})[k]||0
 const shift=d*weight*(support-.38*prep-.18*settle)
 add('ParamBodyAngleX',3.6*shift*(1-.26*seat))
 add('ParamBodyAngleZ',1.55*shift)
 add('ParamPelvis',-.16*shift*(1-.85*seat))
 add('ParamSkirtFollow',.09*shift*(1-seat))
 // Broad first greeting and smaller return. Phase is normalized to clip length.
 const sweep=v=>pulse(.225+v,.322+v,.329+v,.421+v)
   -pulse(.322+v,.417+v,.425+v,.522+v)
   +.83*pulse(.417+v,.523+v,.531+v,.629+v)
   -.64*pulse(.523+v,.618+v,.629+v,.736+v)
   +.29*pulse(.626+v,.72+v,.726+v,.831+v)
 if(k==='wave'){
  add('ParamBodyAngleZ',d*(2.6*pulse(.06,.34,.4,.925)-.81*prep+.95*sweep(-.044)))
  add('ParamBodyAngleX',d*(1.7*pulse(.045,.325,.46,.92)+.84*sweep(-.025)))
 }else if(k==='stretch'){
  const reach=pulse(.16,.46,.6,.89)
  add('ParamBodyAngleY',4.6*reach-1.65*prep)
  add('ParamBodyAngleZ',d*2.4*slow*support)
  add('ParamPelvis',-.10*d*slow*support*(1-seat))
 }
 // Shoulder initiates; elbow bends during ascent, wrist follows the forearm.
 const upper=pulse(.085,.33,.63,.975),flex=pulse(.125,.36,.67,.94)
 const wrist=pulse(.18,.4,.695,.99)
 const flick=v=>pulse(.31,.395,.58,.715)*Math.sin((u-.31-v)*Math.PI*10)
 const arc=flick(0),follow=flick(.032)
 function angles(side){
  const lead=side===d
  const delay=lead?0:.017
  const counter=[.065*support,.085*flex,-.035*wrist]
  switch(k){
   case 'wave':{
    const reach=pulse(.066,.315,.632,.959)
    if(!lead)return [.06*support+.022*sweep(.041),.086*flex,-.033*wrist]
    return [
      .685*reach+.057*prep+.072*sweep(-.022)-.07*settle,
      1.475*pulse(.094,.296,.699,.958)+.199*sweep(0)-.05*pulse(.32,.41,.42,.49),
      .152*sweep(.035)-.085*pulse(.11,.185,.21,.325)+.066*pulse(.748,.842,.858,.99)]
   }
   case 'stretch':{
    // Ease the whole reach first. Distribute it between shoulder and elbow.
    const reach=pulse(.064+delay,.437+delay,.56+delay,.953+delay)
    const bend=pulse(.07+delay,.248+delay,.26+delay,.443+delay)+pulse(.574+delay,.747+delay,.755+delay,.938+delay)
    const elbow=.095*reach+.715*bend
    const total=reach*(1.995+side*.045*slow)+.28*bend
    return [Math.max(0,total-elbow),elbow,-.048*reach-.068*bend]
   }
   case 'bob':return [(.10+side*d*.04*beat)*upper,(.26+.09*Math.sin(t*7.8-.45))*flex,.065*wrist*Math.sin(t*7.8-.9)]
   case 'giggle':return [(.085+.025*beat)*upper,(lead?.47:.31)*flex+.053*beat*flex,-.092*wrist]
   case 'inspect':return lead?[.21*upper,.63*flex,-.125*wrist]:counter
   case 'sway':return [(.115+side*d*.09*slow)*upper,(.19-side*d*.11*slow)*flex,.074*wrist*slow]
   case 'wink':return lead?[.34*upper,.99*flex+.075*arc,.095*wrist+.035*follow]:counter
   case 'listen':return lead?counter:[.157*upper,.48*flex,-.08*wrist]
   case 'ponder':return lead?[.11*upper,.34*flex,-.066*wrist]:counter
   case 'peekUp':return [(.075+.048*side*d*slow)*upper,.11*flex,-.028*wrist]
   case 'nod':return [.043*upper,.115*flex,-.025*wrist]
   case 'sleepy':return [.056*upper,.145*flex,-.04*wrist]
  }
 }
 if(angles(d))model.reach={stretch:lift*amount,greet,beat,wave:k==='wave',idleArm:angles}
}





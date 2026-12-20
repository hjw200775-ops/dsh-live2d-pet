const clamp=(x,n)=>Math.max(-n,Math.min(n,x));
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
// Fixed 1 ms integration makes the same response available at any frame rate.
const horizontal=new Float64Array(2451),vertical=new Float64Array(2451);
const lowerX=new Float64Array(2451),lowerY=new Float64Array(2451);
function sample(values,t){
 const i=Math.floor(t);
 return values[i]+(values[i+1]-values[i])*(t-i);
}
export function shy(t,side,seat=0){
 if(t<0||t>=2450)return;
 const rise=(a,b)=>ease((t-a)/(b-a));
 const pulse=(a,b,c,d)=>rise(a,b)*(1-rise(c,d));
 // One smooth weight shift, a smaller return and a short settling tail.
 const sway=delay=>-Math.sign(side||1)*(rise(35+delay,400+delay)
   -1.49*rise(400+delay,1010+delay)+.62*rise(1010+delay,1480+delay)
   -.13*rise(1480+delay,1860+delay));
 const body=sway(0),face=sway(100);
 const cloth=sample(vertical,t)*(1-.17*seat);
 const lag=sample(horizontal,t)*Math.sign(side||1)*(1-.13*seat);
 return {kind:'chest',time:t,side,seat,body,face,
   cloth,clothX:lag*.88,
   hemY:sample(lowerY,t)*(1-.17*seat),
   hemX:sample(lowerX,t)*Math.sign(side||1)*(1-.13*seat)*.88,torso:body*(14-5.5*seat),roll:-face*.019,
   blink:pulse(0,76,126,270),blush:.94*pulse(80,495,1480,2450),
   shy:pulse(65,355,1310,2070),breath:pulse(38,148,182,345),
   caption:t>=205&&t<2220?'唔……会害羞的。':'',
   alpha:pulse(205,355,1970,2220)};
}
export function expression(model,p,f){
 const w=f.shy, seat=f.seat;
 p.ParamTorsoX=clamp(f.torso,14);
 p.ParamBodyAngleZ=clamp((p.ParamBodyAngleZ||0)+f.body*(8.5-2.5*seat),9);
 p.ParamBodyAngleX=clamp((p.ParamBodyAngleX||0)+2.2*f.body,6);
 p.ParamAngleX=clamp((p.ParamAngleX||0)*(1-.75*w)+4.2*f.face,14);
 p.ParamAngleY=clamp((p.ParamAngleY||0)*(1-.55*w)-5.8*w,13);
 p.ParamAngleZ=clamp((p.ParamAngleZ||0)-2.9*f.face,12);
 p.ParamCheek=Math.max(p.ParamCheek||0,f.blush);
 p.ParamEyeBallX=(p.ParamEyeBallX||0)*(1-w)-f.side*.28*w;
 p.ParamEyeBallY=(p.ParamEyeBallY||0)*(1-w)-.4*w;
 for(const s of ['L','R']){
   p['ParamEye'+s+'Open']=(p['ParamEye'+s+'Open']??1)*(1-.21*w);
   p['ParamBrow'+s+'Y']=(p['ParamBrow'+s+'Y']||0)-.23*w;
 }
 if(!model.speaking){
   p.ParamMouthOpenY=Math.max(p.ParamMouthOpenY||0,.22*f.breath);
   p.ParamMouthForm=(p.ParamMouthForm||0)*(1-w)+.14*w;
 }
}


// Use relative velocity for vertical recoil and carry momentum through reversals.
{
 let x=0,vx=0,y=0,vy=0,last=0,hx=0,hy=0,ux=0,uy=0;
 for(let i=1;i<=2450;i++){
  const base=shy(i-1,1).body, speed=(base-last)*1000;
  last=base;
  vx+=(13.6**2*(base-x)-16*vx)*.001;
  x+=vx*.001;
  const lift=(.096+.041*Math.abs(speed)/4)*(vx-speed)+.011*speed*speed+.09*base*(x-base);
  vy+=(17**2*(lift-y)-19*vy)*.001;
  y+=vy*.001;
  const lag=(x-base)*1.48;
  // Compliant lower edge follows the upper panel with its own damping.
  ux+=(48**2*(lag-hx)-76*ux)*.001;
  uy+=(43**2*(y-hy)-71*uy)*.001;
  hx+=ux*.001;hy+=uy*.001;
  const fade=1-ease((i-2160)/220);
  // Scale only the output so both masses retain their timing and damping.
  const gainX=1.12*fade,gainY=1.24*1.13*fade;
  horizontal[i]=lag*gainX;vertical[i]=y*gainY;
  lowerX[i]=hx*gainX;lowerY[i]=hy*gainY;
 }
}

// Spread the response over nearby samples of the precomputed motion.
// A wider vertical response lets the rebound trail the lateral turn.
function soften(track,delay,width){
 const source=track.slice(),radius=3*width;
 const weights=Float64Array.from({length:2*radius+1},(_,j)=>Math.exp(-.5*((j-radius)/width)**2));
 for(let i=0;i<track.length;i++){
  let v=0;
  for(let j=0;j<weights.length;j++)v+=weights[j]*(source[i-delay+j-radius]||0);
  track[i]=v*ease((i-35)/92)*(1-ease((i-2180)/200));
 }
 const span=a=>Math.max(...a)-Math.min(...a);
 const gain=span(source)/span(track);
 for(let i=0;i<track.length;i++)track[i]*=gain;
}
for(const a of [horizontal,lowerX])soften(a,30,42);
for(const a of [vertical,lowerY])soften(a,44,53);

// Release each panel into free decay with its incoming position and velocity.
function settle(track,start,damping,frequency,reboundAt,strength){
 const x=track[start],v=500*(track[start+1]-track[start-1]);
 const b=(v+damping*x)/frequency;
 const smooth=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(-15+6*u));
 for(let i=start+1;i<track.length;i++){
  const t=(i-start)/1000,angle=frequency*t;
  const free=Math.exp(-damping*t)*(x*Math.cos(angle)+b*Math.sin(angle));
  const blend=smooth(t/.07);
  // Reinforce the first return only. Preserve zero crossings and the final fade.
  const u=Math.max(0,i-reboundAt)/78;
  const rebound=1+strength*(u*Math.exp(1-u))**2;
  track[i]=(track[i]*(1-blend)+free*blend)*rebound*(1-smooth((i-2220)/160));
 }
}
settle(vertical,1810,8.2,9.6,1860,.37);
settle(lowerY,1848,8.2,9.6,1898,.37);
settle(horizontal,1860,9,10,1980,.22);
settle(lowerX,1893,9,10,2013,.22);

// Keep each rebound crest. Approach rest from one side with zero terminal
// velocity and acceleration. Leave 5 ms at rest before the gesture ends.
function easeToRest(track,slow,fast){
 const peak=1860+track.subarray(1860).indexOf(Math.max(...track.subarray(1860)));
 const span=2445-peak, top=track[peak];
 // Match the incoming second difference with a short and a long relaxation.
 const curve=(u,p)=>(1+p*u)*(1-u)**p;
 const drop=j=>(top-track[peak-j])/top;
 const curvature=drop(2)-2*drop(1);
 const bend=p=>2*curve(1/span,p)-curve(2/span,p)-1;
 const weight=(curvature-bend(slow))/(bend(fast)-bend(slow));
 const mix=u=>curve(u,slow)*(1-weight)+curve(u,fast)*weight;
 // Account for the crest falling between adjacent millisecond samples.
 const correction=1-mix(1/span)+drop(1)-curvature;
 for(let j=1;j<span;j++){
  const u=j/span;
  track[peak+j]=top*(mix(u)+correction*j*(1-u)**fast);
 }
}
easeToRest(vertical,3.51,34);
easeToRest(lowerY,3.51,34);
easeToRest(horizontal,2.91,19);
easeToRest(lowerX,2.91,19);

// Local timing varies across the garment, with common crest and rest times.
export function fabricRelease(f,mix,across){
 const u=(f.time-1949)/496;
 const offset=43*(4*u*(1-u))**3*across*f.side;
 const t=(f.releaseTime??f.time)+offset;
 const upper=sample(vertical,t),lower=sample(lowerY,t);
 return (upper+mix*(lower-upper))*(1-.17*f.seat);
}

// Follow the live pose, including seated breathing. Never restart the idle oscillator.
export function followBreath(f,tap,breath){
 if(!Number.isFinite(breath))return;
 const dt=f.time-tap.breathAt;
 if(dt>0&&dt<200){
  const rate=clamp((breath-tap.lastBreath)/(dt*.00058),1);
  tap.flow+=(rate-tap.flow)*(1-Math.exp(-dt/110));
 }else if(dt!==0)tap.flow=0;
 tap.lastBreath=breath;tap.breathAt=f.time;
 if(f.time<=1949||f.time>=2445)return;
 const u=(f.time-1949)/496;
 // Delay release on the rising breath, advance on the falling breath.
 const t=f.time-42*tap.flow*(4*u*(1-u))**3;
 f.releaseTime=t;
 f.cloth=sample(vertical,t)*(1-.17*f.seat);
 f.hemY=sample(lowerY,t)*(1-.17*f.seat);
}

// R19 material points. The five nodes exchange elastic force in both
// directions. Contact is local and unilateral; the root stays pinned.
const N=5,unit=3749;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function chainState(){
 return {x:new Float64Array(10),v:new Float64Array(10),force:new Float32Array(10),
   shade:new Float32Array(4),lift:new Float32Array(10)};
}
export function advanceChain(state,dt,wind,rate){
 const {x,v,force,shade,lift}=state;
 const steps=Math.max(1,Math.ceil(dt*240)),h=dt/steps;
 for(let n=0;n<steps;n++){
   for(let i=0;i<10;i++){
     const k=i%N,side=i<N?-1:1;
     const prev=k?x[i-1]:0,next=k===4?x[i]:x[i+1];
     const freq=rate+8-2*k;
     const air=side*wind.x*(9+8*k)+wind.y*(2+k);
     // Let the outer nodes overshoot after a reversal. Fade inward
     // travel under pressure, leaving the existing contact force intact.
     const depth=(k+1)/N;
     const trail=depth*depth*(-side*56*(wind.recoil||0)+26*(wind.impact||0));
     const free=trail<0?1-clamp(force[i]/90,0,1):1;
     const desired=.48*force[i]+air*.58+.36*prev+.16*next+trail*free;
     const collision=Math.max(0,force[i]-x[i]);
     const acc=freq*freq*(desired-x[i]+.44*collision)-freq*(1.52-.135*k)*v[i];
     v[i]=clamp(v[i]+h*acc,-1250,1250);
   }
   for(let i=0;i<10;i++){
     x[i]=clamp(x[i]+v[i]*h,-106,142);
     const k=i%5,d=x[i]-(k?x[i-1]:0);
     lift[i]=(k?lift[i-1]:0)+Math.min(5,d*d/560);
   }
 }
 for(let i=0;i<4;i++){
   const depth=i*4/3,k=Math.floor(depth),t=depth-k;
   const strength=j=>Math.max(force[j],force[j+5]);
   const f=strength(k)*(1-t)+strength(Math.min(k+1,4))*t;
   shade[i]+=(.085*f/110-shade[i])*(1-Math.exp(-dt*18));
 }
}
export function deflect(lock,v,sides,dt,wind,sample,smooth){
 const {span,chain}=lock.sections;
 const {force,x,lift}=chain;
 force.fill(0);
 for(let j=0;j<v.length;j+=2){
   const y=3848.5-unit*v[j+1];
   if(y<=1920)continue;
   const s=+(v[j]>0),px=Math.abs(v[j]*unit);
   const {hand,sleeve,dress}=sides[s];
   const u=Math.min(5,5*(y-1920)/span);
   const pressure=Math.min(110,88*sample(hand,px,y,88)+53*sample(sleeve,px,y,95)
     +39*sample(dress,px,y,76)*smooth((y-2980)/350))*smooth((px-220)/300);
   for(let k=0;k<N;k++){
     const i=k+s*N;
     force[i]=Math.max(force[i],pressure*smooth(1-Math.abs(u-k-1)/1.45));
   }
 }
 advanceChain(chain,dt,wind,lock.rate);
 for(let j=0;j<v.length;j+=2){
   const y=3848.5-unit*v[j+1];
   if(y<=1920)continue;
   const t=Math.min(5,5*(y-1920)/span),k=Math.min(4,Math.floor(t)),u=smooth(t-k);
   const mix=smooth((v[j]*unit+180)/360);
   const value=(a,i)=>(k?a[i-1]*(1-u):0)+a[i]*u;
   v[j]+=(value(x,k+5)*mix-value(x,k)*(1-mix))/unit;
   v[j+1]+=(value(lift,k+5)*mix+value(lift,k)*(1-mix))/unit;
 }
}

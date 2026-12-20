// R22.9. One parent-space pose per substep. Units are pixels of the
// 3749 x 7697 source drawing, seconds and radians. +side is viewer left.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sat=v=>clamp(v,0,1);
function ease(v){v=sat(v);return v*v*(3-2*v)}
export const armChain=Object.freeze([
 {name:'shoulder',x:405,y:2220,span:0},
 {name:'elbow',x:624,y:2920,span:330},
 {name:'wrist',x:923,y:3565,span:180}
].map(Object.freeze));
function child(parent,dx,dy,angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x:parent.x+c*dx-s*dy,y:parent.y+s*dx+c*dy};
}
function along(a,b,u){return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u}}

// The limb pivots used to estimate torque are also used for skinning.
// Masses are relative weights for this drawing, not human measurements.
export function projectRig(arms,hip,trail,legs){
 const pelvis={x:-100*hip,y:4010};
 const chest=child(pelvis,0,-1610,-.045*hip);
 const neck=child(chest,0,-430,0);
 const head=child(neck,0,-550,0);
 const com={x:0,y:0};
 let mass=0;
 function weigh(p,w){mass+=w;com.x+=p.x*w;com.y+=p.y*w}
 weigh(head,14);weigh(along(chest,pelvis,.45),37);weigh(pelvis,9);
 const branches=arms.map(({side,upper,elbow,hand},i)=>{
   const [a,b,c]=armChain,leg=legs[i];
   const shoulder=child(chest,-side*a.x,a.y-2400,0);
   const hinge=child(shoulder,-side*(b.x-a.x),b.y-a.y,side*upper);
   const wrist=child(hinge,-side*(c.x-b.x),c.y-b.y,side*(upper+elbow));
   const fingers=child(wrist,-side*92,230,side*(upper+elbow+hand));
   const socket=child(pelvis,-side*276,150,0);
   const knee=child(socket,0,1190,.071*trail+.035*side*leg.bend);
   const ankle=child(knee,0,1420,.105*trail+.042*side*leg.foot);
   weigh(along(shoulder,hinge,.45),3);weigh(along(hinge,wrist,.55),2);
   weigh(fingers,1);weigh(along(socket,knee,.43),9);weigh(along(knee,ankle,.48),5);
   return {shoulder,elbow:hinge,wrist,fingers,socket,knee,ankle};
 });
 com.x/=mass;com.y/=mass;
 return {pelvis,chest,neck,head,com,branches};
}

// A bounded second-order joint. Never carry velocity into a hard stop.
function joint(lo=-1,hi=1){
 return {x:0,v:0,step(h,target,rate,speed,damping=1){
   const a=rate*rate*(clamp(target,lo,hi)-this.x)-2*damping*rate*this.v;
   this.v=clamp(this.v+h*a,-speed,speed);
   this.x=clamp(this.x+h*this.v,lo,hi);
   if((this.x===hi&&this.v>0)||(this.x===lo&&this.v<0))this.v=0;
   return this.x;
 }};
}
export function skeleton(){
 const grip=joint(0,1),head=joint(0,1),collar=joint(0,1),pitch=joint(),yaw=joint();
 const swing=joint(-.163,.163),neck=joint(),waist=joint(),hips=joint(),trail=joint(),hem=joint();
 const recoil=joint(),impact=joint(0,1),lower=joint(0,1);
 const chains=[-1,1].map(side=>({side,bearing:joint(0,1),upper:joint(0,2.15),
   elbow:joint(-.34,.57),hand:joint(-.36,.18),knee:joint(0,.82),foot:joint(-.45,.65)}));
 let mean=0,stress=0;
 return (dt,{held,kind,side,room,height,vx=0,vy=0,bounce=0,age=0})=>{
   dt=clamp(dt,.001,.05);
   const n=Math.ceil(dt*240),h=dt/n;
   const lift=held?sat(room/Math.max(1,height)):0;
   const effort=1-.75*ease((age-2.4)/3.5);
   let arms,legs,rig,center,turn;
   for(let j=0;j<n;j++){
     const g=grip.step(h,ease(lift/.17),held?26:17,7);
     head.step(h,kind==='head'?g:0,21,6);
     collar.step(h,kind==='collar'?g:0,21,6);
     const x=yaw.step(h,held?vx:0,16,7,.91);
     const y=pitch.step(h,held?vy:0,14,6,.91);
     mean+=(x-mean)*(1-Math.exp(-h*5));
     turn=clamp((x-mean)*1.6,-1,1)*g;
     stress+=(sat(Math.hypot(vx,vy))-stress)*(1-Math.exp(-h*7));
     const hit=impact.step(h,bounce,39,10,.94);
     const hang=lower.step(h,g,17,5,.92);
     // A released arm flexes first and loses elevation gradually. Both
     // shoulders can carry load during a handover, never mirror an angle.
     arms=chains.map(c=>{
       const s=c.side,active=side===s&&held;
       const force=c.bearing.step(h,active?ease(lift/.38):0,active?21:18,active?5.5:6.8);
       const free=sat(g-force);
       // Project the elbow below the shoulder-to-wrist line in the
       // middle of the reach. Unloading leads with the upper arm, then
       // the forearm unfolds. Never drive through a reversed elbow.
       const elevation=c.upper.x;
       const traverse=ease(elevation/.74)*ease((2.12-elevation)/.91);
       const reach=force*(1-ease((elevation-.56)/1.13));
       const coast=ease(-c.upper.v/2.9);
       const beat=Math.sin(age*3.35+s*.95)*effort;
       const rest=free*(.084+.028*beat+.044*s*turn);
       const curl=.15*force+.42*reach+rest+.12*hit;
       const bend=c.elbow.step(h,curl+traverse*(.37-.17*coast-.09*s*turn),
         17,1.98,.94);
       // Limit the combined angular speed, so a straightening elbow
       // and a dropping shoulder cannot fling the hand in one frame.
       const target=force*(2.18+.027*s*x)+free*(.066+.033*beat+.053*s*x);
       const peak=active?3.74-.67*traverse-.30*Math.abs(c.elbow.v):
         3.78-.28*traverse-.14*Math.abs(c.elbow.v);
       const upper=c.upper.step(h,target-.39*bend,active?14:16,peak,.96);
       const hand=c.hand.step(h,-.16*force-.12*bend-(.16+.17*coast)*traverse-.028*c.elbow.v+
         .075*g*s*turn-.046*g*y,14,1.22,.9);
       return {side:s,force,upper,elbow:bend,hand};
     });
     legs=chains.map(c=>({bend:c.knee.x,foot:c.foot.x,curl:0,palm:0}));
     rig=projectRig(arms,hips.x,trail.x,legs);
     // Torque is measured about each actual support relative to the
     // projected mass center. Normalize mixed support during a handoff.
     let torque=0,total=0;
     center=0;
     arms.forEach((a,i)=>{
       const w=a.force*ease(a.upper/1.92),p=rig.branches[i].wrist;
       torque+=w*Math.atan2(rig.com.x-p.x,Math.max(800,rig.com.y-p.y));
       center+=w*a.side;total+=w;
     });
     const gravity=.155*Math.tanh(2.8*torque/Math.max(1,total));
     // Absorb the reaction to accelerating both arms through the chest
     // first, then the pelvic chain. The wrist pin never sees this delay.
     const momentum=chains.reduce((sum,c)=>sum+c.side*(c.upper.v+.42*c.elbow.v),0);
     const counter=recoil.step(h,Math.tanh(momentum/5),16,5,.92);
     const lean=swing.step(h,gravity+.052*turn+.023*g*x-.024*counter,13,.79,.9);
     neck.step(h,-3.3*lean-.28*turn-.11*g*x,14,3.1,.93);
     waist.step(h,3.8*lean-.73*center-.32*turn+.13*counter,16,3.6,.93);
     hips.step(h,.31*center+.21*turn+.24*waist.x-.093*counter+.11*hang*x,13,3,.89);
     trail.step(h,.71*hips.x+.31*hang*x+.12*turn,10,2.6,.81);
     hem.step(h,.48*hips.x+.42*trail.x-.15*turn,10,2.6,.76);
     for(const c of chains){
       const beat=effort*Math.sin(age*3.35+c.side*1.48-.48);
       const bend=c.knee.step(h,hang*(.24+.09*beat+.07*y)+.095*c.bearing.x,12,2.2,.9);
       c.foot.step(h,.58*bend+.13*c.side*trail.x+.07*hang*beat,10,1.9,.82);
     }
   }
   const limbs={L:legs[1],R:legs[0],trail:trail.x,pelvis:hips.x,impact:impact.x};
   return {grip:grip.x,head:head.x,collar:collar.x,load:arms[1].force-arms[0].force,
     lean:swing.x,center,turn,neck:neck.x,lower:lower.x,waist:waist.x,hem:hem.x,
     arms,limbs,rig,impact:impact.x,motion:{x:yaw.x,y:pitch.x,stress}};
 };
}

// Mix authored rest, seated and social poses once. No lift, struggle or
// weight pass writes these joints again. Face and audio retain ownership.
export function applySkeleton(p,f){
 const {grip:g,limbs,lower,center,motion,impact}=f;
 const mix=(key,weight,offset)=>{p[key]=(p[key]??0)*(1-weight)+offset};
 mix('ParamBodyAngleZ',g,1.65*f.waist+.88*center-.94*f.collar);
 mix('ParamAngleZ',g,4.7*f.neck);
 mix('ParamAngleY',g,-3.2*g*motion.y-4.5*impact);
 mix('ParamPelvis',lower,limbs.pelvis);
 mix('ParamSkirtFollow',lower,f.hem);
 for(const {side} of f.arms){
   const suffix=side>0?'L':'R',leg=limbs[suffix];
   mix('ParamLiftArm'+suffix,g,0);
   mix('ParamHipSwing'+suffix,lower,side*(.155*lower+.12*leg.bend)+.43*limbs.trail);
   mix('ParamKneeFlex'+suffix,lower,leg.bend+.54*impact);
   mix('ParamAnkleRoll'+suffix,lower,side*(.085*lower+.51*leg.foot+.07*impact)+.11*limbs.trail);
 }
}

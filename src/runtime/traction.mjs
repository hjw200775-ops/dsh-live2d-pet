import {limitTilt} from './landing.mjs';
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x)}

// Foot support goes away only after the cursor actually lifts the character.
// Preserve the velocities across a drop, including a second grab mid-recovery.
export function traction(){
 let torso=0,lower=0,shoulder=0,vt=0,vl=0,vs=0;
 return (dt,held,room,height,side)=>{
   const rise=held?Math.max(0,room)/Math.max(1,height):0;
   const target=smooth(rise/.17),pull=side*smooth(rise/.39);
   const count=Math.max(1,Math.ceil(dt*240)),h=dt/count;
   for(let i=0;i<count;i++){
     const rate=target>torso?27:21;
     vt+=h*(rate*rate*(target-torso)-2*rate*vt);
     torso+=vt*h;
     vl+=h*(24*24*(torso-lower)-44*vl);
     lower+=vl*h;
     vs+=h*(15*15*(pull-shoulder)-29*vs);
     shoulder+=vs*h;
   }
   return {grip:clamp(torso,0,1),legs:clamp(lower,0,1),load:clamp(shoulder,-1,1)};
 };
}

// The raised wrist and the upper arm are not collinear. Estimate the
// horizontal lever from the two segment lengths in the bind pose. A short
// arm near the waist cannot tilt the body as if it were already extended.
export function equilibrium(){
 let tilt=0,rate=0,center=0;
 return (dt,joint,load,q,turn)=>{
   let torque=0,tension=0;
   for(const arm of Array.isArray(joint)?joint:[joint]){
     const {side,upper,elbow}=arm;
     const forearm=upper+elbow;
     const reach=405+219*Math.cos(upper)+700*Math.sin(upper)
       +299*Math.cos(forearm)+645*Math.sin(forearm);
     const height=1730+219*Math.sin(upper)-700*Math.cos(upper)
       +299*Math.sin(forearm)-645*Math.cos(forearm);
     const extent=smooth(upper/2.08);
     const support=side*extent*(.58+.42*Math.max(0,load*side));
     const gravity=clamp(Math.atan2(reach,height),0,.27);
     tension+=support;
     torque+=support*gravity;
   }
   // Preserve a small counter-swing while transferring support.
   const target=torque+.024*Math.abs(load)*q.x+.027*(tension-center);
   const count=Math.max(1,Math.ceil(dt*240)),h=dt/count;
   for(let i=0;i<count;i++){
     rate+=h*(225*(target-tilt)-24*rate);
     tilt+=h*rate;
     center+=(tension-center)*(1-Math.exp(-h*12));
   }
   const lean=limitTilt(tilt+.78*q.angle+.054*turn);
   return {lean,center};
 };
}

// Ease out the vertical grab offset as the feet approach the floor. Bound
// the slope so a short drop cannot pull the body upward on release.
export function releasedHeight(offset,room,remaining){
 const u=clamp(remaining,0,1);
 const brake=offset>0?clamp(.85*(room/offset-1),0,.54):0;
 return offset*u*(1-brake*(1-u));
}

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>x*x*(3-2*x);

// Desktop pixels, seconds. Limit upward travel by available headroom.
// The normalized compression is continuous at contact and at rest.
export function landing(y,floor,t,velocity,room=Infinity){
 const distance=Math.max(0,floor-y);
 const v=distance?clamp(velocity*650,-Math.min(410,Math.sqrt(5000*Math.max(0,room))),650):0;
 const speed=Math.sqrt(v*v+5000*distance);
 const hit=(speed-v)/2500,after=t-hit;
 const strength=Math.min(1,speed/1550)*smooth(Math.min(1,distance/60));
 const u=clamp(after/.44,0,1);
 const squash=strength*(u<.22?smooth(u/.22):smooth((1-u)/.78));
 // Fade the horizontal throw to zero speed at touchdown, including low drops.
 const time=Math.min(hit,t),drag=Math.exp(-8*time);
 const drift=hit>0?(1-drag)*(1-1/(8*hit))+time/hit*drag:0;
 return {landing:true,drift,y:t>=hit?floor:y+v*t+1250*t*t,hit,squash,done:after>=.44};
}

// The grab itself follows input directly. Only angular motion accumulates
// momentum, so reversing a stroke never moves the grasp point backwards.
export function balance(){
 let mean=0,tilt=0,rate=0,knee=0;
 return (dt,vx,grip,impact)=>{
   const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
   for(let i=0;i<n;i++){
     mean+=(vx-mean)*(1-Math.exp(-h*5.4));
     const target=Math.tanh((vx-mean)*1.3)*grip;
     rate+=h*(225*(target-tilt)-26*rate);
     tilt+=rate*h;
   }
   // Also release the compression progressively when re-grabbed mid-landing.
   knee+=clamp(impact-knee,-5*dt,16*dt);
   return {turn:tilt,impact:knee};
 };
}
export function limitTilt(angle){
 const a=Math.abs(angle);
 return a<=.12?angle:Math.sign(angle)*(.12+.062*Math.tanh((a-.12)/.062));
}
export function limitPose(pose){
 for(const key of ['ParamPelvis','ParamSkirtFollow','ParamHipSwingL','ParamHipSwingR','ParamAnkleRollL','ParamAnkleRollR'])
   pose[key]=clamp(pose[key],-1,1);
 for(const key of ['ParamKneeFlexL','ParamKneeFlexR','ParamLiftArmL','ParamLiftArmR'])
   pose[key]=clamp(pose[key],0,1);
}
export const travel=248;

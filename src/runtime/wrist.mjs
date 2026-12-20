// R14. All coordinates are in the 3749 x 7697 source canvas.
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};

export function phase(seconds){
 const a=smooth((seconds-.55)/.95),b=smooth((seconds-4.2)/2.4);
 return {surprise:1-a,struggle:a-b,hurt:b};
}

export function reaction(p,seconds,g,stress,blink){
 const {surprise:a,struggle:b,hurt:c}=phase(seconds);
 const pulse=Math.sin(seconds*8.1),breath=Math.sin(seconds*3);
 const blend=(u,v,w)=>g*(a*u+b*v+c*w);
 const eyes=1+blend(.32,-.25+.12*pulse-.16*stress,-.23+.045*breath);
 p.ParamEyeLOpen=p.ParamEyeROpen=eyes*(1-blink);
 p.ParamBrowLY=p.ParamBrowRY=blend(.8,.29+.16*pulse,-.34);
 p.ParamBrowLAngle=p.ParamBrowRAngle=blend(.06,-.4,.66);
 p.BrowInnerUp=blend(.24,.36,.98);
 p.ParamMouthForm=blend(-.15,-.56,-.96);
 p.ParamMouthOpenY=blend(.84,.53+.24*pulse+.16*stress,.075+.042*breath);
 p.ParamEyeBallY=p.ParamEyeBallY*(1-g)+blend(.12,-.18*stress,.38);
 p.ParamCheek=blend(.26,.53,.66);
}

export function wristSide(binding){
 if(binding.kind!=='left'&&binding.kind!=='right')return 0;
 return (binding.depth??binding.point().y)>=3360?(binding.kind==='left'?1:-1):0;
}

export function bearing(){
 let load=0,speed=0;
 return (dt,side)=>{
   const count=Math.ceil(dt*180),h=dt/count;
   for(let i=0;i<count;i++){
     speed+=(175*(side-load)-25*speed)*h;
     load+=h*speed;
   }
   return Math.max(-1,Math.min(1,load));
 };
}

export function fatigue(p,seconds,grip){
 const tired=phase(seconds).hurt*grip;
 for(const id of ['ParamLiftArmL','ParamLiftArmR','ParamSkirtFollow','ParamHipSwingL','ParamHipSwingR']){
   p[id]*=1-.47*tired;
 }
}

export function weight(p,load,q){
 const amount=Math.abs(load);
 if(!amount)return;
 const held=load>0?'ParamLiftArmL':'ParamLiftArmR';
 p[held]*=1-amount;
 p.ParamBodyAngleZ-=load*2.6;
 p.ParamAngleZ-=load*3.6;
 p.ParamPelvis=Math.max(-1,Math.min(1,p.ParamPelvis+.22*load));
 p.ParamSkirtFollow=Math.max(-1,Math.min(1,p.ParamSkirtFollow+.14*load+.12*amount*q.hem));
}

// Rotate the entire sleeve, cuff and fingers together. No interpolation
// between vertex positions at opposite angles, which would shrink the wrist.
export function shoulder(core){
 const read=core.getDrawableVertices.bind(core),cache=new Map();
 const sides=core._model.drawables.ids.map(id=>{
   const n=Number(id.replace('ArtMeshLayer',''));
   return n>=529&&n<=536||n>=507&&n<=520?1:n>=521&&n<=528||n>=493&&n<=506?-1:0;
 });
 let load=0,cos=1,sin=0;
 core.getDrawableVertices=i=>{
   const v=read(i),side=sides[i];
   if(!(side*load>0))return v;
   if(!cache.has(i))cache.set(i,new Float32Array(v.length));
   const out=cache.get(i),cx=-side*440,cy=2280;
   for(let j=0;j<v.length;j+=2){
     const x=v[j]*3749-cx,y=3848.5-v[j+1]*3749-cy;
     out[j]=(cx+x*cos-y*sin-32*load)/3749;
     out[j+1]=(3848.5-cy-x*sin-y*cos+115*Math.abs(load))/3749;
   }
   return out;
 };
 return (amount,motion=0)=>{
   load=amount;
   const radians=amount*2.16+.072*Math.abs(amount)*motion;
   cos=Math.cos(radians);sin=Math.sin(radians);
 };
}

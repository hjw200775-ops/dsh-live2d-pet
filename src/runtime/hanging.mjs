import {travel} from './landing.mjs';
import {landmark} from './attachment.mjs';
const unit=3749;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};

// A chain of damped rotations. Use substeps at low frame rates and let
// velocity decay through release instead of resetting on pointer-up.
function spring(rate,damping){
 let x=0,v=0;
 return (dt,target)=>{
   const count=Math.max(1,Math.ceil(dt*240)),h=dt/count;
   for(let i=0;i<count;i++){
     v+=h*(rate*rate*(target-x)-2*damping*rate*v);
     x+=v*h;
   }
   return x;
 };
}
export function hanging(){
 const hips=spring(13,.84),cloth=spring(10,.78),swing=spring(9,.72);
 const legs=[1,-1].map(sign=>({sign,knee:spring(13,.8),ankle:spring(10,.74),
   elbow:spring(11,.94),hand:spring(10,.79)}));
 return (pose,dt,age,g,load,q,impact=0,turn=0,legsGrip=g,center=0)=>{
   dt=clamp(dt,.001,.05);
   const effort=1-.72*smooth((age-2.8)/3.5);
   const lateral=legsGrip*(q.x-q.leg);
   const pelvis=hips(dt,.21*load+.17*center+.25*lateral+.12*legsGrip*q.x+.18*turn);
   const trail=swing(dt,.49*pelvis+.39*legsGrip*q.x+.22*center);
   const hem=cloth(dt,.58*pelvis+.38*trail);
   const cycle=age*4.15+.24*Math.sin(age*2.1);
   const blend=(key,target)=>{pose[key]=pose[key]*(1-g)+target};
   blend('ParamPelvis',pelvis+.075*g*effort*Math.sin(cycle-.35));
   blend('ParamSkirtFollow',hem+.16*g*q.hem);
   const result={pelvis,trail,impact};
   if(impact)pose.ParamAngleY-=4.5*impact;
   for(const leg of legs){
     const sign=leg.sign,key=sign===1?'L':'R';
     const support=clamp(sign*load,0,1);
     const free=clamp(g-Math.max(support,sign*center),0,1);
     const beat=Math.sin(cycle+(sign===1?0:Math.PI+.26));
     const bend=leg.knee(dt,legsGrip*(.22+effort*(.15+.18*beat)+.10*q.y)+.12*support+.04*Math.max(0,sign*center));
     const foot=leg.ankle(dt,.6*bend+.22*sign*trail+.10*legsGrip*effort*beat);
     const curl=leg.elbow(dt,clamp(free*(.095+.05*effort*beat+.065*sign*q.arm+.065*sign*turn)+.14*impact,0,.27));
     const palm=leg.hand(dt,-.85*curl+free*(.085*sign*q.arm-.065*q.y-.045));
     blend('ParamHipSwing'+key,sign*(.23*legsGrip+.16*bend)+.56*trail+.065*g*effort*beat);
     blend('ParamKneeFlex'+key,clamp(bend+.54*impact,0,.84));
     blend('ParamAnkleRoll'+key,sign*(.105*legsGrip+.62*foot+.09*impact)+.14*trail);
     result[key]={bend,foot,curl,palm};
   }
   return result;
 };
}

// Apply the same continuous field to skin, cloth, fingers and shoe layers.
// Read depth in bind space so the blend regions travel with the joints.
export function hangingMesh(core){
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const limbs=d.ids.map((id,i)=>{
   const n=Number(id.slice(12));
   const leg=n>=468&&n<=481;
   if(!leg&&!(n>=493&&n<=536))return null;
   const sign=(leg?n>=475:n>=529||n>=507&&n<=520)?1:-1;
   const v=d.vertexPositions[i];
   return {leg,sign,base:v.slice(),out:new Float32Array(v.length)};
 });
 const arms=[-1,1].map(sign=>({
   elbow:landmark(d,'ArtMeshLayer'+(sign>0?518:504),-sign*624,2920),
   wrist:landmark(d,'ArtMeshLayer'+(sign>0?509:495),-sign*923,3565)
 }));
 let state;
 core.getDrawableVertices=i=>{
   const v=read(i),part=limbs[i];
   if(!state||!part)return v;
   const {base,sign,leg,out}=part;
   const {bend,foot,curl,palm}=sign>0?state.L:state.R;
   if(leg){
     const tuck=Math.max(0,bend)*216,absorb=state.impact;
     const sweep=122*state.trail+58*(state.trail-state.pelvis);
     for(let j=0;j<v.length;j+=2){
       const depth=3848.5-base[j+1]*unit;
       const shin=smooth((depth-4870)/1810);
       const ankle=smooth((depth-5850)/850);
       // Distribute hip descent along thigh and shin. Below the ankle
       // cancel the entire translation, including all shoe overlays.
       const plant=smooth((depth-4220)/2380);
       const knee=smooth((depth-4290)/1010)*(1-smooth((depth-5300)/1280));
       const dx=-sweep*shin-sign*(48*bend*shin+50*foot*ankle+82*absorb*knee);
       out[j]=v[j]+dx/unit;
       out[j+1]=v[j+1]+(tuck*shin+travel*absorb*plant)/unit;
     }
   }else{
     if(Math.abs(curl)+Math.abs(palm)<.00001)return v;
     const arm=arms[+(sign>0)],w=arm.wrist(),e=arm.elbow();
     for(let j=0;j<v.length;j+=2){
       const depth=3848.5-base[j+1]*unit;
       let x=v[j]*unit,y=3848.5-v[j+1]*unit;
       for(let k=0;k<2;k++){
         const angle=sign*(k?curl*smooth((depth-2630)/580):palm*smooth((depth-3410)/310));
         if(!angle)continue;
         const px=k?e.x-sign*624:w.x-sign*923,py=k?e.y+2920:w.y+3565;
         const c=Math.cos(angle),s=Math.sin(angle),dx=x-px,dy=y-py;
         x=px+c*dx-s*dy;y=py+s*dx+c*dy;
       }
       out[j]=x/unit;out[j+1]=(3848.5-y)/unit;
     }
   }
   return out;
 };
 return frame=>{state=frame};
}

import {preserve} from './contact.mjs';
import {chestLayer} from './girdle.mjs';
const unit=3749;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x)}

// Cascaded rotations of the lumbar spine, pelvis and cloth. Hair receives
// the change in tilt, not a continuous force from holding one wrist.
export function secondary(){
 const x=new Float64Array(6),v=new Float64Array(6);
 function follow(i,target,rate,damping,h){
   v[i]+=h*(rate*rate*(target-x[i])-2*damping*rate*v[i]);
   x[i]+=h*v[i];
   return x[i];
 }
 return (dt,lean,turn,speed,grip,impact,center=0)=>{
   dt=clamp(dt,.001,.05);
   const n=Math.ceil(dt*240),h=dt/n;
   for(let i=0;i<n;i++){
     const waist=follow(0,Math.tanh(5.2*lean-.55*turn-1.38*center),19,.87,h);
     const hip=follow(1,.85*waist-.38*grip*speed-.50*center,14,.78,h);
     follow(2,.75*hip-.54*turn-.36*grip*speed,11,.61,h);
     follow(3,impact,16,.58,h);
     follow(4,Math.tanh(1.55*turn+.4*grip*speed+v[0]*.036),19,.58,h);
     follow(5,x[4],13,.5,h);
   }
   const bound=a=>clamp(a,-1,1);
   return {waist:bound(x[0]),hip:bound(x[1]),hem:bound(x[2]),
     pleat:bound(x[3]-.42*impact),recoil:bound(1.38*x[4]-.93*x[5])};
 };
}

export const fabricLayer=id=>id>=406&&id<=437||
 id===492||id>=538&&id<=543;
export const tailLayer=id=>id>=574&&id<=582;

// Precompute the same rest-space field across the bodice, waist ribbon,
// apron, side panels and hem trim. Arms and head stay in shoulder space.
export function drapeMesh(core){
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const parts=d.ids.map((name,i)=>{
   const id=Number(name.slice(12)),leg=id>=468&&id<=481,cloth=fabricLayer(id);
   if(!leg&&!cloth&&!tailLayer(id)&&!chestLayer(id))return null;
   const rest=d.vertexPositions[i],weights=new Float32Array(rest.length*4);
   let active=false;
   for(let j=0;j<rest.length;j+=2){
     const x=unit*rest[j],y=3848.5-unit*rest[j+1],k=j*4;
     const ribs=smooth((y-2370)/830),hips=smooth((y-2930)/1280);
     if(!ribs)continue;
     active=true;
     const lower=smooth((y-3730)/2320);
     // Counter-rotate below the ribs. Blend into a common translation at
     // the belt. Fade the corrective field before the planted shoe.
     const support=leg?1-smooth((y-4300)/2180):1;
     weights[k]=ribs*(1-hips)*64*support;
     weights[k+1]=hips*(1-lower*.42)*141*support;
     weights[k+2]=-x*ribs*(1-hips)*.083*support;
     weights[k+3]=-x*hips*(1-lower)*.052*support;
     if(!cloth)continue;
     const u=x/Math.max(440,420+.34*(y-3000));
     const flute=Math.sin(11*u),crest=Math.cos(11*u);
     weights[k+4]=lower*(162+27*crest);
     weights[k+5]=lower*(-x*.048+35*flute);
     weights[k+6]=lower*(x*.037+20*flute);
     weights[k+7]=lower*(34*crest-46);
   }
   if(!active)return null;
   return {guard:cloth||tailLayer(id),weights,out:new Float32Array(rest.length),solve:preserve(rest,d.indices[i]),stamp:-1};
 });
 let motion,frame=0;
 core.getDrawableVertices=i=>{
   const part=parts[i];
   if(!part||(!motion&&!part.guard))return read(i);
   if(part.stamp===frame)return part.out;
   const raw=read(i),{weights:w,out}=part;
   part.stamp=frame;
   // Thin accessory triangles can reverse even with the authored seat
   // deformation alone. Keep winding protection during neutral frames.
   if(!motion){out.set(raw);return part.solve(out)}
   const {waist,hip,hem,pleat}=motion;
   for(let j=0;j<raw.length;j+=2){
     const k=j*4;
     out[j]=raw[j]+(waist*w[k]+hip*w[k+1]+hem*w[k+4]+pleat*w[k+6])/unit;
     out[j+1]=raw[j+1]-(waist*w[k+2]+hip*w[k+3]+hem*w[k+5]+pleat*w[k+7])/unit;
   }
   return part.solve(out);
 };
 return state=>{
   frame++;
   motion=state&&Math.abs(state.waist)+Math.abs(state.hip)+Math.abs(state.hem)+Math.abs(state.pleat)>.00001?state:null;
 };
}

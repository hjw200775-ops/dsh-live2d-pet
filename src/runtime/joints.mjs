import {armChain} from './skeleton.mjs';
import {materialPoint,girdle,displacement,shoulderLoad} from './girdle.mjs';
import {landmark} from './attachment.mjs';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

// Independent, damped joint responses. Keep the releasing side until the
// springs settle so an overshoot never raises the opposite arm.
export function jointMotion(refined=false){
 const state=[0,0,0],velocity=[0,0,0];
 let side=0;
 return (dt,load,motion=0,flex=0)=>{
   // Unwind the previous arm before switching the active shoulder.
   // A sign change in the bearing must not mirror a still-raised sleeve.
   const switching=refined&&side*load<0&&state.some(x=>Math.abs(x)>.006);
   if(!switching&&Math.abs(load)>.001)side=Math.sign(load);
   const force=switching?0:Math.min(1,Math.abs(load));
   // Loaded elbow straightens under traction. Flexion returns as the
   // shoulder unloads, with a delayed, smaller counter-rotation at the cuff.
   const target=refined?[
     force*(2.19+.04*motion*side),
     force*(.19+.33*(1-force)+.13*flex-.09*motion*side),
     force*(-.14+.095*motion*side-.065*flex)
   ]:[2.16*force+.06*motion*load,
     force*(.37+.18*flex-.12*motion*side),
     force*(-.23+.19*motion*side-.10*flex)];
   const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
   for(let j=0;j<3;j++){
     const rate=(refined?[19,16,14]:[26,21,19])[j],damping=(refined?[.94,.87,.8]:[.76,.59,.54])[j];
     for(let k=0;k<n;k++){
       velocity[j]+=(rate*rate*(target[j]-state[j])-2*rate*damping*velocity[j])*h;
       if(refined){
         const speed=[5.45,2.45,2.05][j];
         velocity[j]=clamp(velocity[j],-speed,speed);
       }
       state[j]+=velocity[j]*h;
     }
   }
   if(refined){
     const elbow=clamp(state[1],0,.54);
     return {side,upper:clamp(state[0]-.49*elbow,0,2.14),elbow,
       hand:clamp(state[2],-.32,.12)};
   }
   const elbow=clamp(state[1],-.14,.69);
   return {side,upper:clamp(state[0]-.49*elbow,-.14,2.2),elbow,hand:clamp(state[2],-.58,.2)};
 };
}

// Each elbow and cuff retains its own angular velocity during a handoff.
// No transfer of a raised arm angle across the midline.
export function pairedMotion(){
 const steps=[jointMotion(true),jointMotion(true)];
 return (dt,load,motion,flex)=>steps.map((step,i)=>{
   const side=i?1:-1;
   const force=Math.max(0,side*load);
   return {...step(dt,side*force,motion,flex),side,force};
 });
}

function smooth(t){
 t=clamp(t,0,1);
 return t*t*(3-2*t);
}

// Shared deformation field across skin, cuff, trim and fingers. Rotate
// distal joints first in canvas coordinates so their pivots follow the arm.
export function articulate(core,connected=false,hierarchy=false){
 const read=core.getDrawableVertices.bind(core),cache=new Map();
 const sides=core._model.drawables.ids.map(id=>{
   const n=Number(id.replace('ArtMeshLayer',''));
   return n>=529&&n<=536||n>=507&&n<=520?1:n>=521&&n<=528||n>=493&&n<=506?-1:0;
 });
 // Match mirrored drawable sets. The sleeve overlaps the upper arm at the elbow.
 const segments=core._model.drawables.ids.map((id,i)=>{
   const n=Number(id.replace('ArtMeshLayer',''));
   const part=n+(sides[i]<0?(n>=521?8:14):0);
   return part===536?-1:part>=529&&part<=534?2:part<=510||part>=517&&part<=520||part===535?1:0;
 });
 // Sleeve pattern in rest coordinates, mirrored for the opposite arm.
 const sleeve=core._model.drawables.ids.map((id,i)=>{
   const n=Number(id.replace('ArtMeshLayer',''));
   return n+(sides[i]<0?(n>=521?8:14):0);
 });
 const d=core._model.drawables;
 // Use a fixed rest-space field across skin, trim and cuff layers.
 // The moving elbow can no longer move a vertex into another joint's band.
 const rest=hierarchy?sides.map((side,i)=>side?d.vertexPositions[i].slice():null):null;
 const shoulders=connected?[landmark(d,'ArtMeshLayer341',430,2110),landmark(d,'ArtMeshLayer351',-430,2110)]:null;
 const distal=connected?[-1,1].map(sign=>[
   landmark(d,'ArtMeshLayer'+(sign>0?509:495),-sign*923,3565),
   landmark(d,'ArtMeshLayer'+(sign>0?518:504),-sign*624,2920)
 ]):null;
 const torso=connected?girdle(d):null;
 let load=0,state=shoulderLoad(0,0,0);
 const rotations=[null,null],strengths=[0,0];
 const deform=i=>{
   const v=read(i);
   const limb=sides[i];
   if(!limb)return torso?torso(i,v,state):v;
   const side=limb,angles=rotations[+(limb>0)],raised=!!angles;
   if(!raised&&!state.active)return v;
   if(!cache.has(i))cache.set(i,new Float32Array(v.length));
   const out=cache.get(i);
   const base=connected?shoulders[+(limb>0)]():null;
   const strength=strengths[+(limb>0)];
   const anchor=connected?displacement(-limb*415,2180,state):null;
   if(!raised){
     for(let j=0;j<v.length;j+=2){
       out[j]=v[j]+anchor.x/3749;
       out[j+1]=v[j+1]-anchor.y/3749;
     }
     return out;
   }
   if(connected&&!angles[0].origin){
     const pivots=distal[+(side>0)];
     angles[0].origin=pivots[0]();angles[1].origin=pivots[1]();angles[2].origin=base;
   }
   for(let j=0;j<v.length;j+=2){
     let x=v[j]*3749,y=3848.5-v[j+1]*3749;
     const depth=rest?3848.5-rest[i][j+1]*3749:y;
     if(angles[1].segment){
       const part=sleeve[i],dy=depth-2920;
       const w=angles[1].weight;
       const rx=-side*(rest?rest[i][j]*3749:x);
       if(part===518||part===535){
         // Re-cut the bowed sleeve around the elbow-to-cuff axis.
         const u=clamp(dy/570,0,1);
         const correction=22*Math.sin(Math.PI*u*2)*Math.sin(Math.PI*u)+6*u;
         const inset=part===535 ? .26*(1-smooth((dy-330)/120)) : .09*smooth((dy-140)/290);
         x-=side*w*(correction-inset*(rx-548-.5*dy));
       }
       if(part===516||part===518){
         // Fit both sleeve ends to the same rounded elbow in rest space.
         // Only compress the terminal corners, leaving the shafts rigid.
         const dx=rx-548;
         const along=part===516?dy:-.447*dx-.894*dy;
         const radius=Math.hypot(dx,dy);
         const fit=w*smooth((along+60)/115)*Math.max(0,1-102/Math.max(1,radius));
         x+=side*dx*fit;
         y-=dy*fit;
       }else if(part===536){
         const dx=rx-548,r=Math.hypot(dx,dy),limit=62;
         const scale=w*smooth((dy+165)/140)*Math.max(0,1-limit/Math.max(1,r));
         x+=side*dx*scale;y-=dy*scale;
       }
     }
     for(const joint of angles){
       if(joint.segment===1 && segments[i]>0 && sleeve[i]!==518 && sleeve[i]!==535){
         // Align the cuff and hand as one piece after the wrist rotates.
         const dx=x+side*790,dy=y-3390;
         x+=dx*joint.dc-dy*joint.ds;
         y+=dx*joint.ds+dy*joint.dc;
       }
       // The continuous skin under the sleeve crosses both bones.
       const skin=joint.segment===1&&segments[i]===-1;
       if(!skin&&joint.segment && segments[i]<joint.segment)continue;
       const local=rest?depth:depth-(joint.origin?.y||0);
       if(local<=joint.start)continue;
       const mix=skin?smooth((local-2770)/225):local>=joint.end?1:smooth((local-joint.start)/(joint.end-joint.start));
       const c=mix===1?joint.c:Math.cos(joint.a*mix);
       const s=mix===1?joint.s:Math.sin(joint.a*mix);
       const px=joint.x+(joint.origin?.x||0);
       const py=joint.y+(joint.origin?.y||0);
       const dx=x-px,dy=y-py;
       x=px+c*dx-s*dy;
       y=py+s*dx+c*dy;
     }
     if(connected){
       // Keep the axillary seam underneath the lifted frill. Compress
       // the upper puff along the arm, never the wrist or the elbow.
       const reach=angles[1].segment && segments[i]>0 ? Infinity : (rest?depth:depth-base.y);
       const root=1-smooth((reach-2100)/455);
       const cap=1-smooth((reach-2190)/545);
       const outside=-side*(x-base.x)-405;
       const fold=smooth((outside-95)/170)*cap*strength;
       x+=side*(root*strength*52+outside*cap*strength*.07);
       y+=(base.y+2220-y)*(.14*cap*strength+.16*fold);
       // Shape the underside into the armpit. Keep the contact point
       // and elbow fixed while easing the outer seam around the upper arm.
       const lower=smooth((y-base.y-2030)/180);
       const tuck=42*Math.exp(-(((outside-445)/130)**2));
       const drape=65*Math.exp(-(((outside-165)/133)**2));
       y+=strength*smooth(outside/100)*(1-smooth((reach-2620)/240))*
         (lower*(drape-tuck)+(1-lower)*18*cap);
       x+=anchor.x;y+=anchor.y;
     }
     out[j]=(x-(connected?0:32)*load)/3749;
     out[j+1]=(3848.5-y+(connected?0:115)*Math.abs(load))/3749;
   }
   return out;
 };
 // Translate all matching skin and sleeve layers together. Use the
 // pre-contact reader to avoid sampling the correction itself.
 const unpinned={_model:core._model,getDrawableVertices:deform};
 const sockets=connected?[[341,501,405],[351,515,-405]].map(([a,b,x])=>({
   trim:materialPoint(unpinned,a,x,2220),sleeve:materialPoint(unpinned,b,x,2220)
 })):null;
 const aligned=new Map();
 core.getDrawableVertices=i=>{
   const limb=sides[i];
   if(!connected||!limb||!state.active)return deform(i);
   const socket=sockets[+(limb>0)];
   if(!socket.delta){
     const [x,y]=socket.trim(),[u,v]=socket.sleeve();
     // Keep a small amount of cloth sliding; blend out when unloaded.
     const w=(hierarchy?1:.92)*smooth((Math.max(...strengths)+state.head)/.35);
     socket.delta=[(x-u)*w/3749,(v-y)*w/3749];
   }
   const [dx,dy]=socket.delta,v=deform(i);
   if(!aligned.has(i))aligned.set(i,new Float32Array(v.length));
   const out=aligned.get(i);
   for(let j=0;j<v.length;j+=2){out[j]=v[j]+dx;out[j+1]=v[j+1]+dy}
   return out;
 };
 return (amount,joints,head=0,sway=0)=>{
   if(connected)for(const socket of sockets)socket.delta=null;
   load=amount;
   rotations.fill(null);strengths.fill(0);
   for(const arm of Array.isArray(joints)?joints:[joints]){
     if(!arm?.side)continue;
     const {side,upper,elbow,hand}=arm;
     const amount=arm.force??Math.abs(load);
     // Keep the clavicle involved until the sleeve has come down.
     const support=hierarchy?Math.max(amount,.68*smooth((upper-.19)/1.52)):amount;
     const tension=Math.min(support,Math.max(0,upper*1.6));
     strengths[+(side>0)]=connected?Math.abs(shoulderLoad(side,tension,upper).up):0;
     if(Math.abs(upper)+Math.abs(elbow)+Math.abs(hand)+amount<.0001)continue;
     rotations[+(side>0)]=rotate(side,upper,elbow,hand,arm.idleJoint);
     if(connected&&arm.wave){
       const [wrist,hinge]=rotations[+(side>0)];
       // Rotate each overlapping piece intact about its anatomical center.
       hinge.weight=smooth(Math.abs(hinge.a)/1.1);
       const tilt=-side*.21*hinge.weight;
       hinge.dc=Math.cos(tilt)-1;
       hinge.ds=Math.sin(tilt);
       hinge.x=-side*548;
       wrist.x=-side*886;
       hinge.segment=1;wrist.segment=2;
       hinge.start=hinge.end=wrist.start=wrist.end=-Infinity;
     }
   }
   if(connected){
     state=shoulderLoad(0,0,0,head,sway);
     state.up=strengths[1]-strengths[0];
     state.active=state.active||Math.max(...strengths)>.00001;
   }
 };
 function rotate(side,upper,elbow,hand,idle){
   function joint(x,y,a,span){
     a*=side;
     return {x:-side*x,y,a,c:Math.cos(a),s:Math.sin(a),start:y-span,end:y+span};
   }
   const angles=connected?armChain.map(({x,y,span},index)=>
     joint(x,y,[upper,elbow,hand][index],idle?[0,145,95][index]:span)).reverse():
     [joint(932,3590,hand,180),joint(637,2910,elbow,330),joint(440,2280,upper,0)];
   angles[2].start=angles[2].end=-Infinity;
   return angles;
 }
}

// Signed torso angle has its own inertia, independent of which limb is held.
export function swing(){
 let angle=0,velocity=0;
 return (dt,load,x)=>{
   const target=.135*load+.034*Math.abs(load)*x;
   const n=Math.max(1,Math.ceil(dt*180)),h=dt/n;
   for(let i=0;i<n;i++){
     velocity+=(175*(target-angle)-10*velocity)*h;
     angle+=velocity*h;
   }
   return angle;
 };
}

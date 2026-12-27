import {chainState,deflect} from './strand-chain.mjs';
import {preserve} from './contact.mjs';
const unit=3749;
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
const height=(v,i)=>3848.5-unit*v[i+1];
const bin=y=>Math.floor((y-1600)/90);
const count=34;

// A vertex entering a neighbouring skirt band can change the measured gap
// in one frame. Smooth just that correction, never the authored arm pose.
export function armClearance(side, target, seconds) {
 const next = Number.isFinite(target) ? Math.max(0, Math.min(110, target)) : 0;
 if (!side.ready) {
   side.ready = true;
   return side.offset = next;
 }
 const dt = Number.isFinite(seconds) ? Math.max(0, Math.min(.05, seconds)) : 1/60;
 const delta = next - side.offset;
 if (next !== 0 && Math.abs(delta) <= 1.5) return side.offset;
 const outward = delta > 0;
 const rate = outward ? 380 : 155;
 const eased = Math.abs(delta) * -Math.expm1(-dt / (outward ? .07 : .115));
 side.offset += Math.sign(delta) * Math.min(eased, rate * dt);
 if (next === 0 && side.offset < .02 && side.offset <= rate * dt) side.offset = 0;
 return side.offset;
}

// Sample both sides of a horizontal strip. Retain separate profiles for
// the fingertips, sleeve and dress instead of one head-sized collider.
function profile(){
 const lo=new Float32Array(count),hi=new Float32Array(count);
 return {
   reset(){lo.fill(Infinity);hi.fill(-Infinity)},
   add(v,side,dx=0){
     for(let i=0;i<v.length;i+=2){
       const y=height(v,i),k=bin(y),x=side*v[i]*unit+dx*smooth((y-2550)/710);
       for(let j=Math.max(k-1,0);j<=Math.min(count-1,k+1);j++){
         lo[j]=Math.min(lo[j],x);hi[j]=Math.max(hi[j],x);
       }
     }
   },
   clearance(other){
     let gap=Infinity;
     for(let k=16;k<count;k++)gap=Math.min(gap,other.lo[k]-hi[k]);
     return gap;
   },
   pressure(x,k,r){
     if(k<0||k>=count)return 0;
     return smooth(1-Math.max(lo[k]-x,x-hi[k],0)/r);
   },lo,hi
 };
}

function spring(state,target,dt,frequency,damping=1.6){
 const n=Math.max(1,Math.ceil(dt*180)),h=dt/n;
 for(let i=0;i<n;i++){
   state.v+=(frequency*frequency*(target-state.x)-damping*frequency*state.v)*h;
   state.x+=state.v*h;
 }
 return state.x;
}

// Install after joint/leg deformation and winding protection. Only the
// current render buffers are modified. All front face and bang IDs bypass it.
export function locks(body,head,detailed=false,refined=false,clothing=null){
 if(refined&&head)head.lockShadows=new Map();
 const d=body._model.drawables,read=body.getDrawableVertices.bind(body);
 const hd=head?._model.drawables,readHair=head?.getDrawableVertices.bind(head);
 const sides=[-1,1].map(sign=>({sign,dress:profile(),hand:profile(),sleeve:profile(),offset:0,limbs:[]}));
 const limbs=new Map(),hair=new Map(),skirts=[];
 function buffer(raw,i){
   return {out:new Float32Array(raw.vertexPositions[i].length),solve:preserve(raw.vertexPositions[i],raw.indices[i]),stamp:-1};
 }
 d.ids.forEach((id,i)=>{
   const n=Number(id.replace('ArtMeshLayer',''));
   if([417,424,429,414].includes(n))skirts.push(i);
   if(!(n>=493&&n<=536))return;
   const side=sides[+(n>=521&&n<=528||n>=493&&n<=506)];
   const item={...buffer(d,i),side,i,hand:n>=521&&n<=526||n>=529&&n<=534};
   limbs.set(i,item);side.limbs.push(item);
 });
 hd?.ids.forEach((id,i)=>{
   const order=hd.renderOrders[i];
   if(order<3||order>28)return;
   hair.set(i,{...buffer(hd,i),sections:detailed?sections(hd.vertexPositions[i]):null,state:[{x:0,v:0},{x:0,v:0}],rate:14+order%6});
 });
 const wind={x:0,y:0};
 if(refined)for(const [i,lock] of hair){
   lock.sections.chain=chainState();
   head.lockShadows.set(i,lock.sections.chain.shade);
 }
 let frame=0,stamp=-1,dt=1/60;
 function prepare(){
   if(stamp===frame)return;
   stamp=frame;
   for(const side of sides){
     const {dress,hand,sleeve,sign}=side;
     dress.reset();hand.reset();sleeve.reset();
     const short = Boolean(clothing?.profile(dress,sign));
     // Changing the actual skirt invalidates the previous clearance geometry.
     if (short !== side.short) { side.ready = false; side.short = short; }
     if(!short){
       for(const i of skirts)if(d.opacities[i]>.02)dress.add(read(i),sign);
     }
     for(const item of side.limbs){
       if(d.opacities[item.i]<=.02)continue;
       (item.hand?hand:sleeve).add(read(item.i),sign);
     }
     const gap=Math.min(dress.clearance(hand),dress.clearance(sleeve)+32);
     // Allow the cloth to pass behind the forearm at the waist.
     armClearance(side,110*smooth((48-gap)/170),dt);
     if(side.offset){
       hand.reset();sleeve.reset();
       for(const item of side.limbs)if(d.opacities[item.i]>.02)
         (item.hand?hand:sleeve).add(read(item.i),sign,side.offset);
     }
   }
 }
 body.getDrawableVertices=i=>{
   const item=limbs.get(i);
   if(!item)return read(i);
   prepare();
   if(item.stamp===frame)return item.out;
   const v=item.out;v.set(read(i));
   const dx=item.side.sign*item.side.offset;
   if(dx){
     for(let j=0;j<v.length;j+=2)v[j]+=dx*smooth((height(v,j)-2550)/710)/unit;
     item.solve(v);
   }
   item.stamp=frame;
   return v;
 };
 if(head)head.getDrawableVertices=i=>{
   const lock=hair.get(i);
   if(!lock)return readHair(i);
   if(lock.stamp===frame)return lock.out;
   prepare();
   const v=lock.out;v.set(readHair(i));
   if(detailed){
     if(refined)deflect(lock,v,sides,dt,wind,sample,smooth);
     else bend(lock,v,sides,dt,wind);
     lock.solve(v);lock.stamp=frame;return v;
   }
   const forces=[0,0];
   for(let j=0;j<v.length;j+=2){
     const y=height(v,j);
     if(y<1940)continue;
     const x=Math.abs(v[j]*unit),k=bin(y),s=+(v[j]>0);
     const {hand,sleeve,dress}=sides[s];
     const pressure=74*hand.pressure(x,k,130)+48*sleeve.pressure(x,k,110)
       +32*dress.pressure(x,k,90)*smooth((y-3060)/380);
     forces[s]=Math.max(forces[s],Math.min(105,pressure)*smooth((x-260)/320));
   }
   const left=spring(lock.state[0],forces[0],dt,lock.rate);
   const right=spring(lock.state[1],forces[1],dt,lock.rate);
   for(let j=0;j<v.length;j+=2){
     const w=smooth((height(v,j)-1920)/1130);
     const mix=smooth((unit*v[j]+180)/360);
     v[j]+=w*((left+right)*mix-left)/unit;
   }
   lock.solve(v);
   lock.stamp=frame;
   return v;
 };
 return (seconds,motion,cloth)=>{
   frame++;dt=Math.max(.001,Math.min(.05,seconds||1/60));
   wind.recoil=cloth?.recoil||0;wind.impact=cloth?.pleat||0;
   wind.x=-(motion?.x||0);wind.y=motion?.y||0;
 };
}

// Three coupled sections on each side of a rear lock. Distances and
// collision forces use local canvas pixels; DPI never enters the solver.
function sections(vertices){
 let bottom=1920;
 for(let j=0;j<vertices.length;j+=2)bottom=Math.max(bottom,height(vertices,j));
 return {span:Math.max(490,bottom-1920),nodes:Array.from({length:6},()=>({x:0,v:0})),targets:new Float32Array(6)};
}
function sample(shape,x,y,r){
 const u=(y-1600)/90-.5,k=Math.floor(u);
 return shape.pressure(x,k,r)*(1-smooth(u-k))+shape.pressure(x,k+1,r)*smooth(u-k);
}
function bend(lock,v,sides,dt,wind){
 const {nodes,targets,span}=lock.sections;
 targets.fill(0);
 for(let j=0;j<v.length;j+=2){
   const y=height(v,j);
   if(y<=1920)continue;
   const s=+(v[j]>0),x=Math.abs(v[j]*unit);
   const {hand,sleeve,dress}=sides[s];
   const force=Math.min(110,82*sample(hand,x,y,110)+51*sample(sleeve,x,y,104)
     +34*sample(dress,x,y,88)*smooth((y-2980)/420))*smooth((x-230)/350);
   const depth=Math.min(3,3*(y-1920)/span);
   for(let k=0;k<3;k++){
     const i=3*s+k;
     targets[i]=Math.max(targets[i],force*smooth(1-Math.abs(depth-k-1)/1.35));
   }
 }
 for(let s=0;s<2;s++){
   let parent=0;
   for(let k=0;k<3;k++){
     const i=s*3+k;
     const push=targets[i]+(s?1:-1)*wind.x*(12+14*k)+wind.y*4*k;
     const target=.72*push+.28*parent;
     parent=spring(nodes[i],target,dt,lock.rate+6-4*k,1.38-.14*k);
   }
 }
 for(let j=0;j<v.length;j+=2){
   const y=height(v,j);
   if(y<=1920)continue;
   const t=Math.min(3,3*(y-1920)/span),k=Math.min(2,Math.floor(t)),u=smooth(t-k);
   const mix=smooth((unit*v[j]+180)/360);
   const left=(k?nodes[k-1].x*(1-u):0)+nodes[k].x*u;
   const right=(k?nodes[k+2].x*(1-u):0)+nodes[k+3].x*u;
   v[j]+=((left+right)*mix-left)/unit;
 }
}

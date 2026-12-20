import {swayAngle} from './sway-arc.mjs';
import {shapes} from './landmarks.mjs';
import {materialPoint} from './girdle.mjs';
import {landmark} from './attachment.mjs';
import {bindPoint} from './garments.mjs';

const U=3749,Y=3848.5,between=(n,a,b)=>n>=a&&n<=b;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,k)=>a+(b-a)*k;
// In type 1 the contour's bottom vertex lies ten canvas units to the
// left of the neck axis at rest. Only transfer horizontal motion.
// Invert the later sway rotation to preserve the existing vertical bob.
export function shyTransfer(f,root,chin,initial){
 const fade=clamp(Math.min(f.time/160,(2350-f.time)/460));
 const weight=fade*fade*(3-2*fade)*(f.releaseWeight??1);
 const delta=root-chin-10/U;
 let x=delta*weight;
 // Ease the seated entry from the actual pose on pointer release.
 // Follow the same 35..400 ms beat as the first torso sway.
 if(initial!==undefined&&f.seat>0&&f.time<400){
   const u=clamp((f.time-35)/365);
   const entry=delta-initial*(1-u*u*(3-2*u));
   x=mix(x,entry*(f.releaseWeight??1),f.seat);
 }
 return {x,y:-x*Math.tan(swayAngle(f))};
}
export function portraitArm(n){
 if(between(n,90,104)||between(n,254,257)||between(n,267,275)||between(n,675,687))return 'left';
 if(between(n,73,89)||between(n,250,253)||between(n,258,266)||between(n,303,322)||between(n,688,704))return 'right';
}
export function physicalArm(id){
 const n=Number(id.slice(12));
 if(between(n,529,536)||between(n,507,520))return 'left';
 if(between(n,521,528)||between(n,493,506))return 'right';
}
export function fitShape(key){
 const a=shapes[key]||shapes.default,l=a.left;
 const upper=(l.wrist[1]-l.shoulder[1])/1320;
 return {...a,shoulderLine:l.shoulder[1]+275*upper,upper,
   lower:(a.sole-l.hip[1])/(shapes.default.sole-3964),hip:(l.hip[1]+a.right.hip[1])/2};
}
const table=Object.fromEntries(Object.keys(shapes).map(k=>[k,fitShape(k)]));
export function skirtLift(fit,outfit,n,seat){
 if(outfit?.skirt||!(n===105||n===158||between(n,164,196)))return 0;
 const amount=fit.lower<1?fit.lower*(1070+300*clamp((.55-fit.lower)/.42)):
   outfit?.body==='default'&&outfit.lean?1310:0;
 return amount*seat*seat*(3-2*seat);
}
export function supportShift(f,s,bare){
 return mix(shapes.default.sole-(bare?f.bare:f.sole),7697*.515-f.hip,s);
}

// Use angles, not a vertical interpolation of endpoint offsets. When an
// arm passes horizontal, interpolated translations collapse its sleeve.
export function armFrame(fit,side,[s,e,w],weight=1,joints=null){
 const ref=shapes.default[side],local=fit[side];
 function turn(a,b,p,q){
   const x=b[0]-a[0],y=b[1]-a[1],u=x+q.x-p.x,v=y+q.y-p.y;
   return Math.atan2(x*v-y*u,x*u+y*v)*weight;
 }
 // The smaller portrait has separate hand meshes. Keep its native prop
 // clips in control while a DSH animation is using this side.
 const direct=joints?.idleJoint&&weight===1;
 const sign=side==='left'?1:-1;
 const above=direct?sign*joints.upper:turn(ref.shoulder,ref.elbow,s,e);
 const below=direct?above+sign*joints.elbow:turn(ref.elbow,ref.wrist,e,w);
 const wrist=sign*(joints?.hand||0)*weight;
 const wc=Math.cos(wrist),ws=Math.sin(wrist);
 const [wx,wy]=local.wrist;
 const [cx,cy]=direct?[-sign*360,2411]:local.elbow;
 const x=cx-local.shoulder[0],y=cy-local.shoulder[1];
 const dx=s.x*fit.upper+x*(Math.cos(above)-1)-y*Math.sin(above);
 const dy=s.y*fit.upper+y*(Math.cos(above)-1)+x*Math.sin(above);
 return (px,py,depth,out,j,n)=>{
   if(wrist&&(between(n,73,78)||between(n,90,95))){
     const x=px*U-wx,y=Y-py*U-wy;
     px+=(x*(wc-1)-y*ws)/U;
     py-=(x*ws+y*(wc-1))/U;
   }
   if(direct){
     // Rotate the two overlapping sleeve caps as separate rigid pieces.
     const upper=n===84||n===85||n===100||between(n,250,275);
     depth=upper?2790:3030;
   }
   const a=mix(above,below,clamp((depth-2790)/240)),c=Math.cos(a)-1,t=Math.sin(a);
   out[j]=px+(dx+c*(px*U-cx)-t*(Y-py*U-cy))/U;
   out[j+1]=py-(dy+c*(Y-py*U-cy)+t*(px*U-cx))/U;
 };
}

// Transfer R11 displacements in the default material domain. Never pass a
// variant through R11's proportion parameter, or resize the portrait canvas.
export function retarget(core,head,model){
 const h=head._model.drawables,d=core._model.drawables;
 const old=head.getDrawableVertices.bind(head),read=core.getDrawableVertices.bind(core);
 const joint=(id,x,y)=>landmark(d,'ArtMeshLayer'+id,x,y,read);
 const waist=joint(334,0,3050),chest=joint(362,0,2150);
 const limbs={};
 const cuffs={left:materialPoint(core,535,-929,3600),right:materialPoint(core,527,929,3600)};
 for(const [side,sign] of [['left',-1],['right',1]]){
   const left=sign<0;
   limbs[side]=[joint(left?351:341,sign*405,2220),joint(left?518:504,sign*610,2910),joint(left?509:495,sign*870,3540)];
 }
 const parts=[],orders=Array.from(h.renderOrders),byOrder=[];
 orders.forEach((n,i)=>{
   byOrder[n]=i;
   const arm=portraitArm(n);
   if(!arm&&(!between(n,29,288)&&!between(n,323,394)))return;
   const v=h.vertexPositions[i].slice();
   const part=parts[i]={n,arm,v,out:new Float32Array(v.length),stamp:-1};
   if(between(n,116,157)){
     const leg=part.leg=d.ids.indexOf(n<137?'ArtMeshLayer479':'ArtMeshLayer472');
     part.pins=Array.from({length:v.length/2},(_,j)=>bindPoint(d.vertexPositions[leg],d.indices[leg],v[j*2],v[j*2+1]));
   }
 });
 let frame=0,fit=table.default,seat=0,lag=0,prepared=-1,mid,top,arms;
 function prepare(){
   if(frame===prepared)return;
   prepared=frame;mid=waist();top=chest();
   arms={};
   for(const side of ['left','right']){
     arms[side]=armFrame(fit,side,limbs[side].map(fn=>fn()),model.armSide===side?1-model.armMix:1,
       model.variantArms?.find(a=>a.side===(side==='left'?1:-1)));
   }
 }
 // Type 1 draws the neck from the portrait torso pass and the face
 // from a separate pass. Keep their horizontal translation in one frame
 // during the shy weight shift. No changes to the native turn or lean.
 const aligned=[],chinIndex=h.ids.indexOf('ArtMesh102'),neckIndex=h.ids.indexOf('ArtMesh468');
 function lowPoint(index){
   if(index<0)return -1;
   const v=h.vertexPositions[index];
   let k=0;
   for(let j=2;j<v.length;j+=2)if(v[j+1]<v[k+1])k=j;
   return k;
 }
 const chinPoint=lowPoint(chinIndex),neckPoint=lowPoint(neckIndex);
 let alignedFrame=-1,shift,owner,initial;
 function transferred(i){
   const v=old(i),f=model.tapCarry||model.tapMotion;
   if(fit!==table.type1||f?.kind!=='chest'||chinPoint<0||neckPoint<0)return v;
   if(alignedFrame!==frame){
     const prior=alignedFrame===frame-1?shift?.x??0:0;
     alignedFrame=frame;
     prepare();
     const chin=old(chinIndex)[chinPoint];
     const root=h.vertexPositions[neckIndex][neckPoint]+top.x*fit.upper/U;
     if(f.releaseWeight==null&&owner!==model.tapOwner){
       owner=model.tapOwner;
       initial=f.time<100?root-chin-10/U-prior:undefined;
     }
     shift=shyTransfer(f,root,chin,initial);
   }
   if(!shift.x)return v;
   const out=aligned[i]??=new Float32Array(v.length);
   for(let j=0;j<v.length;j+=2){out[j]=v[j]+shift.x;out[j+1]=v[j+1]+shift.y}
   return out;
 }
 head.getDrawableVertices=i=>{
   const part=parts[i];
   if(!part)return transferred(i);
   if(!model.original&&(!part.arm||part.arm!==model.armSide))return old(i);
   if(part.stamp===frame)return part.out;
   prepare();
   const {n,arm,v,out,pins}=part,raw=h.vertexPositions[i];
   const leg=pins&&read(part.leg);
   // Lean uses the portrait skirt even at default proportions. Gather the
   // back panel, lace and front at the same rate as the seated leg pins.
   const gather=skirtLift(fit,model.outfit,n,seat);
   for(let j=0;j<v.length;j+=2){
     const x=v[j]*U,y=Y-v[j+1]*U;
     let dx,dy;
     if(leg){
       pins[j/2](leg,out,j);
       dx=(out[j]-v[j])*U*fit.lower;
       dy=(v[j+1]-out[j+1])*U*fit.lower;
     }else if(arm){
       // In an authored gesture the elbow, cuff and prop are already
       // animated together. Move the socket only, including clip sources.
       arms[arm](raw[j],raw[j+1],y,out,j,n);
       continue;
     }else{
       const t=clamp((y-2180)/850);
       dx=mix(top.x,mid.x,t)*fit.upper;
       dy=mix(top.y,mid.y,t)*fit.upper;
       const hem=clamp((y-3110)/1220)*fit.lower;
       dx+=hem*(lag+x*.04*seat);
       dy+=hem*(n<64?0:seat*153);
       if(gather)dy-=gather*clamp((y-3110)/3370);
     }
     out[j]=raw[j]+dx/U;out[j+1]=raw[j+1]-dy/U;
   }
   part.stamp=frame;
   return out;
 };
 const center=n=>{
   const v=head.getDrawableVertices(byOrder[n]);
   let x=0,y=0;
   for(let j=0;j<v.length;j+=2){x+=v[j];y+=v[j+1]}
   return [x*2*U/v.length,Y-y*2*U/v.length];
 };
 model.aim=point=>({head:point([0,1450]),left:point(center(96)),right:point(center(79)),collar:point([0,fit.jaw[1]+(fit.upper<.3?100:230)])});
 const front=orders.map((n,i)=>i).filter(i=>parts[i]?.arm).sort((i,j)=>orders[j]-orders[i]);
 model.pick=(x,y)=>{
   if(!model.original&&!model.armSide)return;
   for(const i of front){
     const {arm:kind,v:rest,n}=parts[i];
     if(!model.original&&kind!==model.armSide||h.opacities[i]<.1)continue;
     const v=head.getDrawableVertices(i),ix=h.indices[i];
     for(let j=0;j<ix.length;j+=3){
       const a=2*ix[j],b=2*ix[j+1],c=2*ix[j+2];
       const ax=v[b]-v[a],ay=v[b+1]-v[a+1],bx=v[c]-v[a],by=v[c+1]-v[a+1];
       const det=ax*by-ay*bx;
       if(Math.abs(det)<1e-11)continue;
       const dx=(x-U/2)/U-v[a],dy=(Y-y)/U-v[a+1];
       const u=(dx*by-dy*bx)/det,w=(dy*ax-dx*ay)/det;
       if(u<0||w<0||u+w>1)continue;
       const at=(r,k)=>r[a+k]*(1-u-w)+r[b+k]*u+r[c+k]*w;
       const alternate=n>=303;
       return {kind,depth:alternate?3540:Y-at(rest,1)*U,point(){
         if(alternate&&model.armSide!==kind){
           const [x,y]=model.original?center(kind==='left'?96:79):cuffs[kind]();
           return {x:x+U/2,y};
         }
         const r=head.getDrawableVertices(i);
         return {x:U/2+at(r,0)*U,y:Y-at(r,1)*U};
       }};
     }
   }
   if(!model.original)return;
   const kind=y<fit.jaw[1]+25?'head':y<fit.shoulderLine?'collar':'body';
   const offset=()=>kind==='head'?head.neckOffset():chest();
   const start=offset();
   return {kind,point(){
     const p=offset(),weight=kind==='head'?1:fit.upper;
     return {x:x+(p.x-start.x)*weight,y:y+(p.y-start.y)*weight};
   }};
 };
 return (s,pose,cloth)=>{
   frame++;seat=s;lag=cloth.hem*54+pose.ParamSkirtFollow*37;
   fit=head.fit=table[model.outfit?.body]??table.default;
   model.hipY=model.original?fit.hip:7697*.515;
   return model.original?supportShift(fit,s,model.outfit.shoes):0;
 };
}


import {landmark} from './attachment.mjs';
import {bindPoint} from './garments.mjs';
import {preserve} from './contact.mjs';

const U=3749,Y=3848.5;
const clamp=t=>Math.max(0,Math.min(1,t));
const soft=(v,limit)=>limit*Math.tanh(v/limit);
const mix=(a,b,t)=>a+(b-a)*t;

// Shared rest-space field for skin, clipped shadow and contour. The two
// ends sample the displayed pose after native animation and tap offsets.
export function neckField(jaw,root){
 const pairs=root.map(({x,y},i)=>({
   x,y,dx:soft(jaw[i].x-x,78),dy:soft(jaw[i].y-y,42)
 }));
 return (x,y)=>{
   const u=clamp(.5+x/220),t=clamp((2005-y)/205);
   const w=t*t*(3-2*t);
   const [l,r]=pairs;
   return {x:mix(l.x,r.x,u)+w*mix(l.dx,r.dx,u),
           y:mix(l.y,r.y,u)+w*mix(l.dy,r.dy,u)};
 };
}

function legacyBridge(model,body,head){
 const d=body._model.drawables,read=body.getDrawableVertices.bind(body);
 const pins=(core,id,y)=>[-100,100].map(x=>
   landmark(core._model.drawables,id,x,y,i=>core.getDrawableVertices(i)));
 const jaw=pins(head,'ArtMesh109',1880),root=pins(body,'ArtMeshLayer291',1970);
 const shade=index(364);
 const layers=new Map();
 for(const n of [365,364,363]){
   const i=d.ids.indexOf('ArtMeshLayer'+n),rest=d.vertexPositions[i].slice();
   layers.set(i,{rest,out:new Float32Array(rest.length),solve:preserve(rest,d.indices[i])});
 }
 let stamp=0,field;
 body.getDrawableVertices=i=>{
   const layer=layers.get(i);
   if(!layer||model.original)return read(i);
   if(layer.stamp===stamp)return layer.out;
   field??=neckField(jaw.map(f=>f()),root.map(f=>f()));
   const {rest,out,solve}=layer,v=read(i);
   for(let j=0;j<v.length;j+=2){
     const {x,y}=field(rest[j]*U,Y-rest[j+1]*U);
     // Keep a small share of the native head warp and shadow movement.
     out[j]=mix(rest[j]+x/U,v[j],.12);
     out[j+1]=mix(rest[j+1]-y/U,v[j+1],.12);
   }
   solve(out);layer.stamp=stamp;
   return out;
 };
 return ()=>{stamp++;field=null};
}

// R41b: shape is authored on NeckAxisR41B. Only the coordinate frame
// changes here. Jaw and neck both consume the current Cubism evaluation.
export function driveNeck(){
 let bend=0,pitch=0,bank=0;
 return (pose,pat,dt,reaction)=>{
   // Apply bank once to the native head pose, before hair physics.
   const shy=reaction?.kind==='chest'?reaction:null;
   const target=(shy?.roll||0)*48+(pat?.side||0)*2.8;
   bank+=(target-bank)*(-Math.expm1(-dt/.095));
   pose.ParamAngleZ=(pose.ParamAngleZ||0)+(shy?.turn||0)*6+bank;
   const yaw=pose.ParamAngleX||0,tilt=pose.ParamAngleZ||0;
   const press=pat?14*pat.load+11*pat.pressure-9*pat.tap:0;
   const x=Math.tanh(yaw/32+tilt/54+(pat?.side||0)*.34);
   const y=Math.tanh((pose.ParamAngleY||0)/12-press/32);
   bend+=(x-bend)*(-Math.expm1(-dt/.074));
   pitch+=(y-pitch)*(-Math.expm1(-dt/.06));
   pose.ParamNeckBend=bend;pose.ParamNeckPitch=pitch;
 };
}

// Native Head Z already rotates the cervical mesh. Undo only the
// lower-neck share in the collar frame. Never modify the portrait angles.
export function neckTurn(pose){
 const rad=Math.PI/180
 const yaw=(pose.ParamAngleX||0)*rad, pitch=(pose.ParamAngleY||0)*rad
 const roll=(pose.ParamAngleZ||0)*rad
 return {shadeX:33*Math.sin(yaw)-18*Math.sin(roll),
    shadeY:-62*Math.sin(pitch)+8*Math.abs(Math.sin(yaw)),
    slope:.28*Math.sin(roll)-.19*Math.sin(yaw),angle:roll*.48, x:35*Math.sin(yaw)-26*Math.sin(roll),
    y:-20*Math.sin(pitch)+8*(1-Math.cos(yaw))+32*Math.sin(yaw)**2+10}
}

// Shared bind space in Cubism source pixels. Pin the collar and
// blend the upper cervical joint into the lower joint across the nape.
export function cervicalWeight(y){
 const u=clamp((2003-y)/211)
 return u*u*(3-2*u)
}
export function connectNeck(model,body,head){
 if(!body._model.parameters.ids.includes('ParamNeckBend'))return legacyBridge(model,body,head);
 const d=body._model.drawables,read=body.getDrawableVertices.bind(body);
 const index=n=>d.ids.indexOf('ArtMeshLayer'+n);
 const idx=index(365),rest=d.vertexPositions[idx].slice();
 const move=driveNeck();
 const root=landmark(d,'ArtMeshLayer291',0,1970,read);
 const shade=index(364);
 const layers=new Map([365,364,363].map(n=>[index(n),new Float32Array(d.vertexPositions[index(n)].length)]));
 const bind=new Map()
 for(const i of layers.keys()){
   const r=d.vertexPositions[i].slice(),w=new Float32Array(r.length/2)
   for(let j=0;j<w.length;j++)w[j]=cervicalWeight(Y-r[2*j+1]*U)
   bind.set(i,{r,w})
 }
 // Bind to material coordinates, independently of draw order.
 const near=(x,y)=>{
   let best=Infinity,p=0;
   for(let j=0;j<rest.length;j+=2){
     const r=Math.hypot(rest[j]*U-x,Y-rest[j+1]*U-y);
     if(r<best){best=r;p=j}
   }
   return p;
 };
 const base=near(0,2008),left=near(-100,1875),right=near(100,1875);
 let frame,angle=0,chin={x:0,y:0};
 function basis(){
   if(!frame){
     const c=root(),v=d.vertexPositions[idx];
     frame={x:rest[base]+c.x/U,y:rest[base+1]-c.y/U,
       ox:v[base],oy:v[base+1],cos:Math.cos(angle),sin:Math.sin(angle)};
   }
   return frame;
 }
 // The button and inner collar outline inherit the native head rotation.
 // Pin both to their garment panels instead of dragging them through the skin.
 const trims=new Map()
 for(const [layer,panel] of [[294,296],[298,297]]){
   const i=index(layer),j=index(panel)
   if(i<0||j<0)continue
   const v=d.vertexPositions[i],pins=[]
   for(let k=0;k<v.length;k+=2)pins.push(bindPoint(d.vertexPositions[j],d.indices[j],v[k],v[k+1]))
   const out=new Float32Array(v.length),solve=preserve(v,d.indices[i])
   trims.set(i,()=>{
     const surface=read(j)
     for(let k=0;k<pins.length;k++)pins[k](surface,out,k*2)
     return solve(out)
   })
 }
 body.getDrawableVertices=i=>{
   if(!model.original&&trims.has(i))return trims.get(i)();
   const out=layers.get(i);
   if(!out||model.original)return read(i);
   const v=d.vertexPositions[i],f=basis(),{r,w}=bind.get(i);
   for(let k=0;k<v.length;k+=2){
     const x=v[k]-f.ox,y=v[k+1]-f.oy;
     const h=w[k/2],cx=r[k]-rest[base],cy=r[k+1]-rest[base+1]
     // The collar carries horizontal motion. A turn changes shading, not the neck axis.
     out[k]=f.x+cx*(1+.085*h);
     // Let the clipped shadow travel with the lower jaw over the skin.
     const cast=i===shade?(chin.shadeY+chin.slope*cx*U)/U:0
     if(i===shade)out[k]+=chin.shadeX/U
     out[k+1]=f.y+mix(cy,y*f.cos+x*f.sin,h)-cast;
   }
   return out;
 };
 body.neckSocket=()=>{
   const v=body.getDrawableVertices(idx);
   return {x:root().x,
           y:chin.y-U*(v[left+1]+v[right+1]-rest[left+1]-rest[right+1])/2};
 };
 return (pose,pat,dt)=>{
   frame=null;
   if(!model.original)move(pose,pat,dt,model.tapCarry||model.tapMotion);
   else move({},null,dt,null);
   if(!model.original){
     chin=neckTurn(pose);angle=chin.angle
   }else{angle=0;chin={x:0,y:0}}
 };
}

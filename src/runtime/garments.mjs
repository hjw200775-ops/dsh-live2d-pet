import {preserve} from './contact.mjs';
import {landmark} from './attachment.mjs';

const U=3749, Y=3848.5;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;

// Bind once to the closest point on the triangulated leg. Lace extends
// past the skin, so retain its distance from the edge instead of clamping it.
export function bindPoint(v,indices,x,y){
 let best=Infinity,result;
 function keep(a,b,c,u,w){
   const dx=v[a]+u*(v[b]-v[a])+w*(v[c]-v[a])-x;
   const dy=v[a+1]+u*(v[b+1]-v[a+1])+w*(v[c+1]-v[a+1])-y;
   const error=dx*dx+dy*dy;
   if(error<best){best=error;result={a,b,c,u,w,dx,dy}}
 }
 function edge(a,b){
   const dx=v[b]-v[a],dy=v[b+1]-v[a+1];
   const t=clamp(((x-v[a])*dx+(y-v[a+1])*dy)/(dx*dx+dy*dy||1));
   keep(a,b,a,t,0);
 }
 for(let j=0;j<indices.length;j+=3){
   const a=2*indices[j],b=2*indices[j+1],c=2*indices[j+2];
   const ax=v[b]-v[a],ay=v[b+1]-v[a+1],bx=v[c]-v[a],by=v[c+1]-v[a+1];
   const det=ax*by-ay*bx;
   if(Math.abs(det)>1e-12){
     const u=((x-v[a])*by-(y-v[a+1])*bx)/det,w=((y-v[a+1])*ax-(x-v[a])*ay)/det;
     if(u>=0&&w>=0&&u+w<=1){keep(a,b,c,u,w);break}
   }
   edge(a,b);edge(b,c);edge(c,a);
 }
 if(!result)throw Error('Missing thigh triangles');
 const {a,b,c,u,w,dx,dy}=result;
 return (r,out,j)=>{
   out[j]=r[a]+u*(r[b]-r[a])+w*(r[c]-r[a])-dx;
   out[j+1]=r[a+1]+u*(r[b+1]-r[a+1])+w*(r[c+1]-r[a+1])-dy;
 };
}

// Install after support, hanging, drape and leg clearance, before sleeve
// collision. All readers below are upstream, never the arm or hair solver.
export function garments(core,head,model){
 const d=core._model.drawables,h=head._model.drawables;
 const read=core.getDrawableVertices.bind(core),portrait=head.getDrawableVertices.bind(head);
 const bodyParts=new Map(),panels=new Map(),front=[];
 let frame=0,prepared=-1,seat=0,hem=0,pleat=0,swing=0;
 const short=()=>model.outfit?.skirt&&!model.original;
 const belt=[-310,0,310].map(x=>landmark(d,'ArtMeshLayer334',x,3060,read));
 function part(raw,i){
   const rest=raw.vertexPositions[i].slice();
   return {rest,out:new Float32Array(rest.length),solve:preserve(rest,raw.indices[i]),stamp:-1};
 }
 const legs=[-1,1].map(sign=>{
   const i=d.ids.indexOf('ArtMeshLayer'+(sign<0?479:472));
   const bind=(x,y)=>bindPoint(d.vertexPositions[i],d.indices[i],x,y);
   const cx=sign*304/U,cy=(Y-4515)/U;
   const pin=bind(cx,cy),axis=bind(cx+100/U,cy);
   return {i,sign,bind,cx,cy,pin,axis,points:new Float64Array(4)};
 });
 function followLeg(p,leg,rigid){
   p.leg=leg;p.rigid=rigid;
   if(!rigid)p.pins=Array.from({length:p.rest.length/2},(_,k)=>leg.bind(p.rest[k*2],p.rest[k*2+1]));
 }
 d.ids.forEach((id,i)=>{
   const n=Number(id.slice(12));
   if(n>=538&&n<=543)bodyParts.set(i,part(d,i));
   if(n<440||n>467)return;
   const p=part(d,i);
   // 10 bow pieces, two lace and two suspender meshes per side.
   followLeg(p,legs[+(n<454)],(n-440)%14<10);
   bodyParts.set(i,p);
 });
 h.renderOrders.forEach((order,i)=>{
   if(order===118||order===139){
     // Source masks for the two short-skirt shadows (197 and 198).
     const p=part(h,i);
     followLeg(p,legs[+(order===139)],false);
     panels.set(i,p);
   }
   if(order>=106&&order<=115||order>=197&&order<=236){
     panels.set(i,part(h,i));
     if(order>=199)front.push(i);
   }
 });
 let anchors;
 function prepare(){
   if(prepared===frame)return;
   prepared=frame;
   anchors=belt.map(get=>get());
   for(const l of legs){
     const v=l.v=read(l.i),a=l.points;
     l.pin(v,a,0);l.axis(v,a,2);
     const length=Math.hypot(a[2]-a[0],a[3]-a[1])||1;
     l.cos=(a[2]-a[0])/length;l.sin=(a[3]-a[1])/length;
     l.dx=(a[0]-l.cx)*U;l.dy=(l.cy-a[1])*U;
   }
 }
 function deform(p){
   if(p.stamp===frame)return p.out;
   prepare();
   const {rest:v,out,leg:l}=p;
   for(let j=0;j<v.length;j+=2){
     if(l){
       if(p.rigid){
         const x=v[j]-l.cx,y=v[j+1]-l.cy;
         out[j]=l.points[0]+x*l.cos-y*l.sin;
         out[j+1]=l.points[1]+x*l.sin+y*l.cos;
       }else p.pins[j/2](l.v,out,j);
       continue;
     }
     // A single rest-space field for the apron, back, trim, side knots
     // and tails. Match the actual belt before fading in hem inertia.
     const x=v[j]*U,y=Y-v[j+1]*U;
     const side=+(x>0),t=clamp(Math.abs(x)/310),bottom=ease((y-3150)/1210);
     const mid=anchors[1],end=anchors[2*side];
     const dx=mix(mid.x,end.x,t),dy=mix(mid.y,end.y,t);
     const across=ease((x+420)/840);
     const legX=mix(legs[0].dx,legs[1].dx,across);
     const legY=mix(legs[0].dy,legs[1].dy,across);
     const lag=hem*54+swing*37;
     out[j]=v[j]+(dx+bottom*(.52*(legX-dx)+lag+.045*x*seat))/U;
     // The seated front falls over the raised thigh. The original lace
     // silhouette provides the occlusion in both directions, without fades.
     out[j+1]=v[j+1]-(dy+bottom*(.34*(legY-dy)+seat*258-pleat*34-x*lag*.00045))/U;
   }
   p.stamp=frame;
   return p.solve(out);
 }
 core.getDrawableVertices=i=>{
   const p=bodyParts.get(i);
   return p&&(p.leg||short())?deform(p):read(i);
 };
 head.getDrawableVertices=i=>short()&&panels.has(i)?deform(panels.get(i)):portrait(i);
 return {
   step(pose,cloth){
     frame++;seat=pose.ParamSeat;hem=cloth.hem;pleat=cloth.pleat;swing=pose.ParamSkirtFollow;
   },
   profile(dress,sign){
     if(!short())return false;
     for(const i of front)if(h.opacities[i]>.02)dress.add(deform(panels.get(i)),sign);
     return true;
   }
 };
}

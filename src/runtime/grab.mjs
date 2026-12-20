const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const arms=id=>id>=529&&id<=536||id>=507&&id<=520?'left':
 id>=521&&id<=528||id>=493&&id<=506?'right':null;

// Store material coordinates, so a moving sleeve stays attached to the grab.
export function grab(core,x,y,portrait,hiddenArm){
 const d=core._model.drawables;
 const fallback={kind:y<1920?'head':y<2490?'collar':'body',point:()=>({x,y})};
 // A raised cuff can be above the chin. Intersect the visible arm
 // triangles before falling back to the portrait underneath.
 const above=y<1920&&!!portrait;
 if(y>4560)return fallback;
 const candidates=[];
 for(let i=0;i<d.count;i++){
   const n=Number(d.ids[i].replace('ArtMeshLayer',''));
   const kind=above?arms(n):y<1920?(d.renderOrders[i]>=395?'head':null):arms(n)||(n>=283&&n<=304?'collar':null);
   if(kind&&kind!==hiddenArm&&d.opacities[i]>.1)candidates.push({i,kind});
 }
 candidates.sort((a,b)=>d.renderOrders[b.i]-d.renderOrders[a.i]);
 for(const {i,kind} of candidates){
   const v=core.getDrawableVertices(i),indices=d.indices[i];
   for(let j=0;j<indices.length;j+=3){
     const a=indices[j]*2,b=indices[j+1]*2,c=indices[j+2]*2;
     const u=v[b]-v[a],w=v[b+1]-v[a+1],s=v[c]-v[a],r=v[c+1]-v[a+1];
     const det=u*r-w*s;
     if(Math.abs(det)<1e-10)continue;
     const dx=(x-1874.5)/3749-v[a],dy=(3848.5-y)/3749-v[a+1];
     const h=(dx*r-dy*s)/det,k=(dy*u-dx*w)/det;
     if(h<0||k<0||h+k>1)continue;
     const raw=d.vertexPositions?.[i];
     const depth=raw?3848.5-3749*(raw[a+1]*(1-h-k)+raw[b+1]*h+raw[c+1]*k):y;
     return {kind,depth,point(){
       const p=core.getDrawableVertices(i);
       const at=l=>p[a+l]*(1-h-k)+p[b+l]*h+p[c+l]*k;
       return {x:1874.5+3749*at(0),y:3848.5-3749*at(1)};
     }};
   }
 }
 return above?grab(portrait,x,y):fallback;
}

// A click may refer to the last presented cuff while the simulation has
// already started the descent. Never redirect an actual arm/collar hit.
export function recatch(hit,last,anchor,elapsed,project){
 if(!last||elapsed>.12||hit.kind!=='head'||Math.hypot(anchor.x-last.x,anchor.y-last.y)>12)return;
 const p=project(last.binding.point());
 const dx=p.x-anchor.x,dy=p.y-anchor.y;
 if(Math.hypot(dx,dy)<=26)return {binding:last.binding,dx,dy};
}

function spring(rate,damping){
 let x=0,v=0;
 return (target,dt)=>{
   const steps=Math.ceil(dt*180),h=dt/steps;
   for(let j=0;j<steps;j++){
     v+=(rate*rate*(target-x)-2*damping*rate*v)*h;
     x+=v*h;
   }
   return clamp(x,-1,1);
 };
}

export function suspension(blend=false){
 const heading=spring(23,1),headWeight=spring(24,1),collarWeight=spring(24,1);
 const torso=spring(15,.74),legs=spring(10,.65),hem=spring(12,.58),arm=spring(18,.7);
 const neck=spring(13,.73),vertical=spring(14,.7),tilt=spring(16,.8);
 return (dt,kind,g,m)=>{
   dt=clamp(dt,.001,.05);
   const direction=kind==='left'?1:kind==='right'?-1:0;
   const side=blend?heading(direction,dt):direction;
   const head=blend?headWeight(+(kind==='head'),dt):kind==='head';
   const collar=blend?collarWeight(+(kind==='collar'),dt):kind==='collar';
   const x=torso(m.x,dt),y=vertical(m.y,dt);
   return {side,head,collar,x,y,leg:legs(x,dt),hem:hem(x,dt),arm:arm(m.x,dt),
     neck:neck((.74-.52*head)*x+side*.25*g,dt),
     angle:tilt((side*.78+(.4+.12*head)*x)*g,dt)*.065};
 };
}

// Called after the R11 struggle pass. Keep changes within authored key ranges.
export function hang(p,t,g,q){
 const {side,head,collar,x,y,leg,hem,arm,neck}=q;
 const wave=Math.sin(t*6.3);
 p.ParamBodyAngleZ+=g*(side*3.8-1.8*collar+2*(x-leg));
 p.ParamAngleZ=p.ParamAngleZ*(1-g*(.35+.5*head))+g*(5*neck-4*side);
 p.ParamAngleY+=g*((1-4*head+4*collar)+2*y);
 p.ParamAngleX=4*g*neck;
 p.ParamPelvis=clamp(p.ParamPelvis+g*(.26*side+.34*(x-leg)),-1,1);
 p.ParamSkirtFollow=clamp(p.ParamSkirtFollow*(1-.34*g)+g*(.42*hem+.19*side),-1,1);
 for(const [suffix,sign] of [['L',1],['R',-1]]){
   const held=Math.max(0,side*sign);
   const lift='ParamLiftArm'+suffix;
   const loose=.39-.22*head+.17*collar;
   p[lift]=clamp(p[lift]*(.42-.34*held)+g*(.12*held+(1-held)*(loose+sign*(.1*wave+.15*arm))),0,1);
   const hip='ParamHipSwing'+suffix,knee='ParamKneeFlex'+suffix,foot='ParamAnkleRoll'+suffix;
   p[hip]=clamp(p[hip]+g*(.19*leg+.09*side),-1,1);
   p[knee]=clamp(p[knee]+g*(.13*y+.1*side*sign+.09*collar),0,1);
   p[foot]=clamp(p[foot]+g*(.18*(leg-hem)-.1*side),-1,1);
 }
}

// Pixi normally applies manual parameters after physics. Feed original hair
// inputs before evaluation too, without saving them into the next motion.
export function hair(internal,getPose){
 const physics=internal.physics;
 if(!physics)throw Error('Missing original hair physics');
 const evaluate=physics.evaluate.bind(physics);
 physics.evaluate=(core,dt)=>{
   const p=getPose();
   for(const id of ['ParamAngleX','ParamAngleY','ParamAngleZ','ParamBreath']){
     if(Number.isFinite(p[id]))core.setParameterValueById(id,p[id]);
   }
   evaluate(core,dt);
 };
}

// Separate complete leg assemblies, including shoe overlays. The soft zone
// starts before contact, so the correction has no hard onset at zero gap.
export function legClearance(core){
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const ids=d.ids.map(id=>Number(id.replace('ArtMeshLayer','')));
 const left=ids.indexOf(479),right=ids.indexOf(472),cache=new Map();
 let valid=false,offset=0;
 core.getDrawableVertices=i=>{
   const id=ids[i];
   if(!(id>=468&&id<=481))return read(i);
   if(!valid){
     const l=read(left),r=read(right);
     let a=-Infinity,b=Infinity;
     for(let j=0;j<l.length;j+=2)a=Math.max(a,l[j]);
     for(let j=0;j<r.length;j+=2)b=Math.min(b,r[j]);
     const gap=(b-a)*3749;
     offset=(gap>=22?0:gap<6?(14-gap)/2:(22-gap)**2/64)/3749;
     valid=true;
   }
   const v=read(i);
   if(!offset)return v;
   if(!cache.has(i))cache.set(i,new Float32Array(v.length));
   const out=cache.get(i),dx=id>=475?-offset:offset;
   for(let j=0;j<v.length;j+=2){out[j]=v[j]+dx;out[j+1]=v[j+1]}
   return out;
 };
 return ()=>{valid=false};
}

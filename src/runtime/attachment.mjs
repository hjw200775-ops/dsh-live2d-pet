// Material points use the same local vertices even when the outline changes.
export function landmark(d,id,x,y,read){
 const index=d.ids.indexOf(id);
 if(index<0)throw Error('Missing joint mesh '+id);
 const vertices=d.vertexPositions[index],near=[];
 for(let i=0;i<vertices.length;i+=2){
   near.push({i,r:Math.hypot(vertices[i]*3749-x,3848.5-vertices[i+1]*3749-y)});
 }
 near.sort((a,b)=>a.r-b.r);
 const points=near.slice(0,4).map(({i,r})=>({i,w:1/(1+r),x:vertices[i],y:vertices[i+1]}));
 const total=points.reduce((s,p)=>s+p.w,0);
 return ()=>{
   let dx=0,dy=0;
   const v=read?read(index):d.vertexPositions[index];
   for(const p of points){
     dx+=(v[p.i]-p.x)*p.w;
     dy+=(v[p.i+1]-p.y)*p.w;
   }
   return {x:dx*3749/total,y:-dy*3749/total};
 };
}

// Translate the complete original portrait, including the rear hair pass.
// Read the current Cubism coordinates lazily after both models update.
export function attachNeck(body,head){
 const collar=landmark(body._model.drawables,'ArtMeshLayer291',0,1970,i=>body.getDrawableVertices(i));
 const jaw=landmark(head._model.drawables,'ArtMesh109',0,1900);
 // Match the visible chin contour, not the separately animated jaw shading.
 const contour=head._model.drawables.ids.includes('ArtMesh102') ? landmark(head._model.drawables,'ArtMesh102',-1,1918) : jaw;
 const read=head.getDrawableVertices.bind(head),cache=new Map();
 let dirty=true,offset,roll=0,press=0,bridge=false,travel=0;
 const measure=()=>{
   if(dirty){
     const c=collar(),j=jaw(),fit=head.fit;
     const x=c.x*(fit?.upper??1)-j.x+(fit?.jaw[0]??0);
     const y=c.y*(fit?.upper??1)-j.y+((fit?.jaw[1]??1900)-1900);
     // A small range remains available for head rotation around the neck.
     const soften=(v,free)=>v-free*Math.tanh(v/free);
     offset={x:soften(x,bridge?10:24),y:soften(y,bridge?7:12)+press};
     if(bridge&&body.neckSocket){
       const tip=body.neckSocket();
       offset.x=c.x-contour().x+travel;
       offset.y=tip.y-j.y;
     }
     if(roll){
       // One rigid pivot for portrait, masks and rear hair. No relative
       // change to the eyes, jaw or hairline. The jaw stays on the collar.
       offset.cx=j.x/3749;offset.cy=(3848.5-1900-j.y)/3749;
       offset.cos=Math.cos(roll);offset.sin=Math.sin(roll);
     }
     dirty=false;
   }
   return offset;
 };
 head.getDrawableVertices=i=>{
   const v=read(i),{x,y}=measure();
   if(!roll&&Math.abs(x)+Math.abs(y)<.01)return v;
   let out=cache.get(i);
   if(!out){out=new Float32Array(v.length);cache.set(i,out)}
   if(roll){
     const {cx,cy,cos,sin}=offset;
     for(let k=0;k<v.length;k+=2){
       const dx=v[k]-cx,dy=v[k+1]-cy;
       out[k]=cx+dx*cos+dy*sin+x/3749;
       out[k+1]=cy+dy*cos-dx*sin-y/3749;
     }
     return out;
   }
   for(let k=0;k<v.length;k+=2){
     out[k]=v[k]+x/3749;out[k+1]=v[k+1]-y/3749;
   }
   return out;
 };
 head.neckOffset=measure;
 return (pat,guardRoll=0,pose)=>{
   bridge=!!pose;
   // Translate the entire portrait in the direction of the turn.
   travel=150*Math.sin((pose?.ParamAngleX||0)*Math.PI/180);
   roll=bridge&&body.neckSocket?0:(pat?.side*.058||0)+guardRoll*(bridge?.23:1);
   press=pat?14*pat.load+11*pat.pressure-9*pat.tap:0;
   if(bridge)press-=16*Math.tanh((pose.ParamAngleY||0)/20);
   dirty=true;
 };
}

// Filter only secondary movement. Pointer tracking and the pinned vertex
// remain synchronous with the input sample.
export function settlePose(){
 const previous={};
 return (pose,dt,grip)=>{
   for(const [id,value] of Object.entries(pose)){
     if(!/^Param(BodyAngleZ|Angle[XYZ]|HipSwing|KneeFlex|AnkleRoll|LiftArm|Pelvis|SkirtFollow)/.test(id))continue;
     const angle=id.includes('Angle'),body=id==='ParamBodyAngleZ';
     const target=value*(1-grip*(body?.58:angle?.49:.34));
     const last=previous[id]??target;
     const delta=(target-last)*(1-Math.exp(-dt*(angle?12:15)));
     const step=dt*(body?32:angle?48:3.4);
     pose[id]=previous[id]=last+Math.min(step,Math.max(-step,delta));
   }
 };
}


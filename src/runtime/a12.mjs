// Preview only. Sample the original Cubism keys in common canvas coordinates.
function pose(model,id,value,mesh){
  const p=model.parameters,d=model.drawables,i=p.ids.indexOf(id),j=d.ids.indexOf('ArtMesh'+mesh);
  if(i<0||j<0)throw Error('A1.2 source mismatch');
  p.values.set(p.defaultValues);
  p.values[i]=value;
  model.update();
  return d.vertexPositions[j].slice();
}

// Use the closest point on the source triangulation outside its silhouette.
function weights(x,y,v,indices){
  let best=Infinity,result;
  for(let t=0;t<indices.length;t+=3){
    const a=indices[t]*2,b=indices[t+1]*2,c=indices[t+2]*2;
    const u=v[b]-v[a],w=v[b+1]-v[a+1],s=v[c]-v[a],r=v[c+1]-v[a+1];
    const det=u*r-w*s;
    if(!det)continue;
    const j=((x-v[a])*r-(y-v[a+1])*s)/det,k=((y-v[a+1])*u-(x-v[a])*w)/det;
    if(j>=0&&k>=0&&j+k<=1)return [[a,1-j-k],[b,j],[c,k]];
    for(const [l,h] of [[a,b],[b,c],[c,a]]){
      const dx=v[h]-v[l],dy=v[h+1]-v[l+1];
      const f=Math.max(0,Math.min(1,((x-v[l])*dx+(y-v[l+1])*dy)/(dx*dx+dy*dy)));
      const dist=(v[l]+dx*f-x)**2+(v[l+1]+dy*f-y)**2;
      if(dist<best){best=dist;result=[[l,1-f],[h,f]]}
    }
  }
  return result;
}

function field(model,id,mesh,step){
  const v=pose(model,id,0,mesh),d=model.drawables,idx=d.indices[d.ids.indexOf('ArtMesh'+mesh)];
  const keys=Array.from({length:5},(_,i)=>pose(model,id,i*step,mesh));
  return (x,y)=>{
    const blend=weights(x,y,v,idx);
    return keys.map(key=>[0,1].map(axis=>blend.reduce((sum,[i,w])=>sum+w*(key[i+axis]-v[i+axis]),0)));
  };
}

export function bind(full,knees,shoe){
  const d=full.drawables,bindings=new Map();
  const up=field(shoe,'ParamAnklePitch',17,.25),down=field(shoe,'ParamAnklePitch',17,-.25);
  for(const [side,sign,mesh,ids] of [
    ['L',1,19,[584,633,632,583,582,581,580]],
    ['R',-1,40,[653,655,654,644,643,642,641]]
  ]){
    const flex=field(knees,'ParamKneeFlex'+side,mesh,.25);
    for(const id of ids){
      const i=d.ids.indexOf('ArtMesh'+id),v=d.vertexPositions[i];
      const keys=Array.from({length:3},()=>Array.from({length:5},()=>new Float32Array(v.length)));
      for(let a=0;a<v.length;a+=2){
        const x=v[a],y=v[a+1],x0=sign*x;
        // A shared field keeps the entire shoe stack and underlying foot together.
        const mask=Math.min(1,Math.max(0,(-y-.727)/.048));
        const samples=[flex(x,y),up(x0,y),down(x0,y)];
        for(let f=0;f<3;f++)for(let k=0;k<5;k++){
          const [dx,dy]=samples[f][k];
          keys[f][k][a]=dx*(f?sign*mask:1);
          keys[f][k][a+1]=dy*(f?mask:1);
        }
      }
      bindings.set(i,{side,keys,out:new Float32Array(v.length)});
    }
  }
  return (index,base,controls)=>{
    const b=bindings.get(index);
    if(!b)return base;
    const {side,keys,out}=b;
    const knee=controls['knee'+side],pitch=controls['pitch'+side];
    if(!Number.isFinite(knee)||!Number.isFinite(pitch)||(!knee&&!pitch))return base;
    out.set(base);
    for(const f of [0,pitch<0?2:1]){
      const t=Math.max(0,Math.min(4,4*(f?Math.abs(pitch):knee))),k=Math.min(3,Math.floor(t));
      if(!t)continue;
      const low=keys[f][k],high=keys[f][k+1];
      for(let j=0;j<out.length;j++)out[j]+=low[j]+(high[j]-low[j])*(t-k);
    }
    return out;
  };
}

export async function preview(internal,core){
  const buffers=await Promise.all([0,1].map(async i=>(await fetch('a12-'+i+'.moc3')).arrayBuffer()));
  const native=internal.coreModel,full=native._model;
  const sources=buffers.map(b=>core.Moc.fromArrayBuffer(b));
  const models=sources.map(m=>core.Model.fromMoc(m));
  let deform;
  try{
    full.update();
    deform=bind(full,...models);
  }finally{
    models.forEach(m=>m.release());
    sources.forEach(m=>m._release());
  }
  const get=native.getDrawableVertices.bind(native);
  window.a12Contacts=()=>{
    const sole=id=>footContact(native.getDrawableVertices(full.drawables.ids.indexOf('ArtMesh'+id)),full.canvasinfo);
    return {screenLeft:sole(582),screenRight:sole(643)};
  };
  let automatic=true;
  const controls={kneeL:0,kneeR:0,pitchL:0,pitchR:0};
  native.getDrawableVertices=i=>deform(i,get(i),controls);
  const original=internal.renderer.drawModel.bind(internal.renderer);
  internal.renderer.drawModel=()=>{
    if(automatic)Object.assign(controls,swing(performance.now()/1000));
    return original();
  };
  window.a12Pose=values=>{
    automatic=values===null;
    if(values)Object.assign(controls,values);
    return {...controls};
  };
  window.addEventListener('keydown',e=>{
    if(e.key==='0')window.a12Pose({kneeL:0,kneeR:0,pitchL:0,pitchR:0});
    if(e.key==='1')window.a12Pose(null);
    if(e.key==='2')window.a12Pose({kneeL:1,kneeR:0,pitchL:1,pitchR:0});
    if(e.key==='3')window.a12Pose({kneeL:0,kneeR:1,pitchL:0,pitchR:1});
  });
}

export function swing(seconds){
  const t=seconds*3.4;
  return {kneeL:.35+.32*Math.sin(t),kneeR:.35-.32*Math.sin(t),
    pitchL:.55*Math.sin(t-.55),pitchR:-.55*Math.sin(t-.55)};
}

// All dimensions must use the same display units. Bounds describe the entire
// model canvas including transparent margins, not the visible silhouette.
export function windowContact(bounds,anchor,edge){
  const {left,top,width,height}=bounds;
  if(![left,top,width,height,anchor.x,anchor.y,edge.x,edge.y].every(Number.isFinite)||
    width<=0||height<=0||anchor.x<0||anchor.x>1||anchor.y<0||anchor.y>1)
    throw RangeError('Invalid display bounds or contact');
  return {dx:edge.x-(left+width*anchor.x),dy:edge.y-(top+height*anchor.y)};
}

export function footContact(points,canvas){
  let bottom=-1;
  for(let j=1;j<points.length;j+=2)if(bottom<0||points[j]<points[bottom])bottom=j;
  if(bottom<0)throw RangeError('Missing sole');
  return {x:(canvas.CanvasOriginX+points[bottom-1]*canvas.PixelsPerUnit)/canvas.CanvasWidth,
    y:(canvas.CanvasOriginY-points[bottom]*canvas.PixelsPerUnit)/canvas.CanvasHeight};
}

export function nativePreview(internal){
  const core=internal.coreModel,raw=core._model;
  const keys=['ParamKneeFlexL','ParamKneeFlexR','ParamAnklePitchL','ParamAnklePitchR'];
  if(!keys.every(id=>raw.parameters.ids.includes(id)))throw Error('Missing native A1.2 controls');
  let mode='1',applied=[];
  const values={'0':[0,0,0,0],'2':[1,0,1,0],'3':[0,1,0,1]};
  window.addEventListener('keydown',e=>{if(['0','1','2','3'].includes(e.key))mode=e.key});
  internal.on('beforeModelUpdate',()=>{
    const p=swing(performance.now()/1000);
    const pose=values[mode]||[p.kneeL,p.kneeR,p.pitchL,p.pitchR];
    keys.forEach((id,i)=>core.setParameterValueById(id,pose[i]));
    applied=keys.map(id=>core.getParameterValueById(id));
  });
  window.a12Pose=()=>applied.slice();
  window.a12Contacts=()=>({
    pose:window.a12Pose(),
    soles:[477,470].map(n=>footContact(core.getDrawableVertices(raw.drawables.ids.indexOf('ArtMeshLayer'+n)),raw.canvasinfo))
  });
}

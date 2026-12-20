const unit=3749;
const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
const area=(v,a,b,c)=>(v[b]-v[a])*(v[c+1]-v[a+1])-(v[c]-v[a])*(v[b+1]-v[a+1]);

// Project onto the original signed-area half space. Work in render buffers,
// leaving the moc, triangle indices, texture coordinates and winding intact.
export function preserve(rest,indices){
 const signs=new Int8Array(indices.length/3);
 for(let i=0;i<indices.length;i+=3)
   signs[i/3]=Math.sign(area(rest,indices[i]*2,indices[i+1]*2,indices[i+2]*2));
 return v=>{
   for(let pass=0;pass<8;pass++){
     let changed=false;
     for(let i=0;i<indices.length;i+=3){
       const a=indices[i]*2,b=indices[i+1]*2,c=indices[i+2]*2,sign=signs[i/3];
       const z=area(v,a,b,c);
       if(!sign||z*sign>0)continue;
       const ax=v[b+1]-v[c+1],ay=v[c]-v[b];
       const bx=v[c+1]-v[a+1],by=v[a]-v[c];
       const cx=v[a+1]-v[b+1],cy=v[b]-v[a];
       const norm=ax*ax+ay*ay+bx*bx+by*by+cx*cx+cy*cy;
       if(norm<1e-18)continue;
       const step=(sign*Math.sqrt(norm)*1.2e-7-z)/norm;
       v[a]+=ax*step;v[a+1]+=ay*step;
       v[b]+=bx*step;v[b+1]+=by*step;
       v[c]+=cx*step;v[c+1]+=cy*step;
       changed=true;
     }
     if(!changed)break;
   }
   return v;
 };
}

function arm(n){
 if(n>=529&&n<=536||n>=507&&n<=520)return -1;
 if(n>=521&&n<=528||n>=493&&n<=506)return 1;
 return 0;
}

// Use animated outer hair tips to define a tapered head envelope. Hands
// and forearms share the correction so the fingers cannot split from cuffs.
export function contact(core,portrait){
 const d=core._model.drawables,read=core.getDrawableVertices.bind(core);
 const ids=d.ids.map(id=>Number(id.replace('ArtMeshLayer','')));
 const sleeves=ids.map(arm),groups=[[],[]];
 // Use source depth, so hair clearance cannot pull a raised sleeve out
 // of its socket when its screen position crosses the hair boundary.
 const freeArm=portrait?.neckOffset?d.vertexPositions.map((v,i)=>sleeves[i]?
   Float32Array.from(v.filter((_,j)=>j%2),y=>smooth((3848.5-y*unit-2240)/540)):null):null;
 const meshes=new Map(),skirt=new Set([408,409,413,431,437,492]);
 for(let i=0;i<ids.length;i++){
   if(sleeves[i])groups[+(sleeves[i]>0)].push(i);
   if(!sleeves[i]&&!skirt.has(ids[i]))continue;
   const rest=d.vertexPositions[i];
   meshes.set(i,{out:new Float32Array(rest.length),solve:preserve(rest,d.indices[i]),frame:-1});
 }
 const raw=portrait?._model.drawables;
 const tips=raw?raw.ids.map((id,i)=>({i,n:Number(id.replace('ArtMesh',''))})).filter(({n})=>n>=256&&n<=269):[];
 let frame=0,prepared=-1;
 const offsets=[0,0];
 function prepare(){
   if(prepared===frame)return;
   prepared=frame;
   for(let k=0;k<2;k++){
     const side=k?1:-1;
     let edge=710,need=0;
     for(const {i} of tips){
       if(raw.opacities[i]<.05)continue;
       const v=raw.vertexPositions[i],shift=portrait.neckOffset?.().x||0;
       for(let j=0;j<v.length;j+=2)edge=Math.max(edge,side*(v[j]*unit+shift));
     }
     for(const i of groups[k]){
       const v=read(i);
       for(let j=0;j<v.length;j+=2){
         const y=3848.5-v[j+1]*unit;
         if(y>2020)continue;
         const boundary=540+(edge-510)*smooth((y-680)/520)*smooth((2020-y)/320);
         const gap=boundary-side*v[j]*unit;
         need=Math.max(need,(gap+38)*smooth((2020-y)/280));
       }
     }
     offsets[k]=side*Math.min(210,need*smooth(need/38));
   }
 }
 core.getDrawableVertices=i=>{
   const mesh=meshes.get(i);
   if(!mesh)return read(i);
   if(mesh.frame===frame)return mesh.out;
   const v=mesh.out;
   v.set(read(i));
   if(sleeves[i]){
     prepare();
     const dx=offsets[+(sleeves[i]>0)];
     if(dx)for(let j=0;j<v.length;j+=2){
       const y=3848.5-v[j+1]*unit;
       const free=portrait?.neckOffset?smooth((2150-y)/530)*freeArm[i][j/2]:smooth((2370-y)/480);
         v[j]+=dx*free/unit;
     }
   }
   mesh.solve(v);
   mesh.frame=frame;
   return v;
 };
 return ()=>{frame++};
}

// Adjacent monitors sharing a floor can support a landing across their seam.
export function landingSpan(zone,areas,height){
 let left=zone.x,right=zone.x+zone.width;
 const floor=zone.y+zone.height;
 for(let i=0;i<areas.length;i++){
   const prior=right-left;
   for(const d of areas){
     if(d.y+d.height!==floor||d.height<height)continue;
     if(d.x+d.width===left)left=d.x;
     if(d.x===right)right+=d.width;
   }
   if(right-left===prior)break;
 }
 return {...zone,x:left,width:right-left};
}

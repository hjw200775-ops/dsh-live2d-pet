import {bindPoint} from './garments.mjs';
import {preserve} from './contact.mjs';

// Static render orders, including clipping sources. Exclude alternate arm
// poses 348..367 and the R11 neck, shoulder frills and waist belt.
export const portraitBodice=n=>(n>=323&&n<=347)||(n>=368&&n<=394);
export const physicalBodice=n=>n>=189&&n<=227;
export const wearBodice=model=>!!model.outfit?.chest&&!model.original;

// Retain the live Clothes3 mesh, masks and secondary motion. Transfer
// torso displacement only, without passing through the portrait jaw pivot.
export function bindBodice(core,head,model){
 const d=core._model.drawables,h=head._model.drawables;
 const a=h.ids.indexOf('ArtMesh467'),b=d.ids.indexOf('ArtMeshLayer362');
 if(a<0||b<0)throw Error('Missing S1 torso attachment');
 const read=head.getDrawableVertices.bind(head),body=core.getDrawableVertices.bind(core);
 const parts=new Map(),temp=new Float64Array(2);
 let frame=0;
 h.renderOrders.forEach((order,i)=>{
   if(!portraitBodice(order))return;
   const v=h.vertexPositions[i],pins=[];
   for(let j=0;j<v.length;j+=2){
     const x=v[j],y=v[j+1];
     pins.push([bindPoint(h.vertexPositions[a],h.indices[a],x,y),
                bindPoint(d.vertexPositions[b],d.indices[b],x,y)]);
   }
   parts.set(i,{pins,out:new Float32Array(v.length),solve:preserve(v,h.indices[i]),stamp:-1});
 });
 head.getDrawableVertices=i=>{
   const p=parts.get(i);
   if(!p||!wearBodice(model))return read(i);
   if(p.stamp===frame)return p.out;
   const from=h.vertexPositions[a],to=body(b),v=h.vertexPositions[i],{out,pins}=p;
   for(let j=0;j<v.length;j+=2){
     const [origin,target]=pins[j/2];
     origin(from,temp,0);target(to,out,j);
     out[j]+=v[j]-temp[0];out[j+1]+=v[j+1]-temp[1];
   }
   p.stamp=frame;
   return p.solve(out);
 };
 return ()=>{frame++};
}

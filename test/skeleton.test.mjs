import test from 'node:test';
import assert from 'node:assert/strict';
import {skeleton,applySkeleton,armChain} from '../src/runtime/skeleton.mjs';
import {seatPose} from '../src/runtime/seat.mjs';
const input={kind:'head',held:true,side:0,room:450,height:470};
const distance=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
test('projected arm segments preserve length and both sides carry equal and opposite moments',()=>{
 const run=[skeleton(),skeleton()];
 for(let i=0;i<180;i++){
   const [a,b]=run.map((solve,k)=>solve(1/60,{...input,kind:k?'left':'right',side:k?1:-1,age:i/60}));
   assert.ok(Math.abs(a.lean+b.lean)<.002);
   for(const arm of a.rig.branches)for(let j=0;j<2;j++){
     const p=armChain[j],q=armChain[j+1];
     assert.ok(Math.abs(distance(arm[p.name],arm[q.name])-distance(p,q))<1e-6);
   }
   if(i===179)assert.ok(a.lean<-.1&&b.lean>.1);
 }
});
test('the authored sitting pose survives at rest and an unlifted wrist has no force',()=>{
 const solve=skeleton();
 const p=seatPose(1.4,1,.8),original={...p};
 const f=solve(1/30,{...input,kind:'left',side:1,room:0});
 applySkeleton(p,f);
 for(const key in original)assert.equal(p[key],original[key]);
 assert.equal(f.load,0);
 assert.equal(f.lean,0);
});
test('rapid release, recatch, reversal and landing at 30, 60 and 144 Hz',()=>{
 const paths=[];
 for(const hz of [30,60,144]){
   let last,shared=false;
   const path=[],solve=skeleton();
   for(let i=0;i<6*hz;i++){
     const t=i/hz,side=t<1?-1:t<2?1:0;
     const f=solve(1/hz,{...input,age:t,side,kind:t<1?'right':t<2?'left':t<2.5?'collar':'head',
       held:t<3&&!(t>=.966&&t<1),vx:t<3?Math.sign(Math.sin(18*t)):0,vy:t<3?Math.cos(t*9):0,
       bounce:t>3.45&&t<3.65?.95:0});
     const p=seatPose(t,0,0);applySkeleton(p,f);
     assert.ok(Object.values(p).every(Number.isFinite));
     assert.ok(Math.abs(f.lean)<=.163&&f.grip>=0&&f.grip<=1);
     if(last){
       assert.ok(Math.abs(f.lean-last.lean)*hz<.841);
       for(const [j,arm] of f.arms.entries()){
         assert.ok(arm.upper>=0&&arm.upper<=2.15&&arm.elbow>=-.34&&arm.elbow<=.57);
         assert.ok(Math.abs(arm.upper-last.arms[j].upper)*hz<3.851);
         assert.ok(Math.abs(arm.hand-last.arms[j].hand)*hz<1.241);
       }
     }
     if(f.arms.every(a=>a.upper>.25))shared=true;
     if((i+1)%(hz/2)===0)path.push(f.lean);
     last=f;
   }
   assert.ok(shared);
   assert.ok(last.arms.every(a=>Math.abs(a.upper)+Math.abs(a.elbow)+Math.abs(a.hand)<.001));
   assert.ok(Math.abs(last.lean)+last.grip+last.impact+last.lower<.001);
   paths.push(path);
 }
 for(const p of paths.slice(1))p.forEach((v,i)=>assert.ok(Math.abs(v-paths[0][i])<.028));
});

test('elbow leads the wrist through shoulder height on rise and return',()=>{
 for(const fps of [30,60,144])for(const side of [-1,1]){
   const solve=skeleton();
   const closest=[null,null];
   for(let i=0;i<2*fps;i++){
     const leg=+(i>=fps);
     const f=solve(1/fps,{...input,side:leg?0:side,kind:leg?'head':side>0?'left':'right',age:i/fps});
     const arm=f.arms[+(side>0)];
     const {shoulder:a,elbow:e,wrist:w}=f.rig.branches[+(side>0)];
     const delta=Math.abs(w.y-a.y);
     if(!closest[leg]||closest[leg].delta>delta){
       const sag=e.y-a.y-(w.y-a.y)*(e.x-a.x)/(w.x-a.x);
       closest[leg]={delta,sag,arm};
     }
   }
   for(const {delta,sag,arm} of closest){
     assert.ok(delta<110);
     assert.ok(sag>100,'elbow must stay below the projected shoulder-wrist line');
     assert.ok(arm.hand<-.1&&arm.hand>=-.36);
   }
   assert.ok(closest[0].arm.elbow>closest[1].arm.elbow);
 }
});

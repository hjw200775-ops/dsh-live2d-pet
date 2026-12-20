// Each accepted contact owns one coherent motion, expression and caption.
const lines={
 stroke:['嗯……好舒服。','再往左一点点。','要睡着啦……','嗯，就这里……','慢一点，发夹要掉啦！'],
 head:['嗯？','我在呀。','头发要乱啦。','再靠近一点嘛。','嗯？在叫我？'],
 cheek:['哎呀，好痒！','怎么啦？','还戳？哼。','这边也痒呀……','哼，换我戳你了。'],
 wrist:['咦，拉我干嘛？','要牵手吗？','好啦，跟你走。','借你牵一下。','嗨，看这边！'],
 leg:['吓我一跳！','让我伸个懒腰。','跟着节拍拍？','慢慢来，别绊着。','哒、哒，踩准啦。'],
 chest:['唔……会害羞的。','你、你先转过去。','好啦，别闹啦。','不许偷看我的脸……','刚才的事，保密哦。'],
 collar:['领结歪了吗？','我自己来。','这样好了吗？','歪到哪边了？','好啦，我会系的。'],
 body:['嗯？找我吗？','在听呢。','说吧，什么事？','要靠过来吗？','又来，想我啦？'],
 skirt:['裙子怎么啦？','小心褶子。','帮我看看后面？','这里沾了东西吗？','嘘，我刚理好的。']
};
const area=k=>k==='left'||k==='right'?'leg':k;
// Choose wording once, at contact time. A seat change or DSH handoff
// must not rewrite a bubble that is already visible.
const seatedLines={
 leg:['哎，差点踩空了。','坐久了，伸伸腿。','要跟我一起晃吗？','我坐稳了，放心。','一、二……跟上啦！'],
 wrist:['咦，要扶我下去吗？','坐我旁边呀。','等我把脚放下来。','借你的手靠一下。','这里，往窗边看！'],
 skirt:['裙摆压住了吗？','让我理一理。','后面有点皱吗？','咦，沾到灰了？','才铺平的呀。']
};
const repeatLines={
 wrist:['欸，又拉我？','还想牵呀？','这次去哪儿？','那就再牵一小会儿。','我也会打招呼呀。'],
 leg:['呀，还来！','再伸一下就好。','这回你打拍子。','别急，我跟得上。','哒哒，这次齐了吧？'],
 body:['嗯，我还在。','听着呢，你说。','有件事想告诉我？','再靠近一点？','才分开一小会儿呢。'],
 skirt:['又发现什么啦？','褶子还没好？','背后也帮我看看。','还有一点点？','哼，刚刚才理过。']
};
export function contextualLine(model,hit){
 const key=area(hit.kind),bag=model.touchHistory?.get(key);
 if(hit.quiet||!bag)return;
 const lines=model.touchContext?.seat&&seatedLines[key]|| (bag.count>1&&repeatLines[key]);
 if(!lines||bag.previousCaption===lines[hit.variant]){
   bag.previousCaption=null;
   return;
 }
 return bag.previousCaption=lines[hit.variant];
}
export function touchWeights(model,key,gesture,count){
 const {mood,bond,seat,expression}=model.touchContext||{};
 const feeling=expression&&expression!=='calm'?expression:mood;
 const weights=[3,2,1,2,1];
 if(count>=3){weights[4]+=6;weights[2]+=3}
 if(feeling==='happy'||feeling==='curious')weights[1]+=4;
 if(feeling==='shy'||feeling==='sad')weights[3]+=5;
 if(feeling==='surprised'||feeling==='angry')weights[2]+=4;
 if(Number.isFinite(bond))weights[3]+=Math.min(1,Math.max(0,bond/100))*4;
 if(seat&&key==='leg'){weights[2]+=5;weights[4]+=3}
 if(gesture==='hold'){weights[2]+=14;weights[3]+=6;weights[4]=.1}
 if(gesture==='rub'){weights[4]+=32;weights[1]+=4;weights[2]=.1}
 if(gesture==='stroke')weights[3]+=7;
 if(model.speaking||model.dialogueBusy){weights[3]+=5;weights[4]=.2}
 return weights;
}
export function choose(model,kind,now=performance.now(),gesture){
 const key=area(kind);
 if(!Object.hasOwn(lines,key))return;
 const history=model.touchHistory??=new Map();
 const bag=history.get(key)??{recent:[],time:-Infinity,count:0};
 history.set(key,bag);
 bag.count=now-bag.time<3300?bag.count+1:1;
 bag.time=now;
 // Draw without replacement within a short memory, retaining a choice
 // between a quiet response and a more animated one even on long runs.
 const weights=touchWeights(model,key,gesture,bag.count);
 for(const i of bag.recent)weights[i]=0;
 let draw=Math.random()*weights.reduce((a,b)=>a+b);
 // Keep the accepted first support shift and shy sway on a fresh model.
 const pick=!bag.recent.length&&(key==="leg"||key==="chest")?0:weights.findIndex(w=>(draw-=w)<0);
 bag.recent=[pick,...bag.recent.slice(0,2)];
 return pick;
}
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
export function vary(f,v,t){
 if(!f||!v)return;
 if(v>=3){
  const quiet=v===3;
  if(f.kind==='cheek'){
   f.turn=f.side*(quiet?.44*pulse(t,75,402,540,995):-.94*pulse(t,18,167,328,719));
   f.gaze=f.side*(quiet?.8*pulse(t,4,124,389,801):pulse(t,285,488,755,1036)-.65*f.blink);
   f.blink*=quiet?.4:1;
  }else if(f.kind==='wrist'){
   for(const [i,key] of ['wrist','forearm','upperArm'].entries()){
    const x=t-i*42;
    f[key]=quiet?-.52*pulse(x,0,306,535,949):
      i===0?pulse(x,0,142,176,355)-.42*pulse(x,245,371,423,557)+.82*pulse(x,467,601,674,904):
      .91*pulse(x,0,204,611,946);
   }
  }else if(area(f.kind)==='leg'){
   f.support=pulse(t,0,170,460,923);
   f.knee=quiet?.46*pulse(t,135,386,531,948):.3*pulse(t,37,156,253,609);
   f.toe=quiet?-.45*pulse(t,261,546,618,975):
     .92*pulse(t,51,178,218,446)-.33*pulse(t,357,483,512,616)+.79*pulse(t,544,704,751,975);
  }else if(f.kind==='body'||f.kind==='skirt'){
   f.turn*=quiet?-1:.52;
   f.shoulder*=quiet?.41:.9;
   f.arm=quiet?.34*f.arm:.91*pulse(t,76,268,583,954);
   f.cuff=quiet?.44*f.cuff:pulse(t,164,357,391,592)-.61*pulse(t,469,635,709,992);
  }
  return;
 }
 if(f.kind==='cheek'&&v===1){
  f.turn*=-.68;f.gaze*=-.72;f.blink*=.34;f.blush*=.48;
 }else if(f.kind==='cheek'){
  f.turn*=1.15;f.blush*=.77;
  f.blink=Math.max(f.blink,.83*pulse(t,214,272,292,383));
 }else if(f.kind==='wrist'){
  for(const [i,key] of ['wrist','forearm','upperArm'].entries()){
   const x=t-i*39;
   f[key]=v===1?.76*pulse(x,0,260,410,885):
     .84*pulse(x,0,142,165,398)+.62*pulse(x,318,507,542,897);
  }
 }else if(area(f.kind)==='leg'){
  if(v===1){
   f.knee=.67*pulse(t,68,340,414,914);
   f.toe=.86*pulse(t,177,438,510,965);f.support=pulse(t,0,220,340,950);
  }else{
   f.knee=.68*f.knee+.43*pulse(t,495,683,701,974);
   f.toe=.77*pulse(t,79,240,272,500)+.62*pulse(t,538,716,755,975);
  }
 }else if(f.kind==='body'||f.kind==='skirt'){
  f.turn*=v===1?-.67:.78;f.arm*=v===1?.54:1.14;
 }
}
export function feedback(model,p,hit,t){
 model.tapCue=null;
 if(hit?.variant==null)return;
 const key=area(hit.kind),v=hit.variant,side=hit.side||1;
 const end=key==='chest'?2220:key==='stroke'?1790:1530;
 if(t>=end)return;
 const w=pulse(t,50,265,545,1170);
 const beat=pulse(t,117,350,493,1060);
 const add=(k,value)=>{if(value)p[k]=(p[k]||0)+value};
 const rub=key==='stroke'&&hit.gesture==='rub';
 const caption=key==='stroke'&&v===4&&!rub?'嘿嘿，偷偷眨一下。':
   rub?['哇，轻点呀。','慢一点嘛。','要揉成小鸟窝啦。','头发都翘起来啦。',lines.stroke[4]][v]:lines[key][v];
 model.tapCue={caption:hit.quiet?'':(hit.contextLine??caption),alpha:pulse(t,100,256,end-220,end)};
 if(key==='chest'&&!v)return;
 if(v>=3){
  const lean=v===3,pat=key==='stroke'||key==='head',look=key==='leg'||key==='skirt';
  const peek=pulse(t,416,695,792,1156);
  if(rub)add('ParamAngleY',3*pulse(t,8,138,170,371));
  const sign=key==='chest'?-side:side;
  add('ParamAngleX',sign*(lean?6*w:-4*beat+6*peek));
  add('ParamAngleY',look?-8*w:lean?-4*w:4*beat-2*peek);
  add('ParamAngleZ',sign*(lean?7*beat:-6*w+5*peek));
  add('ParamEyeBallX',sign*(lean?.38*w:.51*peek-.27*beat));
  if(look)add('ParamEyeBallY',-.4*w);
  for(const s of ['L','R']){
   const eye='ParamEye'+s+'Open';
   const close=lean?(pat?.94:.42)*beat:(s==='L'?.97:.15)*pulse(t,277,397,514,724);
   p[eye]=(p[eye]??1)*(1-close);
   add('ParamBrow'+s+'Y',lean?-.15*w:.34*beat-.2*peek);
  }
  p.ParamCheek=Math.max(p.ParamCheek||0,(lean?.61:.33)*w);
  if(!model.speaking){
   const mood=!lean&&(key==='cheek'||rub||key==='skirt')?-.63:.78;
   p.ParamMouthForm=(p.ParamMouthForm||0)*(1-w)+w*mood;
   p.ParamMouthOpenY=Math.max(p.ParamMouthOpenY||0,(lean?.09:.32)*pulse(t,112,241,294,535));
  }
  return;
 }
 if(key==='stroke'||key==='head'){
  add('ParamAngleY',v===0?-3*beat:v===1?3*w:-6*w);
  add('ParamAngleZ',v===1?5*w:v===2?-4*beat:0);
 }else if(key==='wrist'||key==='leg'){
  add('ParamAngleY',-(key==='leg'?6:4)*beat);
  add('ParamAngleX',side*[4,7,3][v]*w);
  add('ParamEyeBallY',-.31*w);add('ParamEyeBallX',side*.32*w);
 }else if(key==='chest'){
  add('ParamAngleY',v===1?-4*beat:3*beat);
  add('ParamAngleX',side*(v===1?-6:4)*w);
 }else{
  add('ParamAngleY',[1,4,-4][v]*beat);
  add('ParamAngleZ',side*[0,5,-3][v]*w);
 }
 const shy=v===2||key==='chest';
 for(const s of ['L','R']){
  const eye='ParamEye'+s+'Open';
  p[eye]=(p[eye]??1)*(1-(shy?.28:.08)*beat);
  add('ParamBrow'+s+'Y',[.2,.08,-.21][v]*w);
 }
 p.ParamCheek=Math.max(p.ParamCheek||0,[.16,.37,.5][v]*beat);
 if(!model.speaking){
  const mood=key==='cheek'&&v===2?-.52:v===1?.69:.29;
  p.ParamMouthForm=(p.ParamMouthForm||0)*(1-w)+w*mood;
  p.ParamMouthOpenY=Math.max(p.ParamMouthOpenY||0,[.23,.13,.08][v]*pulse(t,88,220,246,520));
 }
}

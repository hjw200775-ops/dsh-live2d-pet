const moods=['calm','happy','shy','sad','curious','angry','surprised'];
const events=['greet','invite','hold','sit','reply','return','pat'];
const valid=n=>Number.isFinite(n)?n:0;
export function personality(saved={},clock=Date.now){
 const memory=(Array.isArray(saved.memory)?saved.memory:[]).filter(e=>events.includes(e?.type)&&Number.isFinite(e.at)).slice(-24);
 let bond=Math.max(0,Math.min(100,valid(saved.bond))),mood=moods.includes(saved.mood)?saved.mood:'calm',since=valid(saved.since);
 function snapshot(){
   const intensity=Math.max(0,Math.min(1,1-(clock()-since)/180000));
   return {mood:intensity?mood:'calm',since,bond,intensity,memory:memory.slice()};
 }
 function remember(type,feeling){
   const now=clock();
   if(moods.includes(feeling)&&feeling!=='calm'){since=now;mood=feeling}
   if(!events.includes(type))return;
   if(memory.some(e=>e.type===type&&now-e.at<30000))return;
   if(type==='reply'||type==='greet'||type==='pat')bond=Math.min(100,bond+1);
   memory.push({type,at:now});if(memory.length>24)memory.shift();
 }
 function context(){
   const {mood,bond,memory}=snapshot();
   return {mood,bond,recent:memory.slice(-4).map(e=>e.type)};
 }
 function line(type){
   const {mood,bond,recent}=context();
   const hour=new Date(clock()).getHours();
   const intro=bond>=15?'又见面啦，老朋友！':hour<6?'还没睡呀？':hour<12?'早呀！':hour>=19?'晚上好！':'嗨！';
   const thought=mood==='sad'?'让我在你身边安静一会儿吧。':mood==='shy'?'我只是在偷偷看你。':recent.includes('sit')?'窗沿还有个位置，要来坐坐吗？':recent.includes('hold')?'刚才那趟空中旅行真刺激！':mood==='happy'?'今天有什么开心事呀？':'要一起休息一下吗？';
   return (type==='invite'?'':intro)+thought;
 }
 return {snapshot,remember,context,line};
}

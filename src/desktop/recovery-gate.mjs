export function recoveryGate(){
 const recent=[]
 let pending=false
 return {
  ready(){pending=false},
  request(now,{crashed=false,manual=false}={}){
   while(recent.length&&now-recent[0]>=60000)recent.shift()
   if(!manual){
    if(pending&&!crashed)return 'pending'
    if(recent.length>=3)return 'limit'
   }
   recent.push(now)
   if(recent.length>3)recent.shift()
   pending=true
   return 'reload'
  }
 }
}

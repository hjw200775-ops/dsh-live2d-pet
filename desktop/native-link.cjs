const fs=require('node:fs'), path=require('node:path')
const {createHash}=require('node:crypto')
const digest=s=>createHash('sha256').update(s).digest('hex')

// Only publish the two transient discovery records understood by the installed
// desktop plugin. Never read its sessions, provider configuration or credentials.
function register(dir,local){
 const value=fs.readFileSync(local,'utf8'), record=JSON.parse(value)
 if(record.pid!==process.pid||!Number.isInteger(record.port)||!/^[0-9a-f]{48}$/.test(record.token))throw Error('invalid local endpoint')
 const owned=new Map()
 function release(){
   for(const [file,proof] of owned){
     try{if(fs.readFileSync(file,'utf8')===value)fs.unlinkSync(file)}catch{}
     try{fs.unlinkSync(proof)}catch{}
   }
   owned.clear()
 }
 function claim(name){
   const file=path.join(dir,name),proof=local+'.'+name+'.owner'
   // The single-instance lock has already been acquired. Only reclaim an
   // abandoned record if this installation saved its exact digest.
   if(fs.existsSync(file)){
     if(!fs.existsSync(proof))return false
     try{
       const previous=fs.readFileSync(file,'utf8')
       if(digest(previous)!==fs.readFileSync(proof,'utf8'))return false
       const pid=JSON.parse(previous).pid
       try{process.kill(pid,0);return false}catch(e){if(e.code!=='ESRCH')return false}
       fs.unlinkSync(file)
     }catch{return false}
   }
   try{fs.writeFileSync(file,value,{flag:'wx',mode:0o600})}catch(e){if(e.code==='EEXIST')return false;throw e}
   owned.set(file,proof);fs.writeFileSync(proof,digest(value))
   return true
 }
 try{
   if(!claim('r22-dialogue.json'))throw Error('dialogue channel in use')
   const full=claim('desktop-bridge.json')
   return {release,full}
 }catch(e){release();throw e}
}
module.exports={register}

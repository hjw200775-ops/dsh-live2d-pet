import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import Module,{createRequire} from 'node:module'
const require=createRequire(import.meta.url)

test('system speech requires explicit opt-in even after 0.8.0 persisted voice=true',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'silent-pet-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const file=path.join(dir,'preferences.json')
 const load=Module._load
 let setup
 try{
  Module._load=function(id,...rest){return id==='electron'?{}:load.call(this,id,...rest)}
  ;({setup}=require('../desktop/integrated.cjs'))
 }finally{Module._load=load}
 for(const native of [false,true]){
  for(const [saved,expected] of [[{},false],[{voice:true},false],[{voice:false,voiceOptIn:true},false],[{voice:true,voiceOptIn:'true'},false],[{voice:true,voiceOptIn:true},true]]){
   await writeFile(file,JSON.stringify({...saved,bubbles:true,autonomy:true}))
   const desk=await setup(dir,false,native)
   try{
    assert.equal(desk.voiceEnabled,expected)
    desk.remember({x:10,width:50})
    const result=JSON.parse(await readFile(file))
    assert.deepEqual([result.voice,result.voiceOptIn,result.bubbles,result.autonomy],[expected,expected,true,true])
   }finally{desk.close()}
  }
 }
})

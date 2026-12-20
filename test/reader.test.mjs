import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,mkdir,link,symlink,rm} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {readSample,readerTool} from '../src/reader.mjs'
import {createActivity} from '../src/activity.js'
test('reader rejects out-of-directory, linked, unrequested and oversized files',async t=>{
 const top=await mkdtemp(fileURLToPath(new URL('../../qa/test-reader-',import.meta.url)))
 t.after(()=>rm(top,{recursive:true,force:true}))
 const a=path.join(top,'samples'),b=path.join(top,'outside')
 await mkdir(a);await mkdir(b)
 const outside=path.join(b,'outside.txt')
 await writeFile(outside,'OUTSIDE_SYNTHETIC')
 await writeFile(path.join(a,'card.txt'),'SAMPLE')
 await writeFile(path.join(a,'big.txt'),'x'.repeat(4097))
 await link(outside,path.join(a,'hard.txt'))
 await symlink(b,path.join(a,'junction.txt'),'junction')
 await symlink(b,path.join(top,'redirected'),'junction')
 assert.equal(await readSample(a,'card.txt','read card.txt'),'SAMPLE')
 await assert.rejects(readSample(a,'card.txt','read other.txt'))
 await assert.rejects(readSample(path.join(top,'redirected'),'outside.txt','read outside.txt'))
 for(const f of [outside,'../outside/outside.txt','..\\outside\\outside.txt','card.txt:alt.txt','junction.txt','junction.txt/outside.txt','hard.txt','big.txt','NUL.txt','card.txt.']){
  await assert.rejects(readSample(a,f,'read '+f))
  assert.match(await readerTool(a,'read '+f).execute({file_path:f}),/^读取失败/)
 }
})
test('task phase stays active between native tool chunks and next stream start',t=>{
 const a=createActivity();t.after(()=>a.dispose())
 const agent={id:'r'},emit=frame=>a.receive('agent/assistant-stream',{agent,frame})
 emit({type:'start'})
 emit({type:'chunk',chunk:{type:'tool-call-delta'}})
 emit({type:'chunk',chunk:{type:'finish',reason:{kind:'tool-calls'}}})
 assert.equal(a.snapshot().thinkingPhase,'normal')
 emit({type:'start'})
 assert.equal(a.snapshot().thinkingPhase,'normal')
 emit({type:'chunk',chunk:{type:'text-delta',text:'x'}})
 assert.equal(a.snapshot().mode,'answering')
 emit({type:'start'})
 assert.equal(a.snapshot().thinkingPhase,'waiting')
 emit({type:'chunk',chunk:{type:'tool-call-delta'}})
 emit({type:'chunk',chunk:{type:'finish',reason:{kind:'stop'}}})
 assert.equal(a.snapshot().thinkingPhase,'waiting')
})


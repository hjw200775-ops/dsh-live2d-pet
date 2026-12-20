import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import link from '../desktop/native-link.cjs'
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const local=path.join(dir,'endpoint.json')
 const content=JSON.stringify({pid:process.pid,port:43111,token:'0'.repeat(48)})
 fs.writeFileSync(local,content)
 return {dir,local,content,a:path.join(dir,'desktop-bridge.json'),b:path.join(dir,'r22-dialogue.json')}
}
test('native bridge claims both channels and cleans up only its own',t=>{
 const {dir,local,content,a,b}=fixture(t)
 const lease=link.register(dir,local)
 assert.ok(lease.full);assert.equal(fs.readFileSync(a,'utf8'),content);assert.equal(fs.readFileSync(b,'utf8'),content)
 fs.writeFileSync(a,'replacement')
 lease.release();assert.equal(fs.readFileSync(a,'utf8'),'replacement');assert.ok(!fs.existsSync(b))
})
test('occupied activity endpoint stays untouched',t=>{
 const {dir,local,a,b}=fixture(t)
 fs.writeFileSync(a,'unchanged')
 const lease=link.register(dir,local)
 assert.equal(lease.full,false);lease.release()
 assert.equal(fs.readFileSync(a,'utf8'),'unchanged');assert.ok(!fs.existsSync(b))
})
test('busy dialogue channel aborts without changes',t=>{
 const {dir,local,a,b}=fixture(t)
 fs.writeFileSync(b,'other')
 assert.throws(()=>link.register(dir,local))
 assert.ok(!fs.existsSync(a));assert.equal(fs.readFileSync(b,'utf8'),'other')
})

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createWardrobeInstaller,downloadWardrobe,extractWardrobe} from '../desktop/wardrobe-install.mjs';
import integrity from '../desktop/wardrobe-integrity.cjs';
import runtime from '../desktop/wardrobe-runtime.cjs';

const signal=()=>new AbortController().signal;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const response=body=>new Response(body);
async function folder(t) {
  const root=await mkdtemp(path.join(tmpdir(),'dsh-wardrobe-install-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
}

test('installer ignores disabled clicks, shares an in-flight transfer and cancels it',async t=>{
  const root=await folder(t),states=[];
  let calls=0,enabled=false;
  const installer=createWardrobeInstaller({root,isEnabled:()=>enabled,notify:s=>states.push(s),
    fetchImpl:(_,options)=>new Promise((resolve,reject)=>{
      calls++;
      if(options.signal.aborted)reject(options.signal.reason);
      else options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
    })});
  assert.equal(await installer.start(),false);
  assert.equal(calls,0);
  enabled=true;
  const transfer=installer.start();
  assert.equal(transfer,installer.start());
  while(!calls)await new Promise(resolve=>setImmediate(resolve));
  installer.cancel();
  assert.equal(await transfer,false);
  assert.equal(states.at(-1).state,'cancelled');
  assert.equal(calls,1);
  assert.deepEqual(await readdir(root),[]);
});

test('download rejects an untrusted redirect and accepts only the approved host',async()=>{
  const requests=[];
  await assert.rejects(downloadWardrobe({signal:signal(),onBytes(){},fetchImpl:async addr=>{
    requests.push(addr.hostname);
    return new Response(null,{status:302,headers:{location:'https://example.test/wrong'}});
  }}),{code:'network'});
  assert.deepEqual(requests,['github.com']);
  await assert.rejects(downloadWardrobe({signal:signal(),onBytes(){},fetchImpl:async addr=>
    addr.hostname==='github.com' ? new Response(null,{status:302,
      headers:{location:'https://release-assets.githubusercontent.com/only-test'}}) : new Response(null,{status:404})}),{code:'network'});
});

test('network and hash failures leave only the original files',async t=>{
  const root=await folder(t),states=[];
  await writeFile(path.join(root,'config.json'),'unchanged');
  let next=()=>new Response(null,{status:503});
  const installer=createWardrobeInstaller({root,isEnabled:()=>true,notify:s=>states.push(s),fetchImpl:()=>next()});
  assert.equal(await installer.start(),false);
  assert.equal(states.at(-1).state,'network');
  next=()=>response(Buffer.alloc(72_922_539,5));
  assert.equal(await installer.start(),false);
  assert.equal(states.at(-1).state,'invalid');
  assert.deepEqual(await readdir(root),['config.json']);
  assert.equal(await readFile(path.join(root,'config.json'),'utf8'),'unchanged');
});

test('existing invalid resources are preserved and require no network access',async t=>{
  const root=await folder(t);
  const file=path.join(root,'wardrobe-runtime-0.8.3.tgz');
  await writeFile(file,'existing');
  let calls=0,state;
  const installer=createWardrobeInstaller({root,isEnabled:()=>true,notify:s=>state=s,
    fetchImpl:async()=>{calls++;throw Error('unexpected request')}});
  assert.equal(await installer.start(),false);
  assert.equal(state.state,'conflict');
  assert.equal(calls,0);
  assert.equal(await readFile(file,'utf8'),'existing');
});

function storedZip(entries) {
  const local=[],central=[];
  let at=0;
  for(const [name,kind=8] of entries){
    const n=Buffer.from(name),b=Buffer.from('x'),head=Buffer.alloc(30),dir=Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50);head.writeUInt16LE(0x800,6);head.writeUInt32LE(1,18);
    head.writeUInt32LE(1,22);head.writeUInt16LE(n.length,26);
    dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(0x800,8);dir.writeUInt32LE(1,20);
    dir.writeUInt32LE(1,24);dir.writeUInt16LE(n.length,28);dir.writeUInt32LE((kind*2**28)>>>0,38);
    dir.writeUInt32LE(at,42);
    local.push(head,n,b);central.push(dir,n);
    at+=head.length+n.length+b.length;
  }
  const info=Buffer.alloc(22);
  info.writeUInt32LE(0x06054b50);info.writeUInt16LE(entries.length,8);info.writeUInt16LE(entries.length,10);
  info.writeUInt32LE(Buffer.concat(central).length,12);info.writeUInt32LE(at,16);
  return Buffer.concat([...local,...central,info]);
}

test('ZIP parser rejects traversal, duplicate and symlink members',async t=>{
  const good=['wardrobe-xmas/a.txt'];
  const readme=['README-安装说明.txt'];
  const spec={size:1,sha256:digest(Buffer.from('x'))};
  for(const [entries,table] of [
    [[['../outside'],readme],new Map([['../outside',spec]])],
    [[good,good],new Map([[good[0],spec]])],
    [[[good[0],10],readme],new Map([[good[0],spec]])],
    [[good,readme],new Map([[good[0],{...spec,size:2}]])]
  ]) {
    const root=await folder(t);
    await assert.rejects(extractWardrobe(storedZip(entries),root,signal(),table),{code:'invalid'});
  }
});

const zip=process.env.DSH_WARDROBE_TEST_ZIP;
test('published ZIP installs once, keeps original files and immediately loads the existing runtime', {skip:!zip}, async t=>{
  const root=await folder(t),states=[];
  await writeFile(path.join(root,'preferences.json'),'original preference');
  await mkdir(path.join(root,'deepseek-chan'));
  await writeFile(path.join(root,'deepseek-chan','original.txt'),'original model fixture');
  const data=await readFile(zip);
  let calls=0;
  const installer=createWardrobeInstaller({root,isEnabled:()=>true,notify:s=>states.push(s),
    fetchImpl:async()=>{calls++;return response(data)}});
  assert.equal(await installer.start(),true);
  const managed=path.join(root,'wardrobe-installed-v1');
  assert.ok(integrity.verifyWardrobe(path.join(managed,'wardrobe-xmas')).ok);
  assert.ok(runtime.readRuntime(managed));
  assert.ok(states.some(s=>s.state==='downloading'&&s.received===s.total&&s.received===data.length));
  assert.equal(await installer.start(),true);
  assert.equal(calls,1);
  assert.equal(await readFile(path.join(root,'preferences.json'),'utf8'),'original preference');
  assert.equal(await readFile(path.join(root,'deepseek-chan','original.txt'),'utf8'),'original model fixture');
  assert.deepEqual((await readdir(root)).sort(),['deepseek-chan','preferences.json','wardrobe-installed-v1']);
});

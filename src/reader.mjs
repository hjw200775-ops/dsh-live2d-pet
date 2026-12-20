import path from 'node:path'
import {lstat,realpath,open} from 'node:fs/promises'

// Only the explicitly requested plain text sample in this session's directory.
// Reject child directories, NTFS streams, aliases, reparse points and multi-link files.
export async function readSample(root,file,task){
 if(typeof file!=='string'||!/^[-_\p{L}\p{N}]{1,80}\.txt$/iu.test(file)||
    /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file)||!task.includes(file))throw Error('请在问题中明确指定一个工作目录内的 txt 文件名。')
 const dir=path.resolve(root)
 const full=path.join(dir,file)
 const parent=await lstat(dir)
 if(!parent.isDirectory()||parent.isSymbolicLink())throw Error('工作目录必须为普通目录。')
 const canonical=await realpath(dir)
 const expected=path.join(canonical,file)
 const before=await lstat(full,{bigint:true})
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||before.size>4096n||
    path.relative(expected,await realpath(full))!=='')throw Error('只读普通小文件。')
 const handle=await open(full,'r')
 try{
   const current=await handle.stat({bigint:true})
   if(current.ino!==before.ino||current.dev!==before.dev||current.nlink!==1n||
       current.size>4096n||path.relative(expected,await realpath(full))!=='')throw Error('文件发生变化。')
   const bytes=Buffer.alloc(4097)
   const {bytesRead}=await handle.read(bytes,0,4097,0)
   if(bytesRead>4096)throw Error('文件过大。')
   return new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,bytesRead))
 }finally{await handle.close()}
}
export function readerTool(root,task){
 return {name:'read',description:'Read the single UTF-8 .txt file named in the user request. Supply the filename only.',
   parameters:{file_path:{type:'string',required:true,description:'Filename, e.g. card.txt'}},
   output:{schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]},
   async execute(args){try{return await readSample(root,args.file_path,task)}
     catch{return '读取失败。仅支持用户点名的本目录普通 UTF-8 txt 文件，最大 4096 字节。不要重试。'}}
 }
}

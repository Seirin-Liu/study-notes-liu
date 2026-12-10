import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const journalPath=directory=>path.join(directory,'.library-transaction.json');

async function replaceFile(file,content){
  const temp=file+'.'+randomUUID()+'.tmp';
  try{
    const handle=await fs.open(temp,'wx');
    try{
      await handle.writeFile(content);
      await handle.sync();
    }finally{await handle.close();}
    await fs.rename(temp,file);
  }finally{await fs.rm(temp,{force:true});}
}

export async function hasPendingTransaction(directory){
  return fs.access(journalPath(directory)).then(()=>true,error=>{
    if(error.code==='ENOENT')return false;
    throw error;
  });
}

export async function recoverTransaction(directory,allowedFiles){
  const journal=journalPath(directory);
  const content=await fs.readFile(journal,'utf8').catch(error=>{
    if(error.code==='ENOENT')return null;
    throw error;
  });
  if(content===null)return;
  const entries=JSON.parse(content);
  const allowed=new Map(allowedFiles.map(file=>[path.relative(directory,file),file]));
  if(!Array.isArray(entries)||!entries.length||
     entries.some(entry=>!Array.isArray(entry)||!allowed.has(entry[0])||typeof entry[1]!=='string')||
     new Set(entries.map(([file])=>file)).size!==entries.length){
    throw Error('题库恢复日志格式不正确。');
  }
  for(const [file,bytes] of entries)await replaceFile(allowed.get(file),bytes);
  await fs.unlink(journal);
}

// Called under the library writer lock. Once published, the journal describes
// the complete new state and can be replayed after an interrupted replacement.
export async function commitTransaction(directory,files){
  if(files.length===1){
    await replaceFile(...files[0]);
    return;
  }
  const entries=files.map(([file,bytes])=>[path.relative(directory,file),bytes]);
  await replaceFile(journalPath(directory),JSON.stringify(entries));
  await recoverTransaction(directory,files.map(([file])=>file));
}

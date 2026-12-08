import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LocalStore } from '../lib/store.mjs';
import { resolveDataDirectory } from '../lib/data-directory.mjs';

async function manifest(directory, relative='') {
  const files=new Map();
  const entries=await fs.readdir(path.join(directory,relative),{withFileTypes:true});
  for(const entry of entries){
    const name=path.join(relative,entry.name);
    if(entry.isDirectory()){
      files.set(name,'directory');
      for(const [file,hash] of await manifest(directory,name))files.set(file,hash);
    }else if(entry.isFile()){
      const bytes=await fs.readFile(path.join(directory,name));
      files.set(name,createHash('sha256').update(bytes).digest('hex'));
    }else{
      throw Error('请先将链接或特殊文件改为普通文件：'+name);
    }
  }
  return files;
}

function assertSame(expected, actual) {
  if(expected.size!==actual.size||[...expected].some(([file,hash])=>actual.get(file)!==hash)){
    throw Error('复制前后文件清单或内容不一致。请暂停服务和录题后重试。');
  }
}

async function verifyCopy(source, target) {
  const before=await manifest(source);
  if(!before.has('storage-v1.json')&&!before.has('questions.json')){
    throw Error('目录中缺少题库文件。');
  }
  await fs.cp(source,target,{recursive:true,force:false,errorOnExist:true});
  assertSame(before,await manifest(source));
  assertSame(before,await manifest(target));
  const library=await new LocalStore(target).read();
  if(library.formulaIssues.length)throw Error('题库有 '+library.formulaIssues.length+' 处公式语法错误。');
  return {questions:library.questions.length,files:[...before.values()].filter(value=>value!=='directory').length};
}

try{
  const [action,input,output]=process.argv.slice(2);
  if(!['backup','restore','check'].includes(action)||!input||(action==='restore'&&!output)){
    throw Error('用法：node scripts/library-backup.mjs backup <新备份目录> | restore <备份目录> <新数据目录> | check <备份目录>');
  }
  const source=await fs.realpath(action==='backup'?resolveDataDirectory():input);
  const target=action==='check'?null:path.resolve(action==='backup'?input:output);
  if(target&&(target===source||target.startsWith(source+path.sep))){
    throw Error('目标目录必须位于源目录之外。');
  }
  const parent=target?path.dirname(target):os.tmpdir();
  await fs.mkdir(parent,{recursive:true,mode:0o700});
  const realParent=await fs.realpath(parent);
  if(realParent===source||realParent.startsWith(source+path.sep))throw Error('目标目录必须位于源目录之外。');
  const temporary=await fs.mkdtemp(path.join(realParent,'.zhixu-copy-'));
  try{
    const staged=path.join(temporary,'data');
    const result=await verifyCopy(source,staged);
    if(target){
      const stat=await fs.stat(staged);
      await fs.chmod(staged,stat.mode&0o700);
      // Exclusive mkdir prevents replacing an existing data directory.
      await fs.mkdir(target,{mode:0o700});
      try{
        if(process.platform==='win32'){
          await fs.cp(staged,target,{recursive:true,force:false,errorOnExist:true});
          assertSame(await manifest(staged),await manifest(target));
        }else{
          await fs.rename(staged,target);
        }
      }catch(error){
        await fs.rm(target,{recursive:true,force:true});
        throw error;
      }
    }
    console.log(`已验证 ${result.questions} 道题、${result.files} 个原始文件。${target?' 目录：'+target:''}`);
  }finally{
    await fs.rm(temporary,{recursive:true,force:true});
  }
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}

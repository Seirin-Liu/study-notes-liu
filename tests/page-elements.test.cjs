const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const contents=(directory,extension)=>{
 const base=path.join(root,directory);
 return fs.readdirSync(base).filter(file=>file.endsWith(extension))
  .map(file=>fs.readFileSync(path.join(base,file),'utf8')).join('\n');
};
const controls=contents('src/app','.js');
const templates=contents('src/pages','.vue')+fs.readFileSync(path.join(root,'index.html'),'utf8');

test('workbench controllers address elements declared in the Vue pages',()=>{
 const ids=new Set([...templates.matchAll(/(?<!:)\bid="([^"]+)"/g)].map(match=>match[1]));
 const references=new Set([...controls.matchAll(/\$\('([^']+)'\)/g)].map(match=>match[1]));
 assert.deepEqual([...references].filter(id=>!ids.has(id)),[]);
 for(const id of ['subject-nav','question-list','overview','preview-canvas','print-btn','local-status']){
  assert(ids.has(id),id);
 }
});
